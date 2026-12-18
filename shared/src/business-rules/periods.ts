/* Kì đang xem Năm / Tháng / Tuần (chép từ app Quản lý công việc): khoảng ngày, lùi / tiến một kì, chữ của kì.
   Dùng ở Lịch học. Ngày tính theo lịch 'YYYY-MM-DD', không theo múi giờ (Date UTC để cộng ngày). */

/** Kiểu xem: Năm · Tháng · Tuần. */
export const PERIOD_VIEWS = ['year', 'month', 'week'] as const;
export type PeriodView = (typeof PERIOD_VIEWS)[number];

/** Chữ trên nút kiểu xem. */
export const PERIOD_VIEW_LABEL: Record<PeriodView, string> = { year: 'Năm', month: 'Tháng', week: 'Tuần' };

/** Một ngày tính bằng mili giây. */
const DAY_MS = 86_400_000;

/**
 * Ngày lịch sang Date UTC 00:00.
 * @param day  'YYYY-MM-DD…'
 * @returns    Date
 */
const toDate = (day: string) => new Date(`${day.slice(0, 10)}T00:00:00Z`);

/**
 * Date UTC sang ngày lịch.
 * @param date  Date
 * @returns     'YYYY-MM-DD'
 */
const toDay = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Cộng ngày.
 * @param day    'YYYY-MM-DD'
 * @param count  số ngày (âm: lùi)
 * @returns      'YYYY-MM-DD'
 */
export function addDays(day: string, count: number): string {
  return toDay(new Date(toDate(day).getTime() + count * DAY_MS));
}

/**
 * Ngày đầu tháng, cộng thêm vài tháng.
 * @param day    'YYYY-MM-DD…'
 * @param count  số tháng (âm: lùi)
 * @returns      'YYYY-MM-01'
 */
export function monthStart(day: string, count = 0): string {
  const date = toDate(day);
  return toDay(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1)));
}

/**
 * Thứ Hai của tuần chứa ngày.
 * @param day  'YYYY-MM-DD'
 * @returns    'YYYY-MM-DD'
 */
export function weekStart(day: string): string {
  return addDays(day, -((toDate(day).getUTCDay() + 6) % 7));
}

/**
 * Ngày tháng ngắn, vd '07/12'.
 * @param day  'YYYY-MM-DD'
 * @returns    'DD/MM'
 */
export const dayMonth = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/**
 * Khoảng ngày của kì chứa một ngày.
 * @param view  kiểu xem
 * @param day   ngày mốc 'YYYY-MM-DD'
 * @returns     from (gồm), to (không gồm)
 */
export function periodRange(view: PeriodView, day: string): { from: string; to: string } {
  if (view === 'week') {
    const from = weekStart(day);
    return { from, to: addDays(from, 7) };
  }
  if (view === 'month') return { from: monthStart(day), to: monthStart(day, 1) };
  const year = day.slice(0, 4);
  return { from: `${year}-01-01`, to: `${Number(year) + 1}-01-01` };
}

/**
 * Lùi / tiến một kì.
 * @param view   kiểu xem
 * @param day    ngày mốc 'YYYY-MM-DD'
 * @param count  số kì (âm: lùi)
 * @returns      ngày mốc mới
 */
export function stepPeriod(view: PeriodView, day: string, count: number): string {
  if (view === 'week') return addDays(day, 7 * count);
  if (view === 'month') return monthStart(day, count);
  return `${Number(day.slice(0, 4)) + count}-01-01`;
}

/**
 * Chữ của kì: 'Năm 2026' · 'Tháng 12/2026' · '07/12 – 13/12/2026'.
 * @param view  kiểu xem
 * @param day   ngày mốc 'YYYY-MM-DD'
 * @returns     chữ
 */
export function periodLabel(view: PeriodView, day: string): string {
  const { from, to } = periodRange(view, day);
  if (view === 'year') return `Năm ${from.slice(0, 4)}`;
  if (view === 'month') return `Tháng ${Number(from.slice(5, 7))}/${from.slice(0, 4)}`;
  const last = addDays(to, -1);
  return `${dayMonth(from)} – ${dayMonth(last)}/${last.slice(0, 4)}`;
}

/**
 * Kì có chứa một ngày không (nút Hôm nay khóa khi đang xem kì có hôm nay).
 * @param view   kiểu xem
 * @param day    ngày mốc của kì
 * @param probe  ngày xét
 * @returns      true nếu chứa
 */
export function periodHas(view: PeriodView, day: string, probe: string): boolean {
  const { from, to } = periodRange(view, day);
  return probe >= from && probe < to;
}

