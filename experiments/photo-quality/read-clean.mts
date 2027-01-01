/* Đọc OCR trên ảnh đã làm sạch sẵn (CLEAN: <ảnh>.clean.png, .grid.png): tách ô, đọc, gắn nhãn, ba số đo → /out/pages/app/<ảnh>.json.
   Ảnh có đáp án đọc trước, có kết quả rồi thì bỏ qua. PAR ảnh một lúc · ONLY số ảnh tối đa mỗi lượt (RAM tăng dần, nên chạy từng lượt 40).
   SHARD=0/3: chỉ làm phần 0 trong 3 phần, để chạy nhiều container cùng lúc mà không trùng ảnh · LABELLED=1: chỉ ảnh có đáp án. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import sharp from 'sharp';
import { labelCells } from './ocr/labels/label-cells';
import { measurePage } from './ocr/quality/page-quality';
mkdirSync('/out/pages/app', { recursive: true });
const png = (b: Buffer) => new Blob([new Uint8Array(b)], { type: 'image/png' });
async function call(path: string, fields: Record<string, Blob | string>): Promise<any> {
  const form = new FormData(); for (const [k, v] of Object.entries(fields)) form.append(k, v as string);
  const r = await fetch(new URL(path, process.env.VIETOCR_URL), { method: 'POST', body: form, signal: AbortSignal.timeout(280_000) });
  if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 200)}`); return r.json();
}
const labelled = new Set(readdirSync('/labels').map((n) => n.slice(0, -5)));
const names = readdirSync('/clean').filter((n) => n.endsWith('.grid.png')).map((n) => n.slice(0, -9)).filter((n) => !process.env.LABELLED || labelled.has(n)).sort((a, b) => Number(labelled.has(b)) - Number(labelled.has(a)) || (a < b ? -1 : 1));
const [part, parts] = (process.env.SHARD || '0/1').split('/').map(Number);
const queue = names.filter((_, index) => index % parts! === part).filter((n) => !existsSync(`/out/pages/app/${n}.json`)).slice(0, Number(process.env.ONLY) || undefined);
const [total, t0] = [queue.length, Date.now()]; let done = 0, bad = 0;
await Promise.all(Array.from({ length: Number(process.env.PAR ?? 3) }, async () => {
  for (let n = queue.shift(); n; n = queue.shift()) try {
    const [clean, grid] = [readFileSync(`/clean/${n}.clean.png`), readFileSync(`/clean/${n}.grid.png`)];
    const { width, height } = await sharp(clean).metadata();
    const split = await call('/v1/split', { image: png(clean), grid: png(grid) });
    const read = split.cells.length ? await call('/v1/read', { image: png(clean), turned: String(split.turned), boxes: JSON.stringify(split.cells.map((c: any) => c.box)) }) : { cells: [] };
    const cells = split.cells.map((c: any, i: number) => ({ ...c, text: read.cells[i].text, prob: read.cells[i].prob }));
    const { data, info } = await sharp(grid).rotate(split.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    const labels = labelCells(cells, { pixels: data, width: info.width, height: info.height } as never, split.letter);
    const measure = await measurePage({ turned: split.turned, cells } as never, clean);
    writeFileSync('/out/' + n + '.tmp', JSON.stringify({ turned: split.turned, letter: split.letter, clean: [width, height], measure, cells: cells.map((c: any, i: number) => ({ ...c, ...labels[i] })) }));
    renameSync('/out/' + n + '.tmp', `/out/pages/app/${n}.json`);
    if (++done % 10 === 0) console.log(`${done}/${total} ${Math.round((Date.now() - t0) / 1000)}s`);
  } catch (e) { bad++; console.log('LOI', n, String(e).slice(0, 200)); }
}));
console.log('xong', done, '/', total, 'loi', bad, Math.round((Date.now() - t0) / 1000) + 's');
process.exit(0);
