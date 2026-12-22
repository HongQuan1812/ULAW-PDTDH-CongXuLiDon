/* Trang con "Lịch thi" của trang thông tin cá nhân (#/thong-tin-ca-nhan/lich-thi) hoặc của trang xem người khác (#/ho-so/<id>/lich-thi),
   mở từ thẻ Lịch thi: lịch thi theo MSSV chính của người đó. Xem người khác cần quyền viewApplicant (cán bộ, Admin).
   Khung chung với Lịch học (CalendarSubpage): ô tìm, nút Lọc (Học kỳ, Môn học, Lớp học phần, Phòng, Ngày thi), câu ghi lịch dự kiến, lịch.
   Màu môn theo Lịch học (useExamColors). Ca thi đặt lên lịch theo examCalendarSlot (chỉ ghi buổi thì theo buổi); chữ giờ hiện đúng như trường ghi.
   Mở trang là xem tháng có ca thi sắp tới gần nhất (không có thì tháng hiện tại). */
import { useMemo } from 'react';
import {
  EXAM_FIELDS,
  EXAMS_NOTICE,
  examCalendarSlot,
  examDateLabel,
  examRoomsLabel,
  examTimeLabel,
  termLabel,
  vietnamNow,
  type Exam,
} from '@ulaw/shared';
import { useParams } from 'react-router';
import { useExamsOf } from '../../api/exams';
import { PAGE_LABEL, PAGE_PATH, PERSON_PROFILE_LABEL, PROFILE_SUBPAGE_LABEL, personProfilePath } from '../../app/paths';
import type { CalendarEntryText } from '../../features/calendar/ScheduleCalendar';
import { CalendarSubpage } from './CalendarSubpage';
import { useExamColors } from './ExamItem';
import { SchoolDataNotice } from './SchoolDataNotice';

/** Chưa tải xong thì chưa có ca thi nào. */
const NO_EXAMS: ExamEntry[] = [];

/** Ca thi kèm chỗ trên lịch. */
type ExamEntry = Exam & { start: string; end: string };

/**
 * Chữ trên khối ca thi.
 * @param exam  ca thi
 * @returns     giờ (hoặc buổi); ngày · giờ; các phòng; lớp học phần · lần thi · học kỳ
 */
const examText = (exam: ExamEntry): CalendarEntryText => ({
  startTime: examTimeLabel({ ...exam, endTime: null }),
  time: `${examDateLabel(exam)} · ${examTimeLabel(exam)}`,
  place: examRoomsLabel(exam),
  extra: [exam.classCode && `Lớp ${exam.classCode}`, exam.attempt > 1 && `Thi lần ${exam.attempt}`, termLabel(exam)].filter(Boolean).join(' · '),
});

/**
 * Trang Lịch thi của mình.
 * @returns  trang: nút quay lại, thẻ Lịch thi
 */
export function MyExamsPage() {
  return <ExamsPage profilePath={PAGE_PATH.profile} profileLabel={PAGE_LABEL.profile} tableId="profile.exams" />;
}

/**
 * Trang Lịch thi của người trong đường dẫn.
 * @returns  trang: nút quay lại, thẻ Lịch thi
 */
export function PersonExamsPage() {
  const { userId = '' } = useParams();
  return <ExamsPage userId={userId} profilePath={personProfilePath(userId)} profileLabel={PERSON_PROFILE_LABEL} tableId="person.exams" />;
}

/**
 * Trang Lịch thi: tải lịch thi, đặt từng ca lên lịch rồi hiện bằng khung chung.
 * @param userId        id người đang xem; bỏ trống = của mình
 * @param profilePath   đường dẫn trang thông tin để quay lại
 * @param profileLabel  tên trang thông tin trên nút quay lại
 * @param tableId       tên riêng để nhớ ô tìm, bộ lọc
 * @returns             trang
 */
function ExamsPage({ userId, profilePath, profileLabel, tableId }: { userId?: string; profilePath: string; profileLabel: string; tableId: string }) {
  const examsQuery = useExamsOf(userId);
  const exams = examsQuery.data?.exams;
  const entries = useMemo(() => exams?.map((exam): ExamEntry => ({ ...exam, ...examCalendarSlot(exam) })), [exams]);
  const colorOf = useExamColors(userId, entries ?? NO_EXAMS);

  // Mở ở tháng có ca thi sắp tới gần nhất
  const today = vietnamNow().slice(0, 10);
  const nextExamDate = exams?.find((exam) => exam.date >= today)?.date;

  return (
    <CalendarSubpage
      title={PROFILE_SUBPAGE_LABEL.exams}
      query={examsQuery}
      entries={entries}
      fields={EXAM_FIELDS}
      textOf={examText}
      unit={{ count: 'ca', noun: 'ca thi' }}
      searchLabel="Tìm ca thi"
      colorOf={colorOf}
      notice={<SchoolDataNotice text={EXAMS_NOTICE} />}
      defaultPeriod={{ view: 'month', date: nextExamDate ?? today }}
      profilePath={profilePath}
      profileLabel={profileLabel}
      tableId={tableId}
    />
  );
}
