/* Thống kê từ database trường (tab Quy mô, Tốt nghiệp, Học phí, bộ lọc): dựng các câu SELECT gom số cho MỌI Bậc, Hình thức một lần, chuyển dòng kết quả thành SchoolStatsData.
   Câu nhóm SV, câu Còn học, câu có đăng ký gom thêm theo tên ngành (bảng Theo ngành, chi tiết một ngành của tab Quy mô).
   Chỉ đếm tổng (GROUP BY), không lấy thông tin cá nhân. Tên bảng, cột, mã trạng thái lấy từ school-database.json (mục THONG_KE, THONG_TIN_SINH_VIEN, DANG_KY_HOC_PHAN, THONG_TIN_DANH_SACH_THI).
   Năm ghi bằng năm bắt đầu của năm học (vd 2025 = 2025-2026). Phần này không kết nối database, nên test được không cần database trường. */
import {
  SCHOOL_YEAR_START_MONTH,
  UNRECORDED_MAJOR,
  type SchoolStatsData,
  type SchoolStatsMajorYearCount,
  type SchoolStatsStudentGroup,
  type SchoolStatsYearCount,
  type StatsOption,
} from '@ulaw/shared';
import schoolDatabase from './school-database.json';
import { trimmedOrNull } from './school-schedule-query';
import { quoted } from './school-students-query';

const {
  TRANG_THAI_HOC_TABLE: statusTable,
  QUYET_DINH_TABLE: decisionTable,
  SV_QUYET_DINH_TABLE: studentDecisionTable,
  MA_TRANG_THAI: STATUS,
  MA_LOAI_QD_TOT_NGHIEP: GRADUATION_DECISION_TYPE,
  HOC_KY_DAU: FIRST_TERM,
} = schoolDatabase.THONG_KE;
const {
  LOP_SINH_VIEN_TABLE: studentClassTable,
  LOP_SV_TABLE: classTable,
  KHOA_HOC_TABLE: courseTable,
  BAC_DAO_TAO_TABLE: levelTable,
  HINH_THUC_DAO_TAO_TABLE: studyTypeTable,
  NGANH_SV_TABLE: studentMajorTable,
  NGANH_TABLE: majorTable,
} = schoolDatabase.THONG_TIN_SINH_VIEN;
const { DANG_KY_TABLE: registrationTable, LOP_HP_TABLE: classSectionTable, HP_THEO_KY_TABLE: termSubjectTable } = schoolDatabase.DANG_KY_HOC_PHAN;
const { NO_PHI_TABLE: debtTable } = schoolDatabase.THONG_TIN_DANH_SACH_THI;

/** Giá trị cột KetQua của SV còn nợ học phí một lớp học phần, gửi bằng tham số STATS_PARAMETERS.debtResult (có dấu, khoảng trắng). */
export const DEBT_RESULT = debtTable.GIA_TRI_NO;

/** Tên tham số trong các câu SELECT (gửi riêng, không nối vào câu). */
export const STATS_PARAMETERS = {
  /** năm học đang học, vd '2026-2027': trường tạo sẵn dòng trạng thái tới vài năm sau nên chỉ đọc tới năm này */
  currentYear: 'currentYear',
  /** DEBT_RESULT, chỉ câu đếm SV nợ học phí dùng */
  debtResult: 'debtResult',
} as const;

/**
 * Tên cột có bí danh bảng, đã bọc ngoặc vuông.
 * @param tableAlias  bí danh bảng, vd 'status'
 * @param columnName  tên cột, vd 'YearStudy'
 * @returns           vd 'status.[YearStudy]'
 */
export const column = (tableAlias: string, columnName: string) => `${tableAlias}.${quoted(columnName)}`;

/**
 * Một mã của school-database.json viết thẳng vào câu SQL (chữ trong '…'), chỉ nhận chữ, số, gạch dưới.
 * @param code  vd '6', 'HK01'
 * @returns     vd "'6'"
 */
export function codeLiteral(code: string): string {
  if (!/^\w+$/.test(code)) throw new Error(`Mã không hợp lệ trong school-database.json: ${code}`);
  return `'${code}'`;
}

