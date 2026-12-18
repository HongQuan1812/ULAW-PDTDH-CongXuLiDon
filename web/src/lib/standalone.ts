/* Nhận biết app đang mở từ màn hình chính (PWA, không có khung trình duyệt). */

/** @returns true = đang mở app từ màn hình chính */
export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
