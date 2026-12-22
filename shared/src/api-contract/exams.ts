/* HỢP ĐỒNG nhóm API lịch thi: đường dẫn, dữ liệu nhận, câu thông báo.
   Lịch thi đọc từ database trường, chỉ xem; chỉ lấy ca thi trường đánh dấu đang dùng. Trường chưa có cột "đã chính thức",
   nên giao diện nhắc lịch có thể thay đổi (EXAMS_NOTICE). Frontend và backend cùng theo file này. */
import { z } from 'zod';
import type { TableField } from '../business-rules/lists--query';
import { formatDate } from '../business-rules/lists--display-text';
import { WEEKDAY_LABEL } from './backups';
import { termLabel } from './schedule';

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const EXAM_ENDPOINTS = {
  /** GET → ExamsResponse: lịch thi của mình, mọi học kỳ của MSSV chính, đọc từ database trường.
      Không phải sinh viên thì exams rỗng. Database trường lỗi thì 503 */
  myExams: '/profile/me/exams',
  /** GET → ExamsResponse: lịch thi của người khác (MSSV chính của người đó), cần quyền viewApplicant như xem lịch học.
      403 thiếu quyền · 404 không có người này · 503 database trường lỗi */
  personExams: '/profile/:userId/exams',
} as const;

/**
 * Đường dẫn API lịch thi của một người dùng khác.
 * @param userId  id người dùng
 * @returns       vd '/profile/sv-2/exams'
 */
export function personExamsPath(userId: string): string {
  return EXAM_ENDPOINTS.personExams.replace(':userId', encodeURIComponent(userId));
}

/* ---------- Dữ liệu ---------- */

/** Một ca thi của một lớp học phần sinh viên đã đăng ký. Giờ là giờ Việt Nam. */
export const ExamSchema = z.object({
  /** mã ca thi của database trường, vd '215482' */
  id: z.string(),
  /** MSSV đã đăng ký lớp học phần này (MSSV chính) */
  studentId: z.string(),
  /** ngày thi 'YYYY-MM-DD' */
  date: z.string(),
  /** giờ bắt đầu 'HH:mm'; null = trường không ghi giờ cụ thể */
  beginTime: z.string().nullable(),
  /** giờ kết thúc 'HH:mm'; null = trường không ghi */
  endTime: z.string().nullable(),
  /** buổi thi khi trường không ghi giờ, vd 'Sáng', 'Chiều', 'Cả ngày'; null = có giờ hoặc không ghi gì */
  timeText: z.string().nullable(),
  /** các phòng thi, vd ['C.203NTT', 'C.204NTT']; [] = chưa xếp phòng */
  rooms: z.array(z.string()),
  /** lần thi, vd 1, 2 */
  attempt: z.number().int(),
  /** mã môn, vd 'LDD03' */
  subjectId: z.string(),
  /** tên môn, vd 'Luật Đất đai' */
  subjectName: z.string(),
  /** mã lớp học phần, vd 'LDD0308' */
  classCode: z.string(),
  /** năm học, vd '2026-2027' */
  schoolYear: z.string(),
  /** học kỳ, vd 'HK01' */
  term: z.string(),
});
export type Exam = z.infer<typeof ExamSchema>;

/** Body trả về từ GET /profile/me/exams. */
export const ExamsResponseSchema = z.object({
  /** các ca thi, sớm trước */
  exams: z.array(ExamSchema),
});
export type ExamsResponse = z.infer<typeof ExamsResponseSchema>;

/* ---------- Chữ hiện ---------- */

/** Câu nhắc kèm lịch thi (thẻ, trang Lịch thi): trường chưa đánh dấu lịch nào đã chính thức. */
export const EXAMS_NOTICE = 'Lịch thi có thể thay đổi, hãy xem thông báo chính thức của trường';

/**
 * Chữ ngày thi.
 * @param exam  ca thi
 * @returns     vd 'Thứ Bảy, 08/05/2027'
 */
export function examDateLabel(exam: Pick<Exam, 'date'>): string {
  // getUTCDay: 0 = Chủ nhật … 6 = Thứ Bảy; WEEKDAY_LABEL: 1 = Thứ Hai … 7 = Chủ nhật
  const weekday = new Date(`${exam.date}T00:00:00Z`).getUTCDay() || 7;
  return `${WEEKDAY_LABEL[weekday]}, ${formatDate(exam.date)}`;
}