/** Năm bắt đầu của năm học trong cột năm học dạng 'YYYY-YYYY'. */
export const startYearOf = (schoolYearColumn: string) => `CAST(LEFT(${schoolYearColumn}, 4) AS int)`;

/**
 * Khóa (Bậc, Hình thức, năm nhập học) của từng SV: qua lớp sinh hoạt → khóa học. Mỗi SV thuộc đúng một khóa (đã dò: không SV nào có hai khóa).
 * @returns  các dòng FROM … JOIN, bí danh student (MSSV) và course (khóa)
 */
export function studentCourseJoins(): string[] {
  return [
    `FROM ${quoted(studentClassTable.NAME)} AS student`,
    `JOIN ${quoted(classTable.NAME)} AS class ON ${column('class', classTable.COLUMNS.MA_LOP_SV)} = ${column('student', studentClassTable.COLUMNS.MA_LOP_SV)}`,
    `JOIN ${quoted(courseTable.NAME)} AS course ON ${column('course', courseTable.COLUMNS.MA_KHOA)} = ${column('class', classTable.COLUMNS.MA_KHOA)}`,
  ];
}

/** MSSV (bí danh student của studentCourseJoins). */
export const STUDENT_ID = column('student', studentClassTable.COLUMNS.MSSV);

/** Bậc, Hình thức của khóa, để GROUP BY. */
export const COURSE_LEVEL = column('course', courseTable.COLUMNS.MA_BAC);
export const COURSE_STUDY_TYPE = column('course', courseTable.COLUMNS.MA_HINH_THUC);

/**
 * Ngành của từng SV (đi sau studentCourseJoins): mỗi MSSV đúng một dòng ở bảng ngành của SV; LEFT JOIN để SV có mã ngành không có trong danh mục vẫn được đếm.
 * @returns  các dòng LEFT JOIN, bí danh studentMajor, major
 */
function majorJoins(): string[] {
  return [
    `LEFT JOIN ${quoted(studentMajorTable.NAME)} AS studentMajor ON ${column('studentMajor', studentMajorTable.COLUMNS.MSSV)} = ${STUDENT_ID}`,
    `LEFT JOIN ${quoted(majorTable.NAME)} AS major ON ${column('major', majorTable.COLUMNS.MA_NGANH)} = ${column('studentMajor', studentMajorTable.COLUMNS.MA_NGANH)}`,
  ];
}

/** Tên ngành đã bỏ khoảng trắng hai đầu, để GROUP BY (gom theo tên vì nhiều mã ngành trùng tên); NULL = không có trong danh mục. */
export const MAJOR_NAME = `LTRIM(RTRIM(${column('major', majorTable.COLUMNS.TEN_NGANH)}))`;

/**
 * NĂM TỐT NGHIỆP của SV, một chỗ duy nhất, dùng chung cho thẻ SV tốt nghiệp (Quy mô) và tab Tốt nghiệp:
 * năm học của quyết định công nhận tốt nghiệp (ngày kí, năm học bắt đầu tháng 8); không có quyết định thì năm học có trạng thái Tốt nghiệp
 * lần đầu, lùi 1 năm nếu lần đầu ở học kỳ đầu (trường ghi trạng thái từ học kỳ sau khi tốt nghiệp); không có cả hai thì NULL (chưa tốt nghiệp).
 * @param decisionYear      biểu thức năm của quyết định (NULL khi không có)
 * @param firstStatusTerm   biểu thức 'YYYY-YYYY|HKxx' của lần đầu có trạng thái Tốt nghiệp (NULL khi không có)
 * @returns                 biểu thức năm tốt nghiệp
 */
export function graduationYearSql(decisionYear: string, firstStatusTerm: string): string {
  const statusYear = `${startYearOf(firstStatusTerm)} - CASE WHEN SUBSTRING(${firstStatusTerm}, 11, 4) = ${codeLiteral(FIRST_TERM)} THEN 1 ELSE 0 END`;
  return `COALESCE(${decisionYear}, ${statusYear})`;
}

