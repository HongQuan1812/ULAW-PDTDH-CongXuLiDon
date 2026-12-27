import { FORM_TYPES_SAMPLE_TEXT } from './vietnamese-syllable.fixture';
import { describe, expect, it } from 'vitest';
import { isRealWord } from './vietnamese-syllable';

describe('isRealWord', () => {
  it('nhận âm tiết tiếng Việt, kể cả vần hiếm, viết hoa, kèm dấu câu', () => {
    for (const word of FORM_TYPES_SAMPLE_TEXT) expect([word, isRealWord(word, 50)]).toEqual([word, true]);
  });

  it('chữ nát: sai vần, sai thanh, hoa thường lẫn lộn, chuỗi kí hiệu', () => {
    for (const word of ['GLÂY', 'siÊ', 'XÁđ', 'kHÁM', 'tt', 'bênhj', 'cat', '—_—=']) expect([word, isRealWord(word, 50)]).toEqual([word, false]);
  });

  it('không xét số, mã, viết tắt, dấu câu', () => {
    for (const word of ['10/12/2026', 'LHC101', 'TP.HCM', 'MSSV', '-', ':']) expect([word, isRealWord(word, 90)]).toEqual([word, null]);
  });

  it('từ tiếng Anh: đọc chắc thì nhận, đọc không chắc thì coi là nát', () => {
    expect(isRealWord('certificate', 92)).toBe(true);
    expect(isRealWord('certificafe', 60)).toBe(false);
  });
});
