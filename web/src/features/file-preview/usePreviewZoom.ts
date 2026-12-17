/* Cỡ xem tệp ở trình xem tệp, cơ chế đổi cỡ theo nấc dùng chung (lib/useSnapZoom):
   - nấc ZOOM_LEVELS (10%, 25%, rồi 50% → 300% mỗi nấc 25%); nút − + thì trượt nhẹ sang nấc bên cạnh, bấm số % thì về 100%; giữ chỗ đang ở giữa khung.
   - chụm, xòe hai ngón: cỡ đổi liền mạch theo tay, chỗ giữa hai ngón đứng yên (rê hai ngón thì tệp đi theo), nhả ra thì trượt về nấc gần nhất.
   Đang đổi cỡ chỉ đặt biến CSS --zoom lên khung tệp (PDF, Word, ảnh, Excel đều to nhỏ theo biến này), không vẽ lại cả trình xem;
   tới nấc mới báo cỡ mới (PDF vẽ lại hình cho nét). */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { usePinch } from '../../lib/usePinch';
import { useSnapZoom } from '../../lib/useSnapZoom';

/** Các nấc cỡ xem (1 = vừa khung). */
const ZOOM_LEVELS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3];

/**
 * @param bodyRef      khung cuộn chứa tệp (nhận biến --zoom, nhận chụm ngón)
 * @param enabled      tệp có đổi cỡ được không
 * @param initialZoom  cỡ lúc mở tệp (cỡ xem đã lưu; chưa lưu: 1)
 * @returns            cỡ đã chốt (nấc), đang ở nhỏ nhất / to nhất, bấm − / + / về 100%
 */
export function usePreviewZoom(bodyRef: RefObject<HTMLElement | null>, enabled: boolean, initialZoom: number) {
  const [zoom, setZoom] = useState(initialZoom);
  // Điểm màn hình cần giữ (giữa hai ngón / giữa khung), chỗ trên tệp ở điểm đó (tỉ lệ theo bề ngang, bề dọc phần cuộn; null: lấy ở lần vẽ tới)
  const pointRef = useRef({ x: 0, y: 0 });
  const anchorRef = useRef<{ x: number; y: number } | null>(null);

  // Khung mới dựng: đặt cỡ đang có
  useLayoutEffect(() => bodyRef.current?.style.setProperty('--zoom', String(zoom)), [bodyRef]);

  /**
   * Vẽ một cỡ, giữ chỗ trên tệp ở đúng điểm màn hình đang giữ.
   * @param size  cỡ cần vẽ
   */
  const paint = (size: number) => {
    const body = bodyRef.current;
    if (!body) return;

    // Chỗ trên tệp dưới điểm đó: nhớ từ lần vẽ đầu
    const rect = body.getBoundingClientRect();
    const offsetX = pointRef.current.x - rect.left;
    const offsetY = pointRef.current.y - rect.top;
    anchorRef.current ??= { x: (body.scrollLeft + offsetX) / body.scrollWidth, y: (body.scrollTop + offsetY) / body.scrollHeight };

    // Đổi cỡ rồi cuộn cho chỗ đó về đúng điểm
    body.style.setProperty('--zoom', String(size));
    body.scrollTo({ left: anchorRef.current.x * body.scrollWidth - offsetX, top: anchorRef.current.y * body.scrollHeight - offsetY, behavior: 'instant' });
  };

  const snapZoom = useSnapZoom({
    levels: [ZOOM_LEVELS],
    initialSizes: [initialZoom],
    paint: ([size]) => paint(size!),
    commit: ([levelIndex]) => {
      anchorRef.current = null;
      setZoom(ZOOM_LEVELS[levelIndex!]!);
    },
  });

  // Nút − + và số %: giữ chỗ đang ở giữa khung
  const atCenter = (snap: () => void) => {
    const rect = bodyRef.current?.getBoundingClientRect();
    if (!rect) return;
    pointRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    anchorRef.current = null;
    snap();
  };

  // Chụm hai ngón: cỡ theo tỉ lệ dãn của hai ngón so với lúc đặt ngón, giữ chỗ giữa hai ngón; nhả ra thì về nấc gần nhất
  usePinch(
    bodyRef,
    () => {
      anchorRef.current = null;
      snapZoom.begin();
    },
    ({ ratio, centerX, centerY }) => {
      pointRef.current = { x: centerX, y: centerY };
      snapZoom.move([snapZoom.startSize(0) * ratio]);
    },
    enabled,
    () => {
      if (anchorRef.current) snapZoom.end();
    },
  );

  return {
    zoom,
    atMin: zoom <= ZOOM_LEVELS[0]!,
    atMax: zoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1]!,
    zoomIn: () => atCenter(() => snapZoom.stepLevel(0, 1)),
    zoomOut: () => atCenter(() => snapZoom.stepLevel(0, -1)),
    reset: () => atCenter(() => snapZoom.snapTo([1])),
  };
}
