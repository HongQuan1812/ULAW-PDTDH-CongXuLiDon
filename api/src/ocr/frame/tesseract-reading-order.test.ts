import { describe, expect, it } from 'vitest';
import { toReadingOrder } from './tesseract-reading-order';
import type { OcrWord } from '../quality/tesseract-output';

/** Từ cao 30 px, mỗi chữ rộng 15 px. */
const word = (text: string, left: number, top: number, line: string): OcrWord => ({ text, confidence: 90, left, top, width: text.length * 15, height: 30, line });
const textOf = (words: OcrWord[]) => toReadingOrder(words).map((row) => row.map((found) => found.text).join(' '));

describe('toReadingOrder', () => {
  it('Tesseract đọc theo cột: điểm về đúng hàng của môn', () => {
    const words = [word('Đại', 0, 0, '1'), word('số', 60, 2, '1'), word('Hóa', 0, 60, '2'), word('học', 60, 61, '2'), word('6.1', 800, 1, '3'), word('5.5', 800, 62, '4')];
    expect(textOf(words)).toEqual(['Đại số 6.1', 'Hóa học 5.5']);
  });

  it('trang nghiêng: ô điểm xa tên môn vẫn đúng hàng', () => {
    // Dốc 0,06: cách 800 px thì thấp hơn 48 px, gần bằng một hàng (60 px)
    const row = (name: string, grade: string, y: number, line: string) => [
      ...name.split(' ').map((text, index) => word(text, index * 100, y + index * 6, line)),
      word(grade, 900, y + 54, `điểm ${line}`),
    ];
    const words = [...row('Pháp luật đại cương', '6.8', 0, '1'), ...row('Sinh thái môi trường', '5.0', 60, '2'), ...row('Vật lý đại cương', '5.8', 120, '3')];
    expect(textOf(words)).toEqual(['Pháp luật đại cương 6.8', 'Sinh thái môi trường 5.0', 'Vật lý đại cương 5.8']);
  });

  it('không có từ nào: rỗng', () => expect(toReadingOrder([])).toEqual([]));
});
