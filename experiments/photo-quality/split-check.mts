/* Phần tách ô của app (ocr/split/) có ra y hệt bản Python gốc không (split-reference.py), trên ảnh sạch có sẵn. Ghi /out/app/<ảnh>.json. Chạy bằng app-check.sh, OUT=out/split. */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { splitPage } from './ocr/split/split-page';
sharp.concurrency(1);
const only = process.env.ONLY?.split('|');
const [part, parts, every] = [Number(process.env.PART), Number(process.env.JOBS), Number(process.env.EVERY)];
mkdirSync('/out/app', { recursive: true });
const plane = async (file: string) => {
  const { data, info } = await sharp(readFileSync(file)).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  return { pixels: new Uint8Array(data), width: info.width, height: info.height };
};
for (const file of readdirSync('/out/python').filter((file, index) => (only ? only.includes(file) : index % every === 0)).filter((_, index) => index % parts === part)) {
  const name = file.slice(0, -5);
  const expected = JSON.parse(readFileSync(`/out/python/${file}`, 'utf8'));
  const [clean, grid] = [await plane(`/clean/${name}.clean.png`), await plane(`/clean/${name}.grid.png`)];
  const started = performance.now();
  const { page, mergedLines } = splitPage(clean, { ...grid, pixels: grid.pixels.map((value) => (value ? 1 : 0)) });
  const ms = Math.round(performance.now() - started);
  const same = page.turned === expected.turned && page.letterSize === expected.letter && JSON.stringify(page.size) === JSON.stringify(expected.size) &&
    JSON.stringify(page.cells) === JSON.stringify(expected.rows.flatMap((row: number[][], index: number) => row.map((box) => ({ row: index, box }))));
  writeFileSync(`/out/app/${name}.json`, JSON.stringify({ page, mergedLines }));
  console.log(same ? 'GIỐNG' : 'KHÁC', name, ms, 'ms', mergedLines, same ? '' : `ô ${page.cells.length}/${expected.rows.flat().length} cỡ chữ ${page.letterSize}/${expected.letter} dọc ${page.turned}/${expected.turned}`);
}
