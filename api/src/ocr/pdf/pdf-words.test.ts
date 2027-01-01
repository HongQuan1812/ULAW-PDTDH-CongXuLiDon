import { describe, expect, it } from 'vitest';
import { parsePdfWords, textAngle, wordsOnImage, type PdfWord } from './pdf-words';

/** Một dòng chữ xuôi 'Nguyễn Văn Hoàng', mỗi từ một khung (điểm). */
const LINE: PdfWord[] = [
  { text: 'Nguyễn', box: [10, 20, 50, 32] },
  { text: 'Văn', box: [53, 20, 70, 32] },
  { text: 'Hoàng', box: [73, 20, 110, 32] },
];

describe('parsePdfWords', () => {
  it('từng trang: diện tích, các từ; đổi mã HTML, chuẩn hóa dấu; trang không có chữ thì rỗng', () => {
    const html = `<page width="72.000000" height="144.000000">
    <word xMin="1.5" yMin="-2" xMax="30" yMax="12">R&amp;D</word>
    <word xMin="40" yMin="2" xMax="50" yMax="12">${'ệ'.normalize('NFD')}&#39;</word>
  </page>
  <page width="72.000000" height="72.000000">
  </page>`;
    expect(parsePdfWords(html)).toEqual([
      { area: 2, words: [{ text: 'R&D', box: [1.5, -2, 30, 12] }, { text: "ệ'", box: [40, 2, 50, 12] }] },
      { area: 1, words: [] },
    ]);
  });
});

describe('textAngle, wordsOnImage', () => {
  it('trang nằm hướng nào cũng đưa được về chữ xuôi', () => {
    // Trang xuôi 200 × 100 điểm; quay các khung theo từng hướng như trên trang bị xoay
    const turnedPages = [
      { angle: 0 as const, words: LINE },
      { angle: 270 as const, words: LINE.map(({ text, box: [x0, y0, x1, y1] }): PdfWord => ({ text, box: [100 - y1, x0, 100 - y0, x1] })) },
      { angle: 180 as const, words: LINE.map(({ text, box: [x0, y0, x1, y1] }): PdfWord => ({ text, box: [200 - x1, 100 - y1, 200 - x0, 100 - y0] })) },
      { angle: 90 as const, words: LINE.map(({ text, box: [x0, y0, x1, y1] }): PdfWord => ({ text, box: [y0, 200 - x1, y1, 200 - x0] })) },
    ];
    for (const { angle, words } of turnedPages) {
      expect(textAngle(words)).toBe(angle);
      expect(wordsOnImage(words, 2, angle, [400, 200])).toEqual(LINE.map(({ text, box }) => ({ text, box: box.map((point) => point * 2) })));
    }
  });
});
