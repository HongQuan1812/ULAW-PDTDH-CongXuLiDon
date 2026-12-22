/* Thống kê từ database trường, tab Học tập và đào tạo: trang đầu (mọi đơn vị) và chi tiết một đơn vị phụ trách học phần.
   Chữ dùng: HỌC PHẦN là môn học (vd Luật Dân sự 1); LỚP HỌC PHẦN là một lớp mở cho học phần trong một học kỳ, SV đăng ký vào lớp học phần.
   Máy chủ đọc số đã gom cho mọi Bậc, Hình thức một lần (SchoolLearningData), các hàm ở đây lọc và tính theo lựa chọn của người xem.
   Năm ghi bằng năm bắt đầu của năm học, vd 2025 = năm học 2025-2026. */
import type { StatCard, StatCardDefinition, StatDonutBlock, StatDonutItem, StatsOption, StatsQuery, StatsTabResponse } from '../api-contract/stats';
import { matchesFilter, yearHistory } from './stats--school';

/** Mã đơn vị của học phần trường chưa ghi đơn vị phụ trách. */
export const NO_UNIT_ID = '_';
export const NO_UNIT_NAME = 'Chưa ghi đơn vị phụ trách';

/** Số phần có màu riêng ở các vành khuyên của tab. */
const LEARNING_COLORED_COUNT = 7;

/**
 * Lớp học phần mở của một Bậc, Hình thức, năm học, đơn vị. Một lớp học phần có SV nhiều hình thức nên không cộng các hình thức được:
 * máy chủ đếm sẵn cả dòng mọi hình thức (studyType '').
 */
export interface SchoolLearningClassCount {
  level: string;
  /** '' = mọi hình thức */
  studyType: string;
  year: number;
  unit: string;
  /** số lớp học phần có SV (của Bậc, Hình thức này) đăng ký */
  classes: number;
  /** số lượt đăng ký (một SV trong một lớp học phần) */
  registrations: number;
  /** số buổi học của các lớp trên */
  sessions: number;
  /** số buổi xếp ở phòng trực tuyến */
  onlineSessions: number;
}

/** Điểm học phần của một Bậc, Hình thức, năm học, đơn vị. Mỗi SV thuộc đúng một hình thức nên "mọi hình thức" là cộng lại. */
export interface SchoolLearningGradeCount {
  level: string;
  studyType: string;
  year: number;
  unit: string;
  /** số lượt rớt (điểm chữ F) */
  fails: number;
  /** số SV có điểm ít nhất 1 học phần của đơn vị (chưa có điểm, điểm đặc biệt không tính) */
  gradedStudents: number;
  /** số SV rớt ít nhất 1 học phần của đơn vị */
  failedStudents: number;
}

/** Lượt đăng ký một học phần (gom theo tên: cùng tên có nhiều mã) của một Bậc, Hình thức, năm học, đơn vị. */
export interface SchoolLearningSubjectCount {
  level: string;
  studyType: string;
  year: number;
  unit: string;
  /** tên học phần */
  name: string;
  registrations: number;
}

/** Số đã gom từ database trường cho tab Học tập, mọi Bậc, Hình thức. */
export interface SchoolLearningData {
  /** các đơn vị phụ trách học phần (mã, tên) */
  units: StatsOption[];
  classes: SchoolLearningClassCount[];
  grades: SchoolLearningGradeCount[];
  subjects: SchoolLearningSubjectCount[];
}

/** Thẻ của tab (dùng cho cả bản thật và bản giả): ba thẻ ở trang đầu và chi tiết đơn vị, thẻ rớt chỉ ở chi tiết đơn vị. */
export const LEARNING_CARDS = [
  { key: 'openClasses', title: 'Lớp học phần mở', note: 'Lớp học phần có sinh viên đăng ký trong năm', format: 'count', better: 'neither' },
  {
    key: 'avgClassSize',
    title: 'Sĩ số trung bình mỗi lớp học phần',
    note: 'Số lượt đăng ký chia cho số lớp học phần mở',
    format: 'decimal',
    better: 'neither',
  },
  {
    key: 'onlineRate',
    title: 'Tỉ lệ buổi học trực tuyến',
    note: 'Phần trăm buổi học của các lớp học phần mở xếp ở phòng trực tuyến',
    format: 'percent',
    better: 'neither',
  },
  {
    key: 'failedStudentRate',
    title: 'Tỉ lệ sinh viên rớt học phần',
    note: 'Trong số sinh viên đã có điểm học phần của đơn vị, phần trăm sinh viên rớt ít nhất 1 học phần',
    format: 'percent',
    better: 'lower',
  },
] as const satisfies readonly StatCardDefinition[];
export type LearningCardKey = (typeof LEARNING_CARDS)[number]['key'];

