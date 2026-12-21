/* Tra lịch học trong database trường theo MSSV: dựng câu SELECT, chuyển dòng kết quả thành ClassSession[].
   Tên bảng, view, cột lấy từ school-database.json (mục LICH_HOC), không chép lại ở đây.
   Phần này không kết nối database, nên test được không cần database trường. */
import { ONLINE_ROOM, type ClassSession } from '@ulaw/shared';
import schoolDatabase from './school-database.json';
import { quoted } from './school-students-query';

const { DANG_KY_TABLE: registration, BUOI_HOC_VIEW: sessionView, GIO_THEO_BAC_VIEW: levelTimeView, TIET_TABLE: periodTable } = schoolDatabase.LICH_HOC;

/**
 * Tên tham số của MSSV thứ index trong câu SELECT (gửi riêng, không nối vào câu).
 * @param index  thứ tự MSSV, từ 0
 * @returns      vd 'student0'
 */
export const studentParameter = (index: number) => `student${index}`;

/** Một dòng kết quả của câu SELECT; database trường có thể trả null ở mọi cột. */
export interface SchoolSessionRow {
  sessionId: number | string | null;
  classId: string | null;
  studentId: string | null;
  /** ngày học, datetime lúc 00:00 (mssql đọc ra Date UTC) */
  day: Date | null;
  /** vd '6h40' */
  beginTime: string | null;
  endTime: string | null;
  periods: string | null;
  room: string | null;
  subjectId: string | null;
  subjectName: string | null;
  classCode: string | null;
  schoolYear: string | null;
  term: string | null;
}

/**
 * Dựng câu SELECT các buổi học của các lớp học phần mà các MSSV @student0, @student1… đã đăng ký, mọi học kỳ.
 * Giờ lấy theo thang giờ của bậc / hệ; không có thì lấy giờ chung của tiết đầu, tiết cuối.
 * @param studentCount  số MSSV (ít nhất 1)
 * @returns             câu SELECT, cột đặt tên theo SchoolSessionRow
 */
export function buildScheduleQuery(studentCount: number): string {
  const column = (tableAlias: string, columnName: string) => `${tableAlias}.${quoted(columnName)}`;
  const sessionColumn = (key: keyof typeof sessionView.COLUMNS) => column('session', sessionView.COLUMNS[key]);
  const studentParameters = Array.from({ length: studentCount }, (_unused, index) => `@${studentParameter(index)}`).join(', ');

  return [
    'SELECT',
    `  ${sessionColumn('MA_BUOI')} AS sessionId,`,
    `  ${sessionColumn('MA_LOP_HP')} AS classId,`,
    `  ${column('registration', registration.COLUMNS.MSSV)} AS studentId,`,
    `  ${sessionColumn('NGAY')} AS day,`,
    `  COALESCE(NULLIF(${column('levelTime', levelTimeView.COLUMNS.GIO_BAT_DAU)}, ''), ${column('firstPeriod', periodTable.COLUMNS.GIO_BAT_DAU)}) AS beginTime,`,
    `  COALESCE(NULLIF(${column('levelTime', levelTimeView.COLUMNS.GIO_KET_THUC)}, ''), ${column('lastPeriod', periodTable.COLUMNS.GIO_KET_THUC)}) AS endTime,`,
    `  ${sessionColumn('TIET')} AS periods,`,
    `  ${sessionColumn('PHONG')} AS room,`,
    `  ${sessionColumn('MA_MON')} AS subjectId,`,
    `  ${sessionColumn('TEN_MON')} AS subjectName,`,
    `  ${sessionColumn('MA_LOP_HP_NGAN')} AS classCode,`,
    `  ${sessionColumn('NAM_HOC')} AS schoolYear,`,
    `  ${sessionColumn('HOC_KY')} AS term`,
    `FROM ${quoted(registration.NAME)} AS registration`,
    `JOIN ${quoted(sessionView.NAME)} AS session ON ${sessionColumn('MA_LOP_HP')} = ${column('registration', registration.COLUMNS.MA_LOP_HP)}`,
    // Giờ theo bậc / hệ của đúng buổi đó
    `LEFT JOIN ${quoted(levelTimeView.NAME)} AS levelTime ON ${column('levelTime', levelTimeView.COLUMNS.MA_BUOI)} = ${sessionColumn('MA_BUOI')}` +
      ` AND ${column('levelTime', levelTimeView.COLUMNS.MA_LOP_HP)} = ${sessionColumn('MA_LOP_HP')}`,
    // Giờ chung: tiết đầu, tiết cuối của buổi
    `LEFT JOIN ${quoted(periodTable.NAME)} AS firstPeriod ON ${column('firstPeriod', periodTable.COLUMNS.MA_TIET)} = ${sessionColumn('TIET_BAT_DAU')}`,
    `LEFT JOIN ${quoted(periodTable.NAME)} AS lastPeriod ON ${column('lastPeriod', periodTable.COLUMNS.MA_TIET)} = ${sessionColumn('TIET_BAT_DAU')} + ${sessionColumn('SO_TIET')} - 1`,
    `WHERE ${column('registration', registration.COLUMNS.MSSV)} IN (${studentParameters})`,
  ].join('\n');
}

