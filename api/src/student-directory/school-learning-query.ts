/* Thống kê từ database trường, tab Học tập và đào tạo: dựng các câu SELECT gom số cho MỌI Bậc, Hình thức, năm học, đơn vị phụ trách một lần,
   chuyển dòng kết quả thành SchoolLearningData. Chỉ đếm tổng (GROUP BY), không lấy thông tin cá nhân.
   Tên bảng, cột lấy từ school-database.json (THONG_KE.HOC_TAP, DANG_KY_HOC_PHAN, DIEM, LICH_TOAN_TRUONG, LICH_HOC.PHONG_TRUC_TUYEN).
   Lọc Bậc, Hình thức qua khóa của SV đăng ký / có điểm, như tab Quy mô. Phần này không kết nối database, nên test được không cần database trường. */
import { NO_UNIT_ID, type SchoolLearningData, type StatsOption } from '@ulaw/shared';
import schoolDatabase from './school-database.json';
import { trimmedOrNull } from './school-schedule-query';
import {
  COURSE_LEVEL,
  COURSE_STUDY_TYPE,
  STATS_PARAMETERS,
  STUDENT_ID,
  codeLiteral,
  column,
  startYearOf,
  studentCourseJoins,
  toOptions,
  type SchoolOptionRow,
} from './school-stats-query';
import { quoted } from './school-students-query';

const { DON_VI_TABLE: unitTable, HOC_PHAN_TABLE: subjectTable, DIEM_ROT: FAIL_LETTER, DIEM_CO_KET_QUA: GRADED_LETTERS } = schoolDatabase.THONG_KE.HOC_TAP;
const { DANG_KY_TABLE: registrationTable, LOP_HP_TABLE: classSectionTable, HP_THEO_KY_TABLE: termSubjectTable } = schoolDatabase.DANG_KY_HOC_PHAN;
const { DIEM_MON_TABLE: markTable } = schoolDatabase.DIEM;
const { BUOI_HOC_VIEW: sessionView } = schoolDatabase.LICH_TOAN_TRUONG;
const ONLINE_ROOM_NAMES: readonly string[] = schoolDatabase.LICH_HOC.PHONG_TRUC_TUYEN.TEN_PHONG;

/** Năm học của học phần theo kỳ (bí danh termSubject), cột và năm bắt đầu. */
const TERM_YEAR = column('termSubject', termSubjectTable.COLUMNS.NAM_HOC);
const TERM_START_YEAR = startYearOf(TERM_YEAR);
/** Đơn vị phụ trách, tên học phần (bí danh subject). */
const SUBJECT_UNIT = column('subject', subjectTable.COLUMNS.MA_DON_VI);
const SUBJECT_NAME = `LTRIM(RTRIM(${column('subject', subjectTable.COLUMNS.TEN_HOC_PHAN)}))`;

/**
 * Nối học phần theo kỳ (đã có bí danh termSubject) tới học phần (subject): đơn vị phụ trách, tên.
 * @returns  dòng JOIN
 */
const subjectJoin = () =>
  `JOIN ${quoted(subjectTable.NAME)} AS subject ON ${column('subject', subjectTable.COLUMNS.MA_HOC_PHAN)} = ${column('termSubject', termSubjectTable.COLUMNS.MA_MON)}`;

/**
 * Các dòng FROM … JOIN từ SV (khóa) tới lượt đăng ký, lớp học phần, học phần theo kỳ, học phần; chỉ năm học tới năm đang học.
 * @returns  các dòng FROM, JOIN, WHERE; bí danh registration, section, termSubject, subject
 */
function registrationJoins(): string[] {
  return [
    ...studentCourseJoins(),
    `JOIN ${quoted(registrationTable.NAME)} AS registration ON ${column('registration', registrationTable.COLUMNS.MSSV)} = ${STUDENT_ID}`,
    `JOIN ${quoted(classSectionTable.NAME)} AS section ON ${column('section', classSectionTable.COLUMNS.MA_LOP_HP)} = ${column('registration', registrationTable.COLUMNS.MA_LOP_HP)}`,
    `JOIN ${quoted(termSubjectTable.NAME)} AS termSubject ON ${column('termSubject', termSubjectTable.COLUMNS.MA_HP_THEO_KY)} = ${column('section', classSectionTable.COLUMNS.MA_HP_THEO_KY)}`,
    subjectJoin(),
    `WHERE ${TERM_YEAR} <= @${STATS_PARAMETERS.currentYear}`,
  ];
}

/** Một dòng của câu lớp học phần. */
export interface SchoolLearningClassRow {
  level: string | null;
  /** '' = mọi hình thức */
  studyType: string | null;
  year: number | null;
  unit: string | null;
  classes: number;
  registrations: number;
  sessions: number;
  onlineSessions: number;
}

