/* Tra lịch thi trong database trường theo MSSV: dựng câu SELECT, chuyển dòng kết quả thành Exam[].
   Tên bảng, cột lấy từ school-database.json (mục LICH_THI), không chép lại ở đây.
   Phần này không kết nối database, nên test được không cần database trường. */
import type { Exam } from '@ulaw/shared';
import schoolDatabase from './school-database.json';
import { toClockTime, trimmedOrNull, studentParameter } from './school-schedule-query';
import { quoted } from './school-students-query';

const {
  DANG_KY_TABLE: registration,
  CA_THI_TABLE: examTable,
  TUAN_TABLE: weekTable,
  LOP_HP_TABLE: classTable,
  HP_THEO_KY_TABLE: studyUnitTable,
  MON_HOC_TABLE: subjectTable,
} = schoolDatabase.LICH_THI;

/** Một dòng kết quả của câu SELECT; database trường có thể trả null ở mọi cột. */
export interface SchoolExamRow {
  examId: number | string | null;
  studentId: string | null;
  /** ngày thi, datetime lúc 00:00 (mssql đọc ra Date UTC) */
  day: Date | null;
  /** vd '09g30', '13h30', 'Sáng', '0', '' */
  beginTime: string | null;
  endTime: string | null;
  /** vd 'C.203NTT;C.204NTT' */
  rooms: string | null;
  attempt: number | null;
  subjectId: string | null;
  subjectName: string | null;
  classCode: string | null;
  schoolYear: string | null;
  term: string | null;
}

/**
 * Dựng câu SELECT các ca thi đang dùng của các lớp học phần mà các MSSV @student0, @student1… đã đăng ký, mọi học kỳ.
 * Ngày thi = ngày đầu tuần (tuần, năm của ca thi) cộng (thứ - 1).
 * @param studentCount  số MSSV (ít nhất 1)
 * @returns             câu SELECT, cột đặt tên theo SchoolExamRow
 */
export function buildExamsQuery(studentCount: number): string {
  const column = (tableAlias: string, columnName: string) => `${tableAlias}.${quoted(columnName)}`;
  const examColumn = (key: keyof typeof examTable.COLUMNS) => column('exam', examTable.COLUMNS[key]);
  const studentParameters = Array.from({ length: studentCount }, (_unused, index) => `@${studentParameter(index)}`).join(', ');

  return [
    'SELECT',
    `  ${examColumn('MA_CA_THI')} AS examId,`,
    `  ${column('registration', registration.COLUMNS.MSSV)} AS studentId,`,
    `  DATEADD(day, ${examColumn('THU')} - 1, ${column('examWeek', weekTable.COLUMNS.NGAY_DAU_TUAN)}) AS day,`,
    `  ${examColumn('GIO_BAT_DAU')} AS beginTime,`,
    `  ${examColumn('GIO_KET_THUC')} AS endTime,`,
    `  ${examColumn('PHONG')} AS rooms,`,
    `  ${examColumn('LAN_THI')} AS attempt,`,
    `  ${column('subject', subjectTable.COLUMNS.MA_MON)} AS subjectId,`,
    `  ${column('subject', subjectTable.COLUMNS.TEN_MON)} AS subjectName,`,
    `  ${column('scheduleClass', classTable.COLUMNS.MA_LOP_HP_NGAN)} AS classCode,`,
    `  ${column('studyUnit', studyUnitTable.COLUMNS.NAM_HOC)} AS schoolYear,`,
    `  ${column('studyUnit', studyUnitTable.COLUMNS.HOC_KY)} AS term`,
    `FROM ${quoted(registration.NAME)} AS registration`,
    `JOIN ${quoted(examTable.NAME)} AS exam ON ${examColumn('MA_LOP_HP')} = ${column('registration', registration.COLUMNS.MA_LOP_HP)}`,
    `JOIN ${quoted(weekTable.NAME)} AS examWeek ON ${column('examWeek', weekTable.COLUMNS.TUAN)} = ${examColumn('TUAN')}` +
      ` AND ${column('examWeek', weekTable.COLUMNS.NAM)} = ${examColumn('NAM')}`,
    // Tên lớp học phần, môn, năm học, học kỳ
    `LEFT JOIN ${quoted(classTable.NAME)} AS scheduleClass ON ${column('scheduleClass', classTable.COLUMNS.MA_LOP_HP)} = ${examColumn('MA_LOP_HP')}`,
    `LEFT JOIN ${quoted(studyUnitTable.NAME)} AS studyUnit ON ${column('studyUnit', studyUnitTable.COLUMNS.MA_HP_THEO_KY)} = ${column('scheduleClass', classTable.COLUMNS.MA_HP_THEO_KY)}`,
    `LEFT JOIN ${quoted(subjectTable.NAME)} AS subject ON ${column('subject', subjectTable.COLUMNS.MA_MON)} = ${column('studyUnit', studyUnitTable.COLUMNS.MA_MON)}`,
    `WHERE ${column('registration', registration.COLUMNS.MSSV)} IN (${studentParameters}) AND ${examColumn('DANG_DUNG')} = 1`,
  ].join('\n');
}

