/* Bước 1: làm sạch ảnh, lấy grid mask bằng mã của app (bản 9), tách box và đọc chữ cả trang bằng ai-vietocr.
   Ra /out/pages/<ảnh>.clean.png, .grid.png, .json {turned, letter, cells: [{row, box, text, prob}]}. Ảnh đã xong thì bỏ qua. */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { normalizeImage, prepareImage } from './ocr/clean/clean-page';

const png = (bytes: Buffer) => new Blob([new Uint8Array(bytes)], { type: 'image/png' });
async function post(path: string, fields: Record<string, Blob | string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value as string);
  const response = await fetch(new URL(path, process.env.VIETOCR_URL), { method: 'POST', body: form, signal: AbortSignal.timeout(280_000) });
  if (!response.ok) throw new Error(`${path} ${response.status} ${await response.text()}`);
  return response.json() as Promise<any>;
}

const queue = readdirSync('/out/in').sort().filter((file) => !existsSync(`/out/pages/${file}.json`));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let file = queue.shift(); file; file = queue.shift()) {
    try {
      const { clean, grid } = await prepareImage(await normalizeImage(readFileSync(`/out/in/${file}`)));
      writeFileSync(`/out/pages/${file}.clean.png`, clean);
      writeFileSync(`/out/pages/${file}.grid.png`, grid);
      const split = await post('/v1/split', { image: png(clean), grid: png(grid) });
      const boxes = JSON.stringify(split.cells.map((cell: any) => cell.box));
      const read = split.cells.length ? await post('/v1/read', { image: png(clean), turned: String(split.turned), boxes }) : { cells: [] };
      const cells = split.cells.map((cell: any, at: number) => ({ ...cell, text: read.cells[at].text, prob: read.cells[at].prob }));
      writeFileSync(`/out/pages/${file}.json`, JSON.stringify({ turned: split.turned, letter: split.letter, cells }));
      console.log(file, cells.length);
    } catch (error) { console.log('LỖI', file, String(error).slice(0, 200)); }
  }
}));
process.exit(0);
