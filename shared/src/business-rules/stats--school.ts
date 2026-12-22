/* Thống kê từ database trường: tab Quy mô (sáu thẻ đếm sinh viên), tab Tốt nghiệp (mỗi năm nhập học một cột), tab Học phí (một thẻ), bộ lọc Bậc · Hình thức · Năm học.
   Máy chủ đọc số đã gom cho mọi Bậc, Hình thức một lần (SchoolStatsData), các hàm ở đây lọc và tính theo lựa chọn của người xem.
   Mỗi SV thuộc đúng một khóa (một Bậc, một Hình thức) nên "Tất cả hình thức" là cộng các hình thức lại.
   Năm ghi bằng năm bắt đầu của năm học, vd 2025 = năm học 2025-2026. */
import {
  GRADUATION_YEAR_GROUPS,
  STATS_HISTORY_YEARS,
  schoolYearOf,
  type StatCard,
  type StatCardDefinition,
  type StatYearValue,
  type StatsCohort,
  type StatsFiltersResponse,
  type StatsGraduationQuery,
  type StatsGraduationResponse,
  type StatsOption,
  type StatsQuery,
  type StatsTabResponse,
} from '../api-contract/stats';

/** Bậc, Hình thức mở trang thì chọn sẵn (nếu trường có). */
const DEFAULT_LEVEL = 'DH';
const DEFAULT_STUDY_TYPE = 'CQ';

/** Một nhóm SV cùng Bậc, Hình thức, năm nhập học và cùng các năm sự kiện. */
export interface SchoolStatsStudentGroup {
  level: string;
  studyType: string;
  enrollYear: number;
  /** năm tốt nghiệp (quyết định, không có thì trạng thái Tốt nghiệp đã lùi theo học kỳ); null = chưa tốt nghiệp */
  graduatedYear: number | null;
  /** năm lần đầu thôi học, buộc thôi học hoặc chuyển trường; null = chưa */
  droppedYear: number | null;
  /** năm lần đầu nghỉ học tạm thời; null = chưa */
  pausedYear: number | null;
  /** số SV của nhóm */
  count: number;
}

/** Số SV của một Bậc, Hình thức trong một năm học. */
export interface SchoolStatsYearCount {
  level: string;
  studyType: string;
  year: number;
  count: number;
}

/** Số đã gom từ database trường cho mọi Bậc, Hình thức. */
export interface SchoolStatsData {
  levels: StatsOption[];
  studyTypes: StatsOption[];
  students: SchoolStatsStudentGroup[];
  /** SV có trạng thái Còn học trong năm */
  studying: SchoolStatsYearCount[];
  /** SV đăng ký ít nhất 1 lớp học phần trong năm */
  registered: SchoolStatsYearCount[];
  /** SV còn nợ học phí ít nhất 1 lớp học phần của năm, trừ SV đang nghỉ học tạm thời / đã thôi học (trường chỉ có số từ HK02 năm 2023-2024) */
  debtors: SchoolStatsYearCount[];
}

/** Sáu thẻ tab Quy mô: tên, dòng cách tính, cách ghi số (dùng cho cả bản thật và bản giả). */
export const SCALE_CARDS = [
  { key: 'enrolled', title: 'Sinh viên nhập học', note: 'Sinh viên khóa nhập học năm này', format: 'count', better: 'higher' },
  {
    key: 'studying',
    title: 'Sinh viên đang học',
    note: 'Sinh viên trường ghi là còn học; cao hơn số thật sự đi học (xem thẻ có đăng ký học phần)',
    format: 'count',
    better: 'higher',
  },
  { key: 'registered', title: 'Sinh viên có đăng ký học phần', note: 'Sinh viên đăng ký ít nhất 1 lớp học phần trong năm', format: 'count', better: 'higher' },
  {
    key: 'dropped',
    title: 'Sinh viên thôi học',
    note: 'Sinh viên thôi học, bị buộc thôi học hoặc chuyển trường trong năm này; mỗi người chỉ đếm ở năm bắt đầu',
    format: 'count',
    better: 'lower',
  },
  { key: 'graduated', title: 'Sinh viên tốt nghiệp', note: 'Sinh viên được công nhận tốt nghiệp trong năm này', format: 'count', better: 'higher' },
  {
    key: 'paused',
    title: 'Sinh viên nghỉ học tạm thời',
    note: 'Sinh viên bắt đầu nghỉ học tạm thời trong năm này; năm sau còn nghỉ thì không đếm lại',
    format: 'count',
    better: 'lower',
  },
] as const satisfies readonly StatCardDefinition[];
export type ScaleCardKey = (typeof SCALE_CARDS)[number]['key'];

