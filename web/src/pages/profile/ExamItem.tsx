/* Một ca thi trong danh sách (thẻ Lịch thi ở trang thông tin): vạch trái màu môn như khối buổi học;
   ngày · giờ; tên môn; các phòng, lớp học phần, lần thi. Câu ghi lịch thi là dự kiến và màu môn theo Lịch học, dùng chung với trang Lịch thi. */
import { useMemo, type CSSProperties } from "react";
import {
  EXAMS_NOTICE,
  examDateLabel,
  examRoomsLabel,
  examTimeLabel,
  type Exam,
} from "@ulaw/shared";
import { useScheduleOf } from "../../api/schedule";
import {
  subjectColors,
  type SubjectColorOf,
} from "../../features/calendar/subjectColors";
import styles from "./ProfilePage.module.css";

/**
 * Màu môn của lịch thi, thống nhất với Lịch học: môn có buổi học thì cùng màu bên Lịch học,
 * môn chỉ có lịch thi thì lấy màu kế tiếp trong học kỳ đó. Lịch học chưa tải được thì gán theo lịch thi.
 * @param userId  id người đang xem; bỏ trống = của mình
 * @param exams   mọi ca thi (chưa lọc), sớm trước
 * @returns       hàm lấy màu CSS của một ca thi
 */
export function useExamColors(
  userId: string | undefined,
  exams: readonly Exam[],
): SubjectColorOf {
  const sessions = useScheduleOf(userId).data?.sessions;
  // buổi học trước để môn có buổi học lấy đúng màu bên Lịch học
  return useMemo(
    () => subjectColors([...(sessions ?? []), ...exams]),
    [sessions, exams],
  );
}

/**
 * Một ca thi.
 * @param exam   ca thi
 * @param color  màu CSS của môn (subjectColors)
 * @returns      khối ca thi
 */
export function ExamItem({ exam, color }: { exam: Exam; color: string }) {
  return (
    <span
      className={styles.todaySession}
      style={{ "--c": color } as CSSProperties}
    >
      <time dateTime={exam.date}>
        {examDateLabel(exam)} · {examTimeLabel(exam)}
      </time>
      <b>{exam.subjectName}</b>
      <span>
        {examRoomsLabel(exam)}
        {exam.classCode && ` · Lớp ${exam.classCode}`}
        {exam.attempt > 1 && ` · Thi lần ${exam.attempt}`}
      </span>
    </span>
  );
}

/**
 * Câu ghi lịch thi là dự kiến (trường chưa đánh dấu lịch nào đã chính thức).
 * @returns  một dòng chữ nhạt
 */
export function ExamsNotice() {
  return <span className={styles.examsNotice}>{EXAMS_NOTICE}</span>;
}
