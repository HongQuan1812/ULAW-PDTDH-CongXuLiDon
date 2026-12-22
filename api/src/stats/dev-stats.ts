/* JUST FOR DEMO: START · dev-stats: số liệu Thống kê giả, không đọc database trường hay đơn của cổng.
   Bản thật: đọc database trường theo mục THONG_KE của school-database.json (bộ lọc, Quy mô, Tốt nghiệp: stats--school; Học tập, Học phí: plan.md, mục Thống kê, bước 5, 6).
   Tab Đơn từ luôn là bản thật (stats--forms).
   Số sinh ra theo Bậc, Hình thức, năm học (cùng tham số thì cùng số) để xem bố cục; tên Bậc, Hình thức là danh sách thật của trường. */
import {
  GRADUATION_YEAR_GROUPS,
  SCALE_CARDS,
  STATS_HISTORY_YEARS,
  previousSchoolYear,
  schoolYearOf,
  vietnamNow,
  type StatBlock,
  type StatCard,
  type StatDonutItem,
  type StatsCohort,
  type StatsFiltersResponse,
  type StatsGraduationQuery,
  type StatsGraduationResponse,
  type StatsQuery,
  type StatsTabResponse,
  type StatsYearTab,
} from '@ulaw/shared';
import { seedOf } from '../student-directory/dev-schedule';

/** Bậc, Hình thức của trường (psc_GraduateLevels, psc_StudyTypes). */
const DEMO_LEVELS = [
  ['DH', 'Đại học'], ['DHQT', 'Đại học Liên kết Quốc tế'], ['CH', 'Cao học'], ['CHQT', 'Thạc sĩ liên kết Quốc tế'], ['NCS', 'Nghiên cứu sinh'],
  ['CD', 'Cao đẳng'], ['TC', 'Trung cấp'], ['NH', 'Ngắn hạn'],
] as const;
const DEMO_STUDY_TYPES = [
  ['CQ', 'Chính quy'], ['CQCN', 'Chính quy - Cử nhân'], ['CQHNQT', 'Chính quy - Hội nhập quốc tế'], ['CQQT', 'Chính quy - Liên kết Quốc tế'],
  ['LT', 'Chính quy (LT)'], ['VB', 'Chính quy (VB)'], ['KQ', 'Vừa làm vừa học (KQ)'], ['VBKQ', 'Vừa làm vừa học (VB)'], ['TX', 'Từ xa'],
  ['VBTX', 'Từ xa (VB)'], ['TC', 'Tại chức'], ['MR', 'Mở rộng'], ['HC', 'Hoàn chỉnh'], ['NH', 'Ngắn hạn'],
] as const;

/** Năm học đầu tiên có số liệu; học phí chỉ có từ 2023-2024. */
const FIRST_YEAR_START = 2019;
const FIRST_FEE_YEAR_START = 2023;

/** Số gốc (Đại học Chính quy) của các thẻ Quy mô. */
const DEMO_SCALE_BASES: Record<(typeof SCALE_CARDS)[number]['key'], number> = { enrolled: 2900, studying: 24000, registered: 10500, dropped: 120, graduated: 1600, paused: 60 };

/** Khóa nhập học sớm nhất của tab Tốt nghiệp giả; tỉ lệ tốt nghiệp sau ≤3, 4, 5, 6, 7+ năm và thôi học của một khóa đã học đủ lâu. */
const FIRST_DEMO_COHORT = 2012;
const DEMO_GRADUATION_SHARES = [0.01, 0.66, 0.12, 0.04, 0.02];
const DEMO_DROPPED_SHARE = 0.05;

/** Đơn vị phụ trách môn mẫu. */
const DEMO_UNITS = [
  'Khoa Luật Dân sự', 'Khoa Luật Thương mại', 'Khoa Luật Hình sự', 'Khoa Luật Hành chính - Nhà nước', 'Khoa Luật Quốc tế', 'Khoa Quản trị',
  'Khoa Ngoại ngữ pháp lý', 'Bộ môn Kỹ năng tư duy ngôn ngữ', 'Bộ môn Khoa học Mác - Lê-nin', 'Bộ môn Lí luận chung', 'Khoa Khoa học cơ bản', 'Phòng Đào tạo Đại học',
] as const;

/**
 * Số giả ổn định: cùng chữ thì cùng số.
 * @param text  chữ làm hạt giống
 * @returns     số trong 0..1
 */