/** Một dòng của câu nhóm SV. */
export interface SchoolStudentGroupRow {
  level: string | null;
  studyType: string | null;
  major: string | null;
  enrollYear: number | null;
  graduatedYear: number | null;
  droppedYear: number | null;
  pausedYear: number | null;
  count: number;
}

/**
 * Dựng câu nhóm SV: đếm SV theo Bậc, Hình thức, ngành, năm nhập học, năm tốt nghiệp, năm lần đầu thôi học, năm lần đầu nghỉ học tạm thời.
 * @returns  câu SELECT, cột đặt tên theo SchoolStudentGroupRow
 */
export function buildStudentGroupsQuery(): string {
  const decisionSignDate = column('decision', decisionTable.COLUMNS.NGAY_KY);
  const statusId = column('status', statusTable.COLUMNS.MA_TRANG_THAI);
  const statusYear = column('status', statusTable.COLUMNS.NAM_HOC);
  const statusTerm = column('status', statusTable.COLUMNS.HOC_KY);
  const dropCodes = STATUS.THOI_HOC.map(codeLiteral).join(', ');
  const graduationYear = graduationYearSql('decided.graduatedYear', 'statuses.firstGraduated');
  const droppedYear = startYearOf('statuses.firstDropped');
  const pausedYear = startYearOf('statuses.firstPaused');
  return [
    // Năm học của quyết định công nhận tốt nghiệp đầu tiên của từng SV
    'WITH decided AS (',
    `  SELECT ${column('studentDecision', studentDecisionTable.COLUMNS.MSSV)} AS studentId,`,
    `    MIN(YEAR(${decisionSignDate}) - CASE WHEN MONTH(${decisionSignDate}) < ${SCHOOL_YEAR_START_MONTH} THEN 1 ELSE 0 END) AS graduatedYear`,
    `  FROM ${quoted(studentDecisionTable.NAME)} AS studentDecision`,
    `  JOIN ${quoted(decisionTable.NAME)} AS decision ON ${column('decision', decisionTable.COLUMNS.SO_QUYET_DINH)} = ${column('studentDecision', studentDecisionTable.COLUMNS.SO_QUYET_DINH)}`,
    `  WHERE ${column('decision', decisionTable.COLUMNS.MA_LOAI)} = ${Number(GRADUATION_DECISION_TYPE)}`,
    `  GROUP BY ${column('studentDecision', studentDecisionTable.COLUMNS.MSSV)}`,
    '),',
    // Lần đầu có từng trạng thái của từng SV (tốt nghiệp kèm học kỳ, để biết có lùi năm không)
    'statuses AS (',
    `  SELECT ${column('status', statusTable.COLUMNS.MSSV)} AS studentId,`,
    `    MIN(CASE WHEN ${statusId} = ${codeLiteral(STATUS.TOT_NGHIEP)} THEN ${statusYear} + '|' + ${statusTerm} END) AS firstGraduated,`,
    `    MIN(CASE WHEN ${statusId} IN (${dropCodes}) THEN ${statusYear} END) AS firstDropped,`,
    `    MIN(CASE WHEN ${statusId} = ${codeLiteral(STATUS.NGHI_HOC_TAM_THOI)} THEN ${statusYear} END) AS firstPaused`,
    `  FROM ${quoted(statusTable.NAME)} AS status`,
    `  WHERE ${statusId} IN (${codeLiteral(STATUS.TOT_NGHIEP)}, ${dropCodes}, ${codeLiteral(STATUS.NGHI_HOC_TAM_THOI)}) AND ${statusYear} <= @${STATS_PARAMETERS.currentYear}`,
    `  GROUP BY ${column('status', statusTable.COLUMNS.MSSV)}`,
    ')',
    // Đếm SV theo khóa và các năm trên
    'SELECT',
    `  ${COURSE_LEVEL} AS level, ${COURSE_STUDY_TYPE} AS studyType, ${MAJOR_NAME} AS major, ${column('course', courseTable.COLUMNS.NAM_NHAP_HOC)} AS enrollYear,`,
    `  ${graduationYear} AS graduatedYear, ${droppedYear} AS droppedYear, ${pausedYear} AS pausedYear, COUNT(*) AS count`,
    ...studentCourseJoins(),
    ...majorJoins(),
    `LEFT JOIN decided ON decided.studentId = ${STUDENT_ID}`,
    `LEFT JOIN statuses ON statuses.studentId = ${STUDENT_ID}`,
    `GROUP BY ${COURSE_LEVEL}, ${COURSE_STUDY_TYPE}, ${MAJOR_NAME}, ${column('course', courseTable.COLUMNS.NAM_NHAP_HOC)}, ${graduationYear}, ${droppedYear}, ${pausedYear}`,
  ].join('\n');
}

