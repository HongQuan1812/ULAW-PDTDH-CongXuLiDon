/* Gắn nhãn lại từ chữ đã đọc, không OCR: READ (pages/app của lần chạy trước, có letter) + CLEAN (<ảnh>.grid.png) → /out/pages/app, rồi chấm bằng score.mts.
   FIX=1: thử không lấy ô cao bất thường (cạnh nó có hơn 4 hàng, vd khe giữa hai bảng) để đo đáy header. FIX=2: tìm header theo chữ (draft-header-line.mts). */
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const OLD_BOTTOM = 'let bottom = Math.max(...cells.filter((cell) => cell.v0 - top < near).map((cell) => cell.v1));';
const NEW_BOTTOM = `const first = cells.filter((cell) => cell.v0 - top < near);
  const rowsBeside = (tall: Range) => countApart(cells.filter((c) => c !== tall && c.v0 > tall.v0 - near && c.v1 < tall.v1 + near).map((c) => [c.v0, c.v1]));
  const short = first.filter((cell) => rowsBeside(cell) <= MAX_HEADER_TIERS);
  let bottom = Math.max(...(short.length ? short : first).map((cell) => cell.v1));`;
if (process.env.FIX === '1') {
  const path = 'src/ocr/labels/find-tables.ts';
  const source = readFileSync(path, 'utf8');
  if (!source.includes(OLD_BOTTOM)) throw new Error('Code app đã đổi, sửa lại OLD_BOTTOM');
  writeFileSync(path, source.replace(OLD_BOTTOM, NEW_BOTTOM));
}
if (process.env.FIX === '2') {
  copyFileSync('src/draft-header-line.mts', 'src/ocr/labels/header-line.ts');
  const path = 'src/ocr/labels/label-cells.ts';
  const source = readFileSync(path, 'utf8');
  const OLD_PLACED = 'const placed = cells.map((cell) => placeCell(cell, tables, smallMask));';
  if (!source.includes(OLD_PLACED)) throw new Error('Code app đã đổi, sửa lại OLD_PLACED');
  writeFileSync(path, `import { markHeaders } from './header-line';\n${source.replace(OLD_PLACED, 'const placed = markHeaders(cells.map((cell) => placeCell(cell, tables, smallMask)), tables, letterSize);')}`);
}
// Nạp sau khi sửa tệp
const { labelCells } = await import('./ocr/labels/label-cells');
mkdirSync('/out/pages/app', { recursive: true });
const names = readdirSync('/labels').map((file) => file.slice(0, -5));
await Promise.all([1, 2, 3].map(async () => {
  for (let name = names.shift(); name; name = names.shift()) {
    const run = JSON.parse(readFileSync(`/read/${name}.json`, 'utf8'));
    const { data, info } = await sharp(readFileSync(`/clean/${name}.grid.png`)).rotate(run.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    const labels = labelCells(run.cells, { pixels: data, width: info.width, height: info.height } as never, run.letter);
    writeFileSync(`/out/pages/app/${name}.json`, JSON.stringify({ ...run, cells: run.cells.map((cell: object, index: number) => ({ ...cell, ...labels[index] })) }));
  }
}));
process.exit(0);
