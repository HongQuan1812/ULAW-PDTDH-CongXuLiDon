/* Dạng Lịch của Lịch học toàn trường: lịch Tháng / Tuần (features/calendar, như Lịch học), mở ra là lịch tháng, mỗi buổi học một khối.
   Vẽ buổi học của các lớp đã tìm, lọc.
   Buổi học tải theo tháng: kì đang xem chạm tháng nào (trong khoảng có lịch của học kỳ) thì tải tháng đó; tháng đã tải thì dùng lại. */
import { useMemo } from 'react';
import {
  calendarMonths,
  calendarRange,
  calendarTimeText,
  classesDateSpan,
  monthStart,
  periodsLabel,
  roomLabel,
  vietnamNow,
  type SchoolClass,
  type SchoolSession,
  type SchoolTerm,
} from '@ulaw/shared';
import { useSchoolSessions } from '../../api/school-schedule';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import type { Period } from '../../components/PeriodNav';
import { ONLINE_OUTLINE, ScheduleCalendar, type CalendarEntry, type CalendarEntryText } from '../../features/calendar/ScheduleCalendar';
import { subjectColors } from '../../features/calendar/subjectColors';
import styles from './SchoolSchedulePage.module.css';

/** Lịch toàn trường chỉ xem theo tuần, tháng (cả năm thì quá nhiều buổi). */
const CALENDAR_VIEWS = ['month', 'week'] as const;

/** Một khối trên lịch: buổi học kèm môn, lớp, giảng viên của lớp. */
interface ClassSessionEntry extends CalendarEntry {
  classCode: string;
  periods: string;
  room: string | null;
  lecturers: readonly string[];
}

/**
 * Chữ trên khối buổi học.
 * @param entry  buổi học
 * @returns      giờ bắt đầu; giờ · tiết; mã lớp · phòng; giảng viên (chỉ hiện khi mở khối)
 */
const entryText = (entry: ClassSessionEntry): CalendarEntryText => ({
  startTime: entry.start.slice(11),
  time: `${calendarTimeText(entry)} · ${periodsLabel(entry)}`,
  place: `${entry.classCode} · ${roomLabel(entry)}`,
  extra: entry.lecturers.length ? `Giảng viên: ${entry.lecturers.join(', ')}` : 'Chưa phân công giảng viên',
});

/**
 * Buổi học thành khối lịch, chỉ buổi của các lớp đang hiện.
 * @param sessions  buổi học các tháng đã tải
 * @param classes   các lớp đang hiện
 * @param term      học kỳ
 * @returns         các khối
 */
function toEntries(sessions: readonly SchoolSession[], classes: readonly SchoolClass[], term: SchoolTerm): ClassSessionEntry[] {
  const classById = new Map(classes.map((schoolClass) => [schoolClass.id, schoolClass]));
  return sessions.flatMap((session) => {
    const schoolClass = classById.get(session.classId);
    if (!schoolClass) return [];
    return [
      {
        ...term,
        id: session.id,
        start: session.start,
        end: session.end,
        periods: session.periods,
        room: session.room,
        subjectId: schoolClass.subjectId,
        subjectName: schoolClass.subjectName,
        classCode: schoolClass.classCode,
        lecturers: schoolClass.lecturers,
      },
    ];
  });
}

interface ClassCalendarProps {
  term: SchoolTerm;
  /** mọi lớp của học kỳ (khoảng có lịch, để biết tháng nào cần tải) */
  allClasses: readonly SchoolClass[];
  /** các lớp đã tìm, lọc */
  classes: readonly SchoolClass[];
  /** kì đang xem; null = mặc định: tuần hôm nay nếu hôm nay trong học kỳ, không thì tuần đầu học kỳ */
  period: Period | null;
  onPeriodChange: (period: Period) => void;
}

/**
 * Lịch các lớp đã lọc.
 * @param props  xem ClassCalendarProps
 * @returns      câu nhắc lọc thêm, hoặc lịch
 */
export function ClassCalendar({ term, allClasses, classes, period: chosenPeriod, onPeriodChange }: ClassCalendarProps) {
  const span = useMemo(() => classesDateSpan(allClasses), [allClasses]);

  // Kì xem mặc định: tháng có hôm nay nếu hôm nay nằm trong học kỳ, không thì tháng có buổi đầu tiên
  const today = vietnamNow().slice(0, 10);
  const period: Period = chosenPeriod ?? { view: 'month', date: !span || (today >= span.from && today < span.to) ? today : span.from };

  // Tháng cần tải: lịch tháng chỉ tải đúng tháng đó (ngày của tháng trước / sau trên lưới để trống), lịch tuần tải các tháng tuần chạm tới; chỉ trong khoảng có lịch của học kỳ
  const range = period.view === 'month' ? { from: monthStart(period.date), to: monthStart(period.date, 1) } : calendarRange(period.view, period.date);
  const months = !span ? [] : calendarMonths(range.from > span.from ? range.from : span.from, range.to < span.to ? range.to : span.to);
  const monthQueries = useSchoolSessions(term, months);

  // Khối của các lớp đang hiện; màu theo môn trong các lớp đang hiện
  const loadedSessions = monthQueries.flatMap((monthQuery) => monthQuery.data?.sessions ?? []);
  const entries = useMemo(() => toEntries(loadedSessions, classes, term), [loadedSessions, classes, term]);
  const colorOf = useMemo(() => subjectColors(classes.map((schoolClass) => ({ ...term, subjectId: schoolClass.subjectId }))), [classes, term]);

  // Lỗi, đang tải của các tháng
  const failedQuery = monthQueries.find((monthQuery) => loadErrorMessage(monthQuery));
  const loading = monthQueries.some((monthQuery) => monthQuery.isPending);

  if (!classes.length) return <p className={`${styles.empty} ${styles.calendarNote}`}>Không có lớp nào khớp ô tìm, bộ lọc.</p>;
  return (
    <>
      {failedQuery && (
        <div className={styles.calendarNote}>
          <LoadError message={loadErrorMessage(failedQuery)!} compact />
        </div>
      )}
      <ScheduleCalendar
        sessions={entries}
        textOf={entryText}
        unit={{ count: 'buổi', noun: 'buổi học' }}
        colorOf={colorOf}
        period={period}
        onPeriodChange={onPeriodChange}
        views={CALENDAR_VIEWS}
        status={loading ? 'Đang tải buổi học…' : undefined}
        outlined={ONLINE_OUTLINE}
        subjectKey={false}
      />
    </>
  );
}
