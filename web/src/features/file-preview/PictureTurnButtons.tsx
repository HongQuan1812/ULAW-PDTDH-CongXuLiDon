/* Nút Xoay, Lật ảnh ở thanh nổi của trình xem tệp, cạnh nút − 100% +, cùng dáng nhóm nút đó. */
import { flipSideways, turnRight, type PictureTurn } from '../../lib/pictureTurn';
import zoomStyles from '../../components/ZoomButtons.module.css';

/**
 * @param turn       góc xoay, lật đang xem
 * @param onChange   bấm Xoay / Lật: kiểu mới
 * @param className  lớp thêm của nhóm nút (xếp thứ tự ở thanh trên)
 * @returns          nhóm hai nút
 */
export function PictureTurnButtons({ turn, onChange, className }: { turn: PictureTurn; onChange: (turn: PictureTurn) => void; className?: string }) {
  return (
    <span className={`${zoomStyles.zoom} ${className ?? ''}`} role="group" aria-label="Xoay, lật ảnh">
      <button type="button" className={zoomStyles.zoomButton} aria-label="Xoay" title="Xoay 90° theo chiều kim đồng hồ" onClick={() => onChange(turnRight(turn))}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 11a8 8 0 1 0-2.34 5.66" />
          <path d="M20 4v7h-7" />
        </svg>
      </button>
      <button type="button" className={zoomStyles.zoomButton} aria-label="Lật" title="Lật trái phải" onClick={() => onChange(flipSideways(turn))}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v18" />
          <path d="M8 7 3 17h5z" />
          <path d="m16 7 5 10h-5z" />
        </svg>
      </button>
    </span>
  );
}
