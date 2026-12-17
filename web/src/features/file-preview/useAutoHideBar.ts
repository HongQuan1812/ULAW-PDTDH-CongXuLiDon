/* Thanh nổi tự ẩn như thanh phát video (thanh − 100% +, Xoay, Lật của trình xem tệp): di chuột trên tệp (máy tính), chạm vào tệp (điện thoại),
   đổi cỡ xem thì hiện; để yên AUTO_HIDE_MS thì ẩn. Con trỏ đang nằm trên thanh thì giữ hiện. */
import { useCallback, useEffect, useRef, useState } from 'react';

/** Để yên chừng này (mili giây) thì thanh ẩn. */
const AUTO_HIDE_MS = 2500;

/**
 * @param watch  đổi giá trị này (vd cỡ xem) thì hiện thanh
 * @returns      shown: đang hiện · poke: có tương tác, hiện rồi hẹn ẩn · hold: con trỏ vào / ra khỏi thanh
 */
export function useAutoHideBar(watch: unknown) {
  const [shown, setShown] = useState(true);
  const timerRef = useRef<number | undefined>(undefined);
  const holdingRef = useRef(false);

  const poke = useCallback(() => {
    setShown(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      if (!holdingRef.current) setShown(false);
    }, AUTO_HIDE_MS);
  }, []);

  const hold = useCallback(
    (holding: boolean) => {
      holdingRef.current = holding;
      if (!holding) poke();
    },
    [poke],
  );

  // Mở tệp, đổi cỡ xem (nút, chụm ngón): hiện để thấy cỡ mới; đóng thì bỏ hẹn
  useEffect(() => {
    poke();
  }, [watch, poke]);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  return { shown, poke, hold };
}
