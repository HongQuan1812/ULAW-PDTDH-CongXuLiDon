/* Nhóm đóng / mở được, thân cuộn riêng (lăn chuột tới đáy thì cuộn tiếp ra trang), tên nhóm đổ bóng khi đang cuộn.
   Chép từ danh sách việc chia nhóm theo trạng thái của app Quản lý công việc.
   Dùng ở trang Điểm (mỗi học kỳ một nhóm, thân là bảng điểm trên nền xám). */
import { useState, type ReactNode } from 'react';
import styles from './CollapsibleGroup.module.css';

/**
 * Khung bao các nhóm (viền, bo góc, kẻ giữa các nhóm).
 * @param children  các CollapsibleGroup
 * @returns         khung
 */
export function CollapsibleGroupBox({ children }: { children: ReactNode }) {
  return <div className={styles.box}>{children}</div>;
}

interface CollapsibleGroupProps {
  open: boolean;
  /** gọi với trạng thái mở mới khi bấm hàng tên */
  onToggle: (isOpen: boolean) => void;
  /** tên nhóm */
  title: ReactNode;
  /** màu chấm trước tên; không có thì không vẽ chấm */
  dotColor?: string;
  /** số đứng sau tên (vd số môn) */
  count?: ReactNode;
  /** phần bên phải hàng tên (vd GPA học kỳ); bấm vào đây không đóng / mở nhóm */
  aside?: ReactNode;
  /** nhóm trống: tên nhạt */
  muted?: boolean;
  /** tên vùng cuộn cho trình đọc màn hình */
  listLabel: string;
  /** phần thân; không có thì chỉ có hàng tên, không đóng / mở */
  children?: ReactNode;
}

/**
 * Một nhóm: hàng tên (mũi tên, chấm màu, tên, số, phần bên phải), thân cuộn riêng. Không có thân: chỉ hàng tên, chỗ mũi tên để trống cho thẳng hàng.
 * @param props  xem CollapsibleGroupProps
 * @returns      <details>
 */
export function CollapsibleGroup({ open, onToggle, title, dotColor, count, aside, muted = false, listLabel, children }: CollapsibleGroupProps) {
  const [scrolled, setScrolled] = useState(false);

  // Hàng tên: chấm màu, tên, số, phần bên phải
  const headParts = (
    <>
      {dotColor && <span className={styles.dot} style={{ background: dotColor }} aria-hidden="true" />}
      <h3>{title}</h3>
      {count !== undefined && <span className={styles.count}>{count}</span>}
      {aside && (
        <span className={styles.aside} onClick={(event) => event.stopPropagation()}>
          {aside}
        </span>
      )}
    </>
  );

  // Không có thân: chỉ hàng tên
  if (children === undefined) {
    return (
      <div className={`${styles.group} ${styles.headOnly} ${muted ? styles.muted : ''}`}>
        <div className={styles.head}>
          <span className={styles.chevronSpace} aria-hidden="true" />
          {headParts}
        </div>
      </div>
    );
  }

  return (
    <details
      className={`${styles.group} ${muted ? styles.muted : ''} ${scrolled ? styles.scrolled : ''}`}
      open={open}
      onToggle={(event) => event.currentTarget.open !== open && onToggle(event.currentTarget.open)}
    >
      <summary className={styles.head}>
        <svg className={styles.chevron} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9 6 6 6-6 6" />
        </svg>
        {headParts}
      </summary>
      <div className={styles.list} role="region" aria-label={listLabel} tabIndex={0} onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 0)}>
        {children}
      </div>
    </details>
  );
}