/**
 * Dựng câu lớp học phần: theo Bậc, Hình thức (thêm dòng mọi hình thức ''), năm học, đơn vị phụ trách, đếm lớp học phần có SV đăng ký,
 * lượt đăng ký, buổi học và buổi ở phòng trực tuyến của các lớp đó.
 * @returns  câu SELECT, cột đặt tên theo SchoolLearningClassRow
 */
export function buildLearningClassesQuery(): string {
  const classId = column('registration', registrationTable.COLUMNS.MA_LOP_HP);
  const sessionClass = column('session', sessionView.COLUMNS.MA_LOP_HP);
  const onlineRooms = ONLINE_ROOM_NAMES.map(codeLiteral).join(', ');
  return [
    // Lượt đăng ký của từng lớp học phần theo Bậc, Hình thức
    'WITH perStudyType AS (',
    `  SELECT ${COURSE_LEVEL} AS level, ${COURSE_STUDY_TYPE} AS studyType, ${TERM_START_YEAR} AS year, ${SUBJECT_UNIT} AS unit, ${classId} AS classId,`,
    '    COUNT(*) AS registrations',
    ...registrationJoins().map((line) => `  ${line}`),
    `  GROUP BY ${COURSE_LEVEL}, ${COURSE_STUDY_TYPE}, ${TERM_START_YEAR}, ${SUBJECT_UNIT}, ${classId}`,
    '),',
    // Thêm dòng mọi hình thức: lớp có SV nhiều hình thức chỉ đếm một lần
    'perClass AS (',
    '  SELECT level, studyType, year, unit, classId, registrations FROM perStudyType',
    "  UNION ALL SELECT level, '', year, unit, classId, SUM(registrations) FROM perStudyType GROUP BY level, year, unit, classId",
    '),',
    // Buổi học và buổi ở phòng trực tuyến của từng lớp học phần
    'sessions AS (',
    `  SELECT ${sessionClass} AS classId, COUNT(*) AS total,`,
    `    SUM(CASE WHEN LTRIM(RTRIM(${column('session', sessionView.COLUMNS.PHONG)})) IN (${onlineRooms}) THEN 1 ELSE 0 END) AS online`,
    `  FROM ${quoted(sessionView.NAME)} AS session`,
    `  GROUP BY ${sessionClass}`,
    ')',
    'SELECT perClass.level, perClass.studyType, perClass.year, perClass.unit, COUNT(*) AS classes, SUM(perClass.registrations) AS registrations,',
    '  SUM(ISNULL(sessions.total, 0)) AS sessions, SUM(ISNULL(sessions.online, 0)) AS onlineSessions',
    'FROM perClass LEFT JOIN sessions ON sessions.classId = perClass.classId',
    'GROUP BY perClass.level, perClass.studyType, perClass.year, perClass.unit',
  ].join('\n');
}

/** Một dòng của câu điểm. */
export interface SchoolLearningGradeRow {
  level: string | null;
  studyType: string | null;
  year: number | null;
  unit: string | null;
  fails: number;
  gradedStudents: number;
  failedStudents: number;
}

/**
 * Dựng câu điểm: theo Bậc, Hình thức, năm học, đơn vị phụ trách, đếm lượt rớt, SV có điểm, SV rớt ít nhất 1 học phần.
 * Chỉ tính điểm chữ có kết quả (chưa có điểm, điểm đặc biệt I, R, M, T không tính); rớt là điểm chữ F của trường.
 * @returns  câu SELECT, cột đặt tên theo SchoolLearningGradeRow
 */
export function buildLearningGradesQuery(): string {
  const letter = column('mark', markTable.COLUMNS.DIEM_CHU);
  const studentId = column('mark', markTable.COLUMNS.MSSV);
  const isFail = `${letter} = ${codeLiteral(FAIL_LETTER)}`;
  // Điểm chữ có dấu + (vd B+) nên không qua codeLiteral: kiểm riêng chỉ gồm chữ hoa và +
  const gradedLetters = GRADED_LETTERS.map((gradeLetter) => {
    if (!/^[A-Z]\+?$/.test(gradeLetter)) throw new Error(`Điểm chữ không hợp lệ trong school-database.json: ${gradeLetter}`);
    return `'${gradeLetter}'`;
  }).join(', ');
  return [
    `SELECT ${COURSE_LEVEL} AS level, ${COURSE_STUDY_TYPE} AS studyType, ${TERM_START_YEAR} AS year, ${SUBJECT_UNIT} AS unit,`,
    `  SUM(CASE WHEN ${isFail} THEN 1 ELSE 0 END) AS fails, COUNT(DISTINCT ${studentId}) AS gradedStudents,`,
    `  COUNT(DISTINCT CASE WHEN ${isFail} THEN ${studentId} END) AS failedStudents`,
    ...studentCourseJoins(),
    `JOIN ${quoted(markTable.NAME)} AS mark ON ${studentId} = ${STUDENT_ID}`,
    `JOIN ${quoted(termSubjectTable.NAME)} AS termSubject ON ${column('termSubject', termSubjectTable.COLUMNS.MA_HP_THEO_KY)} = ${column('mark', markTable.COLUMNS.MA_HP_THEO_KY)}`,
    subjectJoin(),
    `WHERE ${TERM_YEAR} <= @${STATS_PARAMETERS.currentYear} AND ${letter} IN (${gradedLetters})`,
    `GROUP BY ${COURSE_LEVEL}, ${COURSE_STUDY_TYPE}, ${TERM_START_YEAR}, ${SUBJECT_UNIT}`,
  ].join('\n');
}

