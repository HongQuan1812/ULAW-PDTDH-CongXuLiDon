/* Lịch học, Lịch thi: chép cách xem Lịch của app Quản lý công việc (lịch Năm / Tháng / Tuần, đổi cỡ lịch tuần; không có Lịch âm), mỗi buổi học / ca thi một khối.
   Khối thu gọn chỉ hiện một phần; di chuột / chọn bằng bàn phím / chạm một lần (lib/tapPeek) thì mở đủ: môn, giờ, phòng, lớp học phần, học kỳ (chữ do trang truyền vào: textOf).
   Màu vạch trái theo môn (subjectColors), chú thích màu dưới lịch là các môn có khối trong kì đang xem. */
import { useRef, type CSSProperties, type ReactNode } from 'react';
import {
  CALENDAR_MONTH_LANES,
  addDays,
  calendarDayLanes,
  calendarItemsIn,
  calendarRange,
  calendarWeekBars,
  dayMonth,
  minutesOfDay,
  studyModeLabel,
  studyModeOf,
  termLabel,
  vietnamNow,
  type ClassSession,
  type PeriodView,
} from '@ulaw/shared';
import { PeriodNav, type Period } from '../../components/PeriodNav';
import { StatTile } from '../../components/StatTile';
import { FLASH_CLASS, flash, useFlashing } from '../../lib/flash';
import { useWeekZoom, type WeekZoom } from './useWeekZoom';
import { useRevealExpanded } from './useRevealExpanded';
import { subjectTermKey, type SubjectColorOf } from './subjectColors';
import styles from './ScheduleCalendar.module.css';

/** Trục giờ của lịch tuần: luôn đủ 00:00–24:00. */
const DAY_HOURS = Array.from({ length: 24 }, (_unused, hour) => hour);

/** Tên thứ ở đầu cột lịch tuần (đủ, ngắn) và lịch tháng (ngắn). */
const WEEKDAY_NAMES = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'] as const;
const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

/** Một khối trên lịch: buổi học hoặc ca thi (start, end chỉ để đặt chỗ). */
export type CalendarEntry = Pick<ClassSession, 'id' | 'start' | 'end' | 'subjectId' | 'subjectName' | 'schoolYear' | 'term'>;

/** Chữ trên một khối, ngoài tên môn. */
export interface CalendarEntryText {
  /** giờ ghép sau tên ở lịch tháng, vd '07:00', 'Sáng' */
  startTime: string;
  /** dòng giờ, vd '07:00–09:20 · Tiết 1–3' */
  time: string;
  /** dòng phòng, vd 'Phòng B.204' */
  place: string;
  /** dòng chỉ hiện khi mở khối, vd 'Lớp LSN30101 · Học kỳ 1 · 2026-2027' */
  extra: string;
}

/** Tên một khối khi đếm: 'buổi' / 'ca' (vd "+2 buổi", "12 ca") và khi báo trống: 'buổi học' / 'ca thi'. */
export interface CalendarUnit {
  count: string;
  noun: string;
}

/** Những gì mọi khối cần. */
interface CalendarContext {
  now: string;
  /** chữ trên khối */
  textOf: (entry: CalendarEntry) => CalendarEntryText;
  unit: CalendarUnit;
  /** màu của môn theo học kỳ (subjectColors) */
  colorOf: SubjectColorOf;
  /** khối có viền đậm không (ScheduleCalendarProps.outlined) */
  isOutlined: (entry: CalendarEntry) => boolean;
  /** sang kì khác (bấm số ngày, "+N buổi", thẻ tháng); sang lịch tuần thì ngày vừa bấm chớp lên */
  goTo: (view: 'month' | 'week', date: string) => void;
}

/**
 * Khóa chớp của một ngày trên lịch.
 * @param day  'YYYY-MM-DD'
 * @returns    khóa
 */
const dayFlashKey = (day: string) => `lich-hoc-ngay:${day}`;

/**
 * Lớp phủ chớp của một ngày (ô ngày lịch tháng, đầu cột, cột lịch tuần): phủ kín khối cha, chớp khi ngày đó vừa được chọn.
 * @param day  'YYYY-MM-DD'
 * @returns    lớp phủ
 */
function DayFlash({ day }: { day: string }) {
  const markRef = useRef<HTMLSpanElement>(null);
  const flashing = useFlashing(dayFlashKey(day), markRef);
  return <span ref={markRef} className={`${styles.dayFlash} ${flashing ? FLASH_CLASS : ''}`} aria-hidden="true" />;
}

