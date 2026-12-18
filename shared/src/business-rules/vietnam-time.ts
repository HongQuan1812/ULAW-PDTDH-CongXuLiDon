/* Giờ Việt Nam (UTC+7) dạng 'YYYY-MM-DDTHH:mm' (chép từ app Quản lý công việc): Lịch học lấy ngày, giờ hiện tại theo giờ Việt Nam. */

const VIETNAM_OFFSET_MS = 7 * 3_600_000;

/**
 * Đổi một thời điểm sang giờ Việt Nam (UTC+7).
 * @param moment  thời điểm lấy từ database
 * @returns       chuỗi 'YYYY-MM-DDTHH:mm', vd 2026-10-30T00:00Z → '2026-10-30T07:00'
 */
export function toVietnamTime(moment: Date): string {
  return toVietnamSeconds(moment).slice(0, 16);
}

/**
 * Đổi một thời điểm sang giờ Việt Nam, tới giây.
 * @param moment  thời điểm
 * @returns       chuỗi 'YYYY-MM-DDTHH:mm:ss'
 */
export function toVietnamSeconds(moment: Date): string {
  return new Date(moment.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 19);
}

/**
 * Đổi giờ Việt Nam dạng chữ về thời điểm.
 * @param vietnamTime  'YYYY-MM-DDTHH:mm' (có thể kèm giây)
 * @returns            thời điểm (UTC)
 */
export function fromVietnamTime(vietnamTime: string): Date {
  return new Date(Date.parse(`${vietnamTime.length === 16 ? `${vietnamTime}:00` : vietnamTime}Z`) - VIETNAM_OFFSET_MS);
}

/**
 * Giờ Việt Nam hiện tại.
 * @returns  'YYYY-MM-DDTHH:mm'
 */
export function vietnamNow(): string {
  return toVietnamTime(new Date());
}
