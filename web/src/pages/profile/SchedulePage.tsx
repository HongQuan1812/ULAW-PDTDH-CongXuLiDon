/* Trang con "Lịch học" của trang thông tin cá nhân (#/thong-tin-ca-nhan/lich-hoc) hoặc của trang xem người khác (#/ho-so/<id>/lich-hoc),
   mở từ thẻ Lịch học: lịch theo MSSV chính của người đó. Xem người khác cần quyền viewApplicant (cán bộ, Admin).
   Khung chung với Lịch thi (CalendarSubpage): ô tìm (môn, lớp học phần, phòng…), nút Lọc (Học kỳ, Môn học, Lớp học phần, Phòng, Ngày học), lịch.
   Mở trang là xem tuần hiện tại. */
import { SCHEDULE_FIELDS, SCHEDULE_NOTICE, calendarTimeText, periodsLabel, roomLabel, termLabel, vietnamNow, type ClassSession } from '@ulaw/shared';
import { useParams } from 'react-router';
import { useScheduleOf } from '../../api/schedule';
import { PAGE_LABEL, PAGE_PATH, PERSON_PROFILE_LABEL, PROFILE_SUBPAGE_LABEL, personProfilePath } from '../../app/paths';
import { ONLINE_OUTLINE, type CalendarEntryText } from '../../features/calendar/ScheduleCalendar';
import { CalendarSubpage } from './CalendarSubpage';
import { SchoolDataNotice } from './SchoolDataNotice';

/**
 * Chữ trên khối buổi học.
 * @param session  buổi học
 * @returns        giờ bắt đầu; giờ · tiết; phòng; lớp học phần · học kỳ
 */
const sessionText = (session: ClassSession): CalendarEntryText => ({
  startTime: session.start.slice(11),
  time: `${calendarTimeText(session)} · ${periodsLabel(session)}`,
  place: roomLabel(session),
  extra: `Lớp ${session.classCode} · ${termLabel(session)}`,
});

/**
 * Trang Lịch học của mình.
 * @returns  trang: nút quay lại, thẻ Lịch học
 */
export function MySchedulePage() {
  return <SchedulePage profilePath={PAGE_PATH.profile} profileLabel={PAGE_LABEL.profile} tableId="profile.schedule" />;
}

/**
 * Trang Lịch học của người trong đường dẫn.
 * @returns  trang: nút quay lại, thẻ Lịch học
 */
export function PersonSchedulePage() {
  const { userId = '' } = useParams();
  return <SchedulePage userId={userId} profilePath={personProfilePath(userId)} profileLabel={PERSON_PROFILE_LABEL} tableId="person.schedule" />;
}

/**
 * Trang Lịch học: tải lịch học rồi hiện bằng khung chung.
 * @param userId        id người đang xem; bỏ trống = của mình
 * @param profilePath   đường dẫn trang thông tin để quay lại
 * @param profileLabel  tên trang thông tin trên nút quay lại
 * @param tableId       tên riêng để nhớ ô tìm, bộ lọc
 * @returns             trang
 */
function SchedulePage({ userId, profilePath, profileLabel, tableId }: { userId?: string; profilePath: string; profileLabel: string; tableId: string }) {
  const scheduleQuery = useScheduleOf(userId);
  return (
    <CalendarSubpage
      title={PROFILE_SUBPAGE_LABEL.schedule}
      query={scheduleQuery}
      entries={scheduleQuery.data?.sessions}
      fields={SCHEDULE_FIELDS}
      textOf={sessionText}
      unit={{ count: 'buổi', noun: 'buổi học' }}
      searchLabel="Tìm buổi học"
      outlined={ONLINE_OUTLINE}
      notice={<SchoolDataNotice text={SCHEDULE_NOTICE} />}
      defaultPeriod={{ view: 'week', date: vietnamNow().slice(0, 10) }}
      profilePath={profilePath}
      profileLabel={profileLabel}
      tableId={tableId}
    />
  );
}
