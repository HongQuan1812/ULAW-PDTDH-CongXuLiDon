/* Xem ảnh (.jpg, .jpeg, .png): hiện trực tiếp; đoạn trích là khung theo % của ảnh.
   Cỡ xem (nút − 100% +): bề ngang vừa khung (không quá cỡ thật) nhân với biến CSS --zoom của khung.
   Xoay, lật: khung ngoài mang cỡ của ảnh như người xem thấy (xoay 90°, 270° thì đổi chiều),
   khung trong là ảnh chưa xoay kèm các khung đoạn trích, đặt giữa khung ngoài rồi xoay, lật cả khối, nên khung theo ảnh.
   Chế độ trích: kéo khung trên ảnh (đã tính ngược phần xoay, lật), lưu kèm góc đang xoay để máy chủ xoay vùng cắt cho chữ đứng. */
import { useState } from 'react';
import { pictureTransform, turnsSideways, type PictureTurn } from '../../lib/pictureTurn';
import { BoxMarks, useBoxDrag } from './boxPick';
import type { CiteHits } from './citeHits';
import type { PickProps } from './citePick';
import { useObjectUrl } from './useObjectUrl';
import styles from './FilePreview.module.css';

/**
 * @param blob      nội dung ảnh
 * @param fileName  tên tệp, làm chữ thay thế cho ảnh
 * @param turn      góc xoay, lật đang xem
 * @param citeHits  đoạn trích khoanh trên ảnh; không có: không khoanh
 * @param pick      chế độ trích: kéo khung để chọn; không có: không chọn
 * @returns         ảnh kèm các khung
 */
export function ImageView({ blob, fileName, turn, citeHits, pick }: { blob: Blob; fileName: string; turn: PictureTurn; citeHits?: CiteHits; pick?: PickProps }) {
  const imageUrl = useObjectUrl(blob);
  const { draggingBox, startBox } = useBoxDrag((box) => box && pick?.onPick({ place: { kind: 'box', page: 1, box, turn: turn.rotation }, text: '' }));
  // Cỡ thật của ảnh (tải xong mới biết), để tính cỡ vừa khung
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);

  if (!imageUrl) return null;

  // Cỡ như người xem thấy: nằm ngang thì đổi chiều; khung trong rộng bằng bề dọc của khung ngoài
  const sideways = turnsSideways(turn);
  const shownWidth = natural ? (sideways ? natural.height : natural.width) : 0;
  const innerWidth = natural && sideways ? `${(natural.width / natural.height) * 100}%` : '100%';
  const pickedBox = pick?.picked?.kind === 'box' ? pick.picked.box : null;
  return (
    <div
      className={styles.imageTurn}
      style={
        natural
          ? {
              width: `calc(min(${shownWidth}px, 100%) * var(--zoom, 1))`,
              aspectRatio: sideways ? `${natural.height} / ${natural.width}` : `${natural.width} / ${natural.height}`,
            }
          : undefined
      }
    >
      <div
        className={`${styles.imageFrame} ${pick ? styles.boxPicking : ''}`}
        style={{ width: innerWidth, transform: `translate(-50%, -50%) ${pictureTransform(turn) ?? ''}` }}
        onPointerDown={pick ? startBox : undefined}
      >
        <img
          src={imageUrl}
          alt={fileName}
          draggable={false}
          onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
        />
        {/* Biết cỡ ảnh rồi mới vẽ khung, để cuộn tới khung đúng chỗ */}
        <BoxMarks hits={(natural && citeHits?.hits) || []} currentId={citeHits?.currentId ?? null} pickedBox={draggingBox ?? pickedBox} />
      </div>
    </div>
  );
}