/**
 * Nội dung một khối: tên môn, giờ, phòng; dòng thêm (lớp học phần, học kỳ) chỉ hiện khi khối mở ra.
 * @param session  buổi học / ca thi
 * @param text     chữ của khối (CalendarContext.textOf)
 * @param inline   ghép sau tên, chỉ hiện khi thu gọn (giờ bắt đầu ở lịch tháng)
 * @returns        các phần của khối
 */
function BlockBody({ session, text, inline }: { session: CalendarEntry; text: CalendarEntryText; inline?: ReactNode }) {
  return (
    <>
      <span className={styles.title}>
        {session.subjectName}
        {inline}
      </span>
      <span className={styles.time}>{text.time}</span>
      <span className={styles.place}>{text.place}</span>
      <span className={styles.extra}>{text.extra}</span>
    </>
  );
}

/**
 * Thuộc tính chung của khối: màu vạch trái theo môn, viền đậm (data-outlined), mở đủ khi chạm, chọn được bằng bàn phím, chữ đủ ở title.
 * @param session  buổi học / ca thi
 * @param context  xem CalendarContext
 * @returns        thuộc tính của thẻ khối
 */
const blockProps = (session: CalendarEntry, context: CalendarContext) => ({
  'data-outlined': context.isOutlined(session) || undefined,
  'data-peek': true,
  tabIndex: 0,
  title: `${session.subjectName} · ${context.textOf(session).time} · ${context.textOf(session).place}`,
  style: { '--c': context.colorOf(session) } as CSSProperties,
});

type WeekDaySlots = ReturnType<typeof calendarDayLanes<CalendarEntry>>[];

/**
 * Khối của từng ngày trong tuần, kèm làn (buổi trùng giờ xếp cạnh nhau).
 * @param monday    ngày Thứ Hai
 * @param sessions  buổi học của tuần
 * @returns         7 ngày, mỗi ngày các khối kèm làn
 */
function weekDaySlots(monday: string, sessions: CalendarEntry[]): WeekDaySlots {
  return WEEKDAY_NAMES.map((_, index) => {
    const day = addDays(monday, index);
    return calendarDayLanes(sessions.filter((session) => session.start.slice(0, 10) === day));
  });
}

/**
 * Số làn của từng ngày (ít nhất 1).
 * @param daySlots  weekDaySlots
 * @returns         7 số
 */
function weekLaneCounts(daySlots: WeekDaySlots): number[] {
  return daySlots.map((slots) => Math.max(1, ...slots.map((slot) => slot.lanes)));
}

/**
 * Lịch tuần: trục giờ bên trái, mỗi buổi một khối đặt đúng giờ, cao theo thời lượng.
 * @param monday    ngày Thứ Hai
 * @param daySlots  khối của từng ngày kèm làn (weekDaySlots)
 * @param zoom      cỡ đang xem (useWeekZoom): chiều cao một giờ, kiểu đầu cột, mỗi làn rộng ít nhất, các khung để chụm / kéo đổi cỡ
 * @param context   xem CalendarContext
 * @returns         lưới tuần
 */
