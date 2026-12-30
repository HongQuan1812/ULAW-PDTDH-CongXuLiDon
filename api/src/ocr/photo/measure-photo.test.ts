import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { build } from 'tsdown';
import { describe, expect, it } from 'vitest';
import type { CellBox } from '../frame/cells-in-frame';
import { measurePhoto } from './measure-photo';

const [WIDTH, HEIGHT] = [1600, 1200];
const ROWS = Array.from({ length: 12 }, (_, index) => 100 + index * 90);
/** Ô bao từng dòng chữ. */
const cells = ROWS.map((y, row) => ({ row, box: [90, y - 48, 900, y + 16] as CellBox }));
const page = { turned: false, size: [WIDTH, HEIGHT] as [number, number], cells };

/**
 * Vẽ một trang bảng điểm: 12 dòng chữ, mỗi dòng một đường kẻ.
 * @param tilt   xoay cả trang (độ)
 * @param paper  độ sáng nền giấy
 * @returns      ảnh (sharp)
 */
function drawPage({ tilt = 0, paper = 240 } = {}) {
  const lines = ROWS.map((y) => `<text x="100" y="${y}" font-family="DejaVu Sans" font-size="40">Triết học Mác Lênin</text><path d="M80 ${y + 25}H1500" stroke="#222" stroke-width="3"/>`).join('');
  const color = `rgb(${paper},${paper},${paper})`;
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><rect width="100%" height="100%" fill="${color}"/><g transform="rotate(${tilt} ${WIDTH / 2} ${HEIGHT / 2})">${lines}</g></svg>`));
}

/** Phần chữ mờ của cả trang. */
const blurShare = ({ sharpness }: Awaited<ReturnType<typeof measurePhoto>>) =>
  sharpness.reduce((sum, cell) => sum + cell.blurred, 0) / sharpness.reduce((sum, cell) => sum + cell.letters, 0);

describe('measurePhoto', () => {
  it('ảnh thẳng, rõ, sáng', async () => {
    const measure = await measurePhoto(await drawPage().png().toBuffer(), page);
    expect(measure.tilt).toBeLessThan(0.3);
    expect(measure.letterHeight).toBeGreaterThan(25);
    expect(measure.paperLight).toBeGreaterThan(230);
    expect(blurShare(measure)).toBeLessThan(0.05);
  });

  it.each([6, -6])('tờ giấy nghiêng %i°: đo đúng độ lệch', async (tilt) => {
    expect((await measurePhoto(await drawPage({ tilt }).png().toBuffer(), page)).tilt).toBeCloseTo(6, 0);
  });

  it('chụp xoay ngang hẳn 90° không tính là nghiêng, vẫn đo được chữ theo hướng đọc', async () => {
    const sideways = await sharp(await drawPage().png().toBuffer()).rotate(90).png().toBuffer();
    const measure = await measurePhoto(sideways, { ...page, turned: true });
    expect(measure.tilt).toBeLessThan(0.3);
    expect(measure.letterHeight).toBeGreaterThan(25);
  });

  it('chữ nhỏ tính theo ảnh gốc, dù ô lấy từ ảnh đã phóng to', async () => {
    const small = await sharp(await drawPage().png().toBuffer()).resize({ width: WIDTH / 5 }).png().toBuffer();
    expect((await measurePhoto(small, page)).letterHeight).toBeLessThan(12);
  });

  it('chữ nhòe, nền tối', async () => {
    const blurred = await sharp(await drawPage().png().toBuffer()).blur(8).png().toBuffer();
    expect(blurShare(await measurePhoto(blurred, page))).toBeGreaterThan(0.5);
    expect((await measurePhoto(await drawPage({ paper: 130 }).png().toBuffer(), page)).paperLight).toBeLessThan(140);
  });

  it('ảnh trắng, ảnh 1 px, không có ô nào: không lỗi', async () => {
    for (const side of [1, 300]) {
      const blank = await sharp({ create: { width: side, height: side, channels: 3, background: '#fff' } }).png().toBuffer();
      expect(await measurePhoto(blank, { turned: false, size: [side, side], cells: [] })).toEqual({ tilt: 0, letterHeight: null, paperLight: null, sharpness: [] });
    }
  });

  it('chạy ở luồng riêng (bản đóng gói): cùng kết quả', async () => {
    const outDir = await mkdtemp(path.join(tmpdir(), 'measure-photo-'));
    try {
      await build({ entry: ['src/ocr/photo/measure-photo.worker.ts'], format: 'esm', platform: 'node', outDir, dts: false, config: false, logLevel: 'silent' });
      const photo = await drawPage({ tilt: 2 }).png().toBuffer();
      expect(await measurePhoto(photo, page, pathToFileURL(path.join(outDir, 'measure-photo.worker.mjs')))).toEqual(await measurePhoto(photo, page));
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  });
});
