import { describe, expect, it } from 'vitest';
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import type { CellBox } from '../frame/cells-in-frame';
import { groupRows, splitPage } from './split-page';

const [WIDTH, HEIGHT] = [900, 600];

/** Trang trắng; letters: góc trên trái của từng chữ cái giả 12 × 20 px; extra: các ô đen khác [trái, trên, rộng, cao]. */
function drawPage(letters: readonly [number, number][], extra: readonly [number, number, number, number][] = []): Plane {
  const pixels = new Uint8Array(WIDTH * HEIGHT).fill(235);
  for (const [left, top, width, height] of [...letters.map(([x, y]) => [x, y, 12, 20] as const), ...extra]) {
    for (let y = top; y < top + height; y++) pixels.fill(20, y * WIDTH + left, y * WIDTH + left + width);
  }
  return { pixels, width: WIDTH, height: HEIGHT };
}
const noRules: Plane = { pixels: new Uint8Array(WIDTH * HEIGHT), width: WIDTH, height: HEIGHT };
/** Một từ: các chữ cái cách nhau 6 px. */
const word = (left: number, top: number, count: number): [number, number][] => Array.from({ length: count }, (_, index) => [left + index * 18, top]);
/** Xoay phải 90° (chụp nằm ngang). */
function turnRight({ pixels, width, height }: Plane): Plane {
  const turned = new Uint8Array(pixels.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) turned[x * height + (height - 1 - y)] = pixels[y * width + x]!;
  return { pixels: turned, width: height, height: width };
}

describe('splitPage', () => {
  const twoRows = drawPage([...word(50, 100, 6), ...word(400, 100, 4), ...word(50, 160, 5), ...word(400, 160, 3)]);

  it('cắt theo khe trống: hai dòng, mỗi dòng hai cột; ô chừa viền cho dấu', () => {
    const { page, mergedLines } = splitPage(twoRows, noRules);
    expect([page.turned, page.size, page.letterSize, mergedLines]).toEqual([false, [WIDTH, HEIGHT], 20, 0]);
    expect(page.cells.map(({ row, box: [x0, y0] }) => [row, x0, y0])).toEqual([[0, 40, 91], [0, 390, 91], [1, 40, 151], [1, 390, 151]]);
  });

  it('trang nằm dọc: xoay trái rồi cắt, ra đúng các ô của trang xuôi', () => {
    const upright = splitPage(twoRows, noRules).page;
    const sideways = splitPage(turnRight(twoRows), { ...noRules, width: HEIGHT, height: WIDTH }).page;
    expect(sideways).toEqual({ ...upright, turned: true });
  });

  it('đường kẻ dọc suốt trang chia hai ô dù khe hẹp', () => {
    const letters = [...word(50, 100, 5), ...word(150, 100, 5)];
    const rules = { ...noRules, pixels: drawPage([], [[143, 0, 2, HEIGHT]]).pixels.map((value) => (value < 100 ? 1 : 0)) };
    expect([splitPage(drawPage(letters), noRules).page.cells.length, splitPage(drawPage(letters), rules).page.cells.length]).toEqual([1, 2]);
  });

  it('dòng dài nghiêng hết khe trống: dính một ô, báo phần chữ bị dính', () => {
    // 5 dòng cách nhau 30 px, mỗi dòng tụt dần 60 px từ trái sang phải
    const tilted = Array.from({ length: 5 }, (_, line) => word(50, 60 + line * 30, 44).map(([x, y]): [number, number] => [x, y + Math.round(((x - 50) / 792) * 60)])).flat();
    const { page, mergedLines } = splitPage(drawPage([...tilted, ...word(50, 500, 20)]), noRules);
    expect(page.cells.length).toBeLessThan(5);
    expect(mergedLines).toBeGreaterThan(60);
  });

  it('trang trắng: không có ô', () => {
    expect(splitPage(drawPage([]), noRules)).toEqual({ page: { turned: false, size: [WIDTH, HEIGHT], letterSize: 24, cells: [] }, mergedLines: 0 });
  });
});

describe('groupRows', () => {
  it('ảnh hơi nghiêng vẫn chung hàng, hàng xếp từ trên xuống', () => {
    const at = (left: number, top: number): CellBox => [left, top, left + 50, top + 30];
    expect(groupRows([at(300, 108), at(0, 200), at(0, 100), at(150, 104)], 20)).toEqual([[at(0, 100), at(150, 104), at(300, 108)], [at(0, 200)]]);
  });
});
