/* Bước 2: gắn nhãn các trang đã đọc (labels.ts). Ra /out/labels/<ảnh>.json. */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { labelBoxes } from './labels';
mkdirSync('/out/labels', { recursive: true });
for (const file of readdirSync('/out/pages').filter((name) => name.endsWith('.json'))) {
  const name = file.slice(0, -5);
  const page = JSON.parse(readFileSync(`/out/pages/${file}`, 'utf8'));
  // Trang dọc đã xoay trái 90° lúc tách box, mặt nạ xoay theo
  let grid = sharp(`/out/pages/${name}.grid.png`).toColourspace('b-w');
  if (page.turned) grid = grid.rotate(270);
  const { data, info } = await grid.raw().toBuffer({ resolveWithObject: true });
  const start = performance.now();
  const result = labelBoxes({ pixels: data, width: info.width, height: info.height }, page.cells, page.letter);
  writeFileSync(`/out/labels/${file}`, JSON.stringify({ turned: page.turned, letter: page.letter, ms: performance.now() - start, ...result }));
}
process.exit(0);
