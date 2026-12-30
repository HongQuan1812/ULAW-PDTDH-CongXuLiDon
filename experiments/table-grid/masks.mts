/* Tạo grid mask với cỡ chữ mới, cho ảnh có cỡ chữ đổi trên 12%. Chạy sau letter_size.py. Ghi /out/masks/<ảnh>.png. */
import { mkdirSync, readFileSync } from 'node:fs';
import { eraseRulesWithGrid } from './ocr/clean/erase-table-lines/erase-table-lines';
import { myPhotos, openPage, savePlane } from './page.mts';

mkdirSync('/out/masks', { recursive: true });
const sizes = JSON.parse(readFileSync('/out/letter-size.json', 'utf8')) as Record<string, [number, number]>;
const changed = Object.keys(sizes).filter((name) => Math.abs(sizes[name]![1] / sizes[name]![0] - 1) > 0.12);
for (const name of myPhotos(changed)) {
  (globalThis as { LETTER_SIZE?: number }).LETTER_SIZE = sizes[name]![1];
  await savePlane(eraseRulesWithGrid(await openPage(name)).grid, 255, `/out/masks/${name}.png`);
}