/** Một dòng của câu đếm SV theo năm học. */
export interface SchoolYearCountRow {
  level: string | null;
  studyType: string | null;
  year: number | null;
  count: number;
}

/** Một dòng của câu đếm SV theo năm học có gom theo ngành. */
export interface SchoolMajorYearCountRow extends SchoolYearCountRow {
  major: string | null;
}

/**
 * Dựng câu đếm SV có trạng thái Còn học, theo Bậc, Hình thức, ngành, năm học.
 * @returns  câu SELECT, cột đặt tên theo SchoolMajorYearCountRow
 */
export function buildStudyingQuery(): string {
  const statusYear = column('status', statusTable.COLUMNS.NAM_HOC);
  return [
    `SELECT ${COURSE_LEVEL} AS level, ${COURSE_STUDY_TYPE} AS studyType, ${MAJOR_NAME} AS major, ${startYearOf(statusYear)} AS year,`,
    `  COUNT(DISTINCT ${STUDENT_ID}) AS count`,
    ...studentCourseJoins(),
    ...majorJoins(),
    `JOIN ${quoted(statusTable.NAME)} AS status ON ${column('status', statusTable.COLUMNS.MSSV)} = ${STUDENT_ID}`,
    `WHERE ${column('status', statusTable.COLUMNS.MA_TRANG_THAI)} = ${codeLiteral(STATUS.CON_HOC)} AND ${statusYear} <= @${STATS_PARAMETERS.currentYear}`,
    `GROUP BY ${COURSE_LEVEL}, ${COURSE_STUDY_TYPE}, ${MAJOR_NAME}, ${startYearOf(statusYear)}`,
  ].join('\n');
}

/**
 * Dựng câu đếm SV đăng ký ít nhất 1 lớp học phần, theo Bậc, Hình thức, ngành, năm học.
 * @returns  câu SELECT, cột đặt tên theo SchoolMajorYearCountRow
 */
export function buildRegisteredQuery(): string {
  const termYear = column('termSubject', termSubjectTable.COLUMNS.NAM_HOC);
  return [
    `SELECT ${COURSE_LEVEL} AS level, ${COURSE_STUDY_TYPE} AS studyType, ${MAJOR_NAME} AS major, ${startYearOf(termYear)} AS year,`,
    `  COUNT(DISTINCT ${STUDENT_ID}) AS count`,
    ...studentCourseJoins(),
    ...majorJoins(),
    `JOIN ${quoted(registrationTable.NAME)} AS registration ON ${column('registration', registrationTable.COLUMNS.MSSV)} = ${STUDENT_ID}`,
    `JOIN ${quoted(classSectionTable.NAME)} AS section ON ${column('section', classSectionTable.COLUMNS.MA_LOP_HP)} = ${column('registration', registrationTable.COLUMNS.MA_LOP_HP)}`,
    `JOIN ${quoted(termSubjectTable.NAME)} AS termSubject ON ${column('termSubject', termSubjectTable.COLUMNS.MA_HP_THEO_KY)} = ${column('section', classSectionTable.COLUMNS.MA_HP_THEO_KY)}`,
    `WHERE ${termYear} <= @${STATS_PARAMETERS.currentYear}`,
    `GROUP BY ${COURSE_LEVEL}, ${COURSE_STUDY_TYPE}, ${MAJOR_NAME}, ${startYearOf(termYear)}`,
  ].join('\n');
}

