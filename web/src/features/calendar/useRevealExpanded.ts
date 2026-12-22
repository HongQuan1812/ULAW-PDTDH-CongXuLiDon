/* Lịch tuần: khối buổi học mở ra (di chuột, chọn bằng bàn phím, chạm trên điện thoại: lib/tapPeek) mà tràn qua mép phải khung trượt
   thì khung tự trượt sang vừa đủ để thấy hết khối, người dùng không phải tự kéo. */
import { useEffect, type RefObject } from 'react';

/** Khoảng chừa giữa khối vừa mở và mép phải khung trượt (px) */
const REVEAL_GAP_PX = 8;

/**
 * Tự trượt khung lịch tuần khi một khối mở ra bị mép phải che.
 * @param scrollRef  khung trượt ngang của lịch tuần
 * @param enabled    đang xem lịch tuần
 */
export function useRevealExpanded(scrollRef: RefObject<HTMLDivElement | null>, enabled: boolean) {
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll || !enabled) return;
    let frame = 0;

    /**
     * Khối dưới sự kiện mở ra thì trượt khung cho thấy hết khối.
     * @param event  di chuột vào, chọn bằng bàn phím, hoặc nhả tay sau khi chạm
     */
    const reveal = (event: Event) => {
      const block = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-peek]') : null;
      if (!block) return;
      cancelAnimationFrame(frame);
      // chờ khung hình sau: lúc đó khối đã mở ra (hover, focus, hoặc lớp isPeek do lib/tapPeek gắn khi nhả tay)
      frame = requestAnimationFrame(() => {
        if (!block.matches(':hover, :focus-within, .isPeek')) return;
        // mép khối, đo bằng bề rộng thật (offsetWidth), không theo hiệu ứng mở đang thu nhỏ khối (peekIn)
        const blockLeft = block.getBoundingClientRect().left;
        const blockRight = blockLeft + block.offsetWidth;

        // phần nhìn thấy của khung: từ sau cột giờ (đứng yên, rộng --axis) tới mép phải
        const scrollRect = scroll.getBoundingClientRect();
        const grid = scroll.firstElementChild;
        const axisPx = grid ? parseFloat(getComputedStyle(grid).getPropertyValue('--axis')) || 0 : 0;

        // trượt cho thấy mép phải khối; khối rộng hơn phần nhìn thấy thì dừng khi đầu khối vừa ra khỏi cột giờ.
        // Nhảy thẳng, không trượt mượt: Safari trên iPhone trượt mượt thì có lúc không báo lần cuộn cuối, hàng thứ ngày dừng lệch với lưới
        const shift = Math.min(blockRight + REVEAL_GAP_PX - scrollRect.right, blockLeft - (scrollRect.left + axisPx) - REVEAL_GAP_PX);
        if (shift > 0) scroll.scrollLeft += shift;
      });
    };

    // gắn / gỡ bộ nghe trên khung trượt
    const events = ['mouseover', 'focusin', 'touchend'] as const;
    events.forEach((name) => scroll.addEventListener(name, reveal));
    return () => {
      cancelAnimationFrame(frame);
      events.forEach((name) => scroll.removeEventListener(name, reveal));
    };
  }, [scrollRef, enabled]);
}
