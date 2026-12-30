/* Lưu các cụm mực cỡ chữ cái app dùng để đo cỡ chữ lần 2 (tìm kẻ), để letter_size.py thử công thức khác. Ghi /out/letters/<ảnh>.json. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { findInkComponents } from './ocr/clean/erase-table-lines/ink-components';
import { findPageInk } from './ocr/clean/erase-table-lines/letter-zones';
import { myPhotos, openPage } from './page.mts';

mkdirSync('/out/letters', { recursive: true });
for (const name of myPhotos()) {
  const page = await openPage(name);
  const { ink, letterSize } = findPageInk(page);
  const found = findInkComponents(ink);

  // Cùng điều kiện chọn cụm như findPageInk
  const blobs: number[][] = [];
  for (let id = 0; id < found.count; id++) {
    const [width, height] = [found.maxX[id]! - found.minX[id]! + 1, found.maxY[id]! - found.minY[id]! + 1];
    const [shortSide, longSide] = [Math.min(width, height), Math.max(width, height)];
    if (longSide >= 8 && longSide < page.height / 15 && longSide < 4 * shortSide) blobs.push([width, height, found.area[id]!]);
  }
  writeFileSync(`/out/letters/${name}.json`, JSON.stringify({ letterSize, blobs }));
}
