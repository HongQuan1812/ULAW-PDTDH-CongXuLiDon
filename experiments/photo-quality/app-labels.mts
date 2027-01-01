/* Gắn nhãn bằng code thật của app từ chữ đã đọc (READ: bản 12 alpha), không OCR: labelCells + nối bảng với các ảnh cùng hồ sơ → /out/pages/app, rồi chấm bằng score.mts. Chạy bằng app-check.sh, JOBS=1. */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { withJoinedLabels } from './ocr/labels/join-tables';
import { labelCells } from './ocr/labels/label-cells';
mkdirSync('/out/pages/app', { recursive: true });
const names = readdirSync('/read').map((file) => file.slice(0, -5));
const folderOf = (name: string) => /^BDIEM_[A-Z0-9]+?2(LU|NA)\d{6}/.exec(name)?.[0] ?? name;
const folders = [...new Set(names.map(folderOf))];
let [labelMs, joinMs] = [0, 0];
await Promise.all([1, 2, 3, 4].map(async () => {
  for (let folder = folders.shift(); folder; folder = folders.shift()) {
    const pages: { name: string; run: any; read: any }[] = [];
    for (const name of names.filter((other) => folderOf(other) === folder)) {
      const run = JSON.parse(readFileSync(`/read/${name}.json`, 'utf8'));
      const { data, info } = await sharp(readFileSync(`/clean/${name}.grid.png`)).rotate(((run.turned ? 270 : 0) + (run.upside ? 180 : 0)) % 360).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
      // Khung lưu theo chiều chưa xoay 180°, gắn nhãn thì theo chiều đọc
      const cells = run.cells.map((cell: any) => ({ row: cell.row, text: cell.text, prob: cell.prob, box: run.upside ? [info.width - cell.box[2], info.height - cell.box[3], info.width - cell.box[0], info.height - cell.box[1]] : cell.box }));
      const started = performance.now();
      const labels = labelCells(cells, { pixels: data, width: info.width, height: info.height }, run.letter);
      labelMs += performance.now() - started;
      // Như lúc lưu ra tệp rồi đọc lại
      pages.push({ name, run, read: JSON.parse(JSON.stringify({ letterSize: run.letter, tables: labels.tables, cells: cells.map((cell: object, index: number) => ({ ...cell, ...labels.cells[index] })) })) });
    }
    for (const page of pages) {
      const started = performance.now();
      const joined = withJoinedLabels(page.read, pages.filter((other) => other !== page).map((other) => other.read));
      joinMs += performance.now() - started;
      writeFileSync(`/out/pages/app/${page.name}.json`, JSON.stringify({ ...page.run, cells: joined.map((cell, index) => ({ ...page.run.cells[index], value: cell.value, labels: cell.labels, inTable: cell.inTable, kind: cell.kind })) }));
    }
  }
}));
console.log(names.length, 'ảnh; gắn nhãn', (labelMs / names.length).toFixed(1), 'ms một ảnh, nối bảng', (joinMs / names.length).toFixed(1), 'ms');
