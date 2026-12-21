/* Tra lịch học toàn trường trong database trường: dựng câu SELECT các học kỳ; các khung học (GROUP BY), giảng viên, lớp sinh hoạt của một học kỳ;
   các buổi học của học kỳ trong một tháng. Chuyển dòng kết quả thành SchoolTermsResponse, SchoolClass[], SchoolSession[]. Tên bảng, view, cột lấy từ school-database.json (mục LICH_TOAN_TRUONG).
   Phần này không kết nối database, nên test được không cần database trường. */
import { CURRENT_TERM_WINDOW_DAYS, SCHOOL_SCHEDULE_PAST_YEARS, addDays, type SchoolClass, type SchoolSession, type SchoolTerm, type SchoolTermsResponse } from '@ulaw/shared';
import schoolDatabase from './school-database.json';
import { toClockTime, trimmedOrNull } from './school-schedule-query';
import { quoted } from './school-students-query';

const {
  BUOI_HOC_VIEW: sessionView,
  GIO_THEO_BAC_VIEW: levelTimeView,
  TIET_TABLE: periodTable,
  MON_HOC_TABLE: subjectTable,
  LOP_HP_TABLE: classTable,
  HP_THEO_KY_TABLE: termSubjectTable,
  GIANG_VIEN_LOP_TABLE: classLecturerTable,
  GIANG_VIEN_TABLE: lecturerTable,
  LOP_SV_LOP_HP_TABLE: classStudentClassTable,
  LOP_SV_TABLE: studentClassTable,
} = schoolDatabase.LICH_TOAN_TRUONG;

/** Tên tham số trong các câu SELECT (gửi riêng, không nối vào câu). */
export const TERM_PARAMETERS = {
  /** năm học sớm nhất được liệt kê, vd '2025-2026' */
  fromSchoolYear: 'fromSchoolYear',
  /** khoảng ngày quanh hôm nay để tìm học kỳ đang học */
  nearFrom: 'nearFrom',
  nearTo: 'nearTo',
  /** học kỳ cần đọc */
  schoolYear: 'schoolYear',
  term: 'term',
  /** tháng cần đọc: từ ngày đầu tháng tới trước ngày đầu tháng sau */
  monthStart: 'monthStart',
  monthEnd: 'monthEnd',
} as const;

/**
 * Tên cột có bí danh bảng, đã bọc ngoặc vuông.
 * @param tableAlias  bí danh bảng, vd 'session'
 * @param columnName  tên cột, vd 'Date'
 * @returns           vd 'session.[Date]'
 */
const column = (tableAlias: string, columnName: string) => `${tableAlias}.${quoted(columnName)}`;

/**
 * Cột của view buổi học.
 * @param key  khóa cột trong school-database.json, vd 'NGAY'
 * @returns    vd 'session.[Date]'
 */
const sessionColumn = (key: keyof typeof sessionView.COLUMNS) => column('session', sessionView.COLUMNS[key]);

/**
 * Điều kiện lọc lớp học phần theo học kỳ (qua học phần theo kỳ), dùng cho câu giảng viên, câu lớp sinh hoạt.
 * @param classIdColumn  cột mã lớp học phần của bảng đang đọc, vd 'lecturerClass.[ScheduleStudyUnitID]'
 * @returns              các dòng JOIN + WHERE
 */
function termClassFilter(classIdColumn: string): string[] {
  return [
    `JOIN ${quoted(classTable.NAME)} AS class ON ${column('class', classTable.COLUMNS.MA_LOP_HP)} = ${classIdColumn}`,
    `JOIN ${quoted(termSubjectTable.NAME)} AS termSubject ON ${column('termSubject', termSubjectTable.COLUMNS.MA_HP_THEO_KY)} = ${column('class', classTable.COLUMNS.MA_HP_THEO_KY)}`,
    `WHERE ${column('termSubject', termSubjectTable.COLUMNS.NAM_HOC)} = @${TERM_PARAMETERS.schoolYear}` +
      ` AND ${column('termSubject', termSubjectTable.COLUMNS.HOC_KY)} = @${TERM_PARAMETERS.term}`,
  ];
}

