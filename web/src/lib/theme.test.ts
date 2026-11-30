import { beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_STORAGE_KEY, readThemeChoice, saveThemeChoice } from './theme';

/* Test chạy trong Node (không có trình duyệt): giả localStorage và thẻ <html> bằng Map. */
const storedValues = new Map<string, string>();
const rootAttributes = new Map<string, string>();

beforeEach(() => {
  storedValues.clear();
  rootAttributes.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storedValues.get(key) ?? null,
    setItem: (key: string, storedValue: string) => storedValues.set(key, storedValue),
    removeItem: (key: string) => storedValues.delete(key),
  });
  vi.stubGlobal('document', {
    documentElement: {
      setAttribute: (name: string, attributeValue: string) => rootAttributes.set(name, attributeValue),
      removeAttribute: (name: string) => rootAttributes.delete(name),
    },
  });
});

describe('giao diện sáng / tối', () => {
  it('chưa lưu gì hoặc giá trị lạ thì theo máy', () => {
    expect(readThemeChoice()).toBe('system');
    storedValues.set(THEME_STORAGE_KEY, 'tim');
    expect(readThemeChoice()).toBe('system');
  });

  it('chọn nền tối: lưu lại và gắn data-theme="dark"', () => {
    saveThemeChoice('dark');
    expect(readThemeChoice()).toBe('dark');
    expect(rootAttributes.get('data-theme')).toBe('dark');
  });

  it('chọn theo máy: xóa lựa chọn đã lưu và bỏ data-theme', () => {
    saveThemeChoice('light');
    saveThemeChoice('system');
    expect(storedValues.has(THEME_STORAGE_KEY)).toBe(false);
    expect(rootAttributes.has('data-theme')).toBe(false);
  });

  it('trình duyệt chặn localStorage: đọc ra theo máy, chọn vẫn áp được', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    });
    expect(readThemeChoice()).toBe('system');
    saveThemeChoice('dark');
    expect(rootAttributes.get('data-theme')).toBe('dark');
  });
});