/**
 * Đổi giờ dạng database trường sang 'HH:mm'.
 * @param time  vd '6h40', '18h15' (lịch học), '09g30' (lịch thi)
 * @returns     vd '06:40'; không đúng dạng thì null
 */
export function toClockTime(time: string | null): string | null {
  const match = /^\s*(\d{1,2})\s*[hg]\s*(\d{2})\s*$/i.exec(time ?? '');
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return `${match[1]!.padStart(2, '0')}:${match[2]}`;
}

/**
 * Cắt khoảng trắng đầu cuối; trống thì null.
 * @param text  chữ đọc từ database trường
 * @returns     chữ đã cắt, hoặc null
 */
export function trimmedOrNull(text: string | null): string | null {
  const trimmed = text?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/** Tên các phòng trực tuyến của trường (school-database.json). */
const ONLINE_ROOM_NAMES: readonly string[] = schoolDatabase.LICH_HOC.PHONG_TRUC_TUYEN.TEN_PHONG;

/**
 * Phòng của buổi học theo hợp đồng: bỏ khoảng trắng; phòng trực tuyến của trường thì đổi thành ONLINE_ROOM.
 * Lịch học của sinh viên và Lịch học toàn trường cùng dùng.
 * @param rawRoom  tên phòng đọc từ database trường, vd 'B.101 ', 'PhongTT'
 * @returns        vd 'B.101', 'Trực tuyến'; trống thì null (chưa xếp phòng)
 */
export function toRoom(rawRoom: string | null): string | null {
  const room = trimmedOrNull(rawRoom);
  return room !== null && ONLINE_ROOM_NAMES.includes(room) ? ONLINE_ROOM : room;
}

/**
 * Chuyển các dòng kết quả thành danh sách buổi học theo hợp đồng ClassSession.
 * @param rows  dòng trả về từ câu của buildScheduleQuery
 * @returns     mỗi buổi một mục, sớm trước; bỏ dòng thiếu ngày, giờ, môn hoặc trùng buổi đã gặp
 */
export function toClassSessions(rows: readonly SchoolSessionRow[]): ClassSession[] {
  const sessionsById = new Map<string, ClassSession>();
  for (const row of rows) {
    // Bỏ dòng thiếu mục cần để vẽ lên lịch
    const classId = trimmedOrNull(row.classId);
    const studentId = trimmedOrNull(row.studentId);
    const subjectId = trimmedOrNull(row.subjectId);
    const beginTime = toClockTime(row.beginTime);
    const endTime = toClockTime(row.endTime);
    if (row.sessionId === null || !classId || !studentId || !subjectId || !row.day || !beginTime || !endTime) continue;

    // Ngày là 00:00 UTC (mssql đọc datetime theo UTC) nên lấy thẳng phần ngày
    const id = `${row.sessionId}@${classId}`;
    if (sessionsById.has(id)) continue;
    const day = row.day.toISOString().slice(0, 10);
    sessionsById.set(id, {
      id,
      studentId,
      start: `${day}T${beginTime}`,
      end: `${day}T${endTime}`,
      periods: trimmedOrNull(row.periods) ?? '',
      room: toRoom(row.room),
      subjectId,
      subjectName: trimmedOrNull(row.subjectName) ?? subjectId,
      classCode: trimmedOrNull(row.classCode) ?? classId,
      schoolYear: trimmedOrNull(row.schoolYear) ?? '',
      term: trimmedOrNull(row.term) ?? '',
    });
  }
  return [...sessionsById.values()].sort((first, second) => first.start.localeCompare(second.start) || first.id.localeCompare(second.id));
}
