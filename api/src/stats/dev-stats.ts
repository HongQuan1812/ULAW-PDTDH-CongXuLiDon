/* JUST FOR DEMO: START · dev-stats: số liệu Thống kê giả, không đọc database trường hay đơn của cổng.
   Bản thật: đọc database trường theo mục THONG_KE của school-database.json (bộ lọc, Quy mô, Tốt nghiệp: stats--school; Học tập: stats--learning; Học phí: stats--school).
   Quy mô theo ngành: tên ngành thật của Đại học Chính quy, mỗi ngành một phần số của trường, ngành mới mở thì chỉ có số từ năm mở.
   Tab Đơn từ luôn là bản thật (stats--forms).
   Số sinh ra theo Bậc, Hình thức, năm học (cùng tham số thì cùng số) để xem bố cục; tên Bậc, Hình thức là danh sách thật của trường. */
import {
  FEES_CARDS,
  GRADUATION_YEAR_GROUPS,
  LEARNING_CARDS,
  LEARNING_DONUTS,
  LEARNING_OVERVIEW_CARD_KEYS,
  SCALE_CARDS,
  STATS_HISTORY_YEARS,
  previousSchoolYear,
  schoolYearOf,
  vietnamNow,
  type StatBlock,
  type StatCard,
  type StatCardDefinition,
  type StatDonutItem,
  type StatMajorRow,
  type StatsCohort,
  type StatsFiltersResponse,
  type StatsGraduationQuery,
  type StatsGraduationResponse,
  type StatsMajorQuery,
  type StatsQuery,
  type LearningCardKey,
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

/** Ngành mẫu (tên thật của Đại học Chính quy): tên, phần của trường, năm có SV nhập học đầu tiên. SV học 4 năm mới tốt nghiệp. */
const DEMO_MAJORS = [
  ['Luật', 0.45, FIRST_YEAR_START], ['Quản trị - Luật', 0.16, FIRST_YEAR_START], ['Luật (CLC)', 0.12, FIRST_YEAR_START],
  ['Luật Thương mại quốc tế', 0.08, FIRST_YEAR_START], ['Quản trị kinh doanh', 0.08, FIRST_YEAR_START], ['Ngôn ngữ Anh', 0.05, FIRST_YEAR_START],
  ['Tài chính - Ngân hàng', 0.02, 2025], ['Kinh doanh quốc tế', 0.02, 2025], ['Luật (AUF)', 0.01, FIRST_YEAR_START], ['Kinh tế số', 0.008, 2026],
] as const;
const DEMO_STUDY_YEARS = 4;

/** Khóa nhập học sớm nhất của tab Tốt nghiệp giả; tỉ lệ tốt nghiệp sau ≤3, 4, 5, 6, 7+ năm và thôi học của một khóa đã học đủ lâu. */
const FIRST_DEMO_COHORT = 2012;
const DEMO_GRADUATION_SHARES = [0.01, 0.66, 0.12, 0.04, 0.02];
const DEMO_DROPPED_SHARE = 0.05;

/** Đơn vị phụ trách học phần mẫu (mã, tên như psc_Departments). */
const DEMO_UNITS = [
  ['BMLDS', 'Bộ môn Luật Dân sự'], ['TM', 'Khoa Luật Thương mại'], ['BMLHS', 'Bộ môn Luật Hình sự'], ['HC', 'Khoa Luật Hành chính - Nhà nước'], ['QT', 'Khoa Luật Quốc tế'],
  ['BMQT', 'Khoa Quản trị'], ['BM.TAPL', 'Bộ môn Tiếng Anh pháp lý'], ['BMVHKNNN', 'Bộ môn Kỹ năng tư duy ngôn ngữ'], ['BMLLCT', 'Bộ môn Khoa học Mác - Lê-nin'],
  ['BMLLNNPL', 'Bộ môn Lý luận Nhà nước và Pháp luật'], ['CB', 'Khoa Khoa học cơ bản'], ['PDT', 'Phòng Đào tạo Đại học'],
] as const;

/** Số gốc (Đại học Chính quy, mọi đơn vị) của các thẻ Học tập; tỉ lệ, sĩ số không nhân theo Bậc, Hình thức. */
const DEMO_LEARNING_BASES: Record<LearningCardKey, number> = { openClasses: 3500, avgClassSize: 56, onlineRate: 3.6, failedStudentRate: 9 };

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
 * @param options scaled: nhân theo hệ số Bậc, Hình thức (tỉ lệ thì không) · firstYearStart: năm có dữ liệu đầu tiên · seed: chữ để số khác thẻ cùng khóa (mặc định khóa thẻ)
 * @returns       thẻ chỉ số
 */
function demoCard(
  query: StatsQuery,
  card: StatCardDefinition,
  base: number,
  options: { scaled?: boolean; firstYearStart?: number; seed?: string } = {},
): StatCard {
  const { scaled = true, firstYearStart = FIRST_YEAR_START, seed = card.key } = options;
  const factor = scaled ? scaleOf(query) : 1;
  const history = historyYears(query.year, firstYearStart).map((year) => {
    const startYear = Number(year.slice(0, 4));
    const drift = 1 + (startYear - 2022) * 0.04 + (demoRandom(`${seed}|${query.level}|${query.studyType}|${year}`) - 0.5) * 0.3;
    const value = base * factor * drift;
    return { year, value: card.format === 'count' ? Math.round(value) : Math.round(value * 10) / 10 };
  });
  // Năm đang chọn trước năm có dữ liệu: một cột không có số liệu, như bản thật
  return { ...card, history: history.length ? history : [{ year: query.year, value: null }] };
}

/**
 * Sáu thẻ Quy mô giả của một ngành: số của trường × phần của ngành, chỉ từ năm ngành mở; tốt nghiệp chỉ có sau DEMO_STUDY_YEARS năm.
 * @param query  Bậc, Hình thức, năm học
 * @param major  tên ngành; không có trong DEMO_MAJORS thì không có số liệu
 * @returns      sáu thẻ
 */
function demoMajorCards(query: StatsQuery, major: string): StatCard[] {
  const [, share, firstYear] = DEMO_MAJORS.find(([name]) => name === major) ?? [major, 0, Infinity];
  return SCALE_CARDS.map((card) => {
    const demo = demoCard(query, card, DEMO_SCALE_BASES[card.key] * share, { seed: `${card.key}|${major}`, firstYearStart: Math.max(FIRST_YEAR_START, firstYear) });
    if (card.key !== 'graduated') return demo;
    return { ...demo, history: demo.history.map((point) => (Number(point.year.slice(0, 4)) < firstYear + DEMO_STUDY_YEARS && point.value !== null ? { ...point, value: 0 } : point)) };
  });
}

/**
 * Bảng Theo ngành giả: số của năm đang chọn lấy từ thẻ giả của từng ngành.
 * @param query  Bậc, Hình thức, năm học
 * @returns      các dòng, nhiều SV có đăng ký trước; bỏ ngành cả ba số đều 0
 */
function demoMajorRows(query: StatsQuery): StatMajorRow[] {
  const previousYear = previousSchoolYear(query.year);
  const hasPrevious = Number(previousYear.slice(0, 4)) >= FIRST_YEAR_START;
  return DEMO_MAJORS.map(([major]) => {
    const cards = demoMajorCards(query, major);
    const valueOf = (key: string, year: string) => cards.find((card) => card.key === key)!.history.find((point) => point.year === year)?.value ?? null;
    return {
      major,
      registered: valueOf('registered', query.year) ?? 0,
      registeredPrevious: hasPrevious ? (valueOf('registered', previousYear) ?? 0) : null,
      enrolled: valueOf('enrolled', query.year) ?? 0,
      graduated: valueOf('graduated', query.year) ?? 0,
    };
  })
    .filter((row) => row.registered + row.enrolled + row.graduated > 0)
    .sort((left, right) => right.registered - left.registered);
}

/**
 * Các phần của vành khuyên giả, nhiều trước.
 * @param query  Bậc, Hình thức, năm học
 * @param key    khóa khối
 * @param parts  [khóa, tên] các phần
 * @param total  tổng gốc của Đại học Chính quy
 * @returns      các phần
 */
function demoDonutItems(query: StatsQuery, key: string, parts: readonly (readonly [string, string])[], total: number): StatDonutItem[] {
  const weights = parts.map(([, name], i) => (parts.length - i) * (0.6 + demoRandom(`${key}|${name}|${query.year}`)));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const scaledTotal = total * scaleOf(query);
  return parts
    .map(([partKey, name], i) => ({ key: partKey, name, count: Math.round((scaledTotal * weights[i]!) / weightSum) }))
    .sort((left, right) => right.count - left.count);
}

/**
 * Các thẻ Học tập giả (tên, cách tính như bản thật).
 * @param query  Bậc, Hình thức, năm học
 * @param keys   các thẻ cần
 * @param share  phần của đơn vị trong số đếm (mọi đơn vị = 1)
 * @param unit   mã đơn vị, để số mỗi đơn vị một khác ('' = mọi đơn vị)
 * @returns      các thẻ
 */
function demoLearningCards(query: StatsQuery, keys: readonly LearningCardKey[], share: number, unit: string): StatCard[] {
  return keys.map((key) => {
    const card = LEARNING_CARDS.find((learningCard) => learningCard.key === key)!;
    const counted = key === 'openClasses';
    return demoCard(query, card, DEMO_LEARNING_BASES[key] * (counted ? share : 1), { scaled: counted, seed: `${key}|${unit}` });
  });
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

  // Quy mô: sáu thẻ đếm sinh viên (tên, cách tính như bản thật), bảng Theo ngành
  if (tab === 'scale') {
    cards.push(...SCALE_CARDS.map((card) => demoCard(query, card, DEMO_SCALE_BASES[card.key])));
    const rows = demoMajorRows(query);
    const sumOf = (key: 'registered' | 'enrolled' | 'graduated') => rows.reduce((sum, row) => sum + row[key], 0);
    const total = {
      registered: sumOf('registered'), enrolled: sumOf('enrolled'), graduated: sumOf('graduated'),
      registeredPrevious: rows.some((row) => row.registeredPrevious !== null) ? rows.reduce((sum, row) => sum + (row.registeredPrevious ?? 0), 0) : null,
    };
    blocks.push({ kind: 'majors', key: 'majors', title: 'Theo ngành', rows, total });
  }

  // Học tập và đào tạo: ba thẻ mọi đơn vị, hai vành khuyên theo đơn vị phụ trách (vành Rớt tô màu theo vành Đăng ký, bấm mở đơn vị)
  if (tab === 'learning') {
    cards.push(...demoLearningCards(query, LEARNING_OVERVIEW_CARD_KEYS, 1, ''));
    const registrationItems = demoDonutItems(query, 'reg', DEMO_UNITS, 196000);
    blocks.push(
      { kind: 'donut', key: 'registrationsByUnit', ...LEARNING_DONUTS.registrationsByUnit, coloredCount: 7, items: registrationItems, opensUnit: true },
      {
        kind: 'donut', key: 'failsByUnit', ...LEARNING_DONUTS.failsByUnit, coloredCount: 7, items: demoDonutItems(query, 'fail', DEMO_UNITS, 5400),
        colorKeys: registrationItems.map((item) => item.key), opensUnit: true,
      },
    );
  }

  // Học phí: một thẻ, dữ liệu chỉ có từ 2023-2024
  if (tab === 'fees') {
    cards.push(
      ...FEES_CARDS.map((card) => demoCard(query, card, 540, { firstYearStart: FIRST_FEE_YEAR_START })),
    );
  }

  return { cards, blocks };
}

/**
 * Tab Học tập giả của một đơn vị: bốn thẻ, học phần được đăng ký nhiều nhất (tên học phần mẫu theo tên đơn vị).
 * @param unit   mã đơn vị
 * @param query  Bậc, Hình thức, năm học
 * @returns      thẻ và một vành khuyên
 */
export function devStatsLearningUnit(unit: string, query: StatsQuery): StatsTabResponse {
  const share = 0.04 + demoRandom(`unit|${unit}`) * 0.12;
  const unitName = DEMO_UNITS.find(([id]) => id === unit)?.[1] ?? unit;
  const subjects = Array.from({ length: 12 }, (_, i) => [`${unit}-${i}`, `Học phần ${i + 1} của ${unitName}`] as const);
  return {
    cards: demoLearningCards(query, LEARNING_CARDS.map((card) => card.key), share, unit),
    blocks: [{ kind: 'donut', key: 'topSubjects', ...LEARNING_DONUTS.topSubjects, coloredCount: 7, items: demoDonutItems(query, `sub|${unit}`, subjects, 196000 * share) }],
  };
}

/**
 * Tab Quy mô giả của một ngành.
 * @param query  Bậc, Hình thức, năm học, tên ngành
 * @returns      sáu thẻ, không có khối biểu đồ
 */
export function devStatsScaleMajor(query: StatsMajorQuery): StatsTabResponse {
  return { cards: demoMajorCards(query, query.major), blocks: [] };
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
