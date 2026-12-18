/* Màu của từng môn trên Lịch học (vạch trái khối buổi học, chấm ở chú thích, thẻ tháng, thẻ Lịch học ở trang thông tin) và Lịch thi.
   Màu lấy từ bảng màu chữ có sẵn (--rt-*, đổi theo giao diện sáng / tối).
   Màu gắn với một môn trong một học kỳ: cùng môn cùng học kỳ thì cùng màu ở mọi kiểu xem; học lại ở học kỳ khác thì tính lại.
   Các môn cùng học kỳ khác màu nhau (học kỳ quá 8 môn thì lặp lại); khác học kỳ thì màu có thể trùng. */
import type { ClassSession } from '@ulaw/shared';

/** Các màu dùng cho môn, theo thứ tự gán. */
const SUBJECT_COLORS = ['blue', 'green', 'orange', 'purple', 'red', 'yellow', 'pink', 'brown'].map((hue) => `var(--rt-${hue})`);

/** Môn trong một học kỳ: buổi học hoặc ca thi đều có. */
type SubjectOfTerm = Pick<ClassSession, 'schoolYear' | 'term' | 'subjectId'>;

/** Lấy màu CSS của môn của một buổi học / ca thi. */
export type SubjectColorOf = (session: SubjectOfTerm) => string;

/**
 * Khóa một môn trong một học kỳ.
 * @param session  buổi học / ca thi
 * @returns        vd '2025-2026/2/LSN301'
 */
export const subjectTermKey = (session: SubjectOfTerm) => `${session.schoolYear}/${session.term}/${session.subjectId}`;

/**
 * Gán màu cho từng môn của từng học kỳ: trong mỗi học kỳ, môn gặp trước lấy màu trước.
 * @param sessions  mọi buổi học / ca thi (chưa lọc, để màu không đổi theo bộ lọc), sớm trước
 * @returns         hàm lấy màu CSS của một buổi học / ca thi (không có trong danh sách thì màu nhạt)
 */
export function subjectColors(sessions: readonly SubjectOfTerm[]): SubjectColorOf {
  const colors = new Map<string, string>();
  const subjectCountByTerm = new Map<string, number>();
  sessions.forEach((session) => {
    const key = subjectTermKey(session);
    if (colors.has(key)) return;
    const termKey = `${session.schoolYear}/${session.term}`;
    const index = subjectCountByTerm.get(termKey) ?? 0;
    subjectCountByTerm.set(termKey, index + 1);
    colors.set(key, SUBJECT_COLORS[index % SUBJECT_COLORS.length]!);
  });
  return (session) => colors.get(subjectTermKey(session)) ?? 'var(--faint)';
}
