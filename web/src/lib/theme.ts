/* Giao diện sáng / tối: lựa chọn lưu trên trình duyệt (localStorage), áp bằng <html data-theme="light|dark">.
   "Theo máy" thì bỏ data-theme, tokens.css tự theo cài đặt sáng / tối của máy (prefers-color-scheme). */
import { useEffect, useState } from 'react';

export const THEME_CHOICES = ['system', 'light', 'dark'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

/** Khóa trong localStorage. */
export const THEME_STORAGE_KEY = 'ulaw.theme';

/**
 * Kiểm tra một giá trị có phải lựa chọn giao diện hợp lệ không.
 * @param candidate  giá trị đọc được (vd từ localStorage)
 * @returns          true nếu là 'system' | 'light' | 'dark'
 */
function isThemeChoice(candidate: unknown): candidate is ThemeChoice {
  return (THEME_CHOICES as readonly unknown[]).includes(candidate);
}

/**
 * Đọc lựa chọn giao diện đã lưu trên trình duyệt này.
 * @returns  lựa chọn đã lưu; chưa lưu, giá trị lạ hoặc không đọc được localStorage thì 'system'
 */
export function readThemeChoice(): ThemeChoice {
  try {
    const storedChoice = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeChoice(storedChoice) ? storedChoice : 'system';
  } catch {
    return 'system';
  }
}

/**
 * Áp lựa chọn giao diện lên trang (không lưu).
 * @param choice  'light' / 'dark': ép nền; 'system': theo máy
 */
export function applyThemeChoice(choice: ThemeChoice): void {
  const root = document.documentElement;
  if (choice === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice);
}

/**
 * Lưu lựa chọn giao diện trên trình duyệt này và áp ngay.
 * Không lưu được (trình duyệt chặn localStorage) thì vẫn áp cho lần mở trang này.
 * @param choice  lựa chọn mới
 */
export function saveThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // không lưu được: chỉ áp cho lần này
  }
  applyThemeChoice(choice);
}

/**
 * Hook lựa chọn giao diện. Đổi ở tab khác cùng trình duyệt thì tab này cũng đổi theo.
 * @returns  [lựa chọn hiện tại, hàm đổi và lưu lựa chọn]
 */
export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>(readThemeChoice);

  // Tab khác đổi giao diện: đọc lại, áp lên tab này
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      const storedChoice = readThemeChoice();
      applyThemeChoice(storedChoice);
      setThemeChoice(storedChoice);
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  /** Đổi lựa chọn: lưu, áp, cập nhật giao diện trang. */
  const changeThemeChoice = (choice: ThemeChoice) => {
    saveThemeChoice(choice);
    setThemeChoice(choice);
  };

  return [themeChoice, changeThemeChoice];
}

/**
 * Giao diện trang đang hiện thật: lựa chọn ép (data-theme trên <html>), "Theo máy" thì theo cài đặt sáng / tối của máy.
 * @returns  'light' hoặc 'dark'
 */
function readShownTheme(): 'light' | 'dark' {
  const forced = document.documentElement.getAttribute('data-theme');
  if (forced === 'light' || forced === 'dark') return forced;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Hook giao diện trang đang hiện thật, cho thư viện tự chọn sáng / tối theo máy (vd trình soạn BlockNote):
 * app chọn Sáng mà máy để Tối thì thư viện phải theo app. Đổi lựa chọn (cả tab khác) hay đổi cài đặt máy thì đổi theo.
 * @returns  'light' hoặc 'dark'
 */
export function useShownTheme(): 'light' | 'dark' {
  const [shownTheme, setShownTheme] = useState(readShownTheme);

  // Nghe data-theme trên <html> đổi, cài đặt sáng / tối của máy đổi
  useEffect(() => {
    const refresh = () => setShownTheme(readShownTheme());
    const observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const systemDark = matchMedia('(prefers-color-scheme: dark)');
    systemDark.addEventListener('change', refresh);
    return () => {
      observer.disconnect();
      systemDark.removeEventListener('change', refresh);
    };
  }, []);

  return shownTheme;
}
