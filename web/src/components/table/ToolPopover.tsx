/* Nút công cụ của bảng (Sắp xếp, Lọc) kèm bảng nổi bên dưới.
   Bảng nổi canh mép phải theo nút; nút nằm gần mép trái mà bảng rộng hơn chỗ trống thì đẩy bảng sang phải cho nằm gọn trong màn hình.
   Bấm ra ngoài hoặc Esc thì đóng. */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useCloseOnEscape } from '../../lib/useCloseOnEscape';
import styles from './table.module.css';

/** Khoảng cách tối thiểu từ bảng nổi tới mép màn hình (px), như calc(100vw - 32px) của CSS. */
const VIEWPORT_MARGIN_PX = 16;

interface ToolPopoverProps {
  /** Chữ trên nút, vd "Sắp xếp"; cũng là tên của bảng nổi cho trình đọc màn hình */
  label: string;
  icon: ReactNode;
  /** Số đang áp dụng (số dòng sắp xếp, số điều kiện lọc); 0 thì không hiện số và nút không tô màu */
  count: number;
  open: boolean;
  /** Bấm nút: mở nếu đang đóng, đóng nếu đang mở */
  onToggle: () => void;
  /** Bấm ra ngoài hoặc Esc */
  onClose: () => void;
  /** Tùy chọn: bảng nổi rộng hơn (bảng Lọc: cây điều kiện cần chỗ cho đường nối) */
  wide?: boolean;
  /** Nội dung bảng nổi */
  children: ReactNode;
}

/**
 * Nút công cụ và bảng nổi của nó.
 * @param props  xem ToolPopoverProps
 * @returns      nút và (khi mở) bảng nổi
 */
export function ToolPopover({ label, icon, count, open, onToggle, onClose, wide = false, children }: ToolPopoverProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Đang mở: bảng tràn ra ngoài mép màn hình thì dời vào trong; đổi cỡ cửa sổ thì đo lại.
  // Màn hình hẹp bảng đã nằm cố định sát đáy (CSS position: fixed) thì không dời
  useLayoutEffect(() => {
    const popover = popoverRef.current;
    if (!open || !popover) return;
    const keepInsideViewport = () => {
      popover.style.translate = '';
      if (getComputedStyle(popover).position === 'fixed') return;
      const { left, right } = popover.getBoundingClientRect();
      const overflowLeft = VIEWPORT_MARGIN_PX - left;
      const overflowRight = right - (document.documentElement.clientWidth - VIEWPORT_MARGIN_PX);
      const shift = overflowLeft > 0 ? overflowLeft : overflowRight > 0 ? -overflowRight : 0;
      if (shift) popover.style.translate = `${shift}px 0`;
    };
    keepInsideViewport();
    window.addEventListener('resize', keepInsideViewport);
    return () => window.removeEventListener('resize', keepInsideViewport);
  }, [open]);

  // Đang mở: nhấn chuột ra ngoài thì đóng; Esc thì đóng và trả con trỏ về nút
  // (nghe lúc nhấn chuột xuống, khi phần tử được bấm còn nằm trong trang, chưa bị vẽ lại)
  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [open, onClose]);
  useCloseOnEscape(open, () => {
    onClose();
    buttonRef.current?.focus();
  });

  return (
    <div className={styles.popWrap} ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`${styles.toolButton} ${count ? styles.toolButtonOn : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={onToggle}
      >
        {icon}
        {/* điện thoại chỉ còn icon (và số đang áp dụng) */}
        <span className={styles.toolLabel}>{label}</span>
        {count > 0 && <span className={styles.count}>{count}</span>}
      </button>
      {open && (
        <div ref={popoverRef} className={`${styles.popover} ${wide ? styles.popoverWide : ''}`} role="dialog" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );
}
