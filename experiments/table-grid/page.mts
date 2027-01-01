/* Dùng chung: chọn ảnh của tiến trình này, mở ảnh giống app tới trước bước xóa kẻ. */
import { readFileSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import { flattenBackground, grayPixels, normalizeImage } from './ocr/clean/clean-page';
import type { Plane } from './ocr/clean/erase-table-lines/pixel-ops';

sharp.concurrency(1);
const only = (process.env.ONLY ?? '').split(',').filter(Boolean);

/** Ảnh để chạy khi không đưa danh sách: có ONLY thì tìm trong mọi ảnh gốc, không thì lấy các ảnh có đáp án. @returns tên ảnh */
function defaultPhotos(): string[] {
  if (only.length) return readdirSync('/images');
  return readdirSync('/labels').filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5));
}

/** Tên các ảnh tiến trình này phải làm (chia đều JOBS tiến trình). @param names danh sách sẵn, bỏ trống thì lấy defaultPhotos @returns tên ảnh */
export function myPhotos(names = defaultPhotos()): string[] {
  return names.filter((name) => !only.length || only.some((part) => name.includes(part))).filter((_, index) => index % Number(process.env.JOBS) === Number(process.env.PART));
}

/**
 * Bề dày viền trơn quanh ảnh: các cột / hàng sát mép có từ 95% điểm cùng màu với mép.
 * @param pixels ảnh xám @param width bề ngang @param height bề cao @returns bề dày viền bốn phía (px)
 */
export function blankBorder(pixels: Uint8Array, width: number, height: number) {
  const depth = (count: number, length: number, at: (line: number, along: number) => number) => {
    const edge = Array.from({ length }, (_, along) => at(0, along)).sort((a, b) => a - b)[length >> 1]!;
    for (let line = 0; line < count / 4; line++) {
      let same = 0;
      for (let along = 0; along < length; along++) if (Math.abs(at(line, along) - edge) <= 6) same++;
      if (same < 0.95 * length) return line;
    }
    return 0;
  };
  return {
    left: depth(width, height, (x, y) => pixels[y * width + x]!), right: depth(width, height, (x, y) => pixels[y * width + width - 1 - x]!),
    top: depth(height, width, (y, x) => pixels[y * width + x]!), bottom: depth(height, width, (y, x) => pixels[(height - 1 - y) * width + x]!),
  };
}

/** Ảnh xám đã đưa chữ về cỡ chuẩn, làm sáng đều nền; bề dày viền trơn để ở globalThis.BLANK cho bản nháp. @param name tên ảnh @returns ảnh */
export async function openPage(name: string): Promise<Plane> {
  const gray = await grayPixels(sharp(await normalizeImage(readFileSync(`/images/${name}`))));
  (globalThis as any).BLANK = blankBorder(new Uint8Array(gray.pixels), gray.raw.width, gray.raw.height);
  await flattenBackground(gray);
  return { pixels: new Uint8Array(gray.pixels), width: gray.raw.width, height: gray.raw.height };
}

/** Ghi ảnh một kênh ra PNG. @param plane ảnh @param scale nhân mỗi điểm với số này @param path chỗ ghi */
export async function savePlane({ pixels, width, height }: Plane, scale: number, path: string): Promise<void> {
  await sharp(Buffer.from(pixels.map((level) => level * scale)), { raw: { width, height, channels: 1 } }).png().toFile(path);
}
