/* Luật vẽ lịch Năm / Tháng / Tuần (chép từ lịch của app Quản lý công việc, bỏ phần riêng của việc: cả ngày, qua nhiều ngày, hạn chót):
   khoảng ngày cần đọc, xếp làn ô trùng giờ, xếp thanh của lịch tháng. Giờ là giờ Việt Nam 'YYYY-MM-DDTHH:mm'. */
import { addDays, monthStart, periodRange, weekStart, type PeriodView } from './periods';

/** Nấc cỡ lịch tuần: một màn hình thấy ngần này tiếng; nấc đầu là cả ngày, mặc định. Trục giờ luôn 00:00–24:00. */
export const CALENDAR_ZOOM_HOURS = [24, 16, 10, 6] as const;

/** Lịch tháng: mỗi tuần tối đa ngần này làn, thừa thì "+N". */
export const CALENDAR_MONTH_LANES = 3;

/** Một ô trên lịch: diễn ra trong một ngày, có giờ bắt đầu và kết thúc. */
export interface CalendarSlotTime {
  /** 'YYYY-MM-DDTHH:mm' */
  start: string;
  /** 'YYYY-MM-DDTHH:mm', cùng ngày với start */
  end: string;
}

/**
 * Khoảng ngày lịch cần đọc của kì đang xem: lịch tháng đọc đủ các tuần của lưới (kể cả ngày của tháng trước / sau).
 * @param view  kiểu xem
 * @param date  ngày mốc 'YYYY-MM-DD'
 * @returns     from (gồm), to (không gồm)
 */
export function calendarRange(view: PeriodView, date: string): { from: string; to: string } {
  if (view !== 'month') return periodRange(view, date);
  return { from: weekStart(monthStart(date)), to: addDays(weekStart(addDays(monthStart(date, 1), -1)), 7) };
}

/**
 * Các tháng có ngày nằm trong khoảng [from, to), để đọc dữ liệu theo tháng (vd lịch tháng chạm cả tháng trước, tháng sau).
 * @param from  ngày đầu 'YYYY-MM-DD'
 * @param to    ngày sau ngày cuối 'YYYY-MM-DD'
 * @returns     các tháng 'YYYY-MM', sớm trước; khoảng rỗng thì []
 */
export function calendarMonths(from: string, to: string): string[] {
  const months: string[] = [];
  if (from >= to) return months;
  for (let month = monthStart(from); month < to; month = monthStart(month, 1)) months.push(month.slice(0, 7));
  return months;
}

/**
 * Các ô diễn ra trong khoảng ngày [from, to), sớm trước.
 * @param items  các ô
 * @param from   ngày đầu 'YYYY-MM-DD'
 * @param to     ngày sau ngày cuối
 * @returns      các ô trong khoảng
 */
export function calendarItemsIn<Item extends CalendarSlotTime>(items: readonly Item[], from: string, to: string): Item[] {
  return items.filter((item) => item.start.slice(0, 10) >= from && item.start.slice(0, 10) < to).sort((first, second) => first.start.localeCompare(second.start));
}

/**
 * Giờ của ô bằng chữ.
 * @param item  ô
 * @returns     'HH:mm–HH:mm'
 */
export const calendarTimeText = (item: CalendarSlotTime) => `${item.start.slice(11)}–${item.end.slice(11)}`;

/**
 * Phút trong ngày của một thời điểm.
 * @param moment  'YYYY-MM-DDTHH:mm'
 * @returns       0–1439
 */
export const minutesOfDay = (moment: string) => Number(moment.slice(11, 13)) * 60 + Number(moment.slice(14, 16));

/** Một ô trong một ngày của lịch tuần, kèm làn: ô trùng giờ đứng cạnh nhau. */
export interface CalendarDaySlot<Item> {
  item: Item;
  /** làn của ô (0 trước) */
  lane: number;
  /** số làn của cụm ô chồng nhau chứa ô này */
  lanes: number;
}

/**
 * Xếp các ô trùng giờ trong một ngày thành làn đứng cạnh nhau.
 * @param items  ô của ngày, sắp theo giờ bắt đầu
 * @returns      ô kèm làn
 */
export function calendarDayLanes<Item extends CalendarSlotTime>(items: readonly Item[]): CalendarDaySlot<Item>[] {
  const slots: CalendarDaySlot<Item>[] = [];
  let cluster: CalendarDaySlot<Item>[] = [];
  let clusterEnd = '';
  let laneEnds: string[] = [];
  const closeCluster = () => {
    cluster.forEach((slot) => (slot.lanes = laneEnds.length));
    cluster = [];
    clusterEnd = '';
    laneEnds = [];
  };
  items.forEach((item) => {
    // không chạm cụm đang xét thì khép cụm đó lại
    if (cluster.length && item.start >= clusterEnd) closeCluster();

    // vào làn trống sớm nhất
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= item.start);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = item.end;
    const slot = { item, lane, lanes: 1 };
    cluster.push(slot);
    slots.push(slot);
    if (item.end > clusterEnd) clusterEnd = item.end;
  });
  closeCluster();
  return slots;
}

/** Một ô trong một tuần của lịch tháng, kèm làn. */
export interface CalendarWeekBar<Item> {
  item: Item;
  /** cột của ô trong tuần (0 = Thứ Hai) */
  column: number;
  /** làn (0 trên cùng) */
  lane: number;
}

/**
 * Các ô của một tuần trong lịch tháng: mỗi ngày xếp ô theo giờ, ô đầu ở làn 0.
 * @param items   các ô, sắp theo giờ bắt đầu
 * @param monday  ngày Thứ Hai 'YYYY-MM-DD'
 * @returns       các ô kèm cột, làn (cả ô ở làn bị ẩn)
 */
export function calendarWeekBars<Item extends CalendarSlotTime>(items: readonly Item[], monday: string): CalendarWeekBar<Item>[] {
  return Array.from({ length: 7 }, (_unused, column) => {
    const day = addDays(monday, column);
    return items.filter((item) => item.start.slice(0, 10) === day).map((item, lane) => ({ item, column, lane }));
  }).flat();
}
