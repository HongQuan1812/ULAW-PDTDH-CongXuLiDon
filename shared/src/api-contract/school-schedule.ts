/* HỢP ĐỒNG nhóm API lịch học toàn trường: đường dẫn, dữ liệu nhận, câu thông báo.
   Lịch học mọi lớp học phần của một học kỳ, đọc từ database trường, chỉ xem; mọi người đã đăng nhập đều xem được
   (để sinh viên muốn chuyển lớp, chuyển ngành biết có lớp nào). Frontend và backend cùng theo file này.
   Danh sách lớp lấy cả học kỳ nhưng chỉ gửi các khung học đã gom (cùng thứ, tiết, giờ, phòng thành một khung);
   từng buổi (cho dạng Lịch) lấy theo tháng. */
import { z } from 'zod';
import { addDays } from '../business-rules/periods';
import type { TableField } from '../business-rules/lists--query';
import { WEEKDAY_LABEL } from './backups';
import { STUDY_MODE_OPTIONS, physicalRoomOf, studyModeLabel, studyModeOf } from './schedule';

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const SCHOOL_SCHEDULE_ENDPOINTS = {
  /** GET → SchoolTermsResponse: các học kỳ có lịch học, kèm học kỳ đang học. 401 chưa đăng nhập · 503 database trường lỗi */
  terms: '/school-schedule/terms',
  /** GET ?schoolYear=&term= → SchoolClassesResponse: mọi lớp học phần có lịch của một học kỳ, kèm các khung học.
      401 chưa đăng nhập · 404 học kỳ không có trong danh sách học kỳ · 422 tham số sai · 503 database trường lỗi */
  classes: '/school-schedule/classes',
  /** GET ?schoolYear=&term=&month= → SchoolSessionsResponse: các buổi học của học kỳ trong một tháng.
      401 chưa đăng nhập · 404 học kỳ không có trong danh sách học kỳ · 422 tham số sai · 503 database trường lỗi */
  sessions: '/school-schedule/sessions',
} as const;

/** Máy chủ giữ kết quả đọc database trường bao lâu (phút): trường sửa lịch thì trễ tối đa chừng này mới thấy. */
export const SCHOOL_SCHEDULE_CACHE_MINUTES = 10;

/** Danh sách học kỳ lấy từ năm học hiện tại lùi lại bao nhiêu năm học (vd 1: năm học trước, năm học này và các học kỳ đã xếp lịch sau đó). */
export const SCHOOL_SCHEDULE_PAST_YEARS = 1;

/** Học kỳ đang học: học kỳ có nhiều buổi học nhất trong khoảng hôm nay ± chừng này ngày. */
export const CURRENT_TERM_WINDOW_DAYS = 14;

/* ---------- Dữ liệu ---------- */

/** Một học kỳ. */
export const SchoolTermSchema = z.object({
  /** năm học, vd '2026-2027' */
  schoolYear: z.string().regex(/^\d{4}-\d{4}$/, 'Năm học không đúng dạng.'),
  /** mã học kỳ của trường, vd 'HK01', 'HK03' (hè), 'HK01_GD2' */
  term: z.string().regex(/^[A-Za-z0-9_]{1,20}$/, 'Học kỳ không đúng dạng.'),
});
export type SchoolTerm = z.infer<typeof SchoolTermSchema>;

/** Tham số của GET /school-schedule/sessions: học kỳ và tháng. */
export const SchoolSessionsQuerySchema = SchoolTermSchema.extend({
  /** tháng, vd '2026-12' */
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng không đúng dạng.'),
});
export type SchoolSessionsQuery = z.infer<typeof SchoolSessionsQuerySchema>;

/** Body trả về từ GET /school-schedule/terms. */
export const SchoolTermsResponseSchema = z.object({
  /** các học kỳ có lịch học, mới trước */
  terms: z.array(SchoolTermSchema),
  /** học kỳ đang học (CURRENT_TERM_WINDOW_DAYS); không có buổi nào quanh hôm nay thì học kỳ mới nhất đã bắt đầu; không có học kỳ nào thì null */
  currentTerm: SchoolTermSchema.nullable(),
});
export type SchoolTermsResponse = z.infer<typeof SchoolTermsResponseSchema>;

/** Một khung học của lớp: các buổi cùng thứ, cùng tiết, cùng giờ, cùng phòng. Giờ là giờ Việt Nam. */
export const SchoolClassSlotSchema = z.object({
  /** thứ: 1 = Thứ Hai … 6 = Thứ Bảy, 7 = Chủ nhật */
  weekday: z.number().int().min(1).max(7),
  /** các tiết, vd '1 - 3' */
  periods: z.string(),
  /** 'HH:mm' */
  startTime: z.string(),
  /** 'HH:mm' */
  endTime: z.string(),
  /** phòng, vd 'B.101'; ONLINE_ROOM = học trực tuyến; null = chưa xếp phòng */
  room: z.string().nullable(),
  /** ngày buổi đầu, buổi cuối của khung, 'YYYY-MM-DD' */
  firstDay: z.string(),
  lastDay: z.string(),
  /** số buổi của khung */
  sessionCount: z.number().int().positive(),
});
export type SchoolClassSlot = z.infer<typeof SchoolClassSlotSchema>;

