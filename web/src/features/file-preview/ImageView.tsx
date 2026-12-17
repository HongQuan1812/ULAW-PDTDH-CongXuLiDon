/* Xem ảnh (.jpg, .jpeg, .png): hiện trực tiếp.
   Cỡ xem (nút − 100% +): bề ngang vừa khung (không quá cỡ thật) nhân với biến CSS --zoom của khung.
   Xoay, lật: khung ngoài mang cỡ của ảnh như người xem thấy (xoay 90°, 270° thì đổi chiều),
   khung trong là ảnh chưa xoay, đặt giữa khung ngoài rồi xoay, lật. */
import { useState } from 'react';
import { pictureTransform, turnsSideways, type PictureTurn } from '../../lib/pictureTurn';
import { useObjectUrl } from './useObjectUrl';
import styles from './FilePreview.module.css';

/**
 * @param blob      nội dung ảnh
 * @param fileName  tên tệp, làm chữ thay thế cho ảnh
 * @param turn      góc xoay, lật đang xem
 * @returns         ảnh đã xoay, lật theo cỡ xem
 */
export function ImageView({ blob, fileName, turn }: { blob: Blob; fileName: string; turn: PictureTurn }) {
  const imageUrl = useObjectUrl(blob);
  // Cỡ thật của ảnh (tải xong mới biết), để tính cỡ vừa khung
  const [natural, setNatural] = useState<{
    width: number;
    height: number;
  } | null>(null);

  if (!imageUrl) return null;

  // Cỡ như người xem thấy: nằm ngang thì đổi chiều; khung trong rộng bằng bề dọc của khung ngoài
  const sideways = turnsSideways(turn);
  const shownWidth = natural ? (sideways ? natural.height : natural.width) : 0;
  const innerWidth = natural && sideways ? `${(natural.width / natural.height) * 100}%` : '100%';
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
        className={styles.imageFrame}
        style={{
          width: innerWidth,
          transform: `translate(-50%, -50%) ${pictureTransform(turn) ?? ''}`,
        }}
      >
        <img
          src={imageUrl}
          alt={fileName}
          draggable={false}
          onLoad={(event) =>
            setNatural({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })
          }
        />
      </div>
    </div>
  );
}
