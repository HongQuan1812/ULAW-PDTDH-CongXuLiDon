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

/** Tên các ảnh tiến trình này phải làm (chia đều 7 tiến trình). @param names danh sách sẵn, bỏ trống thì lấy defaultPhotos @returns tên ảnh */
export function myPhotos(names = defaultPhotos()): string[] {
  return names.filter((name) => !only.length || only.some((part) => name.includes(part))).filter((_, index) => index % 7 === Number(process.env.PART));
}

/** Ảnh xám đã đưa chữ về cỡ chuẩn, làm sáng đều nền. @param name tên ảnh @returns ảnh */
export async function openPage(name: string): Promise<Plane> {
  const gray = await grayPixels(sharp(await normalizeImage(readFileSync(`/images/${name}`))));
  await flattenBackground(gray);
  return { pixels: new Uint8Array(gray.pixels), width: gray.raw.width, height: gray.raw.height };
}

/** Ghi ảnh một kênh ra PNG. @param plane ảnh @param scale nhân mỗi điểm với số này @param path chỗ ghi */
export async function savePlane({ pixels, width, height }: Plane, scale: number, path: string): Promise<void> {
  await sharp(Buffer.from(pixels.map((level) => level * scale)), { raw: { width, height, channels: 1 } }).png().toFile(path);
}
