/* Cuộn lồng nhau, một cơ chế cho mọi khung cuộn của app (docs/business-rules.md): khung con cuộn tới đáy / đỉnh thì cuộn tiếp ra ngoài.
   Trình duyệt giữ cả một lượt lăn chuột cho khung đang cuộn (scroll latching): khung chạm đáy mà chuột chưa nhích thì
   lăn tiếp vẫn không cuộn trang, phải rê chuột một chút mới được. Để trình duyệt cuộn khung rồi mới chặn lúc chạm đáy thì
   bị giật (khung đang trượt mượt, trang nhảy một đoạn). Ở đây tự chia nấc lăn ngay từ đầu, như Bảng phân công
   của app Done. Khung nổi (position: fixed: hộp thoại, Trình Preview, tấm dưới) là điểm dừng, không cuộn trang phía sau. */

/** Số điểm ảnh của một dòng khi chuột lăn theo dòng (deltaMode = 1). */
const LINE_HEIGHT_PX = 16;

/**
 * Phần tử có cuộn dọc được không (có thanh cuộn và nội dung dài hơn khung).
 * @param element  phần tử
 * @param style    style đã tính của phần tử
 * @returns        true nếu cuộn dọc được
 */
function isScrollable(element: Element, style: CSSStyleDeclaration): boolean {
  return (style.overflowY === 'auto' || style.overflowY === 'scroll') && element.scrollHeight > element.clientHeight;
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
 * Các phần sẽ cuộn khi lăn ở một chỗ, trong cùng → ngoài cùng: mọi khung cuộn được từ chỗ con trỏ ra ngoài,
 * dừng ở khung nổi đầu tiên; không gặp khung nổi thì thêm cả trang.
 * @param target  phần tử dưới con trỏ
 * @returns       các phần cuộn được
 */
function scrollChain(target: Element): Element[] {
  const scrollers: Element[] = [];
  for (let element: Element | null = target; element && element !== document.body && element !== document.documentElement; element = element.parentElement) {
    const style = getComputedStyle(element);
    if (isScrollable(element, style)) scrollers.push(element);
    if (style.position === 'fixed') return scrollers;
  }
  scrollers.push(document.scrollingElement ?? document.documentElement);
  return scrollers;
}

/**
 * Một nấc lăn chuột: phần trong cùng cuộn trước, phần dư chuyển ngay ra phần bên ngoài trong cùng nấc đó,
 * nên chạm đáy là cuộn tiếp liền mạch, không giật.
 * @param event  sự kiện lăn
 */
function onWheel(event: WheelEvent): void {
  // Chỗ khác đã xử lí (vd phóng to tệp), Ctrl + lăn, Shift + lăn, lăn ngang: để trình duyệt tự xử lí
  if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.shiftKey || event.deltaY === 0) return;
  if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || !(event.target instanceof Element)) return;
  const scrollers = scrollChain(event.target);

  // Không nằm trong khung cuộn nào (chỉ có trang): trình duyệt tự cuộn trang như thường
  if (scrollers.length < 2) return;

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
}

/** Bật cuộn lồng nhau cho cả app; gọi một lần lúc khởi động (main.tsx). */
export function installWheelPassThrough(): void {
  document.addEventListener('wheel', onWheel, { passive: false });
}
