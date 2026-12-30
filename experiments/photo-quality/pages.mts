/* Ảnh gốc → OCR đọc cả trang → /out/pages/<MODE>/<ảnh>.json. Ảnh đã có kết quả thì bỏ qua.
   MODE=app: cả pipeline của app, kèm nhãn · raw: tách ô và đọc đều trên ảnh gốc · raw-boxes: ô lấy từ lần chạy app, chỉ đọc trên ảnh gốc */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { readJson, truthFiles, type Box, type PageRun } from './boxes.mts';
import { normalizeImage, prepareImage } from './ocr/clean/clean-page';
import { labelCells } from './ocr/labels/label-cells';
import { measurePage } from './ocr/quality/page-quality';

const MODE = process.env.MODE as 'app' | 'raw' | 'raw-boxes';
const OUT_DIR = `/out/pages/${MODE}`;
/** Hai ảnh một lúc: nhiều hơn thì hết bộ nhớ */
const PARALLEL = 2;
/** Cạnh dài nhất của ảnh gốc gửi đi đọc (px), bằng MAX_SIDE của app */
const MAX_SIDE = 4000;

type SplitCell = { row: number; box: Box };
type SplitPage = { turned: boolean; letter: number; cells: SplitCell[] };

const asPng = (image: Buffer) => new Blob([new Uint8Array(image)], { type: 'image/png' });

/** Gọi ai-vietocr. @param path đường dẫn API @param fields các trường multipart @returns JSON trả về @throws Error khi không phải 2xx */
async function callOcr<T>(path: string, fields: Record<string, Blob | string>): Promise<T> {
  const form = new FormData();
  for (const [name, content] of Object.entries(fields)) form.append(name, content as string);
  const response = await fetch(new URL(path, process.env.VIETOCR_URL), { method: 'POST', body: form, signal: AbortSignal.timeout(280_000) });
  if (!response.ok) throw new Error(`${path} ${response.status} ${(await response.text()).slice(0, 200)}`);
  return (await response.json()) as T;
}

/** Ảnh gốc, chỉ xoay theo máy chụp và đổi xám. @param image tệp ảnh @returns PNG xám */
async function plainPage(image: Buffer): Promise<Buffer> {
  const upright = await sharp(image).rotate().flatten({ background: '#fff' }).toColourspace('b-w').png({ compressionLevel: 1 }).toBuffer();
  return sharp(upright).resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true }).png({ compressionLevel: 1 }).toBuffer();
}

/** Ô của lần chạy app, đổi sang tọa độ ảnh gốc. @param fileName tên ảnh @param width, height cỡ ảnh gốc @returns kết quả tách ô */
function boxesFromAppRun(fileName: string, width: number, height: number): SplitPage {
  const appRun = readJson<PageRun>(`/out/pages/app/${fileName}.json`);
  const [readWidth, readHeight] = appRun.turned ? [height, width] : [width, height];
  const [cleanWidth, cleanHeight] = appRun.turned ? [appRun.clean[1], appRun.clean[0]] : appRun.clean;
  const cells = appRun.cells.map(({ row, box }): SplitCell => {
    const left = Math.min(readWidth - 1, Math.floor((box[0] * readWidth) / cleanWidth));
    const top = Math.min(readHeight - 1, Math.floor((box[1] * readHeight) / cleanHeight));
    const right = Math.min(readWidth, Math.max(left + 1, Math.ceil((box[2] * readWidth) / cleanWidth)));
    const bottom = Math.min(readHeight, Math.max(top + 1, Math.ceil((box[3] * readHeight) / cleanHeight)));
    return { row, box: [left, top, right, bottom] };
  });
  return { turned: appRun.turned, letter: 0, cells };
}

/** Đọc một ảnh theo MODE, ghi kết quả. @param fileName tên ảnh */
async function readPhoto(fileName: string): Promise<void> {
  // Ảnh đưa cho máy đọc
  const photo = readFileSync(`/images/${fileName}`);
  const prepared = MODE === 'app' ? await prepareImage(await normalizeImage(photo)) : null;
  const page = prepared ? prepared.clean : await plainPage(photo);
  const { width, height } = await sharp(page).metadata();

  // Tách ô rồi đọc từng ô
  const split = MODE === 'raw-boxes'
    ? boxesFromAppRun(fileName, width, height)
    : await callOcr<SplitPage>('/v1/split', { image: asPng(page), ...(prepared && { grid: asPng(prepared.grid) }) });
  const read = split.cells.length
    ? await callOcr<{ cells: { text: string; prob: number }[] }>('/v1/read', { image: asPng(page), turned: String(split.turned), boxes: JSON.stringify(split.cells.map((cell) => cell.box)) })
    : { cells: [] };
  const cells = split.cells.map((cell, i) => ({ ...cell, text: read.cells[i]!.text, prob: read.cells[i]!.prob }));

  // Nhãn từng ô: chỉ có khi chạy đủ pipeline (cần mặt nạ đường kẻ)
  let labels: object[] = [];
  if (prepared) {
    const { data, info } = await sharp(prepared.grid).rotate(split.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    labels = labelCells(cells, { pixels: data, width: info.width, height: info.height } as never, split.letter);
  }

  const measure = await measurePage({ turned: split.turned, cells } as never, page);
  writeFileSync(`${OUT_DIR}/${fileName}.json`, JSON.stringify({ turned: split.turned, clean: [width, height], measure, cells: cells.map((cell, i) => ({ ...cell, ...labels[i] })) }));
}

// ONLY > 0: chạy thử vài ảnh đầu
mkdirSync(OUT_DIR, { recursive: true });
const wanted = truthFiles().slice(0, Number(process.env.ONLY) || undefined).map((name) => name.slice(0, -5));
const queue = wanted.filter((fileName) => !existsSync(`${OUT_DIR}/${fileName}.json`));
const [total, startedAt] = [queue.length, Date.now()];
let doneCount = 0;
let failedCount = 0;
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  for (let fileName = queue.shift(); fileName; fileName = queue.shift()) {
    try {
      await readPhoto(fileName);
      if (++doneCount % 10 === 0) console.log(`${doneCount}/${total}`, `${Math.round((Date.now() - startedAt) / 1000)}s`);
    } catch (error) {
      failedCount++;
      console.log('LỖI', fileName, String(error).slice(0, 200));
    }
  }
}));
console.log(MODE, 'xong', doneCount, '/', total, `${Math.round((Date.now() - startedAt) / 1000)}s`);
process.exit(failedCount ? 1 : 0);
