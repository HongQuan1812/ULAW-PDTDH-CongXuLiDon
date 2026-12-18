/* Thẻ Lịch học ở lưới thẻ của trang thông tin cá nhân: các buổi học hôm nay (môn nào, khi nào), cùng kiểu thẻ đơn.
   Tổng và phần thân cùng dùng một lần tải lịch học (useMySchedule), cùng lần tải với trang Lịch học. */
import type { CSSProperties } from "react";
import {
  calendarTimeText,
  periodsLabel,
  roomLabel,
  vietnamNow,
} from "@ulaw/shared";
import { useMySchedule } from "../../api/schedule";
import { subjectColors } from "../../features/calendar/subjectColors";
import styles from "./ProfilePage.module.css";

/**
 * Các buổi học hôm nay của mình, sớm trước.
 * @returns  buổi học hôm nay, màu môn, đang tải, lỗi
 */
function useTodaySessions() {
  const { data, isPending, isError } = useMySchedule();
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
 * @returns  "N buổi hôm nay"; chưa tải xong hoặc lỗi thì để trống
 */
export function ScheduleTodayTotal() {
  const { todaySessions, isPending, isError } = useTodaySessions();
  return isPending || isError ? null : <>{todaySessions.length} buổi hôm nay</>;
}

/**
 * Phần thân thẻ: mỗi buổi học hôm nay một dòng (vạch màu môn): giờ bắt đầu – kết thúc; tên môn; phòng, tiết.
 * Không có thanh chia đoạn như thẻ đơn (mỗi kiểu biểu đồ một loại số liệu): danh sách chiếm cả hàng của thanh, nằm sát dưới tên thẻ.
 * @returns  danh sách; đang tải / lỗi / hôm nay không có buổi thì một câu
 */
export function ScheduleTodayBody() {
  const { todaySessions, colorOf, isPending, isError } = useTodaySessions();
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
    </span>
  );
}
