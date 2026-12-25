import { describe, expect, it } from 'vitest';
import { findInkComponents } from './ink-components';
import { median, percentileOfCounts } from './number-stats';
import { boxMean, closeGaps, closeSquare, dropShortRuns, median5, mirrorIndex, transpose, type Plane } from './pixel-ops';

/** Ảnh ngẫu nhiên lặp lại được (cùng số mồi thì cùng ảnh). */
function randomPlane(width: number, height: number, levels: number): Plane {
  let seed = 7;
  const pixels = Uint8Array.from({ length: width * height }, () => (seed = (seed * 48271) % 2147483647) % levels);
  return { pixels, width, height };
}

/** Mặt nạ một hàng từ chuỗi, # là 1. */
const rowOf = (text: string): Plane => ({ pixels: Uint8Array.from(text, (mark) => (mark === '#' ? 1 : 0)), width: text.length, height: 1 });
const textOf = ({ pixels }: Plane) => Array.from(pixels, (mark) => (mark ? '#' : '.')).join('');

/** Các điểm trong ô vuông quanh (x, y); at đổi chỉ số ra ngoài ảnh, null là bỏ qua. */
function windowOf({ pixels, width, height }: Plane, x: number, y: number, size: number, at: (index: number, count: number) => number | null) {
  const radius = size >> 1;
  const levels: number[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const [nearX, nearY] = [at(x + dx, width), at(y + dy, height)];
      if (nearX !== null && nearY !== null) levels.push(pixels[nearY * width + nearX]!);
    }
  }
  return levels;
}

/** Tính lại từng điểm bằng cách chậm, dễ hiểu. */
function mapWindows(plane: Plane, size: number, at: (index: number, count: number) => number | null, combine: (levels: number[]) => number): Plane {
  const pixels = plane.pixels.map((_, index) => combine(windowOf(plane, index % plane.width, Math.floor(index / plane.width), size, at)));
  return { ...plane, pixels };
}

const skipOutside = (index: number, count: number) => (index >= 0 && index < count ? index : null);
const clampInside = (index: number, count: number) => Math.min(count - 1, Math.max(0, index));

describe('phép tính trên điểm ảnh', () => {
  it('đổi trục hai lần về như cũ', () => {
    const plane = randomPlane(130, 70, 256);
    expect(transpose(plane).pixels[3 * 70 + 2]).toBe(plane.pixels[2 * 130 + 3]);
    expect(transpose(transpose(plane))).toEqual(plane);
  });

  it.each([3, 7, 41])('closeSquare cỡ %i: như tính từng ô', (size) => {
    const plane = randomPlane(37, 23, 256);
    const widened = mapWindows(plane, size, skipOutside, (levels) => Math.max(...levels));
    expect(closeSquare(plane, size)).toEqual(mapWindows(widened, size, skipOutside, (levels) => Math.min(...levels)));
  });

  it('median5: như tính từng ô, mép lặp lại điểm ngoài cùng', () => {
    const plane = randomPlane(31, 17, 256);
    expect(median5(plane)).toEqual(mapWindows(plane, 5, clampInside, median));
  });

  it('boxMean: như tính từng ô, mép soi gương; ô to hơn ảnh vẫn chạy', () => {
    const plane = randomPlane(19, 11, 256);
    for (const size of [3, 21]) {
      const means = boxMean(plane.pixels, 19, 11, size);
      const expected = windowOf(plane, 4, 6, size, mirrorIndex).reduce((sum, level) => sum + level, 0) / size ** 2;
      expect(means[6 * 19 + 4]).toBeCloseTo(expected, 3);
    }
  });

  it('closeGaps nối khe ngắn, dropShortRuns bỏ vệt ngắn', () => {
    const joined = rowOf('...##..##.....##...');
    closeGaps(joined, 5);
    expect(textOf(joined)).toBe('...######.....##...');
    dropShortRuns(joined, 5);
    expect(textOf(joined)).toBe('...######..........');
  });

  it('findInkComponents: chạm chéo là một cụm, nhánh gặp nhau ở dưới cũng là một', () => {
    const rows = ['#...#..#', '#...#...', '.###...#'];
    const found = findInkComponents({ pixels: rowOf(rows.join('')).pixels, width: 8, height: 3 });
    expect(Array.from(found.area)).toEqual([7, 1, 1]);
    expect([found.minX[0], found.maxX[0], found.minY[0], found.maxY[0]]).toEqual([0, 4, 0, 2]);
  });

  it('median, percentileOfCounts', () => {
    expect(median([5, 1, 9])).toBe(5);
    expect(median([4, 1, 9, 6])).toBe(5);
    expect(median([2, 2, 2, 2])).toBe(2);
    expect(median([])).toBeNaN();
    expect(percentileOfCounts([0, 3, 0, 1], 0.5)).toBe(1);
  });
});
