/* Tab Đơn từ của trang Thống kê: tính từ đơn của cổng, không theo Bậc, Hình thức. Chỉ có hàm thuần; máy chủ đọc đơn rồi gọi.
   - Đơn thuộc năm học theo ngày nộp (năm học từ 01/8 tới 31/7 năm sau).
   - Năm học trước năm có đơn đầu tiên của cổng: không có số ("Cổng chưa chạy năm này").
   - Thời gian xử lí: từ lúc nộp tới lần Duyệt / Từ chối cuối, tính ngày làm việc như hạn xử lí (cả lúc chờ bổ sung).
   - Trễ hạn: Xong trễ hạn hoặc Quá hạn, trên số đơn có hạn xử lí (tình trạng hạn như Quản lí đơn). */
import type { DeadlineState } from '../aux-schema/forms--deadlines';
import {
  STATS_HISTORY_YEARS,
  previousSchoolYear,
  schoolYearOf,
  type StatBlock,
  type StatCard,
  type StatCardDefinition,
  type StatDonutItem,
  type StatsTabResponse,
} from '../api-contract/stats';
import { WORKING_DAY_MINUTES, countDeadlineStates, formDeadline, workingMinutesBetween, type DeadlineEvent, type HolidayDates } from './forms--deadlines';

/** Số loại đơn nhiều nhất có màu riêng ở vành khuyên Theo loại đơn (như trang Quản lí đơn). */
export const STATS_FORM_TYPE_COLORS = 5;

/** Câu thay số khi năm học đang chọn cổng chưa chạy. */
export const PORTAL_NOT_RUNNING_TEXT = 'Cổng chưa chạy năm này';

/** Một lá đơn, đủ để thống kê. */
export interface StatsForm {
  /** lúc nộp, giờ Việt Nam 'YYYY-MM-DDTHH:mm' */
  submittedAt: string;
  formTypeId: string;
  /** thời gian xử lí tối đa lúc nộp (bản chụp loại đơn), ngày làm việc; null = không giới hạn */
  maxDays: number | null;
  /** lịch sử đơn, cũ nhất trước */
  history: readonly DeadlineEvent[];
}

/** Số của các thẻ trong một năm học; null = năm đó không tính được (không có đơn nào để chia). */
interface FormsYearFigures {
  total: number;
  avgDays: number | null;
  lateRate: number | null;
  supplementRate: number | null;
}

/**
 * Làm tròn 1 chữ số thập phân.
 * @param value  số
 * @returns      vd 4.26 → 4.3
 */
function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Lúc Duyệt / Từ chối cuối của đơn đã xong.
 * @param history  lịch sử đơn, cũ nhất trước
 * @returns        'YYYY-MM-DDTHH:mm'; đơn chưa Duyệt / Từ chối (trạng thái hiện tại khác duyet, tc) thì null
 */
function decidedAtOf(history: readonly DeadlineEvent[]): string | null {
  const lastStatus = history.at(-1)?.status;
  if (lastStatus !== 'duyet' && lastStatus !== 'tc') return null;
  return [...history].reverse().find((event) => event.action === 'approve' || event.action === 'reject')?.at ?? null;
}

/**
 * Số của các thẻ trong một năm học.
 * @param forms         đơn nộp trong năm đó
 * @param deadlineStates tình trạng hạn của từng đơn, cùng thứ tự với forms
 * @param holidays      các ngày nghỉ
 * @returns             tổng số đơn, thời gian xử lí trung bình (ngày làm việc), tỉ lệ trễ hạn, tỉ lệ phải bổ sung (%)
 */
function yearFigures(forms: readonly StatsForm[], deadlineStates: readonly DeadlineState[], holidays: HolidayDates): FormsYearFigures {
  // Thời gian xử lí: chỉ đơn đã Duyệt / Từ chối
  const processingMinutes = forms.flatMap((form) => {
    const decidedAt = decidedAtOf(form.history);
    return decidedAt === null ? [] : [workingMinutesBetween(form.submittedAt, decidedAt, holidays)];
  });
  const avgDays = processingMinutes.length === 0 ? null : roundOneDecimal(processingMinutes.reduce((sum, minutes) => sum + minutes, 0) / processingMinutes.length / WORKING_DAY_MINUTES);

  // Trễ hạn: trên đơn có hạn xử lí
  const withDeadline = deadlineStates.filter((state) => state !== 'none');
  const late = withDeadline.filter((state) => state === 'doneLate' || state === 'overdue').length;
  const lateRate = withDeadline.length === 0 ? null : roundOneDecimal((late / withDeadline.length) * 100);

  // Phải bổ sung: đơn từng có Yêu cầu bổ sung
  const supplemented = forms.filter((form) => form.history.some((event) => event.action === 'requestSupplement')).length;
  const supplementRate = forms.length === 0 ? null : roundOneDecimal((supplemented / forms.length) * 100);

  return { total: forms.length, avgDays, lateRate, supplementRate };
}

/**
 * Các phần của vành khuyên Theo loại đơn.
 * @param forms          đơn nộp trong năm học đang chọn
 * @param formTypeNames  tên loại đơn (phiên bản đang mở, không có thì mới nhất) theo mã loại đơn
 * @returns              mỗi loại đơn có đơn một phần, nhiều trước, bằng nhau thì theo tên
 */