/**
 * Chữ giờ thi.
 * @param exam  ca thi
 * @returns     vd '09:30–11:30', '09:30', 'Sáng'; trường không ghi gì thì 'Chưa có giờ'
 */
export function examTimeLabel(exam: Pick<Exam, 'beginTime' | 'endTime' | 'timeText'>): string {
  if (exam.beginTime) return exam.endTime ? `${exam.beginTime}–${exam.endTime}` : exam.beginTime;
  return exam.timeText ?? 'Chưa có giờ';
}

/**
 * Chữ phòng thi.
 * @param exam  ca thi
 * @returns     vd 'Phòng C.203NTT, C.204NTT'; chưa xếp phòng thì 'Chưa xếp phòng'
 */
export function examRoomsLabel(exam: Pick<Exam, 'rooms'>): string {
  return exam.rooms.length ? `Phòng ${exam.rooms.join(', ')}` : 'Chưa xếp phòng';
}

/* ---------- Đặt lên lịch ---------- */

/** Ca thi không ghi giờ kết thúc thì vẽ dài bấy nhiêu phút trên lịch. */
const EXAM_DEFAULT_MINUTES = 120;

/** Khoảng giờ vẽ trên lịch khi trường chỉ ghi buổi; buổi khác (Cả ngày) hoặc không ghi gì thì vẽ cả ngày 07:00–17:00. */
const EXAM_PART_OF_DAY_HOURS: Record<string, readonly [string, string]> = {
  sáng: ['07:00', '11:30'],
  chiều: ['13:00', '17:00'],
};

/**
 * Chỗ của ca thi trên lịch (chỉ để vẽ; chữ giờ hiện theo examTimeLabel).
 * @param exam  ca thi
 * @returns     start, end dạng 'YYYY-MM-DDTHH:mm' cùng ngày: có giờ bắt đầu mà không có giờ kết thúc thì dài 2 tiếng;
 *              chỉ ghi Sáng / Chiều thì 07:00–11:30 / 13:00–17:00; còn lại 07:00–17:00
 */
export function examCalendarSlot(exam: Pick<Exam, 'date' | 'beginTime' | 'endTime' | 'timeText'>): { start: string; end: string } {
  if (exam.beginTime) {
    // Giờ kết thúc thiếu hoặc không sau giờ bắt đầu thì lấy bắt đầu + 2 tiếng, không quá 23:59
    const [hours = 0, minutes = 0] = exam.beginTime.split(':').map(Number);
    const endMinutes = Math.min(hours * 60 + minutes + EXAM_DEFAULT_MINUTES, 23 * 60 + 59);
    const defaultEnd = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
    const end = exam.endTime && exam.endTime > exam.beginTime ? exam.endTime : defaultEnd;
    return { start: `${exam.date}T${exam.beginTime}`, end: `${exam.date}T${end}` };
  }
  const [begin, end] = EXAM_PART_OF_DAY_HOURS[exam.timeText?.toLowerCase() ?? ''] ?? ['07:00', '17:00'];
  return { start: `${exam.date}T${begin}`, end: `${exam.date}T${end}` };
}

/* ---------- Tìm, lọc ---------- */

/** Các cột của Lịch thi để tìm, lọc (ô tìm kiếm tìm trong chữ của các cột này). Lựa chọn lọc lấy từ các ca thi, theo thứ tự gặp (sớm trước). */
export const EXAM_FIELDS: readonly TableField<Exam>[] = [
  { key: 'term', label: 'Học kỳ', type: 'select', getValue: (exam) => `${exam.schoolYear}/${exam.term}`, getLabel: termLabel },
  { key: 'subject', label: 'Môn học', type: 'select', getValue: (exam) => exam.subjectId, getLabel: (exam) => exam.subjectName },
  { key: 'classCode', label: 'Lớp học phần', type: 'text', getValue: (exam) => exam.classCode },
  { key: 'room', label: 'Phòng', type: 'text', getValue: (exam) => exam.rooms.join(', ') },
  { key: 'date', label: 'Ngày thi', type: 'date', getValue: (exam) => exam.date },
];

/* ---------- Câu thông báo, theo mã HTTP ---------- */

export const EXAM_MESSAGES = {
  /** không kết nối được database của trường (503) */
  503: 'Chưa lấy được lịch thi từ hệ thống của trường.',
} as const;
