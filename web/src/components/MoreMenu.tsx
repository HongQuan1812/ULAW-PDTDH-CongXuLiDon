/* Nút "⋯" và menu thả xuống: gom các việc phụ của trang vào một chỗ cho đầu trang gọn (vd trình soạn loại đơn).
   Mỗi mục: biểu tượng + chữ; mục bị khóa thì mờ, rê chuột thấy lí do. Bấm mục thì đóng menu rồi làm việc của mục.
   Bấm ra ngoài hoặc Esc thì đóng (như menu tài khoản). Đầu menu có thể có dòng thông tin (vd cỡ tệp ở trình xem tệp). */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useCloseOnEscape } from '../lib/useCloseOnEscape';
import styles from './MoreMenu.module.css';

/** Một mục của menu. */
export interface MoreMenuItem {
  /** khóa riêng của mục, vd 'export' */
  key: string;
  /** chữ trên mục, vd 'Link nộp đơn' */
  label: string;
  /** biểu tượng 16×16 đứng trước chữ */
  icon: ReactNode;
  /** việc làm khi bấm mục */
  onSelect: () => void;
  /** lí do mục bị khóa; có thì mục mờ, không bấm được, rê chuột hiện lí do */
  disabledReason?: string;
  /** giải thích ngắn khi rê chuột vào mục không bị khóa */
  hint?: string;
  /** true: mục mở một hộp thoại */
  opensDialog?: boolean;
  /** true: việc không lấy lại được (vd xóa), chữ màu đỏ */
  danger?: boolean;
}

/**
 * Nút ⋯ và menu thả xuống, canh phải theo nút.
 * @param items  các mục, theo thứ tự hiện; không có mục nào thì không hiện nút
 * @param label  tên của nút cho trình đọc màn hình, vd 'Thêm việc với loại đơn'
 * @param note   dòng thông tin đầu menu (chữ nhỏ, không bấm được), vd '1,2 MB · 12 trang'; không có: không hiện
 * @returns      nút + menu khi đang mở
 */
export function MoreMenu({ items, label, note }: { items: readonly MoreMenuItem[]; label: string; note?: string }) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Đang mở: bấm ra ngoài thì đóng
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // Mở bằng bàn phím hay chuột đều đưa con trỏ bàn phím vào mục đầu tiên bấm được
  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [open]);

  // Bấm Esc thì đóng và trả con trỏ bàn phím về nút
  useCloseOnEscape(open, () => {
    setOpen(false);
    buttonRef.current?.focus();
  });

  if (items.length === 0) return null;

  /**
   * Bấm một mục: đóng menu, trả con trỏ bàn phím về nút ⋯ (hộp thoại mở từ mục đóng lại thì con trỏ về đúng nút), rồi làm việc của mục.
   * @param item  mục vừa bấm
   */
  const select = (item: MoreMenuItem) => {
    setOpen(false);
    buttonRef.current?.focus();
    item.onSelect();
  };

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.trigger}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        {/* ba chấm ngang */}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>

      {open && (
        <div ref={menuRef} id={menuId} role="menu" aria-label={label} className={styles.menu}>
          {note && <p className={styles.note}>{note}</p>}
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              className={`${styles.item} ${item.danger ? styles.danger : ''}`}
              disabled={item.disabledReason !== undefined}
              title={item.disabledReason ?? item.hint}
              aria-haspopup={item.opensDialog ? 'dialog' : undefined}
              onClick={() => select(item)}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
