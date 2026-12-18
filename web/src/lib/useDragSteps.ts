/* Nhấn giữ chuột rồi kéo trên một khung, mỗi đoạn kéo DRAG_STEP_PX là một nấc, báo cả phần lẻ để đổi cỡ liền mạch (chép từ app Quản lý công việc; lịch tuần: kéo trục giờ, hàng thứ ngày để đổi cỡ).
   Chỉ chuột: trên màn hình cảm ứng, kéo là cuộn trang, đổi cỡ bằng chụm ngón (usePinch). */
import { useEffect, useRef, type RefObject } from 'react';

/** Kéo được ngần này px thì một nấc. */
const DRAG_STEP_PX = 60;

/**
 * Gắn cử chỉ kéo đổi nấc vào khung.
 * @param ref      khung nhận cử chỉ
 * @param axis     kéo theo chiều nào: 'x' ngang, 'y' dọc
 * @param onStart  vừa nhấn chuột (bên gọi nhớ nấc lúc bắt đầu)
 * @param onMove   đang kéo: số nấc so với lúc nhấn, có phần lẻ (kéo sang phải / xuống dưới là dương), chỗ con trỏ lúc nhấn (tọa độ màn hình)
 * @param onEnd    nhả chuột
 * @param enabled  có nhận cử chỉ không
 */
export function useDragSteps(
  ref: RefObject<HTMLElement | null>,
  axis: 'x' | 'y',
  onStart: () => void,
  onMove: (steps: number, startX: number, startY: number) => void,
  onEnd: () => void,
  enabled: boolean,
): void {
  // Giữ hàm mới nhất, để nấc đổi giữa chừng thì không phải gắn lại sự kiện
  const latestRef = useRef({ onStart, onMove, onEnd });
  latestRef.current = { onStart, onMove, onEnd };

  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;
    let start: { x: number; y: number } | null = null;

    // Nhấn nút trái chuột: nhớ chỗ nhấn, giữ con trỏ trong khung tới khi nhả (kéo ra ngoài vẫn tính); không bôi đen chữ
    const press = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      start = { x: event.clientX, y: event.clientY };
      latestRef.current.onStart();
    };

    // Đang kéo: báo số nấc (có phần lẻ) theo quãng đã kéo
    const drag = (event: PointerEvent) => {
      if (!start) return;
      const distance = axis === 'x' ? event.clientX - start.x : event.clientY - start.y;
      latestRef.current.onMove(distance / DRAG_STEP_PX, start.x, start.y);
    };

    // Nhả chuột: thôi kéo
    const release = () => {
      if (!start) return;
      start = null;
      latestRef.current.onEnd();
    };

    element.addEventListener('pointerdown', press);
    element.addEventListener('pointermove', drag);
    element.addEventListener('pointerup', release);
    element.addEventListener('pointercancel', release);
    return () => {
      element.removeEventListener('pointerdown', press);
      element.removeEventListener('pointermove', drag);
      element.removeEventListener('pointerup', release);
      element.removeEventListener('pointercancel', release);
    };
  }, [ref, axis, enabled]);
}