/** Một lớp học phần có lịch trong học kỳ. */
export const SchoolClassSchema = z.object({
  /** mã lớp học phần đầy đủ, vd '26231LDS30101' */
  id: z.string(),
  /** mã lớp học phần ngắn, vd 'LDS30101' */
  classCode: z.string(),
  /** mã môn, vd 'LDS301' */
  subjectId: z.string(),
  /** tên môn, vd 'Luật Dân sự 1' */
  subjectName: z.string(),
  /** số tín chỉ của môn; null = trường không ghi */
  credits: z.number().nullable(),
  /** họ tên giảng viên giảng chính; [] = chưa phân công */
  lecturers: z.array(z.string()),
  /** tên lớp sinh hoạt được xếp học lớp này, vd '192-Luật HC51(A)'; [] = không xếp sẵn lớp nào */
  studentClasses: z.array(z.string()),
  /** các khung học, theo buổi đầu sớm trước */
  slots: z.array(SchoolClassSlotSchema),
});
export type SchoolClass = z.infer<typeof SchoolClassSchema>;

/** Body trả về từ GET /school-schedule/classes. */
export const SchoolClassesResponseSchema = SchoolTermSchema.extend({
  /** các lớp học phần, theo tên môn rồi mã lớp */
  classes: z.array(SchoolClassSchema),
  /** lúc máy chủ đọc database trường (ISO); máy chủ giữ kết quả SCHOOL_SCHEDULE_CACHE_MINUTES phút */
  readAt: z.string(),
});
export type SchoolClassesResponse = z.infer<typeof SchoolClassesResponseSchema>;

/** Một buổi học của một lớp học phần. Giờ là giờ Việt Nam. Môn, giảng viên… lấy từ lớp (SchoolClass) cùng classId. */
export const SchoolSessionSchema = z.object({
  /** mã riêng của buổi, vd '1234567@26231LDS30101' (mã buổi @ mã lớp học phần) */
  id: z.string(),
  /** mã lớp học phần đầy đủ, như SchoolClass.id */
  classId: z.string(),
  /** 'YYYY-MM-DDTHH:mm' */
  start: z.string(),
  /** 'YYYY-MM-DDTHH:mm', cùng ngày với start */
  end: z.string(),
  /** các tiết, vd '13 - 15' */
  periods: z.string(),
  /** phòng; ONLINE_ROOM = học trực tuyến; null = chưa xếp phòng */
  room: z.string().nullable(),
});
export type SchoolSession = z.infer<typeof SchoolSessionSchema>;

/** Body trả về từ GET /school-schedule/sessions. */
export const SchoolSessionsResponseSchema = SchoolSessionsQuerySchema.extend({
  /** các buổi học trong tháng, sớm trước */
  sessions: z.array(SchoolSessionSchema),
  /** lúc máy chủ đọc database trường (ISO) */
  readAt: z.string(),
});
export type SchoolSessionsResponse = z.infer<typeof SchoolSessionsResponseSchema>;

/**
 * Đường dẫn API danh sách lớp của một học kỳ.
 * @param term  học kỳ
 * @returns     vd '/school-schedule/classes?schoolYear=2026-2027&term=HK02'
 */
export function schoolClassesPath(term: SchoolTerm): string {
  return `${SCHOOL_SCHEDULE_ENDPOINTS.classes}?${new URLSearchParams({ schoolYear: term.schoolYear, term: term.term }).toString()}`;
}

/**
 * Đường dẫn API các buổi học của một học kỳ trong một tháng.
 * @param query  học kỳ, tháng
 * @returns      vd '/school-schedule/sessions?schoolYear=2026-2027&term=HK02&month=2026-12'
 */
export function schoolSessionsPath(query: SchoolSessionsQuery): string {
  return `${SCHOOL_SCHEDULE_ENDPOINTS.sessions}?${new URLSearchParams({ schoolYear: query.schoolYear, term: query.term, month: query.month }).toString()}`;
}

/* ---------- Tìm, lọc ---------- */

/**
 * Các giá trị khác nhau, bỏ ô trống, giữ thứ tự gặp.
 * @param values  các giá trị
 * @returns       mảng mới
 */
const distinctOf = <Value>(values: readonly (Value | null)[]): Value[] => [...new Set(values.filter((value): value is Value => value !== null && value !== ''))];

/**
 * Các thứ có học của lớp.
 * @param schoolClass  lớp học phần
 * @returns            vd [1, 4], Thứ Hai trước
 */
