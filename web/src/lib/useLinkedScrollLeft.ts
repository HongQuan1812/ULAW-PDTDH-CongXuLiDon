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

    // khung vừa trượt kéo khung kia theo; lệch dưới 1px (làm tròn) coi như cùng chỗ
    const follow = (from: HTMLElement, to: HTMLElement) => () => {
      const pulled = pulledTo.get(from);
      if (pulled !== undefined && Math.abs(from.scrollLeft - pulled) < 1) return;
      pulledTo.delete(from);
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
    };
  }, [firstRef, secondRef, enabled]);
}
