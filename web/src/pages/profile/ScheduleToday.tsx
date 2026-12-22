/* Thẻ Lịch học ở lưới thẻ của trang thông tin cá nhân: các buổi học hôm nay (môn nào, khi nào), cùng kiểu thẻ đơn.
   Tổng và phần thân cùng dùng một lần tải lịch học (useScheduleOf), cùng lần tải với trang Lịch học.
   Dùng ở trang của mình và trang xem người khác (userId). */
import type { CSSProperties } from "react";
import {
  calendarTimeText,
  periodsLabel,
  roomLabel,
  SCHEDULE_NOTICE,
  vietnamNow,
} from "@ulaw/shared";
import { useScheduleOf } from "../../api/schedule";
import { subjectColors } from "../../features/calendar/subjectColors";
import { SchoolDataNotice } from "./SchoolDataNotice";
import styles from "./ProfilePage.module.css";

/**
 * Các buổi học hôm nay của mình hoặc của người khác, sớm trước.
 * @param userId  id người đang xem; bỏ trống = của mình
 * @returns       buổi học hôm nay, màu môn, đang tải, lỗi
 */
function useTodaySessions(userId?: string) {
  const { data, isPending, isError } = useScheduleOf(userId);
  const today = vietnamNow().slice(0, 10);
  const sessions = data?.sessions ?? [];
  return {
    todaySessions: sessions.filter(
      (session) => session.start.slice(0, 10) === today,
    ),
    colorOf: subjectColors(sessions),
    isPending,
    isError,
  };
}

/**
 * Tổng bên phải tên thẻ.
 * @param userId  id người đang xem; bỏ trống = của mình
 * @returns       "N buổi hôm nay"; chưa tải xong hoặc lỗi thì để trống
 */
export function ScheduleTodayTotal({ userId }: { userId?: string }) {
  const { todaySessions, isPending, isError } = useTodaySessions(userId);
  return isPending || isError ? null : <>{todaySessions.length} buổi hôm nay</>;
}

/**
 * Phần thân thẻ: mỗi buổi học hôm nay một dòng (vạch màu môn): giờ bắt đầu – kết thúc; tên môn; phòng, tiết.
 * Không có thanh chia đoạn như thẻ đơn (mỗi kiểu biểu đồ một loại số liệu): danh sách chiếm cả hàng của thanh, nằm sát dưới tên thẻ.
 * @param userId  id người đang xem; bỏ trống = của mình
 * @returns       danh sách, dưới cùng câu nhắc lịch có thể thay đổi; đang tải / lỗi / hôm nay không có buổi thì một câu
 */
export function ScheduleTodayBody({ userId }: { userId?: string }) {
  const { todaySessions, colorOf, isPending, isError } =
    useTodaySessions(userId);
  const emptyText = isPending
    ? "Đang tải…"
    : isError
      ? "Không tải được lịch học"
      : todaySessions.length
        ? null
        : "Hôm nay không có buổi học";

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
        <>
          {todaySessions.map((session) => (
            <span
              key={session.id}
              className={styles.todaySession}
              style={{ "--c": colorOf(session) } as CSSProperties}
            >
              <time dateTime={session.start}>{calendarTimeText(session)}</time>
              <b>{session.subjectName}</b>
              <span>
                {roomLabel(session)} · {periodsLabel(session)}
              </span>
            </span>
          ))}
        </>
      )}
      {!isError && <SchoolDataNotice text={SCHEDULE_NOTICE} />}
    </span>
  );
}
