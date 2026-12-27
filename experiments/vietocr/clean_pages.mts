/* Làm sạch ảnh cả trang bằng đúng mã của app, để thử máy đọc khác trên cùng ảnh sạch; xuất kèm mặt nạ vùng chữ, mặt nạ đường kẻ.
   Chạy trong container api dev: npx tsx clean_pages.mts <thư mục ảnh gốc> <thư mục ra> [phần thứ mấy] [chia mấy phần]
   RESIZE=0: không đổi cỡ ảnh cho chữ về cỡ chuẩn (README, mục Bản 5), chỉ xoay theo hướng chụp, đổi sang xám.
   Thư mục ra có ba thư mục con: sach/ (ảnh sạch), letters/ (trắng là vùng chữ), grid/ (trắng là đường kẻ đã xóa).
   Phải truyền Uint8Array thường: bộ xóa kẻ dùng slice() để chép ảnh, mà slice() của Buffer không chép. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parse } from 'node:path';

const API = '/app/api';
const sharp = createRequire(`${API}/package.json`)('sharp');
const { normalizeImage } = await import(`${API}/src/ocr/prepare-image.ts`);
const { eraseRulesWithMasks } = await import(`${API}/src/ocr/erase-rules/erase-rules.ts`);

const keepSize = process.env.RESIZE === '0';

/** Bước 1–4 của app (xoay, xám, đo cỡ chữ, đổi cỡ); RESIZE=0 thì bỏ đổi cỡ.
 * @param image  ảnh gốc
 * @returns      ảnh xám PNG */
async function normalize(image: Buffer): Promise<Buffer> {
  if (!keepSize) return normalizeImage(image);
  return sharp(image).rotate().flatten({ background: '#fff' }).toColourspace('b-w').png({ compressionLevel: 1 }).toBuffer();
}

const [sourceDir, outDir, part = '0', parts = '1'] = process.argv.slice(2) as [string, string, string?, string?];
for (const sub of ['sach', 'letters', 'grid']) mkdirSync(`${outDir}/${sub}`, { recursive: true });
const toPng = (pixels: Uint8Array, raw: object) => sharp(pixels, { raw }).png().toBuffer();
const files = readdirSync(sourceDir).sort().filter((_, index) => index % Number(parts) === Number(part));
for (const file of files) {
  const name = parse(file).name;
  if (existsSync(`${outDir}/grid/${name}.png`)) continue;
  try {
    const { data, info } = await sharp(await normalize(readFileSync(`${sourceDir}/${file}`)))
      .toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    const pixels = new Uint8Array(data);
    const raw = { width: info.width, height: info.height, channels: 1 };

    // Làm sáng đều nền, xóa kẻ, khử nhiễu: như prepareImage
    const background = await sharp(pixels, { raw }).blur(40).toColourspace('b-w').raw().toBuffer();
    for (let index = 0; index < pixels.length; index++) pixels[index] = Math.min(255, (pixels[index]! / Math.max(1, background[index])) * 235);
    const { erased, letters, grid } = eraseRulesWithMasks({ pixels, width: raw.width, height: raw.height });
    writeFileSync(`${outDir}/sach/${name}.png`, await sharp(erased.pixels, { raw }).median(3).blur(0.7).png().toBuffer());
    writeFileSync(`${outDir}/letters/${name}.png`, await toPng(letters.pixels.map((on: number) => on * 255), raw));
    writeFileSync(`${outDir}/grid/${name}.png`, await toPng(grid.pixels.map((on: number) => on * 255), raw));
  } catch (error) {
    console.error(file, (error as Error).message);
  }
}
console.log('xong phần', part);
