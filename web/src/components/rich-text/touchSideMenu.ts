/* Nút ＋ ⋮⋮ của trình soạn BlockNote trên điện thoại, máy tính bảng: chạm vào khối (cả lề trái chừa cho nút) thì chỉ hiện nút của khối đó,
   chạm chỗ khác thì ẩn; nút đang hiện rồi thì chạm vào mới là bấm nút.
   - BlockNote chỉ hiện nút theo di chuột (mousemove); chạm thì trình duyệt không chắc giả ra mousemove (iPhone thường không),
     nên mỗi lần chạm báo cho BlockNote một lần "di chuột" tới đúng chỗ chạm: hiện / ẩn đi theo đúng cách của máy tính.
   - Nút hiện ngay lúc ngón tay chạm xuống, nên khi nhấc tay lên trình duyệt tính là bấm vào nút vừa hiện dưới ngón tay (chạm lề trái thành bấm ＋):
     lần chạm làm hiện nút thì bỏ cú bấm đó.
   Nghe một lần cho cả trang khi tệp được nạp (RichTextEditor nhập tệp này). */

const SIDE_MENU_SELECTOR = '.bn-side-menu';

/** true = lần chạm đang diễn ra bắt đầu ngoài thanh nút ＋ ⋮⋮ (chỉ để hiện nút), không được thành bấm nút */
let touchStartedOutsideSideMenu = false;

/**
 * Chạm (ngón tay, bút) thì phát mousemove tại chỗ chạm, ngay phần tử dưới ngón tay; nhớ lần chạm có bắt đầu trên thanh nút không.
 * @param event  sự kiện chạm
 */
function announceTouchAsMouseMove(event: PointerEvent): void {
  if (event.pointerType === 'mouse' || !(event.target instanceof Element)) return;
  touchStartedOutsideSideMenu = !event.target.closest(SIDE_MENU_SELECTOR);
  event.target.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY, buttons: 0 }));
}

/**
 * Bỏ cú bấm (và mousedown, mouseup giả từ lần chạm) rơi vào nút ＋ ⋮⋮ khi lần chạm bắt đầu ngoài thanh nút, tức là lần chạm chỉ để hiện nút.
 * @param event  sự kiện chuột giả từ lần chạm, hoặc cú bấm
 */
function swallowRevealTap(event: Event): void {
  if (!touchStartedOutsideSideMenu || !(event.target instanceof Element) || !event.target.closest(SIDE_MENU_SELECTOR)) return;
  event.preventDefault();
  event.stopPropagation();
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', announceTouchAsMouseMove, true);
  for (const type of ['mousedown', 'mouseup', 'click']) document.addEventListener(type, swallowRevealTap, true);
  // Dùng chuột thì không chặn gì (lần chạm trước đã xong)
  document.addEventListener('pointerdown', (event) => { if (event.pointerType === 'mouse') touchStartedOutsideSideMenu = false; }, true);
}