/** Một dòng của câu lượt đăng ký theo học phần. */
export interface SchoolLearningSubjectRow {
  level: string | null;
  studyType: string | null;
  year: number | null;
  unit: string | null;
  name: string | null;
  registrations: number;
}

/**
 * Dựng câu lượt đăng ký theo học phần: theo Bậc, Hình thức, năm học, đơn vị phụ trách, tên học phần (cùng tên nhiều mã thì gom).
 * @returns  câu SELECT, cột đặt tên theo SchoolLearningSubjectRow
 */
export function buildLearningSubjectsQuery(): string {
  return [
    `SELECT ${COURSE_LEVEL} AS level, ${COURSE_STUDY_TYPE} AS studyType, ${TERM_START_YEAR} AS year, ${SUBJECT_UNIT} AS unit, ${SUBJECT_NAME} AS name,`,
    '  COUNT(*) AS registrations',
    ...registrationJoins(),
    `GROUP BY ${COURSE_LEVEL}, ${COURSE_STUDY_TYPE}, ${TERM_START_YEAR}, ${SUBJECT_UNIT}, ${SUBJECT_NAME}`,
  ].join('\n');
}

/**
 * Dựng câu danh mục đơn vị: chỉ mã, tên (bảng có cột cán bộ, email).
 * @returns  câu SELECT, cột id, name
 */
export function buildUnitsQuery(): string {
  return `SELECT ${quoted(unitTable.COLUMNS.MA_DON_VI)} AS id, ${quoted(unitTable.COLUMNS.TEN_DON_VI)} AS name FROM ${quoted(unitTable.NAME)}`;
}

/**
 * Phần chung của một dòng: Bậc, Hình thức ('' giữ nguyên = mọi hình thức), năm, đơn vị (trống thì NO_UNIT_ID).
 * @param row  dòng có level, studyType, year, unit
 * @returns    đã gọt; thiếu Bậc, Hình thức hoặc năm thì null
 */
function keyOf(row: { level: string | null; studyType: string | null; year: number | null; unit: string | null }) {
  const level = trimmedOrNull(row.level);
  const studyType = row.studyType === '' ? '' : trimmedOrNull(row.studyType);
  return level !== null && studyType !== null && row.year !== null ? { level, studyType, year: row.year, unit: trimmedOrNull(row.unit) ?? NO_UNIT_ID } : null;
}

/**
 * Chuyển dòng các câu thành SchoolLearningData; bỏ dòng thiếu Bậc, Hình thức, năm.
 * @param rows  dòng của các câu: units, classes, grades, subjects
 * @returns     số đã gom cho mọi Bậc, Hình thức
 */
export function toSchoolLearningData(rows: {
  units: readonly SchoolOptionRow[];
  classes: readonly SchoolLearningClassRow[];
  grades: readonly SchoolLearningGradeRow[];
  subjects: readonly SchoolLearningSubjectRow[];
}): SchoolLearningData {
  const units: StatsOption[] = toOptions(rows.units);
  return {
    units,
    classes: rows.classes.flatMap((row) => {
      const key = keyOf(row);
      return key ? [{ ...key, classes: row.classes, registrations: row.registrations, sessions: row.sessions, onlineSessions: row.onlineSessions }] : [];
    }),
    grades: rows.grades.flatMap((row) => {
      const key = keyOf(row);
      return key ? [{ ...key, fails: row.fails, gradedStudents: row.gradedStudents, failedStudents: row.failedStudents }] : [];
    }),
    subjects: rows.subjects.flatMap((row) => {
      const key = keyOf(row);
      const name = trimmedOrNull(row.name);
      return key && name !== null ? [{ ...key, name, registrations: row.registrations }] : [];
    }),
  };
}