function CalendarWeek({ monday, daySlots, zoom, context }: { monday: string; daySlots: WeekDaySlots; zoom: WeekZoom; context: CalendarContext }) {
  const { hourPx } = zoom;
  const today = context.now.slice(0, 10);
  const days = WEEKDAY_NAMES.map((name, index) => ({ name, short: WEEKDAY_SHORT[index], day: addDays(monday, index) }));

  // vị trí theo phút
  const topOf = (minutes: number) => (minutes / 60) * hourPx;

  // 7 ngày giãn kín bề ngang; ngày có buổi trùng giờ rộng theo số làn, mỗi làn không dưới cỡ của nấc ngày (không đủ chỗ thì cuộn ngang)
  const laneCounts = weekLaneCounts(daySlots);
  const columns = `var(--axis) ${laneCounts.map((count) => `minmax(${count * zoom.dayMinPx}px,${count}fr)`).join(' ')}`;
  const minWidth = `calc(var(--axis) + ${laneCounts.reduce((sum, count) => sum + count, 0) * zoom.dayMinPx}px)`;
  const weekStyle = { '--hour': `${hourPx}px`, '--cols': columns, minWidth } as CSSProperties;

  return (
    <div ref={zoom.frameRef} className={styles.weekFrame}>
      {/* hàng thứ ngày dính dưới đầu trang khi cuộn trang xuống; khung trượt ngang riêng, đi theo lưới (useWeekZoom) */}
      <div ref={zoom.headScrollRef} className={styles.headScroll}>
        <div className={styles.week} style={weekStyle}>
          <div ref={zoom.headRef} className={`${styles.weekHead} ${styles[`label-${zoom.dayLabel}`] ?? ''}`} title="Kéo sang phải / trái để đổi cỡ ngày">
            <span className={styles.axisCell} />
            {days.map(({ name, short, day }) => (
              <div key={day} className={`${styles.weekDay} ${day === today ? styles.today : ''}`}>
                <DayFlash day={day} />
                {/* thứ, ngày bám mép khung trượt khi cột rộng hơn màn hình */}
                <span className={styles.dayLabel}>
                  {/* đầu cột theo nấc ngày (useWeekZoom): Thứ Hai 07/12 → T2 07/12 → T2 trên, 07/12 dưới */}
                  <span className={styles.dayName}>{name}</span>
                  <span className={styles.dayShort}>{short}</span>
                  <b>{dayMonth(day)}</b>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div ref={zoom.scrollRef} className={styles.scroll}>
        <div className={styles.week} style={weekStyle}>
          <div ref={zoom.bodyRef} className={styles.weekBody} style={{ height: 24 * hourPx }}>
            <div ref={zoom.hoursRef} className={styles.hours} title="Kéo xuống / lên để đổi cỡ giờ">
              {DAY_HOURS.map((hour) => (
                <span key={hour} style={{ top: hour * hourPx }}>
                  {String(hour).padStart(2, '0')}:00
                </span>
              ))}
            </div>
            {days.map(({ name, day }, index) => (
              <div key={day} className={`${styles.column} ${day === today ? styles.today : ''}`} role="group" aria-label={`${name} ${dayMonth(day)}`}>
                <DayFlash day={day} />
                {daySlots[index]!.map(({ item: session, lane, lanes }) => {
                  const top = topOf(minutesOfDay(session.start));
                  const height = Math.max(22, topOf(minutesOfDay(session.end)) - top) - 2;
                  const size = height < 40 ? `${styles.short} ${styles.tiny}` : height < 56 ? styles.short : height < 120 ? styles.mid : '';
                  const { style, ...props } = blockProps(session, context);
                  return (
                    <div
                      key={session.id}
                      className={`${styles.block} ${styles.item} ${size}`}
                      style={{ ...style, top, height, '--h': `${height}px`, left: `calc(${lane} * 100% / ${lanes})`, width: `calc(100% / ${lanes} - 3px)` } as CSSProperties}
                      {...props}
                    >
                      <BlockBody session={session} text={context.textOf(session)} />
                    </div>
                  );
                })}
                {day === today && <i className={styles.now} style={{ top: topOf(minutesOfDay(context.now)) }} aria-hidden="true" />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Lịch tháng: lưới 7 cột, mỗi ngày tối đa 3 buổi, ngày còn buổi bị ẩn có "+N buổi"; bấm số ngày để xem tuần đó.
 * @param range     khoảng ngày của lưới (từ Thứ Hai tuần đầu tới hết tuần cuối)
 * @param month     tháng đang xem 'YYYY-MM'
 * @param sessions  buổi học của lưới
 * @param context   xem CalendarContext
 * @returns         lưới tháng
 */
function CalendarMonth({ range, month, sessions, context }: { range: { from: string; to: string }; month: string; sessions: CalendarEntry[]; context: CalendarContext }) {
  const today = context.now.slice(0, 10);
  const mondays: string[] = [];
  for (let monday = range.from; monday < range.to; monday = addDays(monday, 7)) mondays.push(monday);

  return (
    <div className={styles.scroll}>
      <div className={styles.month}>
        <div className={styles.monthHead}>
          {WEEKDAY_SHORT.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
        <div className={styles.monthGrid}>
          {mondays.map((monday, weekIndex) => {
            const days = Array.from({ length: 7 }, (_unused, index) => addDays(monday, index));
            const bars = calendarWeekBars(sessions, monday);
            return (
              <div key={monday} className={styles.monthWeek} style={{ '--lanes': CALENDAR_MONTH_LANES } as CSSProperties}>
                {/* ô ngày: nền, số ngày (sang lịch tuần) */}
                {days.map((day, index) => {
                  const out = day.slice(0, 7) !== month;
                  return (
                    <div key={day} className={`${styles.day} ${out ? styles.out : ''} ${day === today ? styles.today : ''}`} style={{ gridColumn: index + 1 }}>
                      <DayFlash day={day} />
                      <div className={styles.dayTop}>
                        <button
                          type="button"
                          className={styles.dayNumber}
                          aria-label={`Xem tuần có ngày ${dayMonth(day)}/${day.slice(0, 4)}`}
                          onClick={() => context.goTo('week', day)}
                        >
                          {Number(day.slice(8, 10))}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {/* thanh buổi học: T7, CN mở rộng sang trái; tuần cuối mở rộng lên trên */}
                {bars
                  .filter((bar) => bar.lane < CALENDAR_MONTH_LANES)
                  .map(({ item: session, column, lane }) => {
                    const cellClass = [styles.barCell, column >= 5 && styles.toLeft, weekIndex === mondays.length - 1 && styles.toTop].filter(Boolean).join(' ');
                    return (
                      <div key={session.id} className={cellClass} style={{ gridColumn: column + 1, gridRow: lane + 2 }}>
                        <div className={`${styles.block} ${styles.bar} ${styles.short}`} {...blockProps(session, context)}>
                          <BlockBody session={session} text={context.textOf(session)} inline={<span className={styles.inlineTime}> {context.textOf(session).startTime}</span>} />
                        </div>
                      </div>
                    );
                  })}
                {/* ngày có buổi bị ẩn: "+N buổi", bấm sang lịch tuần */}
                {days.map((day, index) => {
                  const hidden = bars.filter((bar) => bar.lane >= CALENDAR_MONTH_LANES && bar.column === index).length;
                  return hidden ? (
                    <button key={day} type="button" className={styles.more} style={{ gridColumn: index + 1, gridRow: CALENDAR_MONTH_LANES + 2 }} onClick={() => context.goTo('week', day)}>
                      +{hidden}
                      <span className={styles.moreWord}> {context.unit.count}</span>
                    </button>
                  ) : null;
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Lịch năm: 12 thẻ tháng, mỗi tháng đếm số buổi theo môn; bấm để xem tháng đó.
 * @param year      'YYYY'
 * @param sessions  buổi học của năm
 * @param context   xem CalendarContext
 * @returns         lưới năm
 */
function CalendarYear({ year, sessions, context }: { year: string; sessions: CalendarEntry[]; context: CalendarContext }) {
  return (
    <div className={styles.year}>
      {Array.from({ length: 12 }, (_unused, index) => {
        const month = `${year}-${String(index + 1).padStart(2, '0')}`;
        const monthSessions = sessions.filter((session) => session.start.slice(0, 7) === month);
        return (
          <StatTile
            key={month}
            name={`Tháng ${index + 1}`}
            nameNote={termsText(monthSessions)}
            countText={`${monthSessions.length} ${context.unit.count}`}
            parts={subjectParts(monthSessions, context.colorOf)}
            empty={`Không có ${context.unit.noun}`}
            title={`Xem lịch tháng ${index + 1}/${year}`}
            onClick={() => context.goTo('month', `${month}-01`)}
          />
        );
      })}
    </div>
  );
}

/**
 * Các học kỳ có buổi học trong một tháng, ghi cạnh tên tháng ở lịch năm.
 * @param sessions  các buổi học của tháng
 * @returns         vd 'Học kỳ 2 · 2025-2026'; nhiều học kỳ thì nối bằng dấu phẩy; không có buổi nào thì undefined
 */
function termsText(sessions: readonly CalendarEntry[]): string | undefined {
  const labels = [...new Set(sessions.map((session) => termLabel(session)))];
  return labels.length ? labels.join(', ') : undefined;
}

/**
 * Số buổi của từng môn trong từng học kỳ, theo thứ tự gặp.
 * @param sessions  các buổi học
 * @param colorOf   màu của môn theo học kỳ
 * @returns         mỗi môn của mỗi học kỳ một phần: khóa, tên, màu, số buổi
 */
function subjectParts(sessions: readonly CalendarEntry[], colorOf: SubjectColorOf) {
  const parts = new Map<string, { key: string; label: string; color: string; count: number }>();
  sessions.forEach((session) => {
    const key = subjectTermKey(session);
    const part = parts.get(key) ?? { key, label: session.subjectName, color: colorOf(session), count: 0 };
    part.count++;
    parts.set(key, part);
  });
  return [...parts.values()];
}

/** Nhóm khối có viền đậm. */
export interface CalendarOutline<Entry extends CalendarEntry> {
  /** khối có thuộc nhóm không */
  of: (entry: Entry) => boolean;
  /** tên nhóm ở chú thích dưới lịch, vd 'Trực tuyến' */
  label: string;
}

/** Buổi học trực tuyến có viền đậm, để phân biệt với buổi học trực tiếp. */
export const ONLINE_OUTLINE: CalendarOutline<CalendarEntry & Pick<ClassSession, 'room'>> = {
  of: (entry) => studyModeOf(entry) === 'online',
  label: studyModeLabel('online'),
};

interface ScheduleCalendarProps<Entry extends CalendarEntry> {
  /** buổi học / ca thi đã tìm, lọc */
  sessions: readonly Entry[];
  /** chữ trên khối */
  textOf: (entry: Entry) => CalendarEntryText;
  /** tên một khối khi đếm, khi báo trống */
  unit: CalendarUnit;
  /** màu của môn theo học kỳ (subjectColors của mọi buổi học) */
  colorOf: SubjectColorOf;
  /** kì đang xem */
  period: Period;
  onPeriodChange: (period: Period) => void;
  /** các kiểu xem có nút; mặc định Năm / Tháng / Tuần */
  views?: readonly PeriodView[];
  /** câu thay cho câu báo trống và chú thích màu dưới lịch, vd 'Đang tải buổi học…' */
  status?: string;
  /** khối nào có viền đậm (như hạn chót bên Quản lý công việc), kèm tên ở chú thích; vd buổi học trực tuyến */
  outlined?: CalendarOutline<Entry>;
  /** có chú thích màu môn dưới lịch không (mặc định có); không thì chú thích chỉ còn ô viền đậm. Lịch toàn trường tắt vì quá nhiều môn */
  subjectKey?: boolean;
}

/**
 * Lịch học / Lịch thi: thanh chọn kì, lịch Năm / Tháng / Tuần, chú thích màu môn (lịch tuần, tháng; lịch năm không có).
 * @param props  xem ScheduleCalendarProps
 * @returns      lịch
 */
export function ScheduleCalendar<Entry extends CalendarEntry>({
  sessions,
  textOf,
  unit,
  colorOf,
  period,
  onPeriodChange,
  views,
  status,
  outlined,
  subjectKey = true,
}: ScheduleCalendarProps<Entry>) {
  const range = calendarRange(period.view, period.date);
  const shownSessions = calendarItemsIn(sessions, range.from, range.to);
  const showOutlinedKey = !!outlined && shownSessions.some(outlined.of);
  const daySlots = period.view === 'week' ? weekDaySlots(range.from, shownSessions) : [];
  const weekZoom = useWeekZoom(period.view === 'week', weekLaneCounts(daySlots).reduce((sum, count) => sum + count, 0));
  useRevealExpanded(weekZoom.scrollRef, period.view === 'week');
  const context: CalendarContext = {
    now: vietnamNow(),
    // khối trên lịch luôn là một mục của sessions
    textOf: (entry) => textOf(entry as Entry),
    unit,
    colorOf,
    isOutlined: (entry) => outlined?.of(entry as Entry) ?? false,
    goTo: (view, date) => {
      onPeriodChange({ view, date });
      if (view === 'week') flash([dayFlashKey(date)], true);
    },
  };

  return (
    <div className={styles.calendar}>
      <PeriodNav name="scheduleView" period={period} onChange={onPeriodChange} views={views} />
      {period.view === 'week' ? (
        <CalendarWeek monday={range.from} daySlots={daySlots} zoom={weekZoom} context={context} />
      ) : period.view === 'month' ? (
        <CalendarMonth range={range} month={period.date.slice(0, 7)} sessions={shownSessions} context={context} />
      ) : (
        <CalendarYear year={range.from.slice(0, 4)} sessions={shownSessions} context={context} />
      )}
      {status ? (
        <p className={styles.state}>{status}</p>
      ) : shownSessions.length === 0 ? (
        <p className={styles.state}>Không có {unit.noun} trong {period.view === 'week' ? 'tuần' : period.view === 'month' ? 'tháng' : 'năm'} này.</p>
      ) : period.view !== 'year' && (subjectKey || showOutlinedKey) && (
        <ul className={styles.key} aria-label={subjectKey ? 'Màu môn học' : 'Chú thích'}>
          {subjectKey && subjectParts(shownSessions, colorOf).map((part) => (
            <li key={part.key}>
              <i style={{ background: part.color }} />
              {part.label}
            </li>
          ))}
          {/* tên nhóm viền đậm, chỉ khi kì đang xem có khối của nhóm */}
          {showOutlinedKey && (
            <li className={styles.outlinedKey}>
              <i />
              {outlined.label}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
