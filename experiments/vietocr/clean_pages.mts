/* Làm sạch ảnh cả trang bằng đúng mã của app, để thử máy đọc khác trên cùng ảnh sạch.
   Chạy trong container api dev (đã build): npx tsx clean_pages.mts <thư mục ảnh gốc> <thư mục ảnh sạch>
   Phải truyền Uint8Array thường: bộ xóa kẻ dùng slice() để chép ảnh, mà slice() của Buffer không chép, chạy thẳng mã nguồn thì ảnh hỏng
   (app thật chạy qua luồng riêng nên không dính). Vì vậy script gọi luồng riêng đã build. */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parse } from 'node:path';

const API = '/app/api';
const sharp = createRequire(`${API}/package.json`)('sharp');
const { normalizeImage } = await import(`${API}/src/ocr/prepare-image.ts`);
const { eraseRulesInWorker } = await import(`${API}/src/ocr/erase-rules/erase-rules-in-worker.ts`);
const workerFile = new URL(`file://${API}/dist/ocr/erase-rules/erase-rules.worker.mjs`);

const [sourceDir, cleanDir] = process.argv.slice(2) as [string, string];
mkdirSync(cleanDir, { recursive: true });
for (const file of readdirSync(sourceDir)) {
  const { data: pixels, info } = await sharp(await normalizeImage(readFileSync(`${sourceDir}/${file}`)))
    .toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const raw = { width: info.width, height: info.height, channels: 1 };

  // Làm sáng đều nền, xóa kẻ, khử nhiễu: như prepareImage
  const background = await sharp(pixels, { raw }).blur(40).toColourspace('b-w').raw().toBuffer();
  for (let index = 0; index < pixels.length; index++) pixels[index] = Math.min(255, (pixels[index] / Math.max(1, background[index])) * 235);
  const erased = await eraseRulesInWorker({ pixels, width: raw.width, height: raw.height }, workerFile);
  writeFileSync(`${cleanDir}/${parse(file).name}.png`, await sharp(erased.pixels, { raw }).median(3).blur(0.7).png().toBuffer());
}
