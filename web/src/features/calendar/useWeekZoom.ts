/* Cỡ lịch tuần (chép từ app Quản lý công việc), hai trục:
   - giờ: 4 nấc CALENDAR_ZOOM_HOURS, mỗi nấc là một màn hình thấy bao nhiêu tiếng; chuột kéo dọc cột giờ, điện thoại chụm dọc; giữ nguyên giờ dưới chuột / giữa hai ngón.
   - ngày: 3 nấc theo kiểu đầu cột (DAY_ZOOM); chuột kéo ngang hàng thứ ngày, điện thoại chụm ngang; chỉ thu nhỏ được khi 7 ngày tràn màn hình; giữ nguyên ngày dưới chuột / giữa hai ngón.
   Đang kéo / chụm thì cỡ đổi liền mạch theo tay, nhả ra thì trượt về nấc gần nhất (giảm chuyển động: về ngay).
   Không nhớ: mở lại lịch là về nấc giờ cả ngày, nấc ngày rộng nhất mà vẫn đủ 7 ngày. */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { CALENDAR_ZOOM_HOURS } from '@ulaw/shared';
import { useDragSteps } from '../../lib/useDragSteps';
import { useLinkedScrollLeft } from '../../lib/useLinkedScrollLeft';
import { usePinch } from '../../lib/usePinch';
import { useSnapZoom } from '../../lib/useSnapZoom';

/** Phần màn hình không dành cho trục giờ: thanh trên của app, hàng tên thứ của lịch (px). */
const SCREEN_CHROME_PX = 112;
/** Mỗi giờ thấp nhất ngần này px, kể cả màn hình rất thấp. */
const MIN_HOUR_PX = 16;
/** Chuột kéo một nấc (DRAG_STEP_PX của useDragSteps) thì cỡ gấp ngần này lần. */
const DRAG_STEP_RATIO = 1.5;
/** Hai ngón lúc đặt xuống nghiêng dưới ngần này độ thì chỉ đổi ngày, trên (90 − số này) thì chỉ đổi giờ, giữa thì đổi cả hai. */
const PINCH_AXIS_DEGREES = 30;

/** 3 nấc ngày, từ rộng tới hẹp: kiểu đầu cột, mỗi làn của cột ngày rộng ít nhất bao nhiêu px (ngày có việc trùng giờ nhiều làn thì cột dãn ra). */
export const DAY_ZOOM = [
  { label: 'full', minPx: 120 },
  { label: 'short', minPx: 80 },
  { label: 'stack', minPx: 38 },
] as const;
export type DayLabelSize = (typeof DAY_ZOOM)[number]['label'];

/**
 * Chiều cao vùng nhìn thấy của trang, đổi khi xoay máy, đổi cỡ cửa sổ.
 * @returns  chiều cao (px)
 */
function useScreenHeight(): number {
  const [height, setHeight] = useState(() => document.documentElement.clientHeight);
  useEffect(() => {
    const measure = () => setHeight(document.documentElement.clientHeight);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return height;
}

/**
 * Nấc ngày rộng nhất mà 7 ngày vẫn vừa khung (không có thì nấc hẹp nhất), đo lại khi khung đổi cỡ hoặc đổi số làn.
 * @param scrollRef  khung trượt ngang của lịch tuần (con đầu là lưới tuần, có biến --axis: bề ngang cột giờ)
 * @param laneTotal  tổng số làn của 7 ngày
 * @param enabled    lịch tuần đang hiện
 * @returns          chỉ số nấc trong DAY_ZOOM
 */
function useFitDayLevel(scrollRef: RefObject<HTMLDivElement | null>, laneTotal: number, enabled: boolean): number {
  const [fitLevel, setFitLevel] = useState(0);
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll || !enabled) return;
    const measure = () => {
      const grid = scroll.firstElementChild;
      const axisPx = grid ? parseFloat(getComputedStyle(grid).getPropertyValue('--axis')) || 0 : 0;
      const fits = DAY_ZOOM.findIndex(({ minPx }) => axisPx + laneTotal * minPx <= scroll.clientWidth);
      setFitLevel(fits === -1 ? DAY_ZOOM.length - 1 : fits);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroll);
    return () => observer.disconnect();
  }, [scrollRef, laneTotal, enabled]);
  return fitLevel;
}

/**
 * Kiểu đầu cột vừa với bề rộng một làn: nấc rộng nhất có bề rộng tối thiểu không quá bề rộng đó.
 * @param dayPx  bề rộng tối thiểu một làn đang có (px)
 * @returns      chỉ số nấc trong DAY_ZOOM
 */