/** Một dòng của câu các học kỳ. */
export interface SchoolTermRow {
  schoolYear: string | null;
  term: string | null;
  /** số buổi trong khoảng hôm nay ± CURRENT_TERM_WINDOW_DAYS */
  nearSessions: number | null;
  /** ngày học đầu tiên, datetime lúc 00:00 (mssql đọc ra Date UTC) */
  firstDay: Date | null;
}

/**
 * Dựng câu SELECT các học kỳ có buổi học, từ năm học @fromSchoolYear trở đi.
 * @returns  câu SELECT, cột đặt tên theo SchoolTermRow
 */
export function buildTermsQuery(): string {
  return [
    'SELECT',
    `  ${sessionColumn('NAM_HOC')} AS schoolYear,`,
    `  ${sessionColumn('HOC_KY')} AS term,`,
    `  SUM(CASE WHEN ${sessionColumn('NGAY')} BETWEEN @${TERM_PARAMETERS.nearFrom} AND @${TERM_PARAMETERS.nearTo} THEN 1 ELSE 0 END) AS nearSessions,`,
    `  MIN(${sessionColumn('NGAY')}) AS firstDay`,
    `FROM ${quoted(sessionView.NAME)} AS session`,
    `WHERE ${sessionColumn('NAM_HOC')} >= @${TERM_PARAMETERS.fromSchoolYear}`,
    `GROUP BY ${sessionColumn('NAM_HOC')}, ${sessionColumn('HOC_KY')}`,
  ].join('\n');
}

/**
 * Các tham số của câu các học kỳ, tính theo hôm nay.
 * @param today  'YYYY-MM-DD' giờ Việt Nam
 * @returns      năm học sớm nhất (năm học hiện tại lùi SCHOOL_SCHEDULE_PAST_YEARS; từ tháng 8 là năm học mới), khoảng ngày quanh hôm nay
 */
export function termsQueryParameters(today: string): { fromSchoolYear: string; nearFrom: string; nearTo: string } {
  const currentStartYear = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 8 ? 1 : 0);
  const fromStartYear = currentStartYear - SCHOOL_SCHEDULE_PAST_YEARS;
  return {
    fromSchoolYear: `${fromStartYear}-${fromStartYear + 1}`,
    nearFrom: addDays(today, -CURRENT_TERM_WINDOW_DAYS),
    nearTo: addDays(today, CURRENT_TERM_WINDOW_DAYS),
  };
}

/**
 * Chuyển các dòng học kỳ thành danh sách học kỳ kèm học kỳ đang học.
 * @param rows   dòng trả về từ câu của buildTermsQuery
 * @param today  'YYYY-MM-DD' giờ Việt Nam
 * @returns      học kỳ mới trước; học kỳ đang học: nhiều buổi nhất quanh hôm nay, không có thì học kỳ mới nhất đã bắt đầu, không có thì học kỳ mới nhất
 */
export function toSchoolTerms(rows: readonly SchoolTermRow[], today: string): SchoolTermsResponse {
  // Bỏ dòng thiếu năm học, học kỳ; mới trước
  const terms = rows
    .map((row) => ({
      schoolYear: trimmedOrNull(row.schoolYear),
      term: trimmedOrNull(row.term),
      nearSessions: row.nearSessions ?? 0,
      firstDay: row.firstDay?.toISOString().slice(0, 10) ?? null,
    }))
    .filter((row): row is { schoolYear: string; term: string; nearSessions: number; firstDay: string | null } => row.schoolYear !== null && row.term !== null)
    .sort((first, second) => second.schoolYear.localeCompare(first.schoolYear) || second.term.localeCompare(first.term));

  // Học kỳ đang học
  const busiest = terms.reduce<(typeof terms)[number] | undefined>((best, row) => (row.nearSessions > (best?.nearSessions ?? 0) ? row : best), undefined);
  const current = busiest ?? terms.find((row) => row.firstDay !== null && row.firstDay <= today) ?? terms[0];

  const toTerm = ({ schoolYear, term }: SchoolTerm): SchoolTerm => ({ schoolYear, term });
  return { terms: terms.map(toTerm), currentTerm: current ? toTerm(current) : null };
}

