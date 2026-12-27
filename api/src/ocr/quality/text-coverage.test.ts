import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { textCoverage } from './text-coverage';

describe('textCoverage', () => {
  it('đếm phần chữ nằm trong khung từ đã đọc; đường kẻ và vết nhạt không tính', async () => {
    // 10 "chữ" 12×20 px trên một dòng, một đường kẻ dài, một vết nhạt
    const [width, height] = [600, 200];
    const pixels = Buffer.alloc(width * height, 235);
    const fill = (left: number, top: number, w: number, h: number, level: number) => {
      for (let y = top; y < top + h; y++) pixels.fill(level, y * width + left, y * width + left + w);
    };
    for (let index = 0; index < 10; index++) fill(20 + index * 50, 50, 12, 20, 20);
    fill(20, 120, 500, 3, 20);
    fill(300, 150, 14, 20, 140);
    const image = await sharp(pixels, { raw: { width, height, channels: 1 } }).png().toBuffer();
    const word = (left: number, w: number, confidence = 90) => ({ text: 'chữ', confidence, left, top: 48, width: w, height: 24, line: '1.1.1.1' });

    expect(await textCoverage(image, [word(15, 480)])).toBe(100);
    expect(await textCoverage(image, [word(15, 230)])).toBe(50);
    expect(await textCoverage(image, [word(15, 230), word(265, 230, 10)])).toBe(50);
    expect(await textCoverage(image, [])).toBe(0);
  });
});
