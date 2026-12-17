/* Khóa phóng to cả trang trên điện thoại (docs 09, mục Điện thoại). Android theo thẻ viewport ở index.html;
   Safari trên iPhone bỏ qua thẻ đó khi chụm hai ngón nên chặn thêm ở đây. Trình xem tệp phóng to bằng cỡ xem riêng (usePreviewZoom). */

/**
 * Chặn cử chỉ chụm hai ngón của Safari trên máy cảm ứng. Gọi một lần khi mở app.
 * Safari trên Mac cũng có cử chỉ này (bàn di chuột) nhưng không phải máy cảm ứng: để nguyên.
 */
export function lockPageZoom(): void {
  if (navigator.maxTouchPoints === 0) return;
  document.addEventListener('gesturestart', (event) => event.preventDefault(), { passive: false });
}