/**
 * Các biểu thức giờ, thứ của buổi và các JOIN để có chúng. Giờ lấy như lịch học của sinh viên (school-schedule-query.ts):
 * thang giờ của bậc / hệ, không có thì giờ chung của tiết đầu, tiết cuối.
 */
const SESSION_TIME = {
  beginTime: `COALESCE(NULLIF(${column('levelTime', levelTimeView.COLUMNS.GIO_BAT_DAU)}, ''), ${column('firstPeriod', periodTable.COLUMNS.GIO_BAT_DAU)})`,
  endTime: `COALESCE(NULLIF(${column('levelTime', levelTimeView.COLUMNS.GIO_KET_THUC)}, ''), ${column('lastPeriod', periodTable.COLUMNS.GIO_KET_THUC)})`,
  // 1 = Thứ Hai … 7 = Chủ nhật; ngày 0 (01/01/1900) là Thứ Hai, không phụ thuộc cài đặt DATEFIRST của máy chủ
  weekday: `DATEDIFF(day, 0, ${sessionColumn('NGAY')}) % 7 + 1`,
  joins: [
    `LEFT JOIN ${quoted(levelTimeView.NAME)} AS levelTime ON ${column('levelTime', levelTimeView.COLUMNS.MA_BUOI)} = ${sessionColumn('MA_BUOI')}` +
      ` AND ${column('levelTime', levelTimeView.COLUMNS.MA_LOP_HP)} = ${sessionColumn('MA_LOP_HP')}`,
    `LEFT JOIN ${quoted(periodTable.NAME)} AS firstPeriod ON ${column('firstPeriod', periodTable.COLUMNS.MA_TIET)} = ${sessionColumn('TIET_BAT_DAU')}`,
    `LEFT JOIN ${quoted(periodTable.NAME)} AS lastPeriod ON ${column('lastPeriod', periodTable.COLUMNS.MA_TIET)} = ${sessionColumn('TIET_BAT_DAU')} + ${sessionColumn('SO_TIET')} - 1`,
  ],
  termFilter: `${sessionColumn('NAM_HOC')} = @${TERM_PARAMETERS.schoolYear} AND ${sessionColumn('HOC_KY')} = @${TERM_PARAMETERS.term}`,
};

/** Một dòng của câu các khung học trong học kỳ; database trường có thể trả null ở mọi cột. */
export interface SchoolSlotRow {
  classId: string | null;
  classCode: string | null;
  subjectId: string | null;
  subjectName: string | null;
  credits: number | null;
  /** 1 = Thứ Hai … 7 = Chủ nhật */
  weekday: number | null;
  periods: string | null;
  /** vd '6h40' */
  beginTime: string | null;
  endTime: string | null;
  room: string | null;
  /** ngày buổi đầu, buổi cuối, datetime lúc 00:00 (mssql đọc ra Date UTC) */
  firstDay: Date | null;
  lastDay: Date | null;
  sessionCount: number | null;
}

/**
 * Dựng câu SELECT các khung học của học kỳ @schoolYear / @term: GROUP BY lớp, thứ, tiết, giờ, phòng (mỗi nhóm một khung).
 * @returns  câu SELECT, cột đặt tên theo SchoolSlotRow
 */
