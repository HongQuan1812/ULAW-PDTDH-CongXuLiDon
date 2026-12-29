/* Gắn nhãn 150 ảnh của 5 lượt bằng chính mã app (src/ocr/labels). Ảnh sạch, chữ đã đọc lấy lại từ lần đo 546 ảnh; chỉ gọi /v1/split để có lại vị trí ô.
   SET=unseen: 30 ảnh của unseen_pick.py. Ra /out/<SET>/pages/<ảnh>.json {turned, letter, tables, cells: [{row, box, text, value, labels}]}. */
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { labelCells } from './ocr/labels/label-cells';
import { findTables } from './ocr/labels/find-tables';
const DIR = `/out/${process.env.SET ?? 'rounds'}`;
const queue = (JSON.parse(readFileSync(`${DIR}/rounds.json`, 'utf8')) as string[][]).flat();
let done = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let file = queue.shift(); file; file = queue.shift()) {
    const [clean, grid] = ['clean', 'grid'].map((kind) => readFileSync(`/read/clean/${file}.${kind}.png`));
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(clean!)]), 'clean.png');
    form.append('grid', new Blob([new Uint8Array(grid!)]), 'grid.png');
    const response = await fetch(new URL('/v1/split', process.env.VIETOCR_URL), { method: 'POST', body: form, signal: AbortSignal.timeout(100_000) });
    if (!response.ok) { console.log('LỖI', file, response.status); continue; }
    const split = (await response.json()) as any;
    const read = JSON.parse(readFileSync(`/read/read/${file}.json`, 'utf8'));
    if (read.raw.length !== split.cells.length || read.turned !== split.turned) { console.log('LỆCH SỐ Ô', file, read.raw.length, split.cells.length); continue; }
    const cells = split.cells.map((cell: any, at: number) => ({ ...cell, text: read.raw[at][0] }));
    const { data, info } = await sharp(grid).rotate(split.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    const plane = { pixels: data, width: info.width, height: info.height } as any;
    const labels = labelCells(cells, plane, split.letter);
    const { tables } = findTables(plane, split.letter);
    writeFileSync(`${DIR}/pages/${file}.json`, JSON.stringify({ turned: split.turned, letter: split.letter, tables, cells: cells.map((cell: any, at: number) => ({ ...cell, ...labels[at] })) }));
    done++;
  }
}));
console.log('XONG', done);
process.exit(0);
