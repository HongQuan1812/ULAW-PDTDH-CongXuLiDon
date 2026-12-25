/* Trình xem tệp lúc xem đơn: cuộn tới chỗ tô của đoạn trích đang chọn. Trang PDF, Word, ảnh dựng dần nên phải đợi chỗ tô hiện ra. */
import { useEffect, type RefObject } from 'react';

/**
 * Cuộn khung xem cho chỗ tô của đoạn trích vào giữa, một lần mỗi khi chọn.
 * @param bodyRef    khung cuộn chứa tệp
 * @param checkId    thông tin đang chọn; không cuộn: null
 * @param chooseTurn lần chọn thứ mấy (bấm lại cùng thông tin thì cuộn lại)
 */
export function useScrollToCite(bodyRef: RefObject<HTMLElement | null>, checkId: string | null, chooseTurn: number): void {
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !checkId) return;
    const findMark = () => body.querySelector(`[data-cite-id="${CSS.escape(checkId)}"]`);
    let frame = 0;

    // Chỗ tô vừa hiện: đợi 2 khung hình cho trang co về đúng cỡ rồi mới cuộn
    const scrollSoon = () => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => findMark()?.scrollIntoView({ block: 'center', inline: 'center' }));
      });
    };

    // Đã có thì cuộn luôn; chưa có thì đợi trang chứa nó dựng xong
    const observer = new MutationObserver(() => {
      if (!findMark()) return;
      observer.disconnect();
      scrollSoon();
    });
    if (findMark()) scrollSoon();
    else observer.observe(body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [bodyRef, checkId, chooseTurn]);
}