export function buildTermSlotsQuery(): string {
  const groupColumns = [
    sessionColumn('MA_LOP_HP'),
    sessionColumn('MA_LOP_HP_NGAN'),
    sessionColumn('MA_MON'),
    sessionColumn('TEN_MON'),
    column('subject', subjectTable.COLUMNS.SO_TIN_CHI),
    SESSION_TIME.weekday,
    sessionColumn('TIET'),
    SESSION_TIME.beginTime,
    SESSION_TIME.endTime,
    sessionColumn('PHONG'),
  ];
  return [
    'SELECT',
    `  ${sessionColumn('MA_LOP_HP')} AS classId,`,
    `  ${sessionColumn('MA_LOP_HP_NGAN')} AS classCode,`,
    `  ${sessionColumn('MA_MON')} AS subjectId,`,
    `  ${sessionColumn('TEN_MON')} AS subjectName,`,
    `  ${column('subject', subjectTable.COLUMNS.SO_TIN_CHI)} AS credits,`,
    `  ${SESSION_TIME.weekday} AS weekday,`,
    `  ${sessionColumn('TIET')} AS periods,`,
    `  ${SESSION_TIME.beginTime} AS beginTime,`,
    `  ${SESSION_TIME.endTime} AS endTime,`,
    `  ${sessionColumn('PHONG')} AS room,`,
    `  MIN(${sessionColumn('NGAY')}) AS firstDay,`,
    `  MAX(${sessionColumn('NGAY')}) AS lastDay,`,
    `  COUNT(DISTINCT ${sessionColumn('MA_BUOI')}) AS sessionCount`,
    `FROM ${quoted(sessionView.NAME)} AS session`,
    ...SESSION_TIME.joins,
    // Số tín chỉ của môn
    `LEFT JOIN ${quoted(subjectTable.NAME)} AS subject ON ${column('subject', subjectTable.COLUMNS.MA_MON)} = ${sessionColumn('MA_MON')}`,
    `WHERE ${SESSION_TIME.termFilter}`,
    `GROUP BY ${groupColumns.join(', ')}`,
  ].join('\n');
}

/** Một dòng của câu các buổi học trong tháng; database trường có thể trả null ở mọi cột. */
export interface SchoolMonthSessionRow {
  sessionId: number | string | null;
  classId: string | null;
  /** ngày học, datetime lúc 00:00 (mssql đọc ra Date UTC) */
  day: Date | null;
  /** vd '6h40' */
  beginTime: string | null;
  endTime: string | null;
  periods: string | null;
  room: string | null;
}

/**
 * Dựng câu SELECT các buổi học của học kỳ @schoolYear / @term từ ngày @monthStart tới trước ngày @monthEnd.
 * @returns  câu SELECT, cột đặt tên theo SchoolMonthSessionRow
 */
export function buildMonthSessionsQuery(): string {
  return [
    'SELECT',
    `  ${sessionColumn('MA_BUOI')} AS sessionId,`,
    `  ${sessionColumn('MA_LOP_HP')} AS classId,`,
    `  ${sessionColumn('NGAY')} AS day,`,
    `  ${SESSION_TIME.beginTime} AS beginTime,`,
    `  ${SESSION_TIME.endTime} AS endTime,`,
    `  ${sessionColumn('TIET')} AS periods,`,
    `  ${sessionColumn('PHONG')} AS room`,
    `FROM ${quoted(sessionView.NAME)} AS session`,
    ...SESSION_TIME.joins,
    `WHERE ${SESSION_TIME.termFilter}`,
    `  AND ${sessionColumn('NGAY')} >= @${TERM_PARAMETERS.monthStart} AND ${sessionColumn('NGAY')} < @${TERM_PARAMETERS.monthEnd}`,
  ].join('\n');
}

/**
 * Ngày đầu tháng này, ngày đầu tháng sau.
 * @param month  'YYYY-MM'
 * @returns      vd '2026-12' → { monthStart: '2026-12-01', monthEnd: '2027-01-01' }
 */
export function monthRange(month: string): { monthStart: string; monthEnd: string } {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const nextMonth = monthNumber === 12 ? `${year + 1}-01` : `${year}-${String(monthNumber + 1).padStart(2, '0')}`;
  return { monthStart: `${month}-01`, monthEnd: `${nextMonth}-01` };
}

/** Một dòng của câu giảng viên các lớp trong học kỳ. */
export interface SchoolClassLecturerRow {
  classId: string | null;
  lastName: string | null;
  middleName: string | null;
  firstName: string | null;
}

/**
 * Dựng câu SELECT giảng viên giảng chính của các lớp học phần trong học kỳ @schoolYear / @term.
 * Bảng giảng viên có CCCD, mật khẩu…: chỉ đọc cột họ tên.
 * @returns  câu SELECT, cột đặt tên theo SchoolClassLecturerRow, theo lớp rồi thứ tự phân công
 */
