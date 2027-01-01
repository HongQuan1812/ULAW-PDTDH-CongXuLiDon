/* Trang ngược đầu (/out/upside.json): xoay cả trang 180° rồi tách, đọc, gắn nhãn lại từ đầu → /out/turned/pages/app, khung trả về chiều cũ để chấm bằng score.mts. Gắn nhãn bằng cách tìm header theo bố cục, như FIX=LAYOUT. */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { measurePage } from './ocr/quality/page-quality';
copyFileSync('src/draft-header-line.mts', 'src/ocr/labels/header-line.ts');
copyFileSync('src/header-by-layout.mts', 'src/ocr/labels/header-by-layout.ts');
const path = 'src/ocr/labels/label-cells.ts';
const source = readFileSync(path, 'utf8');
const OLD_PLACED = 'const placed = cells.map((cell) => placeCell(cell, tables, smallMask));';
if (!source.includes(OLD_PLACED)) throw new Error('Code app đã đổi, sửa lại OLD_PLACED');
writeFileSync(path, `import { markHeadersByLayout } from './header-by-layout';\n${source.replace(OLD_PLACED, 'const placed = markHeadersByLayout(cells.map((cell) => placeCell(cell, tables, smallMask)), tables, letterSize);')}`);
const { labelCells } = await import('./ocr/labels/label-cells');
mkdirSync('/out/turned/pages/app', { recursive: true });
const png = (bytes: Buffer) => new Blob([new Uint8Array(bytes)], { type: 'image/png' });
async function call(route: string, fields: Record<string, Blob | string>): Promise<any> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value as string);
  const response = await fetch(new URL(route, process.env.VIETOCR_URL), { method: 'POST', body: form, signal: AbortSignal.timeout(280_000) });
  if (!response.ok) throw new Error(`${route} ${response.status}`);
  return response.json();
}
const names: string[] = JSON.parse(readFileSync('/out/upside.json', 'utf8'));
await Promise.all([1, 2, 3, 4].map(async () => {
  for (let name = names.shift(); name; name = names.shift()) {
    const [clean, grid] = await Promise.all(['clean', 'grid'].map((kind) => sharp(readFileSync(`/clean/${name}.${kind}.png`)).rotate(180).png().toBuffer()));
    const { width, height } = await sharp(clean).metadata();
    const split = await call('/v1/split', { image: png(clean!), grid: png(grid!) });
    const read = await call('/v1/read', { image: png(clean!), turned: String(split.turned), boxes: JSON.stringify(split.cells.map((cell: any) => cell.box)) });
    const cells = split.cells.map((cell: any, index: number) => ({ ...cell, text: read.cells[index].text, prob: read.cells[index].prob }));
    const { data, info } = await sharp(grid).rotate(split.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    const labels = labelCells(cells, { pixels: data, width: info.width, height: info.height } as never, split.letter);
    const measure = await measurePage({ turned: split.turned, cells } as never, clean!);
    const back = ([x0, y0, x1, y1]: number[]) => [info.width - x1!, info.height - y1!, info.width - x0!, info.height - y0!];
    writeFileSync(`/out/turned/pages/app/${name}.json`, JSON.stringify({ turned: split.turned, letter: split.letter, clean: [width, height], measure, cells: cells.map((cell: any, index: number) => ({ ...cell, ...labels[index], box: back(cell.box) })) }));
    console.log(name, 'turned', split.turned, measure.confidence, measure.realWords);
  }
}));
process.exit(0);
