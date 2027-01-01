import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { build } from 'tsdown';
import { describe, expect, it } from 'vitest';
import { NO_BORDER } from './blank-border';
import { eraseRulesWithGrid } from './erase-table-lines';
import { eraseRulesInWorker } from './erase-table-lines-in-worker';
import type { Plane } from './pixel-ops';

/** Ảnh đã xóa kẻ (bỏ mặt nạ). */
const eraseRules = (gray: Plane) => eraseRulesWithGrid(gray).erased;

const [WIDTH, HEIGHT] = [1200, 800];
const LETTERS = 'font-family="DejaVu Sans" font-size="40"';
const WORDS = [180, 280, 380, 480].map((y) => `<text x="130" y="${y}" ${LETTERS}>Triết học</text><text x="730" y="${y}" ${LETTERS}>H E L 8.4</text>`).join('');
const RULES = [
  ...[120, 220, 320, 420, 520].map((y) => `<path d="M100 ${y}H1100"/>`),
  ...[100, 700, 1100].map((x) => `<path d="M${x} 120V520"/>`),
].join('');

/** Vẽ SVG thành ảnh xám. */
async function draw(content: string): Promise<Plane> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><rect width="100%" height="100%" fill="#ebebeb"/>${content}</svg>`;
  const pixels = await sharp(Buffer.from(svg)).flatten().toColourspace('b-w').raw().toBuffer();
  return { pixels: new Uint8Array(pixels), width: WIDTH, height: HEIGHT };
}

/** Số điểm hai ảnh lệch nhau rõ. */
const countDifferences = (a: Plane, b: Plane) => a.pixels.reduce((count, level, index) => count + (Math.abs(level - b.pixels[index]!) > 40 ? 1 : 0), 0);

describe('eraseRulesWithGrid', () => {
  it('xóa hết đường kẻ bảng, chữ trong ô còn nguyên', async () => {
    const table = await draw(`${WORDS}<g stroke="#333" stroke-width="4">${RULES}</g>`);
    const wordsOnly = await draw(WORDS);
    const before = countDifferences(table, wordsOnly);
    expect(before).toBeGreaterThan(20_000);
    expect(countDifferences(eraseRules(table), wordsOnly)).toBeLessThan(before * 0.01);
  });

  it('không có bảng: ảnh giữ nguyên, kể cả chữ gạch chân', async () => {
    const page = await draw(`${WORDS}<path d="M130 190H330" stroke="#333" stroke-width="3"/>`);
    expect(eraseRules(page)).toEqual(page);
  });

  it('chạy thẳng mã nguồn: ảnh đưa vào là Buffer của sharp vẫn còn nguyên', async () => {
    const table = await draw(`${WORDS}<g stroke="#333" stroke-width="4">${RULES}</g>`);
    const gray = { ...table, pixels: Buffer.from(table.pixels) };
    expect(await eraseRulesInWorker(gray, NO_BORDER, null)).toEqual(eraseRulesWithGrid(table));
    expect(Buffer.compare(gray.pixels, Buffer.from(table.pixels))).toBe(0);
  });

  it('ảnh trắng, ảnh rất nhỏ: không lỗi', () => {
    for (const [width, height] of [[300, 200], [1, 1], [3, 50]] as const) {
      const blank: Plane = { pixels: new Uint8Array(width * height).fill(235), width, height };
      expect(eraseRules(blank)).toEqual(blank);
    }
  });

  it('chạy ở luồng riêng (bản đóng gói): cùng kết quả, ảnh đưa vào còn nguyên', async () => {
    const outDir = await mkdtemp(path.join(tmpdir(), 'erase-table-lines-'));
    try {
      await build({ entry: ['src/ocr/clean/erase-table-lines/erase-table-lines.worker.ts'], format: 'esm', platform: 'node', outDir, dts: false, config: false, logLevel: 'silent' });
      const workerFile = pathToFileURL(path.join(outDir, 'erase-table-lines.worker.mjs'));
      const table = await draw(`${WORDS}<g stroke="#333" stroke-width="4">${RULES}</g>`);
      const kept = table.pixels.slice();
      expect(await eraseRulesInWorker(table, NO_BORDER, workerFile)).toEqual(eraseRulesWithGrid(table));
      expect(table.pixels).toEqual(kept);
      await expect(eraseRulesInWorker(table, NO_BORDER, pathToFileURL(path.join(outDir, 'khong-co.mjs')))).rejects.toThrow();
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  });
});