export function buildTermLecturersQuery(): string {
  const classIdColumn = column('lecturerClass', classLecturerTable.COLUMNS.MA_LOP_HP);
  return [
    'SELECT',
    `  ${classIdColumn} AS classId,`,
    `  ${column('lecturer', lecturerTable.COLUMNS.HO)} AS lastName,`,
    `  ${column('lecturer', lecturerTable.COLUMNS.TEN_DEM)} AS middleName,`,
    `  ${column('lecturer', lecturerTable.COLUMNS.TEN)} AS firstName`,
    `FROM ${quoted(classLecturerTable.NAME)} AS lecturerClass`,
    `JOIN ${quoted(lecturerTable.NAME)} AS lecturer ON ${column('lecturer', lecturerTable.COLUMNS.MA_GIANG_VIEN)} = ${column('lecturerClass', classLecturerTable.COLUMNS.MA_GIANG_VIEN)}`,
    ...termClassFilter(classIdColumn),
    `  AND ${column('lecturerClass', classLecturerTable.COLUMNS.VAI_TRO)} = '${classLecturerTable.VAI_TRO_GIANG_CHINH}'`,
    `ORDER BY ${classIdColumn}, ${column('lecturerClass', classLecturerTable.COLUMNS.THU_TU)}`,
  ].join('\n');
}

/** Một dòng của câu lớp sinh hoạt các lớp trong học kỳ. */
export interface SchoolClassStudentClassRow {
  classId: string | null;
  studentClassId: string | null;
  studentClassName: string | null;
}

/**
 * Dựng câu SELECT các lớp sinh hoạt được xếp học các lớp học phần trong học kỳ @schoolYear / @term.
 * @returns  câu SELECT, cột đặt tên theo SchoolClassStudentClassRow
 */
export function buildTermStudentClassesQuery(): string {
  const classIdColumn = column('assigned', classStudentClassTable.COLUMNS.MA_LOP_HP);
  return [
    'SELECT DISTINCT',
    `  ${classIdColumn} AS classId,`,
    `  ${column('assigned', classStudentClassTable.COLUMNS.MA_LOP_SV)} AS studentClassId,`,
    `  ${column('studentClass', studentClassTable.COLUMNS.TEN_LOP_SV)} AS studentClassName`,
    `FROM ${quoted(classStudentClassTable.NAME)} AS assigned`,
    `LEFT JOIN ${quoted(studentClassTable.NAME)} AS studentClass ON ${column('studentClass', studentClassTable.COLUMNS.MA_LOP_SV)} = ${column('assigned', classStudentClassTable.COLUMNS.MA_LOP_SV)}`,
    ...termClassFilter(classIdColumn),
  ].join('\n');
}

/**
 * Họ tên đầy đủ từ họ, tên đệm, tên (có người ghi tên đệm chung vào họ).
 * @param row  họ, tên đệm, tên
 * @returns    vd 'Nguyễn Văn An'; trống hết thì null
 */
function fullNameOf(row: Pick<SchoolClassLecturerRow, 'lastName' | 'middleName' | 'firstName'>): string | null {
  return trimmedOrNull([row.lastName, row.middleName, row.firstName].map((part) => part?.trim() ?? '').filter(Boolean).join(' '));
}

/**
 * Thêm một chữ vào danh sách của một lớp, bỏ trùng.
 * @param listsByClass  danh sách theo mã lớp học phần
 * @param classId       mã lớp học phần
 * @param text          chữ cần thêm
 */
function addUnique(listsByClass: Map<string, string[]>, classId: string, text: string): void {
  const list = listsByClass.get(classId) ?? [];
  if (!list.includes(text)) list.push(text);
  listsByClass.set(classId, list);
}

/**
 * Chuyển các dòng kết quả thành danh sách lớp học phần theo hợp đồng SchoolClass.
 * @param slotRows          dòng của buildTermSlotsQuery
 * @param lecturerRows      dòng của buildTermLecturersQuery
 * @param studentClassRows  dòng của buildTermStudentClassesQuery
 * @returns                 lớp có ít nhất một khung hợp lệ, theo tên môn rồi mã lớp; khung theo buổi đầu sớm trước;
 *                          bỏ khung thiếu ngày, giờ, thứ hoặc môn
 */