/** Thẻ ở trang đầu (mọi đơn vị). */
export const LEARNING_OVERVIEW_CARD_KEYS = ['openClasses', 'avgClassSize', 'onlineRate'] as const satisfies readonly LearningCardKey[];

/** Khối vành khuyên của tab: tên, chữ đơn vị (cả bản thật và bản giả). */
export const LEARNING_DONUTS = {
  registrationsByUnit: { title: 'Lượt đăng ký học phần theo đơn vị phụ trách', unit: 'lượt', itemNoun: 'đơn vị' },
  failsByUnit: { title: 'Lượt rớt học phần theo đơn vị phụ trách', unit: 'lượt', itemNoun: 'đơn vị' },
  topSubjects: { title: 'Học phần được đăng ký nhiều nhất', unit: 'lượt', itemNoun: 'học phần' },
} as const satisfies Record<string, Pick<StatDonutBlock, 'title' | 'unit' | 'itemNoun'>>;

/**
 * Tỉ lệ phần trăm làm tròn 1 chữ số.
 * @param part   tử số
 * @param whole  mẫu số
 * @returns      vd 3.6; mẫu số 0 thì null (không có số liệu)
 */
function percentOf(part: number, whole: number): number | null {
  return whole ? Math.round((part / whole) * 1000) / 10 : null;
}

/**
 * Cộng các số của những dòng theo năm.
 * @param rows   các dòng đã lọc
 * @param pick   số cần cộng của một dòng
 * @returns      năm → tổng
 */
function sumByYear<Row extends { year: number }>(rows: readonly Row[], pick: (row: Row) => number): Map<number, number> {
  const sums = new Map<number, number>();
  for (const row of rows) sums.set(row.year, (sums.get(row.year) ?? 0) + pick(row));
  return sums;
}

/**
 * Năm đầu tiên có số (tính trên mọi Bậc, Hình thức, đơn vị: trường bắt đầu ghi từ năm đó).
 * @param rows  mọi dòng
 * @returns     năm nhỏ nhất; không có dòng thì Infinity
 */
function firstYearOf(rows: readonly { year: number }[]): number {
  return rows.reduce((first, row) => Math.min(first, row.year), Infinity);
}

/**
 * Các thẻ của tab, trang đầu hoặc một đơn vị.
 * @param data   số đã gom
 * @param query  Bậc, Hình thức, năm học đang chọn
 * @param unit   mã đơn vị; null = mọi đơn vị
 * @param keys   các thẻ cần, theo thứ tự hiện
 * @returns      các thẻ
 */
function learningCards(data: SchoolLearningData, query: StatsQuery, unit: string | null, keys: readonly LearningCardKey[]): StatCard[] {
  // Lớp học phần: dòng đúng Bậc, Hình thức (có sẵn dòng mọi hình thức), đúng đơn vị
  const ofUnit = (row: { unit: string }) => unit === null || row.unit === unit;
  const classRows = data.classes.filter((row) => row.level === query.level && row.studyType === query.studyType && ofUnit(row));
  const classes = sumByYear(classRows, (row) => row.classes);
  const registrations = sumByYear(classRows, (row) => row.registrations);
  const sessions = sumByYear(classRows, (row) => row.sessions);
  const onlineSessions = sumByYear(classRows, (row) => row.onlineSessions);

  // Điểm: cộng các hình thức
  const gradeRows = data.grades.filter((row) => matchesFilter(row, query) && ofUnit(row));
  const gradedStudents = sumByYear(gradeRows, (row) => row.gradedStudents);
  const failedStudents = sumByYear(gradeRows, (row) => row.failedStudents);

  // Số của từng thẻ theo năm, năm đầu tiên có số của thẻ
  const firstClassYear = firstYearOf(data.classes);
  const valueRules: Record<LearningCardKey, { firstYear: number; valueOf: (year: number) => number | null }> = {
    openClasses: { firstYear: firstClassYear, valueOf: (year) => classes.get(year) ?? 0 },
    avgClassSize: {
      firstYear: firstClassYear,
      valueOf: (year) => (classes.get(year) ? Math.round(((registrations.get(year) ?? 0) / classes.get(year)!) * 10) / 10 : null),
    },
    onlineRate: {
      firstYear: firstYearOf(data.classes.filter((row) => row.sessions > 0)),
      valueOf: (year) => percentOf(onlineSessions.get(year) ?? 0, sessions.get(year) ?? 0),
    },
    failedStudentRate: { firstYear: firstYearOf(data.grades), valueOf: (year) => percentOf(failedStudents.get(year) ?? 0, gradedStudents.get(year) ?? 0) },
  };
  return keys.map((key) => {
    const card = LEARNING_CARDS.find((learningCard) => learningCard.key === key)!;
    return { ...card, history: yearHistory(valueRules[key].firstYear, query.year, valueRules[key].valueOf) };
  });
}

