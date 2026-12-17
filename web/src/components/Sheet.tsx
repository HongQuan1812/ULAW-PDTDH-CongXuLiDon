/* Khung trượt từ phải ra. */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useCloseOnEscape } from '../lib/useCloseOnEscape';
import { CloseIcon } from './CloseIcon';
import styles from './Sheet.module.css';

/**
 * Khung trượt từ phải ra, có nền mờ phía sau. Bấm nền mờ, nút × hoặc Esc thì đóng.
 * Mở ra thì đưa con trỏ bàn phím vào khung; đóng lại thì trả về chỗ cũ (thường là nút đã mở khung).
 * @param open      đang mở hay không
 * @param onClose   gọi khi người dùng muốn đóng
 * @param title        tiêu đề trên đầu khung
 * @param titleAction  nút nhỏ ngay bên phải tiêu đề (vd ↻ tải lại); bỏ trống = không có
 * @param children  nội dung khung
 * @returns         khung (luôn có trong trang để chạy hiệu ứng trượt; lúc đóng thì ẩn và không bấm được)
 */
export function Sheet({
  open,
  onClose,
  title,
  titleAction,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  titleAction?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);

  // Mở: nhớ chỗ con trỏ bàn phím đang đứng, đưa con trỏ vào khung; đóng: trả con trỏ về chỗ cũ
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const firstTarget =
      panelRef.current?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      panelRef.current?.querySelector<HTMLElement>('button');
    firstTarget?.focus({ preventScroll: true });
    return () => previousFocus?.focus({ preventScroll: true });
  }, [open]);

  // Đang mở: bấm Esc thì đóng
  useCloseOnEscape(open, onClose);

  return (
    <>
      {open && <div className={styles.backdrop} onClick={onClose} />}
      <aside
        ref={panelRef}
        className={`${styles.sheet} ${open ? styles.open : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        inert={!open}
      >
        <div className={styles.head}>
          <div className={styles.titleGroup}>
            <h2 id={titleId}>{title}</h2>
            {titleAction}
          </div>
          <button type="button" className={styles.close} aria-label="Đóng" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        {children}
      </aside>
    </>
  );
}