/** Thẻ tab Học phí (dùng cho cả bản thật và bản giả). */
export const FEES_CARDS = [
  {
    key: 'debtors',
    title: 'Sinh viên còn nợ học phí',
    note: 'Sinh viên còn nợ học phí ít nhất 1 lớp học phần của năm này; không tính sinh viên đang nghỉ học tạm thời hoặc đã thôi học',
    format: 'count',
    better: 'lower',
  },
] as const satisfies readonly StatCardDefinition[];

/**
 * Năm học dạng chữ từ năm bắt đầu.
 * @param startYear  vd 2025
 * @returns          vd '2025-2026'
 */
export function schoolYearText(startYear: number): string {
  return `${startYear}-${startYear + 1}`;
}

/**
 * Các cột năm của một thẻ: năm đang chọn và tối đa STATS_HISTORY_YEARS − 1 năm liền trước, không trước năm đầu tiên trường có số của thẻ.
 * @param firstYear     năm bắt đầu của năm học đầu tiên có số (tính trên mọi Bậc, Hình thức); Infinity = chưa có số năm nào
 * @param selectedYear  năm học đang chọn, vd '2025-2026'
 * @param valueOf       số của một năm (năm bắt đầu); null = năm đó không có số liệu
 * @returns             các năm cũ trước; năm đang chọn trước khi có số thì một cột không có số liệu
 */
export function yearHistory(firstYear: number, selectedYear: string, valueOf: (year: number) => number | null): StatYearValue[] {
  const selectedStartYear = Number(selectedYear.slice(0, 4));
  if (!(selectedStartYear >= firstYear)) return [{ year: selectedYear, value: null }];
  const history: StatYearValue[] = [];
  for (let year = Math.max(firstYear, selectedStartYear - STATS_HISTORY_YEARS + 1); year <= selectedStartYear; year++) {
    history.push({ year: schoolYearText(year), value: valueOf(year) });
  }
  return history;
}

/**
 * Nhóm có thuộc Bậc, Hình thức đang chọn không.
 * @param group  Bậc, Hình thức của nhóm
 * @param query  Bậc, Hình thức đang chọn ('' = mọi hình thức)
 * @returns      true nếu thuộc
 */
export function matchesFilter(group: { level: string; studyType: string }, query: StatsGraduationQuery): boolean {
  return group.level === query.level && (query.studyType === '' || group.studyType === query.studyType);
}

/**
 * Các điểm (năm, số SV) của một thẻ, mọi Bậc, Hình thức.
 * @param data  số đã gom
 * @param key   thẻ
 * @returns     các điểm kèm Bậc, Hình thức; năm null (chưa có sự kiện) đã bỏ
 */
function cardPoints(data: SchoolStatsData, key: ScaleCardKey): SchoolStatsYearCount[] {
  // Thẻ theo năm học: đếm sẵn theo năm
  if (key === 'studying') return data.studying;
  if (key === 'registered') return data.registered;

  // Thẻ theo năm sự kiện của từng nhóm SV
  const yearOf = (group: SchoolStatsStudentGroup): number | null =>
    key === 'enrolled' ? group.enrollYear : key === 'graduated' ? group.graduatedYear : key === 'dropped' ? group.droppedYear : group.pausedYear;
  return data.students.flatMap((group) => {
    const year = yearOf(group);
    return year === null ? [] : [{ level: group.level, studyType: group.studyType, year, count: group.count }];
  });
}

/**
 * Một thẻ đếm SV: số của năm đang chọn và tối đa STATS_HISTORY_YEARS − 1 năm liền trước, không trước năm đầu tiên trường có số của thẻ này.
 * @param points  các điểm (năm, số SV) của thẻ, mọi Bậc, Hình thức
 * @param card    tên, cách tính của thẻ
 * @param query   Bậc, Hình thức, năm học đang chọn
 * @returns       thẻ; năm đang chọn trước khi có số thì một cột không có số liệu
 */
function yearCountCard(points: readonly SchoolStatsYearCount[], card: StatCardDefinition, query: StatsQuery): StatCard {
  // Năm đầu tiên có số: tính trên mọi Bậc, Hình thức (trường bắt đầu ghi từ năm đó), không theo lựa chọn
  const firstYear = Math.min(...points.map((point) => point.year));

  // Cộng số theo năm của Bậc, Hình thức đang chọn
  const countByYear = new Map<number, number>();
  for (const point of points) if (matchesFilter(point, query)) countByYear.set(point.year, (countByYear.get(point.year) ?? 0) + point.count);

  // Các năm của thẻ, cũ trước; năm chưa có sự kiện nào của Bậc, Hình thức này là 0
  return { ...card, history: yearHistory(firstYear, query.year, (year) => countByYear.get(year) ?? 0) };
}

