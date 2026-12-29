/* Thử: header để từng mảnh rời, không nối lúc gắn nhãn. Chạy lại phần nhãn trên các trang đã có ở /out/rounds/pages.
   Ra /out/rounds/pieces/<ảnh>.json: mỗi ô {value, labels (cách cũ), pieces (các mảnh theo thứ tự đọc)}. */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { labelCells } from './ocr/labels/label-cells';
import { labelCells as pieceCells } from './ocr/labels/label-cells-pieces';
mkdirSync('/out/rounds/pieces', { recursive: true });
const files = readdirSync('/out/rounds/pages');
let differ = 0;
for (const file of files) {
  const page = JSON.parse(readFileSync(`/out/rounds/pages/${file}`, 'utf8'));
  const { data, info } = await sharp(`/read/clean/${file.slice(0, -5)}.grid.png`).rotate(page.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const plane = { pixels: data, width: info.width, height: info.height } as any;
  const [old, pieces] = [labelCells(page.cells, plane, page.letter), pieceCells(page.cells, plane, page.letter)];
  if (JSON.stringify(old.map((c) => c.labels)) !== JSON.stringify(page.cells.map((c: any) => c.labels))) differ++;
  writeFileSync(`/out/rounds/pieces/${file}`, JSON.stringify(old.map((cell, at) => ({ ...cell, box: page.cells[at].box, row: page.cells[at].row, pieces: pieces[at]!.labels }))));
}
console.log('XONG', files.length, 'khác lần trước', differ);
process.exit(0);
