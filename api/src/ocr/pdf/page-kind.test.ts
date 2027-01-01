import { describe, expect, it } from 'vitest';
import { isTextPage } from './page-kind';

const GOOD = 'Trường Đại học Luật Bảng điểm học tập'.split(' ');

describe('isTextPage', () => {
  it('lớp chữ tốt, ảnh chỉ phủ một phần (logo, hình minh hoạ): trang chữ', () => {
    expect([isTextPage(GOOD, 0), isTextPage(GOOD, 0.4)]).toEqual([true, true]);
  });

  it('ảnh phủ gần kín trang: trang scan, dù có lớp chữ', () => {
    expect([isTextPage(GOOD, 0.6), isTextPage(GOOD, 1)]).toEqual([false, false]);
  });

  it('không có chữ, chỉ có số trang, kí hiệu: trang scan', () => {
    expect([isTextPage([], 0), isTextPage(['12'], 0), isTextPage(['--', '.', '/', '------------'], 0)]).toEqual([false, false, false]);
  });

  it('lớp chữ lỗi font cũ (TCVN3): trang scan', () => {
    expect(isTextPage('Tr­êng §¹i häc LuËt B¶ng ®iÓm häc tËp'.split(' '), 0)).toBe(false);
  });

  it('chỉ có số, mã: không xét từ, vẫn là trang chữ', () => {
    expect(isTextPage(['2053801011', '7.5', '8.0', 'MH01'], 0)).toBe(true);
  });
});
