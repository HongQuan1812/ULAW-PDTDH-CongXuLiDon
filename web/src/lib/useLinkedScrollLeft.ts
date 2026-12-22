/* Hai khung trượt ngang đi cùng nhau (chép từ app Quản lý công việc): khung này trượt thì khung kia trượt theo (vd hàng thứ ngày dính trên cùng và lưới lịch tuần bên dưới). */
import { useEffect, type RefObject } from 'react';

/**
 * Nối vị trí trượt ngang của hai khung: trượt khung nào (tay, chuột, code đặt scrollLeft) thì khung kia về cùng vị trí.
 * Khung bị kéo theo cũng báo cuộn, và báo trễ: lúc đó khung đang trượt có đà (vuốt trên điện thoại) đã đi xa hơn. Báo cuộn mà khung
 * vẫn ở đúng chỗ vừa bị kéo tới thì là do mình đặt, bỏ qua; ghi ngược lại sẽ cắt đà, kéo lùi khung đang trượt (vuốt ngang nặng, phải vuốt từ từ).
 * @param firstRef   khung thứ nhất
 * @param secondRef  khung thứ hai
 * @param enabled    hai khung đang hiện
 */
export function useLinkedScrollLeft(firstRef: RefObject<HTMLElement | null>, secondRef: RefObject<HTMLElement | null>, enabled: boolean): void {
  useEffect(() => {
    const first = firstRef.current;
    const second = secondRef.current;
    if (!enabled || !first || !second) return;

    // vị trí mình vừa kéo mỗi khung tới
    const pulledTo = new Map<HTMLElement, number>();

    // mỗi khung một điểm mốc vô hình 1px, nằm ngoài bố cục (absolute): đặt ở cuối thì kéo dài tầm trượt mà không làm co, giãn nội dung
    const tails = [first, second].map((frame) => {
      const tail = document.createElement('span');
      tail.setAttribute('aria-hidden', 'true');
      tail.style.cssText = 'position:absolute;top:0;width:1px;height:1px;pointer-events:none;visibility:hidden;display:none';
      if (getComputedStyle(frame).position === 'static') frame.style.position = 'relative';
      frame.appendChild(tail);
      return tail;
    });

    // hai khung cùng tầm trượt: khung ngắn hơn (vd hàng thứ ngày, khi khối lịch mở ra thò quá mép lưới) đặt điểm mốc ở cuối,
    // để khung kia trượt tới đâu thì nó theo tới đó, không kẹt lại gây lệch; tính lại mỗi lần trượt, hết thò thì cất điểm mốc
    const equalizeRanges = () => {
      tails.forEach((tail) => (tail.style.display = 'none'));
      const naturalWidths = [first, second].map((frame) => frame.scrollWidth);
      const widest = Math.max(...naturalWidths);
      tails.forEach((tail, index) => {
        if (widest - naturalWidths[index]! < 1) return;
        tail.style.left = `${widest - 1}px`;
        tail.style.display = '';
      });
    };

    // khung vừa trượt kéo khung kia theo; lệch dưới 1px (làm tròn) coi như cùng chỗ
    const follow = (from: HTMLElement, to: HTMLElement) => () => {
      const pulled = pulledTo.get(from);
      if (pulled !== undefined && Math.abs(from.scrollLeft - pulled) < 1) return;
      pulledTo.delete(from);
      equalizeRanges();
      if (Math.abs(to.scrollLeft - from.scrollLeft) < 1) return;
      to.scrollLeft = from.scrollLeft;
      pulledTo.set(to, to.scrollLeft);
    };
    const firstMoved = follow(first, second);
    const secondMoved = follow(second, first);
    first.addEventListener('scroll', firstMoved, { passive: true });
    second.addEventListener('scroll', secondMoved, { passive: true });
    secondMoved();
    return () => {
      first.removeEventListener('scroll', firstMoved);
      second.removeEventListener('scroll', secondMoved);
      tails.forEach((tail) => tail.remove());
    };
  }, [firstRef, secondRef, enabled]);
}