/**
 * Tách giờ thi dạng chữ của database trường.
 * @param time  vd '09g30', 'Sáng', '0', ''
 * @returns     clockTime 'HH:mm' nếu đúng dạng giờ; không thì text là chữ gốc (bỏ '0', trống)
 */
function splitExamTime(time: string | null): { clockTime: string | null; text: string | null } {
  const clockTime = toClockTime(time);
  const text = trimmedOrNull(time);
  return { clockTime, text: clockTime || text === '0' ? null : text };
}

/**
 * Chuyển các dòng kết quả thành danh sách ca thi theo hợp đồng Exam.
 * @param rows  dòng trả về từ câu của buildExamsQuery
 * @returns     mỗi ca thi một mục, sớm trước (theo ngày, giờ); bỏ dòng thiếu ngày, môn hoặc trùng ca đã gặp
 */
export function toExams(rows: readonly SchoolExamRow[]): Exam[] {
  const examsById = new Map<string, Exam>();
  for (const row of rows) {
    // Bỏ dòng thiếu mục cần để hiện
    const studentId = trimmedOrNull(row.studentId);
    const subjectId = trimmedOrNull(row.subjectId);
    if (row.examId === null || !studentId || !subjectId || !row.day) continue;
    const id = String(row.examId);
    if (examsById.has(id)) continue;

    // Giờ: đúng dạng giờ thì lấy giờ, không thì giữ chữ (Sáng, Chiều…); phòng: tách theo dấu chấm phẩy
    const begin = splitExamTime(row.beginTime);
    const end = splitExamTime(row.endTime);
    const rooms = (row.rooms ?? '')
      .split(';')
      .map((room) => room.trim())
      .filter(Boolean);

    // Ngày là 00:00 UTC (mssql đọc datetime theo UTC) nên lấy thẳng phần ngày
    examsById.set(id, {
      id,
      studentId,
      date: row.day.toISOString().slice(0, 10),
      beginTime: begin.clockTime,
      endTime: begin.clockTime ? end.clockTime : null,
      timeText: begin.clockTime ? null : begin.text,
      rooms,
      attempt: row.attempt ?? 1,
      subjectId,
      subjectName: trimmedOrNull(row.subjectName) ?? subjectId,
      classCode: trimmedOrNull(row.classCode) ?? '',
      schoolYear: trimmedOrNull(row.schoolYear) ?? '',
      term: trimmedOrNull(row.term) ?? '',
    });
  }
  return [...examsById.values()].sort(compareExams);
}

/**
 * Thứ tự ca thi: ngày, rồi giờ bắt đầu (ca không có giờ xếp sau trong ngày), rồi mã.
 * @param first   ca thi
 * @param second  ca thi
 * @returns       số âm nếu first trước
 */
export function compareExams(first: Exam, second: Exam): number {
  return (
    first.date.localeCompare(second.date) ||
    (first.beginTime ?? '99').localeCompare(second.beginTime ?? '99') ||
    first.id.localeCompare(second.id)
  );
}