/**
 * Tab Quy mô: sáu thẻ đếm sinh viên.
 * @param data   số đã gom từ database trường
 * @param query  Bậc, Hình thức, năm học đang chọn
 * @returns      sáu thẻ, không có khối biểu đồ
 */
export function scaleStatsTab(data: SchoolStatsData, query: StatsQuery): StatsTabResponse {
  return { cards: SCALE_CARDS.map((card) => yearCountCard(cardPoints(data, card.key), card, query)), blocks: [] };
}

/**
 * Tab Học phí: một thẻ đếm SV còn nợ học phí.
 * @param data   số đã gom từ database trường
 * @param query  Bậc, Hình thức, năm học đang chọn
 * @returns      một thẻ, không có khối biểu đồ
 */
export function feesStatsTab(data: SchoolStatsData, query: StatsQuery): StatsTabResponse {
  return { cards: FEES_CARDS.map((card) => yearCountCard(data.debtors, card, query)), blocks: [] };
}

/**
 * Tab Tốt nghiệp: mỗi năm nhập học một khóa, mỗi SV vào đúng một phần.
 * Tốt nghiệp sau n năm, n = năm tốt nghiệp − năm nhập học + 1 (khóa 2020 tốt nghiệp năm học 2023-2024 là sau 4 năm); ≤3 và 7+ gộp.
 * Chưa tốt nghiệp mà đã thôi học thì vào Thôi học; còn lại Chưa xác định.
 * @param data   số đã gom từ database trường
 * @param query  Bậc, Hình thức
 * @param today  'YYYY-MM-DD' giờ Việt Nam
 * @returns      các khóa cũ trước (không có khóa nhập học sau năm học đang học), năm học đang học
 */
export function graduationStats(data: SchoolStatsData, query: StatsGraduationQuery, today: string): StatsGraduationResponse {
  const currentYear = schoolYearOf(today);
  const currentStartYear = Number(currentYear.slice(0, 4));

  // Cộng từng nhóm SV vào khóa của nó
  const cohorts = new Map<number, StatsCohort>();
  for (const group of data.students) {
    if (!matchesFilter(group, query) || group.enrollYear > currentStartYear) continue;
    let cohort = cohorts.get(group.enrollYear);
    if (!cohort) {
      cohort = { enrollYear: group.enrollYear, total: 0, graduatedAfter: GRADUATION_YEAR_GROUPS.map(() => 0), dropped: 0, undetermined: 0 };
      cohorts.set(group.enrollYear, cohort);
    }
    cohort.total += group.count;

    // Tốt nghiệp: nhóm năm theo số năm học; chưa tốt nghiệp: thôi học hoặc chưa xác định
    if (group.graduatedYear !== null) {
      const yearsStudied = group.graduatedYear - group.enrollYear + 1;
      const groupIndex = Math.min(Math.max(yearsStudied, GRADUATION_YEAR_GROUPS[0]), GRADUATION_YEAR_GROUPS.at(-1)!) - GRADUATION_YEAR_GROUPS[0];
      cohort.graduatedAfter[groupIndex]! += group.count;
    } else if (group.droppedYear !== null) cohort.dropped += group.count;
    else cohort.undetermined += group.count;
  }

  return { cohorts: [...cohorts.values()].sort((left, right) => left.enrollYear - right.enrollYear), currentYear };
}

/**
 * Bộ lọc của trang Thống kê: Bậc, Hình thức của trường, các năm học có số.
 * @param data   số đã gom từ database trường
 * @param today  'YYYY-MM-DD' giờ Việt Nam
 * @returns      năm học từ khóa nhập học sớm nhất tới năm học đang học, mới trước; chọn sẵn Đại học, Chính quy (không có thì cái đầu), năm học đang học
 */
export function schoolStatsFilters(data: SchoolStatsData, today: string): StatsFiltersResponse {
  // Các năm học: từ khóa sớm nhất tới năm đang học
  const currentYear = schoolYearOf(today);
  const currentStartYear = Number(currentYear.slice(0, 4));
  const firstStartYear = Math.min(currentStartYear, ...data.students.map((group) => group.enrollYear));
  const years: string[] = [];
  for (let year = currentStartYear; year >= firstStartYear; year--) years.push(schoolYearText(year));

  // Chọn sẵn
  const pickDefault = (options: StatsOption[], preferred: string) =>
    options.some((option) => option.id === preferred) ? preferred : (options[0]?.id ?? preferred);
  return {
    levels: data.levels,
    studyTypes: data.studyTypes,
    years,
    defaultLevel: pickDefault(data.levels, DEFAULT_LEVEL),
    defaultStudyType: pickDefault(data.studyTypes, DEFAULT_STUDY_TYPE),
    defaultYear: currentYear,
  };
}
