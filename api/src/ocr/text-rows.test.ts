import { describe, expect, it } from 'vitest';
import type { OcrWord } from './tesseract-tsv';
import { textByRows } from './text-rows';

const word = (text: string, left: number, top: number, width = text.length * 10, height = 20): OcrWord => ({ text, confidence: 90, left, top, width, height });

describe('textByRows', () => {
  it('xếp theo hàng, trái sang phải; giấy hơi nghiêng vẫn đúng hàng', () => {
    // Mỗi ô bên phải thấp dần 6 px, hàng cách nhau 32 px
    const words = [word('45', 400, 12), word('6.1', 300, 6), word('Đại', 40, 0), word('số', 75, 0), word('8', 0, 0), word('Hóa', 40, 32), word('9', 0, 32), word('5.5', 300, 38), word('46', 400, 44)];
    expect(textByRows(words)).toBe('8   Đại số   6.1   45\n9   Hóa   5.5   46');
  });

  it('bỏ vệt đường kẻ, giữ gạch nối giữa hai chữ', () => {
    const words = [word('——', 0, 0), word('_Độc', 40, 0), word('lập', 85, 0), word('-', 120, 0), word('Tự', 135, 0), word('do_', 160, 0), word('|', 195, 0), word('-', 260, 0), word('¬—', 40, 60)];
    expect(textByRows(words)).toBe('Độc lập - Tự do');
  });

  it('trang nằm ngang: không xếp được', () => {
    expect(textByRows([word('trường', 0, 0, 20, 60), word('học', 0, 80, 20, 30)])).toBeNull();
  });
});