/**
 * Dựng câu đếm SV còn nợ học phí ít nhất 1 lớp học phần, theo Bậc, Hình thức, năm học của lớp học phần.
 * Không đếm SV có trạng thái mới nhất (tới năm học đang học) là nghỉ học tạm thời hoặc thôi học: trường không xóa dòng nợ của các bạn này.
 * @returns  câu SELECT, cột đặt tên theo SchoolYearCountRow; cần tham số currentYear, debtResult
 */
export function buildDebtorsQuery(): string {
  const termYear = column('termSubject', termSubjectTable.COLUMNS.NAM_HOC);
  const debtResult = (tableAlias: string) => `LTRIM(RTRIM(${column(tableAlias, debtTable.COLUMNS.KET_QUA)})) = @${STATS_PARAMETERS.debtResult}`;
  const notStudyingCodes = [STATUS.NGHI_HOC_TAM_THOI, ...STATUS.THOI_HOC].map(codeLiteral).join(', ');
  return [
    // Trạng thái mới nhất của từng SV có nợ (học kỳ cuối của năm cuối, không quá năm học đang học)
    'WITH latestStatus AS (',
    '  SELECT studentId, statusId FROM (',
    `    SELECT ${column('status', statusTable.COLUMNS.MSSV)} AS studentId, ${column('status', statusTable.COLUMNS.MA_TRANG_THAI)} AS statusId,`,
    `      ROW_NUMBER() OVER (PARTITION BY ${column('status', statusTable.COLUMNS.MSSV)} ORDER BY ${column('status', statusTable.COLUMNS.NAM_HOC)} DESC, ${column('status', statusTable.COLUMNS.HOC_KY)} DESC) AS rowNumber`,
    `    FROM ${quoted(statusTable.NAME)} AS status`,
    `    WHERE ${column('status', statusTable.COLUMNS.NAM_HOC)} <= @${STATS_PARAMETERS.currentYear}`,
    `      AND ${column('status', statusTable.COLUMNS.MSSV)} IN (SELECT ${column('anyDebt', debtTable.COLUMNS.MSSV)} FROM ${quoted(debtTable.NAME)} AS anyDebt WHERE ${debtResult('anyDebt')})`,
    '  ) AS ranked',
    '  WHERE rowNumber = 1',
    ')',
    // Đếm SV khác nhau theo khóa và năm học của lớp học phần còn nợ
    `SELECT ${COURSE_LEVEL} AS level, ${COURSE_STUDY_TYPE} AS studyType, ${startYearOf(termYear)} AS year,`,
    `  COUNT(DISTINCT ${STUDENT_ID}) AS count`,
    ...studentCourseJoins(),
    `JOIN ${quoted(debtTable.NAME)} AS debt ON ${column('debt', debtTable.COLUMNS.MSSV)} = ${STUDENT_ID}`,
    `JOIN ${quoted(classSectionTable.NAME)} AS section ON ${column('section', classSectionTable.COLUMNS.MA_LOP_HP)} = ${column('debt', debtTable.COLUMNS.MA_LOP_HP)}`,
    `JOIN ${quoted(termSubjectTable.NAME)} AS termSubject ON ${column('termSubject', termSubjectTable.COLUMNS.MA_HP_THEO_KY)} = ${column('section', classSectionTable.COLUMNS.MA_HP_THEO_KY)}`,
    `LEFT JOIN latestStatus ON latestStatus.studentId = ${STUDENT_ID}`,
    `WHERE ${debtResult('debt')} AND ${termYear} <= @${STATS_PARAMETERS.currentYear}`,
    `  AND (latestStatus.statusId IS NULL OR latestStatus.statusId NOT IN (${notStudyingCodes}))`,
    `GROUP BY ${COURSE_LEVEL}, ${COURSE_STUDY_TYPE}, ${startYearOf(termYear)}`,
  ].join('\n');
}

/** Một dòng của câu danh mục Bậc / Hình thức. */
export interface SchoolOptionRow {
  id: string | null;
  name: string | null;
}

/**
 * Dựng câu danh mục Bậc đào tạo.
 * @returns  câu SELECT, cột id, name
 */
export function buildLevelsQuery(): string {
  return `SELECT ${quoted(levelTable.COLUMNS.MA_BAC)} AS id, ${quoted(levelTable.COLUMNS.TEN_BAC)} AS name FROM ${quoted(levelTable.NAME)}`;
}

