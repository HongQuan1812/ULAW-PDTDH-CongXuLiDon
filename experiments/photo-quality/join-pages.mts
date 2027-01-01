/* Gắn nhãn lại từ chữ đã đọc bằng cách tìm header theo bố cục, rồi nối bảng bị cắt giữa các ảnh cùng hồ sơ: READ + CLEAN → /out/pages/app, rồi chấm bằng score.mts.
   FIX=OFF: không nối, để so. FIX=TEXT: thêm bảng không kẻ (columns-by-text.mts). Đáp án: LABELS là out/joined-labels (join-truth.py). */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
copyFileSync('src/draft-header-line.mts', 'src/ocr/labels/header-line.ts');
copyFileSync('src/header-by-layout.mts', 'src/ocr/labels/header-by-layout.ts');
copyFileSync('src/columns-by-text.mts', 'src/ocr/labels/columns-by-text.ts');
const path = 'src/ocr/labels/label-cells.ts';
const source = readFileSync(path, 'utf8');
const OLD_PLACED = 'const placed = cells.map((cell) => placeCell(cell, tables, smallMask));';
if (!source.includes(OLD_PLACED)) throw new Error('Code app đã đổi, sửa lại OLD_PLACED');
// FIX=TEXT: thêm bảng dựng từ chữ thẳng hàng; chữ đã nằm trong bảng có kẻ thì giữ nguyên
const PLACE = process.env.FIX === 'TEXT'
  ? `const byRules = cells.map((cell) => placeCell(cell, tables, smallMask));
  const textTables = findTextTables(byRules.filter((cell) => !cell.table), letterSize);
  const placedAll = byRules.map((cell) => (cell.table ? cell : placeCell(cell, textTables, smallMask)));
  tables.push(...textTables);`
  : 'const placedAll = cells.map((cell) => placeCell(cell, tables, smallMask));';
writeFileSync(path, `import { markHeadersByLayout } from './header-by-layout';\nimport { findTextTables } from './columns-by-text';\n${source.replace(OLD_PLACED, () => `${PLACE}\n  const placed = markHeadersByLayout(placedAll, tables, letterSize);\n  (globalThis as any).lastPage = { tables, placed, textTables: ${process.env.FIX === 'TEXT' ? 'textTables.length' : 0} };`)}`);
const { labelCells } = await import('./ocr/labels/label-cells');
const { joinTables } = await import('./join-tables.mts');

mkdirSync('/out/pages/app', { recursive: true });
const names = readdirSync('/labels').filter((file) => file.endsWith('.json') && existsSync(`/read/${file}`)).map((file) => file.slice(0, -5));
/** Mã hồ sơ trong tên tệp: các ảnh cùng mã là cùng một đơn. */
const folderOf = (name: string) => /^BDIEM_[A-Z0-9]+?2(LU|NA)\d{6}/.exec(name)?.[0] ?? name;
const folders = [...new Set(names.map(folderOf))];
const joined: object[] = [];
await Promise.all([1, 2, 3, 4].map(async () => {
  for (let folder = folders.shift(); folder; folder = folders.shift()) {
    const pages = [];
    for (const name of names.filter((other) => folderOf(other) === folder)) {
      const run = JSON.parse(readFileSync(`/read/${name}.json`, 'utf8'));
      const { data, info } = await sharp(readFileSync(`/clean/${name}.grid.png`)).rotate(((run.turned ? 270 : 0) + (run.upside ? 180 : 0)) % 360).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
      // Bản 12 alpha: khung lưu theo chiều chưa xoay 180°, gắn nhãn thì theo chiều đọc
      const upright = run.upside ? run.cells.map((cell: any) => ({ ...cell, box: [info.width - cell.box[2], info.height - cell.box[3], info.width - cell.box[0], info.height - cell.box[1]] })) : run.cells;
      const results = labelCells(upright, { pixels: data, width: info.width, height: info.height } as never, run.letter);
      const { tables, placed, textTables } = (globalThis as any).lastPage;
      if (textTables) console.log('BẢNG CHỮ', name, textTables);
      pages.push({ name, run, results, letterSize: run.letter, tables, cells: placed.map((cell: object, index: number) => ({ ...cell, labels: results[index]!.labels })) });
    }
    if (process.env.FIX !== 'OFF') joined.push(...joinTables(pages));
    for (const { name, run, results, cells } of pages) writeFileSync(`/out/pages/app/${name}.json`, JSON.stringify({ ...run, cells: run.cells.map((cell: object, index: number) => ({ ...cell, ...results[index], labels: cells[index].labels })) }));
  }
}));
writeFileSync('/out/joined.json', JSON.stringify(joined));
for (const item of joined) console.log('NỐI', JSON.stringify(item));
process.exit(0);
