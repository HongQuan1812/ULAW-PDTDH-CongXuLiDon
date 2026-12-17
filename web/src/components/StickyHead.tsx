/* Đầu trang dính (styles/stickyHead.module.css, theo DetailHead của Quản lí công việc): trang đơn, trình soạn loại đơn.
   - Hàng trên cùng: nhãn loại trang có màu (Đơn / Loại đơn) bên trái, nút thu gọn / mở rộng bên phải
   - Máy tính: dính dưới thanh menu khi cuộn; đã cuộn xuống thì có nút thu gọn còn một dòng tên + nút
   - Điện thoại: cuộn theo trang, không dính, không nút thu gọn
   Trang đặt lớp stickyHeadTitle cho khối tên, stickyHeadActions cho khối nút (composes) để khi thu gọn biết thu gì.
   Chiều cao thật ghi vào --sticky-head-h (lib/stickyHead.ts) để khung dính dưới nó (Thông tin đơn, Phiên bản) không bị đè. */
import { useRef, type ReactNode } from 'react';
import { PAGE_ICON } from '../app/pageIcons';
import { useStickyHead, useStickyHeadHeight } from '../lib/stickyHead';
import styles from '../styles/stickyHead.module.css';

/** Loại trang: màu, chữ, biểu tượng của nhãn để trang đơn và trang loại đơn không lẫn nhau. */
export type StickyHeadKind = 'form' | 'formType';

/** Chữ và biểu tượng của nhãn theo loại trang; biểu tượng lấy đúng biểu tượng của trang trên menu (Quản lí đơn, Quản lí loại đơn). */
const KIND_LABELS: Record<StickyHeadKind, { label: string; icon: ReactNode }> = {
  form: { label: 'Đơn', icon: PAGE_ICON.forms },
  formType: { label: 'Loại đơn', icon: PAGE_ICON.formTypes },
};

/**
 * Đầu trang dính kèm hàng nhãn và nút thu gọn / mở rộng.
 * @param kind       loại trang, chọn nhãn: 'form' Đơn · 'formType' Loại đơn
 * @param className  lớp CSS của đầu trang (composes stickyHead)
 * @param children   khối tên (stickyHeadTitle), khối nút (stickyHeadActions)
 * @returns          thẻ div đánh dấu data-sticky-head
 */
export function StickyHead({ kind, className, children }: { kind: StickyHeadKind; className?: string; children: ReactNode }) {
  const headRef = useRef<HTMLDivElement>(null);
  useStickyHeadHeight(headRef);
  const { minimized, toggleMinimized } = useStickyHead();
  const minText = minimized ? 'Mở rộng đầu trang' : 'Thu gọn đầu trang';
  const { label, icon } = KIND_LABELS[kind];

  return (
    <div ref={headRef} className={className} data-sticky-head>
      {/* Hàng nhãn: nhãn loại trang bên trái, nút thu gọn / mở rộng bên phải (chỉ hiện khi đã cuộn xuống) */}
      <div className={styles.kindRow}>
        <p className={`${styles.kind} ${styles[kind]}`}>
          {icon}
          {label}
        </p>
        <button type="button" className={styles.min} aria-pressed={minimized} aria-label={minText} title={minText} onClick={toggleMinimized}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m7 10 5-5 5 5M7 19l5-5 5 5" />
          </svg>
        </button>
      </div>
      {children}
    </div>
  );
}
