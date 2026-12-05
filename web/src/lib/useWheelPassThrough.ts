/* Cuộn tiếp ra trang khi khung con đã cuộn tới đáy / đỉnh.
   Trình duyệt giữ cả một lượt lăn chuột cho khung đang cuộn (scroll latching): khung chạm đáy mà chuột chưa nhích thì
   lăn tiếp vẫn không cuộn trang, phải rê chuột một chút mới được. Để trình duyệt cuộn khung rồi mới chặn lúc chạm đáy thì
   bị giật (khung đang trượt mượt, trang nhảy một đoạn). Hook này tự chia mọi nấc lăn ngay từ đầu, như Bảng phân công
   của app Quản lí công việc. */
import { useEffect, type RefObject } from 'react';

/** Số điểm ảnh của một dòng khi chuột lăn theo dòng (deltaMode = 1). */
const LINE_HEIGHT_PX = 16;

/**
 * Phần tử có cuộn dọc được không (có thanh cuộn và nội dung dài hơn khung).
 * @param element  phần tử
 * @returns        true nếu cuộn dọc được
 */
function isScrollable(element: Element): boolean {
  const { overflowY } = getComputedStyle(element);
  return (overflowY === 'auto' || overflowY === 'scroll') && element.scrollHeight > element.clientHeight;
}

/**
 * Số điểm ảnh phần tử còn cuộn được theo hướng lăn.
 * @param element  phần tử cuộn được
 * @param deltaY   hướng lăn: dương là xuống
 * @returns        khoảng còn tới đáy (lăn xuống) / tới đỉnh (lăn lên), không âm
 */
function remainingScroll(element: Element, deltaY: number): number {
  if (deltaY > 0) return Math.max(0, element.scrollHeight - element.clientHeight - element.scrollTop);
  return Math.max(0, element.scrollTop);
}

/**
 * Phần cuộn bên ngoài khung: phần tử cuộn được gần nhất phía trên, không có thì cả trang.
 * @param container  khung
 * @returns          phần tử để cuộn tiếp
 */
function outerScroller(container: Element): Element {
  for (let element = container.parentElement; element; element = element.parentElement) {
    if (isScrollable(element)) return element;
  }
  return document.scrollingElement ?? document.documentElement;
}

/**
 * Tự chia từng nấc lăn chuột trong khung: các phần cuộn bên trong (từ chỗ con trỏ ra tới khung) cuộn trước,
 * phần dư chuyển ngay sang phần bên ngoài trong cùng nấc đó, nên chạm đáy là trang cuộn tiếp liền mạch, không giật.
 * @param containerRef  khung (vd thẻ "Thông tin đơn" bên phải)
 * @param enabled       false: không làm gì (vd khung đang ẩn)
 */
export function useWheelPassThrough(containerRef: RefObject<HTMLElement | null>, enabled = true): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!enabled || !container) return;

    /** Một nấc lăn chuột trong khung. */
    const onWheel = (event: WheelEvent) => {
      // Phóng to (Ctrl + lăn), Shift + lăn, lăn ngang: để trình duyệt tự xử lí
      if (event.ctrlKey || event.shiftKey || event.deltaY === 0 || Math.abs(event.deltaX) > Math.abs(event.deltaY) || !event.cancelable) return;

      // Các phần sẽ cuộn, theo thứ tự: trong cùng → khung → bên ngoài khung
      const scrollers: Element[] = [];
      for (let element = event.target instanceof Element ? event.target : null; element && container.contains(element); element = element.parentElement) {
        if (isScrollable(element)) scrollers.push(element);
      }
      scrollers.push(outerScroller(container));

      // Chia lượng lăn: phần trong lấy tới hết chỗ, phần dư đưa ra ngoài
      let restPx = event.deltaMode === 1 ? event.deltaY * LINE_HEIGHT_PX : event.deltaMode === 2 ? event.deltaY * window.innerHeight : event.deltaY;
      const scrollAmounts = scrollers.map((scroller) => {
        const amountPx = Math.sign(restPx) * Math.min(Math.abs(restPx), remainingScroll(scroller, restPx));
        restPx -= amountPx;
        return amountPx;
      });

      // Không phần nào cuộn được: để trình duyệt tự xử lí
      if (scrollAmounts.every((amountPx) => amountPx === 0)) return;

      // Cuộn ngay, không trượt mượt, để nấc sau tính đúng vị trí
      event.preventDefault();
      scrollers.forEach((scroller, i) => {
        if (scrollAmounts[i]) scroller.scrollTop += scrollAmounts[i];
      });
    };

    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, [containerRef, enabled]);
}
