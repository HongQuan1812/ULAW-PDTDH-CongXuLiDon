/* Thẻ Lịch thi ở lưới thẻ của trang thông tin cá nhân: mọi ca thi sắp tới (môn nào, khi nào, phòng nào), cùng kiểu thẻ Lịch học;
   danh sách cao tối đa khoảng 3 ca, dài hơn thì cuộn trong thẻ.
   Tổng và phần thân cùng dùng một lần tải lịch thi (useExamsOf), cùng lần tải với trang Lịch thi.
   Dùng ở trang của mình và trang xem người khác (userId). */
import { EXAMS_NOTICE, vietnamNow } from "@ulaw/shared";
import { useExamsOf } from "../../api/exams";
import { ExamItem, useExamColors } from "./ExamItem";
import { SchoolDataNotice } from "./SchoolDataNotice";
import styles from "./ProfilePage.module.css";

/**
 * Các ca thi từ hôm nay trở đi của mình hoặc của người khác, sớm trước.
 * @param userId  id người đang xem; bỏ trống = của mình
 * @returns       ca thi sắp tới, màu môn, đang tải, lỗi
 */
function useUpcomingExams(userId?: string) {
  const { data, isPending, isError } = useExamsOf(userId);
  const today = vietnamNow().slice(0, 10);
  const exams = data?.exams ?? [];
  return {
    upcomingExams: exams.filter((exam) => exam.date >= today),
    colorOf: useExamColors(userId, exams),
    isPending,
    isError,
  };
}

/**
 * Tổng bên phải tên thẻ.
 * @param userId  id người đang xem; bỏ trống = của mình
 * @returns       "N ca sắp thi"; chưa tải xong hoặc lỗi thì để trống
 */
export function ExamsUpcomingTotal({ userId }: { userId?: string }) {
  const { upcomingExams, isPending, isError } = useUpcomingExams(userId);
  return isPending || isError ? null : <>{upcomingExams.length} ca sắp thi</>;
}

/**
 * Phần thân thẻ: mọi ca thi sắp tới, gần trước, mỗi ca một khối (ExamItem), cuộn trong thẻ; dưới cùng là câu nhắc lịch có thể thay đổi.
 * @param userId  id người đang xem; bỏ trống = của mình
 * @returns       danh sách; đang tải / lỗi / không có ca sắp tới thì một câu
 */
export function ExamsUpcomingBody({ userId }: { userId?: string }) {
  const { upcomingExams, colorOf, isPending, isError } =
    useUpcomingExams(userId);
  const emptyText = isPending
    ? "Đang tải…"
    : isError
      ? "Không tải được lịch thi"
      : upcomingExams.length
        ? null
        : "Chưa có lịch thi sắp tới";

  return (
    <span className={styles.todayList}>
      {emptyText ? (
        <span
          className={isError ? styles.galleryError : styles.galleryEmpty}
          role={isError ? "alert" : undefined}
        >
          {emptyText}
        </span>
      ) : (
        <span className={styles.examScroll}>
          {upcomingExams.map((exam) => (
            <ExamItem key={exam.id} exam={exam} color={colorOf(exam)} />
          ))}
        </span>
      )}
      {!isError && <SchoolDataNotice text={EXAMS_NOTICE} />}
    </span>
  );
}