export const classWeekdays = (schoolClass: SchoolClass): number[] => distinctOf(schoolClass.slots.map((slot) => slot.weekday)).sort((first, second) => first - second);

/**
 * Các phòng học của lớp.
 * @param schoolClass  lớp học phần
 * @returns            vd ['B.101', 'C.204'], theo khung học; khung trực tuyến, chưa xếp phòng thì không có
 */
export const classRooms = (schoolClass: SchoolClass): string[] => distinctOf(schoolClass.slots.map(physicalRoomOf));

/**
 * Các hình thức học của lớp.
 * @param schoolClass  lớp học phần
 * @returns            vd ['inPerson', 'online'] khi có cả khung ở phòng và khung trực tuyến
 */
export const classStudyModes = (schoolClass: SchoolClass) => distinctOf(schoolClass.slots.map(studyModeOf));

/**
 * Chữ cả ô của một cột nhiều giá trị.
 * @param values  các giá trị
 * @returns       các giá trị nối bằng ', '; không có giá trị nào thì null (ô trống)
 */
const joinedOrNull = (values: readonly string[]): string | null => (values.length ? values.join(', ') : null);

/** Các cột của Lịch học toàn trường để tìm, lọc (ô tìm kiếm tìm trong chữ của các cột này). Giảng viên, lớp sinh hoạt, thứ, phòng: một lớp nhiều giá trị, lọc khớp khi một giá trị bằng. */
export const SCHOOL_CLASS_FIELDS: readonly TableField<SchoolClass>[] = [
  { key: 'subject', label: 'Môn học', type: 'select', getValue: (schoolClass) => schoolClass.subjectId, getLabel: (schoolClass) => schoolClass.subjectName },
  { key: 'classCode', label: 'Lớp học phần', type: 'text', getValue: (schoolClass) => schoolClass.classCode },
  {
    key: 'lecturer',
    label: 'Giảng viên',
    type: 'select',
    getValue: (schoolClass) => joinedOrNull(schoolClass.lecturers),
    getValues: (schoolClass) => schoolClass.lecturers,
  },
  {
    key: 'studentClass',
    label: 'Lớp sinh hoạt',
    type: 'select',
    getValue: (schoolClass) => joinedOrNull(schoolClass.studentClasses),
    getValues: (schoolClass) => schoolClass.studentClasses,
  },
  {
    key: 'weekday',
    label: 'Thứ',
    type: 'select',
    options: Object.entries(WEEKDAY_LABEL).map(([weekday, label]) => ({ value: weekday, label })),
    getValue: (schoolClass) => joinedOrNull(classWeekdays(schoolClass).map(String)),
    getLabel: (schoolClass) => classWeekdays(schoolClass).map((weekday) => WEEKDAY_LABEL[weekday]).join(', '),
    getValues: (schoolClass) => classWeekdays(schoolClass).map(String),
  },
  {
    key: 'room',
    label: 'Phòng',
    type: 'select',
    getValue: (schoolClass) => joinedOrNull(classRooms(schoolClass)),
    getValues: classRooms,
  },
  {
    key: 'studyMode',
    label: 'Hình thức học',
    type: 'select',
    options: STUDY_MODE_OPTIONS,
    getValue: (schoolClass) => joinedOrNull(classStudyModes(schoolClass)),
    getLabel: (schoolClass) => classStudyModes(schoolClass).map(studyModeLabel).join(', '),
    getValues: classStudyModes,
  },
];

/**
 * Khoảng ngày có lịch của các lớp: từ buổi đầu sớm nhất tới buổi cuối muộn nhất.
 * @param classes  các lớp học phần
 * @returns        from (gồm), to (ngày sau buổi cuối, không gồm) 'YYYY-MM-DD'; không có khung học nào thì null
 */
export function classesDateSpan(classes: readonly SchoolClass[]): { from: string; to: string } | null {
  const slots = classes.flatMap((schoolClass) => schoolClass.slots);
  if (!slots.length) return null;
  const from = slots.reduce((earliest, slot) => (slot.firstDay < earliest ? slot.firstDay : earliest), slots[0]!.firstDay);
  const last = slots.reduce((latest, slot) => (slot.lastDay > latest ? slot.lastDay : latest), slots[0]!.lastDay);
  return { from, to: addDays(last, 1) };
}

/* ---------- Câu thông báo, theo mã HTTP ---------- */

export const SCHOOL_SCHEDULE_MESSAGES = {
  /** học kỳ không có trong danh sách học kỳ (404) */
  404: 'Không có lịch học của học kỳ này.',
  /** tham số sai (422) */
  422: 'Học kỳ hoặc tháng không đúng dạng.',
  /** không kết nối được database của trường (503) */
  503: 'Chưa lấy được lịch học toàn trường từ hệ thống của trường.',
} as const;