function dayLevelOf(dayPx: number): number {
  const fits = DAY_ZOOM.findIndex(({ minPx }) => minPx <= dayPx + 0.5);
  return fits === -1 ? DAY_ZOOM.length - 1 : fits;
}

/**
 * @param enabled    lịch tuần đang hiện (có khung để chụm)
 * @param laneTotal  tổng số làn của 7 ngày (ngày có việc trùng giờ nhiều làn)
 * @returns          chiều cao một giờ; nấc ngày (kiểu đầu cột, mỗi làn rộng ít nhất); các khung gắn vào lịch tuần: thân trục giờ, khung trượt ngang, cột giờ (kéo dọc), hàng thứ ngày (kéo ngang), khung ngoài cùng (chụm ngón), khung trượt riêng của hàng thứ ngày dính trên cùng
 */
export function useWeekZoom(enabled: boolean, laneTotal: number) {
  const [level, setLevel] = useState(0);
  const screenHeight = useScreenHeight();
  const levelHourPx = CALENDAR_ZOOM_HOURS.map((hours) => Math.max(MIN_HOUR_PX, (screenHeight - SCREEN_CHROME_PX) / hours));
  const bodyRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const hoursRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const headScrollRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<{ minute: number; clientY: number } | null>(null);
  const dayAnchorRef = useRef<{ fraction: number; clientX: number } | null>(null);

  // nấc ngày: người dùng chưa chụm thì theo nấc vừa khung; không cho hẹp hơn nấc vừa khung (7 ngày đã vừa thì không thu nữa)
  const fitDayLevel = useFitDayLevel(scrollRef, laneTotal, enabled);
  const [wantedDayLevel, setWantedDayLevel] = useState<number | null>(null);
  const dayLevel = Math.min(wantedDayLevel ?? fitDayLevel, fitDayLevel);
  const daySizes = DAY_ZOOM.slice(0, fitDayLevel + 1).map(({ minPx }) => minPx);

  // Cỡ đang vẽ: đang kéo / chụm / trượt về nấc thì cỡ liền mạch (live), không thì cỡ của nấc
  const [live, setLive] = useState<{ hourPx: number; dayPx: number } | null>(null);
  const hourPx = live?.hourPx ?? levelHourPx[level]!;
  const dayPx = live?.dayPx ?? DAY_ZOOM[dayLevel]!.minPx;

  // Giữ chỗ dưới chuột / giữa hai ngón, nhớ từ lần đổi đầu của cử chỉ: phút (dọc; đổi cỡ ngày cũng cần vì đổi kiểu đầu cột thì hàng thứ ngày cao / thấp đi),
  // chỗ theo phần của cả tuần (ngang); vẽ xong cỡ mới thì cuộn để chỗ đó về đúng điểm
  const holdRef = useRef({ minute: null as number | null, clientY: 0, fraction: null as number | null, clientX: 0 });
  const holdMinuteAt = (clientY: number) => {
    const body = bodyRef.current;
    if (body && holdRef.current.minute === null) holdRef.current.minute = ((clientY - body.getBoundingClientRect().top) / hourPx) * 60;
    holdRef.current.clientY = clientY;
  };
  const holdDayAt = (clientX: number, clientY: number) => {
    holdMinuteAt(clientY);
    const grid = scrollRef.current?.firstElementChild;
    if (grid && holdRef.current.fraction === null) {
      const rect = grid.getBoundingClientRect();
      holdRef.current.fraction = (clientX - rect.left) / rect.width;
    }
    holdRef.current.clientX = clientX;
  };

  // Đang có cử chỉ thì không cuộn trang (trên máy thật trình duyệt cũng đang cuộn theo ngón, hai bên giành nhau làm cả màn hình nhảy):
  // dịch riêng lưới tuần (shiftRef), thôi cử chỉ mới đổi phần dịch thành cuộn trang một lần
  const gestureActiveRef = useRef(false);
  const shiftRef = useRef(0);
  const applyShift = () => {
    const week = scrollRef.current?.firstElementChild;
    if (week instanceof HTMLElement) week.style.transform = shiftRef.current ? `translateY(${shiftRef.current}px)` : '';
  };
  const shiftToScroll = () => {
    const shift = shiftRef.current;
    shiftRef.current = 0;
    applyShift();
    if (shift) window.scrollBy(0, -shift);
  };

  // Cỡ mới đã vẽ: phút ở điểm neo về đúng chỗ cũ (đang có cử chỉ: dịch lưới; không: cuộn trang)
  const dayLabel = DAY_ZOOM[dayLevelOf(dayPx)]!.label;
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const body = bodyRef.current;
    anchorRef.current = null;
    if (!anchor || !body) return;
    const drift = body.getBoundingClientRect().top + (anchor.minute / 60) * hourPx - anchor.clientY;
    // không trả kết quả của scrollBy ra khỏi effect: Chrome mới trả về Promise, React tưởng là hàm dọn dẹp, gọi thì lỗi "is not a function"
    if (!gestureActiveRef.current) {
      window.scrollBy(0, drift);
      return;
    }
    shiftRef.current -= drift;
    applyShift();
  }, [hourPx, dayLabel]);

  // Cỡ ngày mới đã vẽ: trượt ngang để chỗ giữa hai ngón về đúng chỗ cũ
  useLayoutEffect(() => {
    const anchor = dayAnchorRef.current;
    const scroll = scrollRef.current;
    const grid = scroll?.firstElementChild;
    dayAnchorRef.current = null;
    if (!anchor || !scroll || !grid) return;
    const rect = grid.getBoundingClientRect();
    scroll.scrollLeft += rect.left + anchor.fraction * rect.width - anchor.clientX;
  }, [dayPx]);

  // Báo cho lần vẽ tới: giữ những chỗ cử chỉ này đã nhớ
  const keepHeldPlaces = () => {
    const { minute, clientY, fraction, clientX } = holdRef.current;
    if (minute !== null) anchorRef.current = { minute, clientY };
    if (fraction !== null) dayAnchorRef.current = { fraction, clientX };
  };

  // Đổi cỡ theo nấc (cơ chế chung): trục 0 giờ, trục 1 ngày; tới nấc thì lưu nấc, trục ngày chưa đổi thì vẫn theo nấc vừa khung
  const snapZoom = useSnapZoom({
    levels: [levelHourPx, daySizes],
    initialSizes: [hourPx, dayPx],
    paint: ([nextHourPx, nextDayPx]) => {
      keepHeldPlaces();
      setLive({ hourPx: nextHourPx!, dayPx: nextDayPx! });
    },
    commit: ([nextLevel, nextDayLevel], [, dayChanged]) => {
      gestureActiveRef.current = false;
      shiftToScroll();
      keepHeldPlaces();
      setLevel(nextLevel!);
      if (dayChanged) setWantedDayLevel(nextDayLevel!);
      setLive(null);
    },
  });

  // Bắt đầu cử chỉ: nhớ cỡ lúc bắt đầu, quên chỗ giữ cũ
  const begin = () => {
    gestureActiveRef.current = true;
    holdRef.current = { minute: null, clientY: 0, fraction: null, clientX: 0 };
    snapZoom.begin([hourPx, dayPx]);
  };

  // Chụm hai ngón: góc lúc đặt ngón chọn trục (ngang: ngày, dọc: giờ, chéo: cả hai); cỡ theo tỉ lệ dãn của hai ngón theo trục đó
  usePinch(
    frameRef,
    begin,
    ({ ratioX, ratioY, startAngle, centerX, centerY }) => {
      const resizesHours = startAngle > PINCH_AXIS_DEGREES;
      const resizesDays = startAngle < 90 - PINCH_AXIS_DEGREES;
      if (resizesHours) holdMinuteAt(centerY);
      if (resizesDays) holdDayAt(centerX, centerY);
      snapZoom.move([resizesHours ? snapZoom.startSize(0) * ratioY : null, resizesDays ? snapZoom.startSize(1) * ratioX : null]);
    },
    enabled,
    snapZoom.end,
  );

  // Chuột: kéo xuống cột giờ thì giãn, kéo sang phải hàng thứ ngày thì rộng ra; mỗi DRAG_STEP_PX gấp DRAG_STEP_RATIO lần
  const dragged = (axis: number, steps: number) => snapZoom.startSize(axis) * DRAG_STEP_RATIO ** steps;
  useDragSteps(hoursRef, 'y', begin, (steps, _x, y) => {
    holdMinuteAt(y);
    snapZoom.move([dragged(0, steps), null]);
  }, snapZoom.end, enabled);
  useDragSteps(headRef, 'x', begin, (steps, x, y) => {
    holdDayAt(x, y);
    snapZoom.move([null, dragged(1, steps)]);
  }, snapZoom.end, enabled);

  // hàng thứ ngày dính trên cùng nằm ở khung trượt riêng: trượt ngang theo lưới
  useLinkedScrollLeft(headScrollRef, scrollRef, enabled);

  return { hourPx, dayLabel, dayMinPx: dayPx, bodyRef, scrollRef, hoursRef, headRef, frameRef, headScrollRef };
}

export type WeekZoom = ReturnType<typeof useWeekZoom>;