export function toSchoolClasses(
  slotRows: readonly SchoolSlotRow[],
  lecturerRows: readonly SchoolClassLecturerRow[],
  studentClassRows: readonly SchoolClassStudentClassRow[],
): SchoolClass[] {
  // Giảng viên, lớp sinh hoạt theo lớp học phần
  const lecturersByClass = new Map<string, string[]>();
  for (const row of lecturerRows) {
    const classId = trimmedOrNull(row.classId);
    const name = fullNameOf(row);
    if (classId && name) addUnique(lecturersByClass, classId, name);
  }
  const studentClassesByClass = new Map<string, string[]>();
  for (const row of studentClassRows) {
    const classId = trimmedOrNull(row.classId);
    const name = trimmedOrNull(row.studentClassName) ?? trimmedOrNull(row.studentClassId);
    if (classId && name) addUnique(studentClassesByClass, classId, name);
  }

  // Gom khung theo lớp; bỏ dòng thiếu mục cần để hiện
  const classesById = new Map<string, SchoolClass>();
  for (const row of slotRows) {
    const classId = trimmedOrNull(row.classId);
    const subjectId = trimmedOrNull(row.subjectId);
    const startTime = toClockTime(row.beginTime);
    const endTime = toClockTime(row.endTime);
    if (!classId || !subjectId || !startTime || !endTime || !row.firstDay || !row.lastDay || !row.weekday || !row.sessionCount) continue;

    const schoolClass = classesById.get(classId) ?? {
      id: classId,
      classCode: trimmedOrNull(row.classCode) ?? classId,
      subjectId,
      subjectName: trimmedOrNull(row.subjectName) ?? subjectId,
      credits: row.credits,
      lecturers: lecturersByClass.get(classId) ?? [],
      studentClasses: (studentClassesByClass.get(classId) ?? []).sort((first, second) => first.localeCompare(second, 'vi')),
      slots: [],
    };
    classesById.set(classId, schoolClass);

    // Ngày là 00:00 UTC (mssql đọc datetime theo UTC) nên lấy thẳng phần ngày
    schoolClass.slots.push({
      weekday: row.weekday,
      periods: trimmedOrNull(row.periods) ?? '',
      startTime,
      endTime,
      room: trimmedOrNull(row.room),
      firstDay: row.firstDay.toISOString().slice(0, 10),
      lastDay: row.lastDay.toISOString().slice(0, 10),
      sessionCount: row.sessionCount,
    });
  }

  // Sắp xếp khung, lớp
  const classes = [...classesById.values()];
  classes.forEach((schoolClass) =>
    schoolClass.slots.sort((first, second) => first.firstDay.localeCompare(second.firstDay) || first.weekday - second.weekday || first.startTime.localeCompare(second.startTime)),
  );
  return classes.sort((first, second) => first.subjectName.localeCompare(second.subjectName, 'vi') || first.classCode.localeCompare(second.classCode));
}

/**
 * Chuyển các dòng kết quả thành danh sách buổi học theo hợp đồng SchoolSession.
 * @param rows  dòng của buildMonthSessionsQuery
 * @returns     buổi sớm trước; bỏ dòng thiếu ngày, giờ, lớp hoặc trùng buổi đã gặp
 */
export function toSchoolSessions(rows: readonly SchoolMonthSessionRow[]): SchoolSession[] {
  const sessionsById = new Map<string, SchoolSession>();
  for (const row of rows) {
    // Bỏ dòng thiếu mục cần để vẽ lên lịch
    const classId = trimmedOrNull(row.classId);
    const beginTime = toClockTime(row.beginTime);
    const endTime = toClockTime(row.endTime);
    if (row.sessionId === null || !classId || !row.day || !beginTime || !endTime) continue;

    // Ngày là 00:00 UTC (mssql đọc datetime theo UTC) nên lấy thẳng phần ngày
    const id = `${row.sessionId}@${classId}`;
    if (sessionsById.has(id)) continue;
    const day = row.day.toISOString().slice(0, 10);
    sessionsById.set(id, { id, classId, start: `${day}T${beginTime}`, end: `${day}T${endTime}`, periods: trimmedOrNull(row.periods) ?? '', room: trimmedOrNull(row.room) });
  }
  return [...sessionsById.values()].sort((first, second) => first.start.localeCompare(second.start) || first.id.localeCompare(second.id));
}
