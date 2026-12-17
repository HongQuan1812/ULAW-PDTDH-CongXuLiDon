/* Nhận chụm, xòe hai ngón trên một khung (điện thoại), không phóng to cả trang: trình xem tệp đổi cỡ tệp. */
import { useEffect, useRef, type RefObject } from 'react';

/** Một lần chụm: tỉ lệ khoảng cách hai ngón so với lúc đặt ngón (> 1 là xòe), tỉ lệ riêng theo chiều ngang / dọc,
 *  góc của hai ngón lúc đặt xuống (0° nằm ngang, 90° đứng), điểm giữa hai ngón (tọa độ màn hình). */
export interface PinchMove {
  ratio: number;
  ratioX: number;
  ratioY: number;
  startAngle: number;
  centerX: number;
  centerY: number;
}

/** Hai ngón cách nhau theo một chiều ít hơn ngần này px thì coi như không dãn theo chiều đó (tránh chia cho số rất nhỏ). */
const MIN_AXIS_SPREAD_PX = 24;

/**
 * Khoảng cách giữa hai ngón.
 * @param touches  hai ngón đang chạm
 * @returns        khoảng cách (px)
 */
function fingerDistance(touches: TouchList): number {
  return Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);
}

/**
 * Khoảng cách giữa hai ngón theo từng chiều.
 * @param touches  hai ngón đang chạm
 * @returns        theo chiều ngang, chiều dọc (px)
 */
function fingerSpread(touches: TouchList): { x: number; y: number } {
  return { x: Math.abs(touches[0]!.clientX - touches[1]!.clientX), y: Math.abs(touches[0]!.clientY - touches[1]!.clientY) };
}

/**
 * Gắn cử chỉ chụm hai ngón vào khung.
 * @param bodyRef  khung nhận cử chỉ
 * @param onStart  vừa đặt đủ hai ngón (bên gọi nhớ cỡ lúc bắt đầu)
 * @param onMove   đang chụm, mỗi khung hình gọi một lần
 * @param enabled  có nhận cử chỉ không
 * @param onEnd    nhấc bớt ngón, thôi chụm (không bắt buộc)
 */
export function usePinch(
  bodyRef: RefObject<HTMLElement | null>,
  onStart: () => void,
  onMove: (move: PinchMove) => void,
  enabled: boolean,
  onEnd?: () => void,
): void {
  // Giữ hàm mới nhất, để cỡ đổi giữa chừng thì không phải gắn lại sự kiện
  const latestRef = useRef({ onStart, onMove, onEnd });
  latestRef.current = { onStart, onMove, onEnd };

  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !enabled) return;
    let startDistance: number | null = null;
    let startSpread = { x: 0, y: 0 };
    let frame = 0;

    // Đặt đủ hai ngón: chặn trình duyệt tự cuộn trang theo ngón (mọi điện thoại: cuộn cùng lúc với đổi cỡ thì cả màn hình giật),
    // nhớ khoảng cách, góc lúc bắt đầu; nhấc bớt ngón thì thôi (bỏ khung hình chưa báo, báo đã thôi)
    const trackFingers = (event: TouchEvent) => {
      const wasPinching = startDistance !== null;
      startDistance = event.touches.length === 2 ? fingerDistance(event.touches) : null;
      if (startDistance && event.type === 'touchstart' && event.cancelable) event.preventDefault();
      if (!startDistance) {
        if (!wasPinching) return;
        cancelAnimationFrame(frame);
        latestRef.current.onEnd?.();
        return;
      }
      startSpread = fingerSpread(event.touches);
      latestRef.current.onStart();
    };

    // tỉ lệ dãn theo một chiều; lúc đặt ngón gần như không cách nhau theo chiều đó thì coi như không dãn
    const axisRatio = (now: number, start: number) => (start < MIN_AXIS_SPREAD_PX ? 1 : Math.max(now, 1) / start);

    // Đang chụm: báo tỉ lệ, điểm giữa
    const pinch = (event: TouchEvent) => {
      if (!startDistance || event.touches.length !== 2) return;
      if (event.cancelable) event.preventDefault();
      const [first, second] = [event.touches[0]!, event.touches[1]!];
      const spread = fingerSpread(event.touches);
      const move = {
        ratio: fingerDistance(event.touches) / startDistance,
        ratioX: axisRatio(spread.x, startSpread.x),
        ratioY: axisRatio(spread.y, startSpread.y),
        startAngle: (Math.atan2(startSpread.y, startSpread.x) * 180) / Math.PI,
        centerX: (first.clientX + second.clientX) / 2,
        centerY: (first.clientY + second.clientY) / 2,
      };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => latestRef.current.onMove(move));
    };

    body.addEventListener('touchstart', trackFingers, { passive: false });
    body.addEventListener('touchmove', pinch, { passive: false });
    body.addEventListener('touchend', trackFingers);
    body.addEventListener('touchcancel', trackFingers);
    return () => {
      cancelAnimationFrame(frame);
      body.removeEventListener('touchstart', trackFingers);
      body.removeEventListener('touchmove', pinch);
      body.removeEventListener('touchend', trackFingers);
      body.removeEventListener('touchcancel', trackFingers);
    };
  }, [bodyRef, enabled]);
}
