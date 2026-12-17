/* Đầu trang dính (theo Quản lí công việc): ghi lên <html> hai dấu để CSS đổi đầu trang.
   - data-scrolled: đã cuộn xuống (đầu trang đang dính); quá 120px thì bật, về gần đầu trang (dưới 8px) mới tắt, khoảng giữa giữ nguyên để đầu trang không nháy khi đổi chiều cao
   - data-headmin: người dùng chọn thu gọn đầu trang; chọn một lần áp cho mọi trang có đầu trang dính, nhớ trên trình duyệt
   Và biến CSS --sticky-head-h: chiều cao thật của đầu trang (đổi theo tên xuống dòng, thu gọn), để thứ dính dưới nó (khung Thông tin đơn, Phiên bản) không bị đè.
   Điện thoại (STICKY_HEAD_OFF_QUERY): đầu trang cuộn theo trang, không dính, nên --sticky-head-h là 0. */
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';

/** Biến CSS trên <html>: chiều cao đầu trang dính. */
export const STICKY_HEAD_HEIGHT_VAR = '--sticky-head-h';

/** Màn hình điện thoại (hẹp, hoặc xoay ngang nên thấp): đầu trang và hàng nút đáy không dính. Giữ khớp với @media trong styles/stickyHead.module.css. */
export const STICKY_HEAD_OFF_QUERY = '(max-width:760px),(max-height:500px)';

/** Khóa trong localStorage. */
const HEAD_MIN_STORAGE_KEY = 'stickyHead.minimized';

/**
 * Đọc lựa chọn thu gọn đã lưu.
 * @returns  true nếu đã chọn thu gọn; không đọc được localStorage thì false
 */
function readHeadMin(): boolean {
  try {
    return localStorage.getItem(HEAD_MIN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Ghi chiều cao thật của đầu trang vào --sticky-head-h trên <html>, cập nhật mỗi khi đầu trang đổi cỡ hoặc đổi giữa dính / không dính; rời trang thì bỏ.
 * @param headRef  đầu trang
 */
export function useStickyHeadHeight(headRef: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const head = headRef.current;
    if (!head) return;
    const root = document.documentElement;
    const offQuery = window.matchMedia(STICKY_HEAD_OFF_QUERY);
    // Điện thoại: đầu trang không dính nên không chiếm chỗ ở trên
    const write = () => root.style.setProperty(STICKY_HEAD_HEIGHT_VAR, `${offQuery.matches ? 0 : head.offsetHeight}px`);
    write();
    const observer = new ResizeObserver(write);
    observer.observe(head);
    offQuery.addEventListener('change', write);
    return () => {
      observer.disconnect();
      offQuery.removeEventListener('change', write);
      root.style.removeProperty(STICKY_HEAD_HEIGHT_VAR);
    };
  }, [headRef]);
}

/**
 * Đầu trang dính: theo dõi cuộn trang (khi trang có đầu trang dính đang mở) và lựa chọn thu gọn.
 * @returns  minimized: đang chọn thu gọn · toggleMinimized: bấm nút thu gọn / mở rộng
 */
export function useStickyHead() {
  const [minimized, setMinimized] = useState(readHeadMin);

  // Lựa chọn thu gọn ghi lên <html>; rời trang thì bỏ
  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-headmin', minimized);
    return () => root.removeAttribute('data-headmin');
  }, [minimized]);

  // Cuộn trang: bật / tắt data-scrolled; rời trang thì bỏ
  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    const sync = () => {
      const scrolled = root.hasAttribute('data-scrolled') ? window.scrollY > 8 : window.scrollY > 120;
      root.toggleAttribute('data-scrolled', scrolled);
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
      root.removeAttribute('data-scrolled');
    };
  }, []);

  return {
    minimized,
    toggleMinimized: () => {
      const next = !minimized;
      setMinimized(next);
      try {
        localStorage.setItem(HEAD_MIN_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // trình duyệt chặn localStorage: vẫn thu gọn trong lần mở này
      }
    },
  };
}
