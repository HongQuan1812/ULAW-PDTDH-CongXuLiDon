/* HỢP ĐỒNG nhóm API lịch học: đường dẫn, dữ liệu nhận, câu thông báo.
   Lịch học đọc từ database trường, chỉ xem. Frontend và backend cùng theo file này. */
import { z } from 'zod';
import type { TableField } from '../business-rules/lists--query';

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const SCHEDULE_ENDPOINTS = {
  /** GET → ScheduleResponse: lịch học của mình, mọi học kỳ của MSSV chính, đọc từ database trường.
      Không phải sinh viên thì sessions rỗng. Database trường lỗi thì 503 */
  mySchedule: '/profile/me/schedule',
  /** GET → ScheduleResponse: lịch học của người khác (MSSV chính của người đó), cần quyền viewApplicant như xem thông tin sinh viên.
      403 thiếu quyền · 404 không có người này · 503 database trường lỗi */
  personSchedule: '/profile/:userId/schedule',
} as const;

/**
 * Đường dẫn API lịch học của một người dùng khác.
 * @param userId  id người dùng
 * @returns       vd '/profile/sv-2/schedule'
 */
export function personSchedulePath(userId: string): string {
  return SCHEDULE_ENDPOINTS.personSchedule.replace(':userId', encodeURIComponent(userId));
}

/* ---------- Dữ liệu ---------- */

/** Một buổi học của một lớp học phần sinh viên đã đăng ký. Giờ là giờ Việt Nam. */
export const ClassSessionSchema = z.object({
  /** mã riêng của buổi, vd '1234567@26131QTC30201' (mã buổi @ mã lớp học phần) */
  id: z.string(),
  /** MSSV đã đăng ký lớp học phần này (MSSV chính) */
  studentId: z.string(),
  /** 'YYYY-MM-DDTHH:mm' */
  start: z.string(),
  /** 'YYYY-MM-DDTHH:mm', cùng ngày với start */
  end: z.string(),
  /** các tiết, vd '13 - 15' */
  periods: z.string(),
  /** phòng, vd 'C.204NTT'; null = chưa xếp phòng */
  room: z.string().nullable(),
  /** mã môn, vd 'LSN301' */
  subjectId: z.string(),
  /** tên môn, vd 'Lịch sử Nhà nước và pháp luật' */
  subjectName: z.string(),
  /** mã lớp học phần, vd 'KNPL0103' */
  classCode: z.string(),
  /** năm học, vd '2025-2026' */
  schoolYear: z.string(),
  /** học kỳ, vd 'HK01' */
  term: z.string(),
});
export type ClassSession = z.infer<typeof ClassSessionSchema>;

/** Body trả về từ GET /profile/me/schedule. */
export const ScheduleResponseSchema = z.object({
  /** các buổi học, sớm trước */
  sessions: z.array(ClassSessionSchema),
});
export type ScheduleResponse = z.infer<typeof ScheduleResponseSchema>;

/* ---------- Tìm, lọc ---------- */

/**
 * Tên học kỳ của buổi học.
 * @param session  buổi học (năm học, học kỳ)
 * @returns        vd 'Học kỳ 1 · 2025-2026'; mã học kỳ không theo dạng HKnn thì giữ nguyên mã
 */
export function termLabel(session: Pick<ClassSession, 'schoolYear' | 'term'>): string {
  const termNumber = /^HK0*(\d+)$/i.exec(session.term)?.[1];
  return `${termNumber ? `Học kỳ ${termNumber}` : session.term} · ${session.schoolYear}`;
}

/**
 * Chữ các tiết của buổi học.
 * @param session  buổi học
 * @returns        vd 'Tiết 7–9' (gạch nối liền, không xuống dòng giữa chừng)
 */
export function periodsLabel(session: Pick<ClassSession, 'periods'>): string {
  return `Tiết ${session.periods.replace(/\s*-\s*/g, '–')}`;
}

/**
 * Chữ phòng học của buổi học.
 * @param session  buổi học
 * @returns        vd 'Phòng B.204'; chưa xếp phòng thì 'Chưa xếp phòng'
 */
export function roomLabel(session: Pick<ClassSession, 'room'>): string {
  return session.room ? `Phòng ${session.room}` : 'Chưa xếp phòng';
}

/** Các cột của Lịch học để tìm, lọc (ô tìm kiếm tìm trong chữ của các cột này). Lựa chọn lọc lấy từ các buổi học, theo thứ tự gặp (sớm trước). */
export const SCHEDULE_FIELDS: readonly TableField<ClassSession>[] = [
  { key: 'term', label: 'Học kỳ', type: 'select', getValue: (session) => `${session.schoolYear}/${session.term}`, getLabel: termLabel },
  { key: 'subject', label: 'Môn học', type: 'select', getValue: (session) => session.subjectId, getLabel: (session) => session.subjectName },
  { key: 'classCode', label: 'Lớp học phần', type: 'text', getValue: (session) => session.classCode },
  { key: 'room', label: 'Phòng', type: 'select', getValue: (session) => session.room },
  { key: 'date', label: 'Ngày học', type: 'date', getValue: (session) => session.start.slice(0, 10) },
];

/* ---------- Câu thông báo, theo mã HTTP ---------- */

export const SCHEDULE_MESSAGES = {
  /** không kết nối được database của trường (503) */
  503: 'Chưa lấy được lịch học từ hệ thống của trường.',
} as const;
