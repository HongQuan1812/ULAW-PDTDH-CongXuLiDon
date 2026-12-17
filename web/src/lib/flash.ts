/* Chớp sáng rồi tắt (như QLCV): đánh dấu chỗ vừa mở / vừa đổi để mắt tìm thấy ngay, không giữ lại.
   Gọi flash(['don:XMR-2026-001-00001']); chỗ hiện dữ liệu đó dùng useFlashing('don:XMR-2026-001-00001') để thêm lớp FLASH_CLASS (global.css). */
import { useEffect, type RefObject } from 'react';
import { createKeyStore } from './keyStore';

/** Thời gian chớp (ms), khớp hiệu ứng flashFade / flashCell trong global.css. */
const FLASH_MS = 1600;

/** Lớp CSS chạy hiệu ứng chớp (global.css): khối thường có lớp phủ, dòng bảng tô từng ô. */
export const FLASH_CLASS = 'isFlash';

/** Các khóa đang chớp. */
const flashing = createKeyStore();
/** Hẹn giờ tắt của từng khóa: chớp lại một khóa đang chớp thì tính lại từ đầu (hẹn giờ cũ không tắt lần chớp mới). */
const offTimers = new Map<string, ReturnType<typeof setTimeout>>();
/** Khóa có chỗ cần cuộn tới khi chớp (chỗ đầu tiên vẽ ra cuộn rồi xóa), null: không cuộn. */
let scrollKey: string | null = null;

/**
 * Chớp các chỗ ứng với các khóa; hết FLASH_MS thì tắt (tắt theo giờ, không chờ animationend: máy tắt hiệu ứng thì không có sự kiện đó).
 * @param keys    khóa, vd ['don:XMR-2026-001-00001']
 * @param scroll  cuộn tới chỗ của khóa đầu tiên (khi vừa chuyển trang)
 */
export function flash(keys: readonly string[], scroll = false): void {
  if (keys.length === 0) return;
  if (scroll) scrollKey = keys[0] ?? null;
  flashing.add(keys);
  for (const key of keys) {
    clearTimeout(offTimers.get(key));
    offTimers.set(
      key,
      setTimeout(() => {
        offTimers.delete(key);
        if (scrollKey === key) scrollKey = null;
        flashing.remove([key]);
      }, FLASH_MS),
    );
  }
}

/**
 * Chỗ ứng với khóa có đang chớp không; có ref và flash(…, true) thì cuộn tới chỗ đó.
 * @param key        khóa, vd 'don:XMR-2026-001-00001'
 * @param scrollRef  khối để cuộn tới (không có: chỗ này không cuộn)
 * @returns          true trong FLASH_MS sau khi flash([key])
 */
export function useFlashing(key: string, scrollRef?: RefObject<HTMLElement | null>): boolean {
  const isFlashing = flashing.useHas(key);

  // Cuộn tới chỗ đầu tiên của khóa cần cuộn rồi thôi
  useEffect(() => {
    if (!isFlashing || scrollKey !== key || !scrollRef?.current) return;
    scrollRef.current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    scrollKey = null;
  }, [isFlashing, key, scrollRef]);
  return isFlashing;
}
