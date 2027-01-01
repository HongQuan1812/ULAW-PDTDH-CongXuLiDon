/* Gắn nhãn lại từ chữ đã đọc, không OCR: READ (pages/app của lần chạy trước, có letter) + CLEAN (<ảnh>.grid.png) → /out/pages/app, rồi chấm bằng score.mts.
   FIX=1: thử không lấy ô cao bất thường (cạnh nó có hơn 4 hàng, vd khe giữa hai bảng) để đo đáy header. FIX=2: tìm header theo chữ (draft-header-line.mts).
   FIX=LAYOUT: tìm header theo bố cục hàng (header-by-layout.mts).
   FIX=TRUTH: mức trần, ô nào là header thì lấy theo đáp án: tâm ô nằm trong một box '#header'.
   FIX=TRUTH_TEXT: như TRUTH, chữ header cũng lấy theo đáp án (OCR đọc header đúng hết). */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { readJson, type PageRun, type TruthPage } from './boxes.mts';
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
if (process.env.FIX === 'LAYOUT') {
  copyFileSync('src/draft-header-line.mts', 'src/ocr/labels/header-line.ts');
  copyFileSync('src/header-by-layout.mts', 'src/ocr/labels/header-by-layout.ts');
  const path = 'src/ocr/labels/label-cells.ts';
  const source = readFileSync(path, 'utf8');
  const OLD_PLACED = 'const placed = cells.map((cell) => placeCell(cell, tables, smallMask));';
  if (!source.includes(OLD_PLACED)) throw new Error('Code app đã đổi, sửa lại OLD_PLACED');
  writeFileSync(path, `import { markHeadersByLayout } from './header-by-layout';\n${source.replace(OLD_PLACED, 'const placed = markHeadersByLayout(cells.map((cell) => placeCell(cell, tables, smallMask)), tables, letterSize);')}`);
}
const usesTruth = process.env.FIX?.startsWith('TRUTH');
if (usesTruth) {
  const path = 'src/ocr/labels/label-cells.ts';
  const source = readFileSync(path, 'utf8');
  const OLD_PLACED = 'const placed = cells.map((cell) => placeCell(cell, tables, smallMask));';
  if (!source.includes(OLD_PLACED)) throw new Error('Code app đã đổi, sửa lại OLD_PLACED');
  writeFileSync(path, source.replace(OLD_PLACED, 'const placed = cells.map((cell) => ({ ...placeCell(cell, tables, smallMask), isHeader: (cell as any).isTruthHeader as boolean }));'));
}

/** Đánh dấu ô máy nằm trong box '#header' của đáp án. Một box đáp án có thể ứng với nhiều ô máy (tên cột xuống dòng). @param name tên ảnh @param run kết quả đọc @returns các ô, thêm isTruthHeader */
function withTruthHeader(name: string, run: PageRun) {
  const truth = readJson<TruthPage>(`/labels/${name}.json`);
  const headers = truth.o.filter(({ nhan }) => nhan[0] === '#header');
  const written = new Set<object>();
  const [width, height] = run.clean;
  return run.cells.map((cell) => {
    const [cx, cy] = [(cell.box[0] + cell.box[2]) / 2, (cell.box[1] + cell.box[3]) / 2];
    // Về ảnh gốc, giống matchBoxes
    const [x, y] = run.turned ? [width - cy, cx] : [cx, cy];
    const [tx, ty] = [(x * truth.size[0]) / width, (y * truth.size[1]) / height];
    const header = headers.find(({ box: [x0, y0, x1, y1] }) => tx > x0 && tx < x1 && ty > y0 && ty < y1);
    if (!header || process.env.FIX !== 'TRUTH_TEXT') return { ...cell, isTruthHeader: !!header };
    // Tên cột bị tách nhiều mảnh: mảnh đầu mang đủ chữ, các mảnh sau để trống
    const text = written.has(header) ? '' : header.gia_tri;
    written.add(header);
    return { ...cell, text, isTruthHeader: true };
  });
}

// Nạp sau khi sửa tệp
const { labelCells } = await import('./ocr/labels/label-cells');
mkdirSync('/out/pages/app', { recursive: true });
const names = readdirSync('/labels').filter((file) => file.endsWith('.json') && existsSync(`/read/${file}`)).map((file) => file.slice(0, -5));
await Promise.all([1, 2, 3].map(async () => {
  for (let name = names.shift(); name; name = names.shift()) {
    const run = JSON.parse(readFileSync(`/read/${name}.json`, 'utf8'));
    const { data, info } = await sharp(readFileSync(`/clean/${name}.grid.png`)).rotate(run.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    const cells = usesTruth ? withTruthHeader(name, run) : run.cells;
    const labels = labelCells(cells, { pixels: data, width: info.width, height: info.height } as never, run.letter);
    writeFileSync(`/out/pages/app/${name}.json`, JSON.stringify({ ...run, cells: run.cells.map((cell: object, index: number) => ({ ...cell, ...labels[index], ...(usesTruth && labels[index]!.inTable && { value: run.cells[index].text }) })) }));
  }
}));
process.exit(0);
