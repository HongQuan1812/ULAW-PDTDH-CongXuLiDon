/* Khung [x, y, rộng, cao] theo % trên ảnh / trang PDF (theo trình xem Quản lý công việc): kéo khung để trích, vẽ khung đoạn trích.
   Phần tử chứa phải position: relative và vừa khít hình. Khung nằm trong lớp đang phóng (--zoom) nên to nhỏ theo nút − 100% +. */
import { useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { CiteBox } from '@ulaw/shared';
import { hitStyle, type CiteHit } from './citeHits';
import styles from './FilePreview.module.css';

/** Khung nhỏ hơn mức này (% mỗi chiều) thì coi như bấm nhầm, bỏ chọn. Một dòng chữ trên trang A4 cao chừng 1,5% nên không đặt cao hơn. */
const MIN_BOX_PERCENT = 1;

/**
 * Đổi điểm trên màn hình ra % trên hình, kể cả khi hình đang xoay, lật (CSS transform của phần tử chứa):
 * lấy điểm so với tâm phần tử, gỡ phần xoay / lật / co giãn của transform, rồi chia cho cỡ thật (chưa xoay) của phần tử.
 * @param picture  phần tử chứa hình (vừa khít hình)
 * @returns        hàm (clientX, clientY) → [x, y] theo % của hình, giữ trong 0–100
 */
function pointOnPicture(picture: HTMLElement): (clientX: number, clientY: number) => [number, number] {
  const rect = picture.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const transform = getComputedStyle(picture).transform;
  const { a, b, c, d } = new DOMMatrix(transform === 'none' ? undefined : transform);
  const determinant = a * d - b * c || 1;
  const clampPercent = (percent: number) => Math.min(100, Math.max(0, percent));
  return (clientX, clientY) => {
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const localX = (d * dx - c * dy) / determinant;
    const localY = (-b * dx + a * dy) / determinant;
    return [clampPercent((localX / picture.offsetWidth + 0.5) * 100), clampPercent((localY / picture.offsetHeight + 0.5) * 100)];
  };
}

/**
 * Kéo khung trên một hình: kéo tới đâu báo khung tới đó; thả ra thì báo khung đã chọn.
 * @param picture  phần tử chứa hình
 * @param event    lần nhấn đầu (nút trái / ngón tay)
 * @param onMove   khung đang kéo
 * @param onEnd    thả ra: khung đã chọn; nhỏ quá (bấm nhầm): null
 */
export function dragBox(picture: HTMLElement, event: PointerEvent, onMove: (box: CiteBox) => void, onEnd: (box: CiteBox | null) => void): void {
  if (event.button !== 0) return;
  event.preventDefault();
  window.getSelection()?.removeAllRanges();
  const percentAt = pointOnPicture(picture);
  const [startX, startY] = percentAt(event.clientX, event.clientY);
  const round = (percent: number) => Math.round(percent * 2) / 2;
  let box: CiteBox | null = null;

  const move = (moveEvent: PointerEvent) => {
    const [x, y] = percentAt(moveEvent.clientX, moveEvent.clientY);
    const left = round(Math.min(startX, x));
    const top = round(Math.min(startY, y));
    box = [left, top, Math.min(round(Math.abs(x - startX)), 100 - left), Math.min(round(Math.abs(y - startY)), 100 - top)];
    onMove(box);
  };
  const end = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    onEnd(box && box[2] >= MIN_BOX_PERCENT && box[3] >= MIN_BOX_PERCENT ? box : null);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

/**
 * Kéo khung trên hình (React).
 * @param onBox  thả ra thì báo khung vừa kéo; bấm mà không kéo: null
 * @returns      khung đang kéo (không kéo: null), hàm gắn vào onPointerDown của phần tử chứa hình
 */
export function useBoxDrag(onBox: (box: CiteBox | null) => void) {
  const [draggingBox, setDraggingBox] = useState<CiteBox | null>(null);
  const startBox = (event: ReactPointerEvent<HTMLElement>) =>
    dragBox(event.currentTarget, event.nativeEvent, setDraggingBox, (box) => {
      setDraggingBox(null);
      onBox(box);
    });
  return { draggingBox, startBox };
}

/**
 * Vị trí, cỡ của một khung theo %.
 * @param box  khung
 * @returns    left, top, width, height
 */
const boxPosition = ([left, top, width, height]: CiteBox) => ({ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` });

/**
 * Các khung vẽ trên ảnh: khung đoạn trích (màu theo thông tin), khung đang chọn (viền đứt).
 * @param hits       đoạn trích kéo khung cần vẽ
 * @param currentId  thông tin đang trích; không có: null
 * @param pickedBox  khung đang kéo / vừa chọn; không có: null
 * @returns          các phần tử khung
 */
export function BoxMarks({ hits, currentId, pickedBox }: { hits: readonly CiteHit[]; currentId: string | null; pickedBox: CiteBox | null }) {
  return (
    <>
      {hits.map(
        (hit) =>
          hit.place.kind === 'box' && (
            <div
              key={hit.id}
              data-cite-id={hit.id}
              className={`${styles.hit} ${hit.id === currentId ? styles.hitCurrent : ''}`}
              style={{ ...hitStyle(hit), ...boxPosition(hit.place.box) }}
            />
          ),
      )}
      {pickedBox && <div className={styles.pickBox} style={boxPosition(pickedBox)} />}
    </>
  );
}

/**
 * Vẽ khung lên một trang PDF dựng bằng DOM (không qua React): thay các khung cũ trong lớp phủ của trang.
 * @param layer      lớp phủ của trang
 * @param hits       đoạn trích kéo khung của trang này
 * @param currentId  thông tin đang trích; không có: null
 * @param pickedBox  khung đang kéo / vừa chọn trên trang này; không có: null
 */
export function drawBoxMarks(layer: HTMLElement, hits: readonly CiteHit[], currentId: string | null, pickedBox: CiteBox | null): void {
  const marks = hits.flatMap((hit) => {
    if (hit.place.kind !== 'box') return [];
    const mark = document.createElement('div');
    mark.className = `${styles.hit} ${hit.id === currentId ? styles.hitCurrent : ''}`;
    mark.dataset.citeId = hit.id;
    Object.assign(mark.style, boxPosition(hit.place.box));
    mark.style.setProperty('--hitFill', hit.fill);
    mark.style.setProperty('--hitLine', hit.line);
    return [mark];
  });
  if (pickedBox) {
    const mark = document.createElement('div');
    mark.className = styles.pickBox!;
    Object.assign(mark.style, boxPosition(pickedBox));
    marks.push(mark);
  }
  layer.replaceChildren(...marks);
}