function demoRandom(text: string): number {
  return (seedOf(text) % 1000) / 1000;
}

/**
 * Hệ số quy mô theo Bậc, Hình thức (Đại học Chính quy = 1).
 * @param query  Bậc, Hình thức
 * @returns      hệ số nhân vào số giả
 */
function scaleOf(query: StatsGraduationQuery): number {
  const levelScale = query.level === 'DH' ? 1 : 0.06 + demoRandom(query.level) * 0.1;
  const studyTypeScale = query.studyType === '' ? 1.7 : query.studyType === 'CQ' ? 1 : 0.05 + demoRandom(query.studyType) * 0.25;
  return levelScale * studyTypeScale;
}

/**
 * Các năm học của thẻ, cũ trước, năm cuối là năm đang chọn, không trước năm có dữ liệu.
 * @param year            năm học đang chọn
 * @param firstYearStart  năm bắt đầu của năm học đầu tiên có dữ liệu
 * @returns               tối đa STATS_HISTORY_YEARS năm học
 */
function historyYears(year: string, firstYearStart: number): string[] {
  const years: string[] = [];
  for (let current = year; years.length < STATS_HISTORY_YEARS && Number(current.slice(0, 4)) >= firstYearStart; current = previousSchoolYear(current)) {
    years.unshift(current);
  }
  return years;
}

/**
 * Một thẻ giả: số mỗi năm = gốc × hệ số × dao động ±15%, tăng dần theo năm.
 * @param query   Bậc, Hình thức, năm học đang chọn
 * @param card    tên, cách tính, cách ghi số của thẻ
 * @param base    số gốc của Đại học Chính quy
 * @param options scaled: nhân theo hệ số Bậc, Hình thức (tỉ lệ thì không) · firstYearStart: năm có dữ liệu đầu tiên
 * @returns       thẻ chỉ số
 */
function demoCard(
  query: StatsQuery,
  card: Pick<StatCard, 'key' | 'title' | 'note' | 'format'>,
  base: number,
  options: { scaled?: boolean; firstYearStart?: number } = {},
): StatCard {
  const { scaled = true, firstYearStart = FIRST_YEAR_START } = options;
  const factor = scaled ? scaleOf(query) : 1;
  const history = historyYears(query.year, firstYearStart).map((year) => {
    const startYear = Number(year.slice(0, 4));
    const drift = 1 + (startYear - 2022) * 0.04 + (demoRandom(`${card.key}|${query.level}|${query.studyType}|${year}`) - 0.5) * 0.3;
    const value = base * factor * drift;
    return { year, value: card.format === 'count' ? Math.round(value) : Math.round(value * 10) / 10 };
  });
  return { ...card, history };
}

/**
 * Các phần của vành khuyên giả, nhiều trước.
 * @param query  Bậc, Hình thức, năm học
 * @param key    khóa khối
 * @param names  tên các phần
 * @param total  tổng gốc của Đại học Chính quy
 * @returns      các phần
 */
function demoDonutItems(query: StatsQuery, key: string, names: readonly string[], total: number): StatDonutItem[] {
  const weights = names.map((name, i) => (names.length - i) * (0.6 + demoRandom(`${key}|${name}|${query.year}`)));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const scaledTotal = total * scaleOf(query);
  return names
    .map((name, i) => ({ key: `${key}-${i}`, name, count: Math.round((scaledTotal * weights[i]!) / weightSum) }))
    .sort((left, right) => right.count - left.count);
}

/**
 * Bộ lọc giả.
 * @param today  'YYYY-MM-DD' giờ Việt Nam, mặc định hôm nay
 * @returns      Bậc, Hình thức của trường, năm học từ 2019-2020 tới năm học đang học
 */
export function devStatsFilters(today: string = vietnamNow().slice(0, 10)): StatsFiltersResponse {
  const currentYear = schoolYearOf(today);
  const years: string[] = [];
  for (let year = currentYear; Number(year.slice(0, 4)) >= FIRST_YEAR_START; year = previousSchoolYear(year)) years.push(year);
  return {
    levels: DEMO_LEVELS.map(([id, name]) => ({ id, name })),
    studyTypes: DEMO_STUDY_TYPES.map(([id, name]) => ({ id, name })),
    years,
    defaultLevel: 'DH',
    defaultStudyType: 'CQ',
    defaultYear: currentYear,
  };
}

