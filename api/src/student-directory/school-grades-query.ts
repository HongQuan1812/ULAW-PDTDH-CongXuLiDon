/* Tra điểm trong database trường theo MSSV: dựng câu SELECT (điểm từng môn, GPA tích lũy, GPA từng học kỳ), chuyển dòng kết quả thành GradesResponse.
   Tên bảng, cột lấy từ school-database.json (mục DIEM), không chép lại ở đây.
   Phần này không kết nối database, nên test được không cần database trường. */
import { compareTerms, type GradesResponse, type OverallGpa, type SubjectGrade, type TermGpa } from '@ulaw/shared';
import schoolDatabase from './school-database.json';
import { studentParameter, trimmedOrNull } from './school-schedule-query';
import { quoted } from './school-students-query';

const {
  DIEM_MON_TABLE: markTable,
  HP_THEO_KY_TABLE: studyUnitTable,
  MON_HOC_TABLE: subjectTable,
  GPA_TONG_TABLE: overallTable,
  GPA_HOC_KY_TABLE: termTable,
} = schoolDatabase.DIEM;

/** Một dòng điểm môn; database trường có thể trả null ở mọi cột, cột điểm là chuỗi. */
export interface SchoolSubjectGradeRow {
  studentId: string | null;
  studyUnitId: string | null;
  /** vd '8.5', '', 'I' */
  mark10: string | null;
  /** vd '3.5' */
  mark4: string | null;
  /** vd 'B+', 'P', 'F' */
  letter: string | null;
  passed: boolean | null;
  subjectId: string | null;
  subjectName: string | null;
  credits: number | null;
  schoolYear: string | null;
  term: string | null;
}

/** Một dòng GPA tích lũy (mỗi chương trình đào tạo một dòng). */
export interface SchoolOverallGpaRow {
  programId: string | null;
  gpa4: number | null;
  gpa10: number | null;
  credits: number | null;
  /** mssql đọc datetime ra Date */
  updatedAt: Date | null;
}

/** Một dòng GPA học kỳ (mỗi chương trình đào tạo một dòng mỗi học kỳ). */
export interface SchoolTermGpaRow {
  programId: string | null;
  schoolYear: string | null;
  term: string | null;
  gpa4: number | null;
  gpa10: number | null;
  credits: number | null;
}

/** Ba câu SELECT của điểm, cột đặt tên theo các kiểu dòng ở trên. */
export interface GradesQueries {
  subjects: string;
  overall: string;
  terms: string;
}

/**
 * Dựng các câu SELECT điểm của các MSSV @student0, @student1…
 * @param studentCount  số MSSV (ít nhất 1)
 * @returns             câu điểm từng môn, GPA tích lũy, GPA từng học kỳ
 */
export function buildGradesQueries(studentCount: number): GradesQueries {
  const column = (tableAlias: string, columnName: string) => `${tableAlias}.${quoted(columnName)}`;
  const studentParameters = Array.from({ length: studentCount }, (_unused, index) => `@${studentParameter(index)}`).join(', ');
  const markColumn = (key: keyof typeof markTable.COLUMNS) => column('mark', markTable.COLUMNS[key]);
  const overallColumn = (key: keyof typeof overallTable.COLUMNS) => column('overall', overallTable.COLUMNS[key]);
  const termColumn = (key: keyof typeof termTable.COLUMNS) => column('termGpa', termTable.COLUMNS[key]);

  // Điểm từng môn kèm năm học, học kỳ, tên môn, tín chỉ
  const subjects = [
    'SELECT',
    `  ${markColumn('MSSV')} AS studentId,`,
    `  ${markColumn('MA_HP_THEO_KY')} AS studyUnitId,`,
    `  ${markColumn('DIEM_10')} AS mark10,`,
    `  ${markColumn('DIEM_4')} AS mark4,`,
    `  ${markColumn('DIEM_CHU')} AS letter,`,
    `  ${markColumn('DAT')} AS passed,`,
    `  ${column('studyUnit', studyUnitTable.COLUMNS.MA_MON)} AS subjectId,`,
    `  ${column('subject', subjectTable.COLUMNS.TEN_MON)} AS subjectName,`,
    `  ${column('subject', subjectTable.COLUMNS.SO_TIN_CHI)} AS credits,`,
    `  ${column('studyUnit', studyUnitTable.COLUMNS.NAM_HOC)} AS schoolYear,`,
    `  ${column('studyUnit', studyUnitTable.COLUMNS.HOC_KY)} AS term`,
    `FROM ${quoted(markTable.NAME)} AS mark`,
    `LEFT JOIN ${quoted(studyUnitTable.NAME)} AS studyUnit ON ${column('studyUnit', studyUnitTable.COLUMNS.MA_HP_THEO_KY)} = ${markColumn('MA_HP_THEO_KY')}`,
    `LEFT JOIN ${quoted(subjectTable.NAME)} AS subject ON ${column('subject', subjectTable.COLUMNS.MA_MON)} = ${column('studyUnit', studyUnitTable.COLUMNS.MA_MON)}`,
    `WHERE ${markColumn('MSSV')} IN (${studentParameters})`,
  ].join('\n');

  // GPA tích lũy, mọi chương trình đào tạo (chọn chương trình chính ở toGrades)
  const overall = [
    'SELECT',
    `  ${overallColumn('MA_CHUONG_TRINH')} AS programId,`,
    `  ${overallColumn('GPA_4')} AS gpa4,`,
    `  ${overallColumn('GPA_10')} AS gpa10,`,
    `  ${overallColumn('TIN_CHI_TICH_LUY')} AS credits,`,
    `  ${overallColumn('NGAY_CAP_NHAT')} AS updatedAt`,
    `FROM ${quoted(overallTable.NAME)} AS overall`,
    `WHERE ${overallColumn('MSSV')} IN (${studentParameters})`,
  ].join('\n');

  // GPA từng học kỳ, mọi chương trình đào tạo
  const terms = [
    'SELECT',
    `  ${termColumn('MA_CHUONG_TRINH')} AS programId,`,
    `  ${termColumn('NAM_HOC')} AS schoolYear,`,
    `  ${termColumn('HOC_KY')} AS term,`,
    `  ${termColumn('GPA_4')} AS gpa4,`,
    `  ${termColumn('GPA_10')} AS gpa10,`,
    `  ${termColumn('TIN_CHI')} AS credits`,
    `FROM ${quoted(termTable.NAME)} AS termGpa`,
    `WHERE ${termColumn('MSSV')} IN (${studentParameters})`,
  ].join('\n');

  return { subjects, overall, terms };
}

