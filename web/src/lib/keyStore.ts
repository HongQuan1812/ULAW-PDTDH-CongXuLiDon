/* Tập khóa dùng chung cho cả ứng dụng (ngoài React), chỗ nào cần thì nghe một khóa: chớp sáng (flash.ts). */
import { useSyncExternalStore } from 'react';

/**
 * Tạo một tập khóa.
 * @returns  add: thêm khóa · remove: bỏ khóa · useHas: hook, khóa có trong tập không (vẽ lại khi đổi) ·
 *           useKeys: hook, cả tập khóa (một danh sách cần biết nhiều khóa cùng lúc; vẽ lại khi đổi)
 */
export function createKeyStore() {
  let keys: ReadonlySet<string> = new Set();
  const listeners = new Set<() => void>();

  /** Đổi tập khóa rồi báo cho các chỗ đang nghe. */
  const setKeys = (nextKeys: ReadonlySet<string>) => {
    keys = nextKeys;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    add: (added: readonly string[]) => setKeys(new Set([...keys, ...added])),
    remove: (removed: readonly string[]) => setKeys(new Set([...keys].filter((key) => !removed.includes(key)))),
    useHas: (key: string) => useSyncExternalStore(subscribe, () => keys.has(key)),
    useKeys: () => useSyncExternalStore(subscribe, () => keys),
  };
}