/**
 * Các phần của vành khuyên: cộng số theo khóa, bỏ phần 0, nhiều trước.
 * @param rows     các dòng đã lọc
 * @param keyOf    khóa của một dòng
 * @param nameOf   tên của một khóa
 * @param countOf  số của một dòng
 * @returns        các phần
 */
function donutItems<Row>(rows: readonly Row[], keyOf: (row: Row) => string, nameOf: (key: string) => string, countOf: (row: Row) => number): StatDonutItem[] {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(keyOf(row), (counts.get(keyOf(row)) ?? 0) + countOf(row));
  return [...counts]
    .filter(([, count]) => count > 0)
    .map(([key, count]) => ({ key, name: nameOf(key), count }))
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name, 'vi'));
}

/**
 * Tên đơn vị theo mã.
 * @param data  số đã gom (danh mục đơn vị)
 * @returns     hàm mã → tên; mã không có trong danh mục thì ghi mã
 */
function unitNamer(data: SchoolLearningData): (unit: string) => string {
  const names = new Map(data.units.map((unit) => [unit.id, unit.name]));
  return (unit) => (unit === NO_UNIT_ID ? NO_UNIT_NAME : (names.get(unit) ?? unit));
}

/**
 * Tab Học tập và đào tạo, trang đầu: ba thẻ của mọi đơn vị, vành khuyên Lượt đăng ký và Lượt rớt theo đơn vị phụ trách.
 * Vành Rớt tô màu theo đơn vị ở vành Đăng ký (cùng đơn vị cùng màu); bấm một đơn vị mở chi tiết đơn vị.
 * @param data   số đã gom từ database trường
 * @param query  Bậc, Hình thức, năm học đang chọn
 * @returns      thẻ và hai vành khuyên
 */
export function learningStatsTab(data: SchoolLearningData, query: StatsQuery): StatsTabResponse {
  const year = Number(query.year.slice(0, 4));
  const nameOf = unitNamer(data);

  // Lượt đăng ký theo đơn vị: dòng đúng Bậc, Hình thức của năm
  const registrationItems = donutItems(
    data.classes.filter((row) => row.level === query.level && row.studyType === query.studyType && row.year === year),
    (row) => row.unit,
    nameOf,
    (row) => row.registrations,
  );

  // Lượt rớt theo đơn vị: cộng các hình thức
  const failItems = donutItems(
    data.grades.filter((row) => matchesFilter(row, query) && row.year === year),
    (row) => row.unit,
    nameOf,
    (row) => row.fails,
  );

  return {
    cards: learningCards(data, query, null, LEARNING_OVERVIEW_CARD_KEYS),
    blocks: [
      {
        kind: 'donut',
        key: 'registrationsByUnit',
        ...LEARNING_DONUTS.registrationsByUnit,
        coloredCount: LEARNING_COLORED_COUNT,
        items: registrationItems,
        opensUnit: true,
      },
      {
        kind: 'donut',
        key: 'failsByUnit',
        ...LEARNING_DONUTS.failsByUnit,
        coloredCount: LEARNING_COLORED_COUNT,
        items: failItems,
        colorKeys: registrationItems.map((item) => item.key),
        opensUnit: true,
      },
    ],
  };
}

/**
 * Tab Học tập và đào tạo, chi tiết một đơn vị phụ trách: bốn thẻ của đơn vị, vành khuyên Học phần được đăng ký nhiều nhất.
 * @param data   số đã gom từ database trường
 * @param query  Bậc, Hình thức, năm học đang chọn
 * @param unit   mã đơn vị
 * @returns      thẻ và một vành khuyên; đơn vị không có số thì thẻ ghi 0 hoặc không có số liệu
 */
export function learningUnitStatsTab(data: SchoolLearningData, query: StatsQuery, unit: string): StatsTabResponse {
  const year = Number(query.year.slice(0, 4));
  const subjectItems = donutItems(
    data.subjects.filter((row) => matchesFilter(row, query) && row.unit === unit && row.year === year),
    (row) => row.name,
    (name) => name,
    (row) => row.registrations,
  );
  return {
    cards: learningCards(
      data,
      query,
      unit,
      LEARNING_CARDS.map((card) => card.key),
    ),
    blocks: [{ kind: 'donut', key: 'topSubjects', ...LEARNING_DONUTS.topSubjects, coloredCount: LEARNING_COLORED_COUNT, items: subjectItems }],
  };
}