/**
 * Số liệu giả của một tab (trừ Đơn từ).
 * @param tab    tab theo năm học, trừ Đơn từ
 * @param query  Bậc, Hình thức, năm học
 * @returns      thẻ chỉ số và khối biểu đồ
 */
export function devStatsTab(tab: Exclude<StatsYearTab, 'forms'>, query: StatsQuery): StatsTabResponse {
  const cards: StatCard[] = [];
  const blocks: StatBlock[] = [];

  // Quy mô: sáu thẻ đếm sinh viên (tên, cách tính như bản thật)
  if (tab === 'scale') cards.push(...SCALE_CARDS.map((card) => demoCard(query, card, DEMO_SCALE_BASES[card.key])));

  // Học tập và đào tạo: ba thẻ tổng, hai vành khuyên theo đơn vị phụ trách
  if (tab === 'learning') {
    cards.push(
      demoCard(query, { key: 'openClasses', title: 'Học phần mở', note: 'Lớp học phần có sinh viên đăng ký', format: 'count' }, 3500),
      demoCard(query, { key: 'avgClassSize', title: 'Sĩ số trung bình', note: 'Trung bình mỗi lớp học phần có bao nhiêu sinh viên đăng ký', format: 'decimal' }, 56, { scaled: false }),
      demoCard(query, { key: 'onlineRate', title: 'Tỉ lệ buổi học trực tuyến', note: 'Phần trăm buổi học xếp ở phòng trực tuyến', format: 'percent' }, 3.6, { scaled: false }),
    );
    blocks.push(
      { kind: 'donut', key: 'registrationsByUnit', title: 'Xu hướng chọn môn theo đơn vị phụ trách', unit: 'lượt', itemNoun: 'đơn vị', coloredCount: 7, items: demoDonutItems(query, 'reg', DEMO_UNITS, 196000) },
      { kind: 'donut', key: 'failsByUnit', title: 'Rớt môn theo đơn vị phụ trách', unit: 'lượt', itemNoun: 'đơn vị', coloredCount: 7, items: demoDonutItems(query, 'fail', DEMO_UNITS, 5400) },
    );
  }

  // Học phí: một thẻ, dữ liệu chỉ có từ 2023-2024
  if (tab === 'fees') {
    cards.push(
      demoCard(query, { key: 'debtors', title: 'Sinh viên còn nợ học phí', note: 'Sinh viên còn nợ học phí ít nhất 1 lớp học phần của năm này; trường có số từ năm 2023-2024', format: 'count' }, 540, {
        firstYearStart: FIRST_FEE_YEAR_START,
      }),
    );
  }

  return { cards, blocks };
}
/**
 * Tab Tốt nghiệp giả: mỗi khóa từ FIRST_DEMO_COHORT tới năm học đang học; khóa chưa học đủ số năm thì phần đó vào Chưa xác định.
 * @param query  Bậc, Hình thức
 * @param today  'YYYY-MM-DD' giờ Việt Nam
 * @returns      các khóa cũ trước, năm học đang học
 */
export function devStatsGraduation(query: StatsGraduationQuery, today: string): StatsGraduationResponse {
  const currentYear = schoolYearOf(today);
  const currentStartYear = Number(currentYear.slice(0, 4));
  const cohorts: StatsCohort[] = [];
  for (let enrollYear = FIRST_DEMO_COHORT; enrollYear <= currentStartYear; enrollYear++) {
    // Số SV của khóa dao động ±15% quanh 2.000 × hệ số Bậc, Hình thức
    const total = Math.round(2000 * scaleOf(query) * (0.85 + demoRandom(`cohort|${query.level}|${query.studyType}|${enrollYear}`) * 0.3));

    // Phần tốt nghiệp chỉ có khi khóa đã học đủ số năm; thôi học tăng dần trong 4 năm đầu
    const yearsSoFar = currentStartYear - enrollYear + 1;
    const graduatedAfter = GRADUATION_YEAR_GROUPS.map((years, i) => (yearsSoFar > years ? Math.round(total * DEMO_GRADUATION_SHARES[i]!) : 0));
    const dropped = Math.round(total * DEMO_DROPPED_SHARE * Math.min(1, yearsSoFar / 4));
    const undetermined = total - dropped - graduatedAfter.reduce((sum, count) => sum + count, 0);
    cohorts.push({ enrollYear, total, graduatedAfter, dropped, undetermined });
  }
  return { cohorts, currentYear };
}
/* JUST FOR DEMO: END */
