/* Vuốt ngang trên tệp để chuyển sang tệp trước / sau ở trình xem nhiều tệp (điện thoại).
   Chỉ tính vuốt một ngón, đủ dài, ngang hẳn (không lẫn với cuộn dọc). Không chuyển khi: đang phóng to trang, đang bôi đen chữ,
   hoặc chỗ vuốt còn cuộn ngang được theo chiều đó lúc bắt đầu vuốt (vd bảng Excel rộng: cuộn hết rồi vuốt lần nữa mới chuyển). */
import { useRef, type TouchEvent } from 'react';

/** Quãng vuốt ngang ngắn nhất để chuyển tệp (px). */
const SWIPE_MIN_PX = 60;

/** Bước chuyển tệp: -1 tệp trước, 1 tệp sau. */
export type FileStep = -1 | 1;

/**
 * Từ chỗ chạm lên tới khung tệp, có phần tử nào còn cuộn ngang được theo một chiều không.
 * @param target    phần tử chạm vào
 * @param boundary  khung tệp (xét cả khung này)
 * @param step      1: còn cuộn sang phải được · -1: còn cuộn sang trái được
 * @returns         true khi còn cuộn được
 */
function canScrollToward(target: EventTarget, boundary: Element, step: FileStep): boolean {
  for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
    const overflowX = getComputedStyle(element).overflowX;
    if ((overflowX === 'auto' || overflowX === 'scroll') && element.scrollWidth > element.clientWidth + 1) {
      if (step === 1 ? element.scrollLeft + element.clientWidth < element.scrollWidth - 1 : element.scrollLeft > 1) return true;
    }
    if (element === boundary) break;
  }
  return false;
}

/**
 * Nhận vuốt ngang trên khung tệp.
 * @param onStep   chuyển tệp: vuốt sang trái là tệp sau, sang phải là tệp trước
 * @param enabled  có nhận vuốt không (một tệp: không)
 * @returns        các hàm gắn vào khung tệp: onTouchStart, onTouchMove, onTouchEnd
 */
export function useSwipeFiles(onStep: (step: FileStep) => void, enabled: boolean) {
  // Lúc bắt đầu vuốt: chỗ chạm, chỗ chạm còn cuộn ngang được theo chiều nào
  const start = useRef<{ x: number; y: number; scrollsLeft: boolean; scrollsRight: boolean } | null>(null);

  return {
    onTouchStart: (event: TouchEvent<HTMLElement>) => {
      const touch = event.touches[0];
      if (!enabled || event.touches.length !== 1 || !touch) {
        start.current = null;
        return;
      }
      start.current = {
        x: touch.clientX,
        y: touch.clientY,
        scrollsLeft: canScrollToward(event.target, event.currentTarget, -1),
        scrollsRight: canScrollToward(event.target, event.currentTarget, 1),
      };
    },
    onTouchMove: (event: TouchEvent<HTMLElement>) => {
      if (event.touches.length > 1) start.current = null;
    },
    onTouchEnd: (event: TouchEvent<HTMLElement>) => {
      const from = start.current;
      const touch = event.changedTouches[0];
      start.current = null;
      if (!from || !touch) return;

      // Vuốt ngang đủ dài; đang phóng to, đang bôi đen chữ thì bỏ qua
      const dx = touch.clientX - from.x;
      const dy = touch.clientY - from.y;
      if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < 2 * Math.abs(dy)) return;
      if ((window.visualViewport?.scale ?? 1) > 1.01 || window.getSelection()?.toString()) return;

      // Vuốt sang trái (nội dung kéo về trái) là tệp sau; chỗ vuốt còn cuộn được theo chiều đó thì để nó cuộn
      const step: FileStep = dx < 0 ? 1 : -1;
      if (step === 1 ? from.scrollsRight : from.scrollsLeft) return;
      onStep(step);
    },
  };
}