/**
 * Đọc một cột điểm dạng chuỗi.
 * @param mark  vd '8.5', '8.45', '', 'I', null
 * @returns     số; trống hoặc không phải số (điểm đặc biệt) thì null
 */
export function parseMark(mark: string | number | null): number | null {
  if (mark === null) return null;
  const text = String(mark).trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

/**
 * Số đọc từ cột decimal (mssql có thể trả số hoặc chuỗi).
 * @param value  giá trị cột
 * @returns      số; null hoặc không phải số thì null
 */
function numberOrNull(value: number | string | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Chuyển các dòng kết quả thành điểm theo hợp đồng GradesResponse.
 * GPA lấy theo chương trình đào tạo chính: chương trình có nhiều tín chỉ tích lũy nhất.
 * @param subjectRows  dòng của câu subjects
 * @param overallRows  dòng của câu overall
 * @param termRows     dòng của câu terms
 * @returns            GPA tích lũy (null nếu trường chưa tính), GPA học kỳ và điểm môn (học kỳ cũ trước)
 */
export function toGrades(
  subjectRows: readonly SchoolSubjectGradeRow[],
  overallRows: readonly SchoolOverallGpaRow[],
  termRows: readonly SchoolTermGpaRow[],
): GradesResponse {
  // Chương trình chính: nhiều tín chỉ tích lũy nhất
  const mainProgram = [...overallRows].sort((first, second) => (numberOrNull(second.credits) ?? -1) - (numberOrNull(first.credits) ?? -1))[0];
  const overall: OverallGpa | null = mainProgram
    ? {
        gpa4: numberOrNull(mainProgram.gpa4),
        gpa10: numberOrNull(mainProgram.gpa10),
        credits: numberOrNull(mainProgram.credits),
        updatedAt: mainProgram.updatedAt?.toISOString() ?? null,
      }
    : null;

  // GPA học kỳ của chương trình chính; chưa có GPA tích lũy thì lấy mọi dòng, mỗi học kỳ một dòng (dòng gặp trước)
  const termsByKey = new Map<string, TermGpa>();
  for (const row of termRows) {
    const schoolYear = trimmedOrNull(row.schoolYear);
    const term = trimmedOrNull(row.term);
    if (!schoolYear || !term) continue;
    if (mainProgram && row.programId !== mainProgram.programId) continue;
    const key = `${schoolYear}/${term}`;
    if (termsByKey.has(key)) continue;
    termsByKey.set(key, { schoolYear, term, gpa4: numberOrNull(row.gpa4), gpa10: numberOrNull(row.gpa10), credits: numberOrNull(row.credits) });
  }

  // Điểm môn: bỏ dòng thiếu học kỳ hoặc môn, trùng học phần đã gặp
  const subjectsById = new Map<string, SubjectGrade>();
  for (const row of subjectRows) {
    const id = trimmedOrNull(row.studyUnitId);
    const studentId = trimmedOrNull(row.studentId);
    const subjectId = trimmedOrNull(row.subjectId);
    const schoolYear = trimmedOrNull(row.schoolYear);
    const term = trimmedOrNull(row.term);
    if (!id || !studentId || !subjectId || !schoolYear || !term || subjectsById.has(id)) continue;
    subjectsById.set(id, {
      id,
      studentId,
      subjectId,
      subjectName: trimmedOrNull(row.subjectName) ?? subjectId,
      credits: numberOrNull(row.credits),
      schoolYear,
      term,
      mark10: parseMark(row.mark10),
      mark4: parseMark(row.mark4),
      letter: trimmedOrNull(row.letter),
      passed: row.passed,
    });
  }

  return {
    overall,
    terms: [...termsByKey.values()].sort(compareTerms),
    subjects: [...subjectsById.values()].sort(compareSubjectGrades),
  };
}

/**
 * Thứ tự điểm môn: học kỳ cũ trước, cùng học kỳ theo tên môn, rồi mã học phần.
 * @param first   điểm môn
 * @param second  điểm môn
 * @returns       số âm nếu first trước
 */
export function compareSubjectGrades(first: SubjectGrade, second: SubjectGrade): number {
  return compareTerms(first, second) || first.subjectName.localeCompare(second.subjectName, 'vi') || first.id.localeCompare(second.id);
}