function formTypeItems(forms: readonly StatsForm[], formTypeNames: ReadonlyMap<string, string>): StatDonutItem[] {
  const countByType = new Map<string, number>();
  for (const form of forms) countByType.set(form.formTypeId, (countByType.get(form.formTypeId) ?? 0) + 1);
  return [...countByType]
    .map(([formTypeId, count]) => ({ key: formTypeId, name: formTypeNames.get(formTypeId) ?? formTypeId, count }))
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name, 'vi'));
}

/**
 * Số liệu tab Đơn từ.
 * @param forms          mọi đơn của cổng
 * @param formTypeNames  tên loại đơn (phiên bản đang mở, không có thì mới nhất) theo mã loại đơn
 * @param year           năm học đang chọn, vd '2025-2026'
 * @param now            bây giờ, giờ Việt Nam 'YYYY-MM-DDTHH:mm', để tính tình trạng hạn đơn chưa xong
 * @param holidays       các ngày nghỉ
 * @returns              bốn thẻ (năm đang chọn và các năm liền trước, tối đa STATS_HISTORY_YEARS năm; năm trước khi cổng chạy là null),
 *                       vành khuyên Theo loại đơn, thanh Theo tình trạng hạn của năm đang chọn
 */
export function formsStatsTab(
  forms: readonly StatsForm[],
  formTypeNames: ReadonlyMap<string, string>,
  year: string,
  now: string,
  holidays: HolidayDates,
): StatsTabResponse {
  // Năm học cổng chạy đầu tiên: năm của đơn nộp sớm nhất; chưa có đơn nào thì cổng chưa chạy năm nào
  const firstSubmittedAt = forms.reduce<string | null>((earliest, form) => (earliest === null || form.submittedAt < earliest ? form.submittedAt : earliest), null);
  const firstYear = firstSubmittedAt === null ? null : schoolYearOf(firstSubmittedAt);
  const isPortalYear = (schoolYear: string) => firstYear !== null && schoolYear >= firstYear;

  // Các năm của thẻ, cũ trước; năm cổng chạy thì tính số
  const years: string[] = [];
  for (let current = year; years.length < STATS_HISTORY_YEARS; current = previousSchoolYear(current)) years.unshift(current);
  const formsOfYear = (schoolYear: string) => forms.filter((form) => schoolYearOf(form.submittedAt) === schoolYear);
  const deadlineStatesOf = (yearForms: readonly StatsForm[]) => yearForms.map((form) => formDeadline(form.maxDays, form.history, now, holidays).state);
  const figuresByYear = new Map(
    years.filter(isPortalYear).map((schoolYear) => {
      const yearForms = formsOfYear(schoolYear);
      return [schoolYear, yearFigures(yearForms, deadlineStatesOf(yearForms), holidays)] as const;
    }),
  );

  /**
   * Một thẻ: số mỗi năm lấy từ figuresByYear.
   * @param card            tên, cách tính, cách ghi số
   * @param pick            lấy số của thẻ từ số của năm
   * @param emptyYearText   câu thay số khi năm đang chọn cổng có chạy mà không tính được
   * @returns               thẻ chỉ số
   */
  const cardOf = (card: StatCardDefinition, pick: (figures: FormsYearFigures) => number | null, emptyYearText: string): StatCard => ({
    ...card,
    history: years.map((schoolYear) => {
      const figures = figuresByYear.get(schoolYear);
      return { year: schoolYear, value: figures ? pick(figures) : null };
    }),
    missingText: isPortalYear(year) ? emptyYearText : PORTAL_NOT_RUNNING_TEXT,
  });

  const cards: StatCard[] = [
    cardOf({ key: 'total', title: 'Tổng số đơn', note: 'Đơn nộp trong năm học này', format: 'count', better: 'neither' }, (figures) => figures.total, PORTAL_NOT_RUNNING_TEXT),
    cardOf(
      { key: 'avgDays', title: 'Thời gian xử lí trung bình', note: 'Từ lúc nộp đơn tới lúc đơn được duyệt hoặc từ chối, tính ngày làm việc', format: 'days', better: 'lower' },
      (figures) => figures.avgDays,
      'Chưa có đơn được duyệt hoặc từ chối',
    ),
    cardOf(
      { key: 'lateRate', title: 'Tỉ lệ đơn trễ hạn', note: 'Đơn duyệt, từ chối sau hạn xử lí, hoặc đã quá hạn mà chưa xong, trên số đơn có hạn xử lí', format: 'percent', better: 'lower' },
      (figures) => figures.lateRate,
      'Chưa có đơn có hạn xử lí',
    ),
    cardOf(
      { key: 'supplementRate', title: 'Tỉ lệ đơn phải bổ sung', note: 'Đơn từng bị yêu cầu sinh viên bổ sung', format: 'percent', better: 'lower' },
      (figures) => figures.supplementRate,
      'Chưa có đơn',
    ),
  ];

  // Hai khối của năm đang chọn
  const selectedForms = formsOfYear(year);
  const blocks: StatBlock[] = [
    { kind: 'donut', key: 'types', title: 'Theo loại đơn', unit: 'đơn', itemNoun: 'loại đơn', coloredCount: STATS_FORM_TYPE_COLORS, items: formTypeItems(selectedForms, formTypeNames) },
    { kind: 'deadline', key: 'deadline', title: 'Theo tình trạng hạn', byDeadline: countDeadlineStates(deadlineStatesOf(selectedForms)) },
  ];
  return { cards, blocks };
}
