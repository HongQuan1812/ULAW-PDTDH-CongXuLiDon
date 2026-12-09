/* Đầu trang dính (styles/stickyHead.module.css) kèm chiều cao thật: ghi vào biến CSS --sticky-head-h trên <html>
   (đổi theo tiêu đề, mô tả, hàng nút xuống dòng), để khung dính dưới nó (Thông tin đơn, Phiên bản) không bị đè. */
import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** Biến CSS trên <html>: chiều cao đầu trang dính. */
export const STICKY_HEAD_HEIGHT_VAR = '--sticky-head-h';

/**
 * Đầu trang dính: ghi chiều cao thật vào --sticky-head-h, cập nhật mỗi khi đổi cỡ; rời trang thì bỏ.
 * @param className  lớp CSS của đầu trang (composes stickyHead)
 * @param children   tiêu đề, nút
 * @returns          thẻ div đánh dấu data-sticky-head
 */
export function StickyHead({ className, children }: { className?: string; children: ReactNode }) {
  const headRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const head = headRef.current;
    if (!head) return;
    const root = document.documentElement;
    const write = () => root.style.setProperty(STICKY_HEAD_HEIGHT_VAR, `${head.offsetHeight}px`);
    write();
    const observer = new ResizeObserver(write);
    observer.observe(head);
    return () => {
      observer.disconnect();
      root.style.removeProperty(STICKY_HEAD_HEIGHT_VAR);
    };
  }, []);

  return (
    <div ref={headRef} className={className} data-sticky-head>
      {children}
    </div>
  );
}