/**
 * Dựng câu danh mục Hình thức đào tạo.
 * @returns  câu SELECT, cột id, name
 */
export function buildStudyTypesQuery(): string {
  return `SELECT ${quoted(studyTypeTable.COLUMNS.MA_HINH_THUC)} AS id, ${quoted(studyTypeTable.COLUMNS.TEN_HINH_THUC)} AS name FROM ${quoted(studyTypeTable.NAME)}`;
}

/**
 * Bỏ dòng danh mục thiếu mã, tên; theo tên.
 * @param rows  dòng của câu danh mục
 * @returns     các lựa chọn, theo tên tiếng Việt
 */
export function toOptions(rows: readonly SchoolOptionRow[]): StatsOption[] {
  return rows
    .map((row) => ({ id: trimmedOrNull(row.id), name: trimmedOrNull(row.name) }))
    .filter((option): option is StatsOption => option.id !== null && option.name !== null)
    .sort((left, right) => left.name.localeCompare(right.name, 'vi'));
}

/**
 * Bỏ khoảng trắng của Bậc, Hình thức; dòng thiếu thì null.
 * @param row  dòng có level, studyType
 * @returns    Bậc, Hình thức đã gọt, hoặc null
 */
export function courseOf(row: { level: string | null; studyType: string | null }): { level: string; studyType: string } | null {
  const level = trimmedOrNull(row.level);
  const studyType = trimmedOrNull(row.studyType);
  return level !== null && studyType !== null ? { level, studyType } : null;
}

/**
 * Tên ngành của một dòng: bỏ khoảng trắng; không có trong danh mục thì UNRECORDED_MAJOR.
 * @param row  dòng có major
 * @returns    tên ngành
 */
function majorOf(row: { major: string | null }): string {
  return trimmedOrNull(row.major) ?? UNRECORDED_MAJOR;
}

/**
 * Chuyển dòng các câu thành SchoolStatsData; bỏ dòng thiếu Bậc, Hình thức, năm.
 * @param rows  dòng của các câu: levels, studyTypes, studentGroups, studying, registered, debtors
 * @returns     số đã gom cho mọi Bậc, Hình thức
 */
export function toSchoolStatsData(rows: {
  levels: readonly SchoolOptionRow[];
  studyTypes: readonly SchoolOptionRow[];
  studentGroups: readonly SchoolStudentGroupRow[];
  studying: readonly SchoolMajorYearCountRow[];
  registered: readonly SchoolMajorYearCountRow[];
  debtors: readonly SchoolYearCountRow[];
}): SchoolStatsData {
  // Nhóm SV
  const students: SchoolStatsStudentGroup[] = rows.studentGroups.flatMap((row) => {
    const course = courseOf(row);
    if (!course || row.enrollYear === null) return [];
    return [
      {
        ...course,
        major: majorOf(row),
        enrollYear: row.enrollYear,
        graduatedYear: row.graduatedYear,
        droppedYear: row.droppedYear,
        pausedYear: row.pausedYear,
        count: row.count,
      },
    ];
  });

  // Số theo năm học; có ngành thì kèm tên ngành
  const toYearCounts = (yearRows: readonly SchoolYearCountRow[]): SchoolStatsYearCount[] =>
    yearRows.flatMap((row) => {
      const course = courseOf(row);
      return course && row.year !== null ? [{ ...course, year: row.year, count: row.count }] : [];
    });
  const toMajorYearCounts = (yearRows: readonly SchoolMajorYearCountRow[]): SchoolStatsMajorYearCount[] =>
    yearRows.flatMap((row) => {
      const course = courseOf(row);
      return course && row.year !== null ? [{ ...course, major: majorOf(row), year: row.year, count: row.count }] : [];
    });

  return {
    levels: toOptions(rows.levels),
    studyTypes: toOptions(rows.studyTypes),
    students,
    studying: toMajorYearCounts(rows.studying),
    registered: toMajorYearCounts(rows.registered),
    debtors: toYearCounts(rows.debtors),
  };
}
