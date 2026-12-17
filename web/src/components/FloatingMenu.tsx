/* Nút menu nổi (theo nút menu bảng tin của Quản lý công việc): nút tròn bốn ô vuông cố định ở góc phải dưới màn hình.
   Bấm thì thanh menu trượt từ dưới lên ngay trên nút, mỗi ô vuông bo góc, số ở góc ô; bấm ô thì thanh đóng rồi làm việc của ô.
   Thanh dính đáy chồng lên chỗ của nút thì nút đứng lên trên (useFloatingButtonBottom); nút Lên đầu trang đứng bên trái nút (FLOATING_BUTTON_ATTRIBUTE).
   Khung nổi do các ô mở ra đặt trong children để dùng chung --fab-bottom (chỗ đứng của nút). Dùng: trình soạn loại đơn (EditorDock.tsx). */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useFloatingButtonBottom } from '../lib/useFloatingButtonBottom';
import { useCloseOnEscape } from '../lib/useCloseOnEscape';
import { CloseIcon } from './CloseIcon';
import { FLOATING_BUTTON_ATTRIBUTE } from './ScrollToTopButton';
import styles from './FloatingMenu.module.css';

/** Khoảng cách mặc định tới đáy màn hình (px): màn hình rộng, màn hình hẹp (như CSS). */
const MENU_BUTTON_BOTTOM = { wide: 24, narrow: 16 };

/** Một ô của thanh menu. */
export interface FloatingMenuItem {
  key: string;
  /** tên đầy đủ (rê chuột, trình đọc màn hình) */
  label: string;
  /** chữ ngắn dưới biểu tượng */
  shortLabel: string;
  icon: ReactNode;
  /** số ở góc ô (0 / bỏ trống: không hiện) */
  count?: number;
  /** có thay đổi chưa lưu: số ở góc màu cam; không có số thì hiện chấm cam */
  unsaved?: boolean;
  /** khung của ô đang mở: ô tô nền (ô có màu thì nền đậm hơn) */
  active?: boolean;
  /** màu nền đặc của ô (biến CSS, vd var(--ok)); bỏ trống: ô trong suốt, biểu tượng màu chính */
  color?: string;
  onSelect: () => void;
}

interface FloatingMenuProps {
  /** các ô, từ trên xuống */
  items: FloatingMenuItem[];
  /** tên của thanh menu cho trình đọc màn hình */
  label: string;
  /** khung nổi do các ô mở ra (nhận --fab-bottom) */
  children?: ReactNode;
}

/**
 * Nút menu, thanh menu và khung nổi đang mở.
 * @param props  xem FloatingMenuProps
 * @returns      nút tròn cố định ở góc phải dưới, thanh menu ngay trên nút, children
 */
export function FloatingMenu({ items, label, children }: FloatingMenuProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const buttonBottom = useFloatingButtonBottom(buttonRef, MENU_BUTTON_BOTTOM);
  const bottomStyle = buttonBottom === null ? undefined : ({ '--fab-bottom': `${buttonBottom}px` } as CSSProperties);
  const hasUnsaved = items.some((item) => item.unsaved);

  // Đang mở: nhấn ra ngoài (nút, thanh) hoặc Esc thì đóng
  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!barRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [open]);
  useCloseOnEscape(open, () => setOpen(false));

  return (
    <div className={styles.scope} style={bottomStyle}>
      <div ref={barRef} className={`${styles.bar} ${open ? styles.open : ''}`} role="menu" aria-label={label} inert={!open}>
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            role="menuitem"
            className={`${styles.tile} ${item.color ? styles.tileColored : ''} ${item.active ? styles.tileActive : ''}`}
            style={item.color ? ({ '--tile-color': item.color } as CSSProperties) : undefined}
            title={item.unsaved ? `${item.label} · có thay đổi chưa lưu` : item.label}
            aria-label={`${item.label}${item.count ? ` (${item.count})` : ''}${item.unsaved ? ', có thay đổi chưa lưu' : ''}`}
            onClick={() => {
              setOpen(false);
              item.onSelect();
            }}
          >
            <span className={styles.tileIcon}>{item.icon}</span>
            <span className={styles.tileLabel}>{item.shortLabel}</span>
            {item.count ? (
              <span className={`${styles.badge} ${item.unsaved ? styles.badgeUnsaved : ''}`}>{item.count}</span>
            ) : (
              item.unsaved && <span className={`${styles.badge} ${styles.badgeUnsaved} ${styles.dot}`} aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      <button
        ref={buttonRef}
        {...{ [FLOATING_BUTTON_ATTRIBUTE]: true }}
        type="button"
        className={styles.fab}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${open ? 'Đóng menu' : 'Menu'}${hasUnsaved ? ', có thay đổi chưa lưu' : ''}`}
        title={open ? 'Đóng menu' : 'Menu'}
      >
        <span className={`${styles.fabIcon} ${open ? styles.fabIconOpen : ''}`}>
          <MenuIcon />
          <CloseIcon size={22} />
        </span>
        {/* thanh đang đóng mà có ô chưa lưu: chấm cam ở góc nút */}
        {hasUnsaved && !open && <span className={`${styles.badge} ${styles.badgeUnsaved} ${styles.dot} ${styles.fabDot}`} aria-hidden="true" />}
      </button>
      {children}
    </div>
  );
}

/** Biểu tượng menu: bốn ô vuông bo góc. */
function MenuIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  );
}
