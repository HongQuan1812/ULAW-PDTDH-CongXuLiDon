/* Nhóm nút đổi cỡ xem − chữ +: trình xem tệp (− 100% +).
   Bên gọi tự quyết mỗi lần bấm đổi bao nhiêu; bấm chữ giữa thì về cỡ mặc định. */
import styles from './ZoomButtons.module.css';

interface ZoomButtonsProps {
  /** chữ giữa: cỡ đang xem, vd '100%', '24 giờ' */
  text: string;
  /** chú thích khi di chuột lên chữ giữa, vd 'Về vừa khung' */
  resetTitle: string;
  /** đang ở nhỏ nhất / to nhất / cỡ mặc định thì khóa nút tương ứng */
  atMin: boolean;
  atMax: boolean;
  atDefault: boolean;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onReset: () => void;
  /** lớp thêm của nhóm nút (vd xếp thứ tự ở thanh trên) */
  className?: string;
}

/**
 * @param props  xem ZoomButtonsProps
 * @returns      nhóm nút − chữ +
 */
export function ZoomButtons({ text, resetTitle, atMin, atMax, atDefault, onZoomOut, onZoomIn, onReset, className }: ZoomButtonsProps) {
  return (
    <span className={`${styles.zoom} ${className ?? ''}`} role="group" aria-label="Cỡ xem">
      <button type="button" className={styles.zoomButton} aria-label="Thu nhỏ" title="Thu nhỏ" disabled={atMin} onClick={onZoomOut}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M5 12h14" />
        </svg>
      </button>
      <button type="button" className={styles.zoomValue} title={resetTitle} disabled={atDefault} onClick={onReset}>
        {text}
      </button>
      <button type="button" className={styles.zoomButton} aria-label="Phóng to" title="Phóng to" disabled={atMax} onClick={onZoomIn}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M5 12h14M12 5v14" />
        </svg>
      </button>
    </span>
  );
}
