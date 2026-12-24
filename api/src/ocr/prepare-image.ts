/* Bộ xử lí ảnh trước khi đọc chữ, dùng chung cho đo chất lượng lúc tải lên và đọc chữ trong khung trích:
   1 xoay theo hướng chụp · 2 đổi sang xám · 3 đo cỡ chữ · 4 đổi cỡ ảnh cho chữ về cỡ chuẩn · 5 OSD đoán hướng, xoay (ở ocr.service; khung trích bỏ bước này)
   · 6 làm sáng đều nền · 7 xóa đường kẻ bảng · 8 khử nhiễu (median rồi Gaussian nhẹ).
   Chữ về một cỡ thì độ nhòe nền, độ dài đường kẻ luôn đúng tỉ lệ với chữ: chữ to không bị xóa nét như đường kẻ, chữ li ti được phóng to.
   Vì vậy làm sáng nền (6) để sau đổi cỡ (4): nhòe 40 px chỉ làm tan chữ cỡ chuẩn, chữ to chưa đổi cỡ bị tính vào nền rồi nhạt đi.
   Đo cỡ chữ (3) cũng làm sáng nền trước, trên bản nháp thu nhỏ, chỉ để thấy vết chữ trên ảnh tối. Lí do đầy đủ: docs/business-rules.md. */
import type { CiteBox, CiteTurn } from '@ulaw/shared';
import sharp, { type Sharp } from 'sharp';
import { blobSides, forEachInkBlob } from './ink-blobs';

/** Cỡ chữ chuẩn (px): cạnh dài của vết mực một chữ cái, lấy vết ở giữa. Tesseract đọc tốt nhất quanh cỡ này. */
const LETTER_SIZE = 32;

/** Cỡ chữ đo được lệch cỡ chuẩn không quá chừng này (tỉ lệ) thì giữ nguyên cỡ ảnh. */
const RESIZE_TOLERANCE = 0.15;

/** Cạnh dài tối đa của ảnh sau khi đổi cỡ (px): chữ li ti cũng không phóng quá, khỏi tốn RAM và thời gian. */
const MAX_SIDE = 4000;

/** Cạnh dài tối đa của ảnh lúc đo cỡ chữ (px), để ảnh lớn vẫn nhanh. */
const MEASURE_MAX_SIDE = 2000;

/** Ít nhất chừng này vết cỡ chữ cái mới tin cỡ đo được; ít hơn (ảnh trắng, hình vẽ) thì giữ nguyên cỡ ảnh. */
const MIN_LETTERS = 3;

/** Vết mực cỡ chữ cái: cạnh dài từ chừng này (px, trên ảnh lúc đo); nhỏ hơn là hạt bụi. */
const MIN_LETTER_SIDE = 4;

/** Vết mực cỡ chữ cái: cạnh dài không quá chừng này lần cạnh ngắn; dài hơn là đường kẻ. */
const MAX_LETTER_ASPECT = 10;

/** Độ nhòe (px) để lấy độ sáng nền: đủ lớn để chữ cỡ chuẩn tan hết, chỉ còn chỗ sáng chỗ tối. */
const BACKGROUND_BLUR = 40;

/** Độ sáng của nền sau khi làm phẳng (0–255). */
const BACKGROUND_LEVEL = 235;

/** Điểm tối hơn mức này là mực (sau khi làm phẳng nền). */
const INK_LEVEL = 160;

/** Vết mực phải có điểm tối hơn mức này mới là chữ: vân bàn, vết ố thì nhạt đều. */
const DARKEST_LEVEL = 110;

/** Đường kẻ bảng: vệt mực thẳng dài từ chừng này lần cỡ chữ chuẩn; nét chữ dài nhất (có dấu) chừng 1,5 lần. */
const RULE_MIN_LENGTH = 3 * LETTER_SIZE;

/** Median 3×3: xóa hạt muối tiêu, chấm đen còn sót sau khi xóa đường kẻ. */
const MEDIAN_SIZE = 3;

/** Gaussian nhẹ để bớt nhiễu hạt (px); mạnh hơn thì mất nét chữ nhỏ. */
const NOISE_BLUR = 0.7;

/** Viền trắng thêm quanh vùng cắt (px): Tesseract đọc sót chữ sát mép ảnh. */
const REGION_PADDING = 20;

/** Ảnh xám thô: điểm ảnh, mỗi điểm một byte, kèm cỡ. */
interface GrayPixels {
  pixels: Buffer;
  raw: { width: number; height: number; channels: 1 };
}

/**
 * Đọc điểm ảnh xám của một ảnh.
 * @param image  ảnh (sharp)
 * @returns      điểm ảnh xám
 */
async function grayPixels(image: Sharp): Promise<GrayPixels> {
  const { data, info } = await image.toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  return { pixels: data, raw: { width: info.width, height: info.height, channels: 1 } };
}

/**
 * Bước 6, làm sáng đều nền: chia mỗi điểm cho độ sáng nền quanh nó. Sửa thẳng trên mảng điểm ảnh.
 * @param gray  điểm ảnh xám
 */
async function flattenBackground({ pixels, raw }: GrayPixels): Promise<void> {
  const background = await sharp(pixels, { raw }).blur(BACKGROUND_BLUR).toColourspace('b-w').raw().toBuffer();
  for (let index = 0; index < pixels.length; index++) {
    pixels[index] = Math.min(255, (pixels[index]! / Math.max(1, background[index]!)) * BACKGROUND_LEVEL);
  }
}

/**
 * Bước 3, đo cỡ chữ: làm phẳng nền, tìm các vết mực cỡ chữ cái, lấy cạnh dài của vết ở giữa.
 * Cạnh dài không đổi khi ảnh xoay ngang, nên đo được trước khi xoay đứng.
 * @param image  ảnh xám đã xoay theo hướng chụp
 * @returns      cỡ chữ (px trên ảnh này); ít vết quá: null
 */
async function measureLetterSize(image: Sharp): Promise<number | null> {
  const { width } = await image.metadata();
  const gray = await grayPixels(
    image.clone().resize({ width: MEASURE_MAX_SIDE, height: MEASURE_MAX_SIDE, fit: 'inside', withoutEnlargement: true }),
  );
  await flattenBackground(gray);
  const { width: measureWidth, height: measureHeight } = gray.raw;
  // Khung trích một dòng chữ to: chữ cao gần bằng ảnh; vết to hơn chữ (ảnh chân dung, con dấu) ít hơn chữ nên lấy vết ở giữa là đủ loại
  const maxLetterSide = Math.min(measureWidth, measureHeight);

  // Vết cỡ chữ cái: không quá nhỏ (bụi), không to hơn ảnh, không dài mảnh (đường kẻ), có điểm đậm (không phải vân giấy)
  const letterSides: number[] = [];
  forEachInkBlob(gray.pixels, measureWidth, measureHeight, 1, INK_LEVEL, (blob) => {
    const [shortSide, longSide] = blobSides(blob);
    if (longSide < MIN_LETTER_SIDE || longSide > maxLetterSide || longSide > shortSide * MAX_LETTER_ASPECT) return;
    if (blob.darkest <= DARKEST_LEVEL) letterSides.push(longSide);
  });
  if (letterSides.length < MIN_LETTERS) return null;

  letterSides.sort((a, b) => a - b);
  return letterSides[Math.floor(letterSides.length / 2)]! * (width / measureWidth);
}

/**
 * Bước 1–4 (bước 5 OSD ở ocr.service): xoay theo hướng chụp, nền trong suốt thành trắng, đổi sang xám, đổi cỡ ảnh cho chữ về cỡ chuẩn.
 * Ảnh này chỉ để máy đọc; người dùng vẫn thấy ảnh gốc, khung trích lưu theo % nên không lệch.
 * @param image  ảnh JPG / PNG
 * @returns      ảnh PNG xám; ít chữ quá để đo, hoặc chữ đã gần cỡ chuẩn: giữ cỡ
 * @throws       Error ảnh hỏng, không đọc được
 */
export async function normalizeImage(image: Buffer): Promise<Buffer> {
  const gray = sharp(await sharp(image).rotate().flatten({ background: '#fff' }).toColourspace('b-w').png({ compressionLevel: 1 }).toBuffer());
  const letterSize = await measureLetterSize(gray);
  const { width, height } = await gray.metadata();

  // Hệ số đổi cỡ: chữ về cỡ chuẩn, nhưng cạnh dài không quá MAX_SIDE
  const scale = letterSize ? Math.min(LETTER_SIZE / letterSize, MAX_SIDE / Math.max(width, height)) : 1;
  if (Math.abs(scale - 1) <= RESIZE_TOLERANCE) return gray.png({ compressionLevel: 1 }).toBuffer();
  return gray
    .resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), fit: 'fill' })
    .png({ compressionLevel: 1 })
    .toBuffer();
}

/**
 * Bước 7, xóa đường kẻ ngang, dọc (bảng điểm kẻ ô làm Tesseract bỏ sót chữ trong ô). Sửa thẳng trên mảng điểm ảnh.
 * @param gray  điểm ảnh xám, chữ đã về cỡ chuẩn
 */
function eraseRules({ pixels, raw: { width, height } }: GrayPixels): void {
  // Đi dọc một hàng / cột: vệt mực đủ dài thì tẩy, kèm một điểm hai bên cho hết viền mờ
  const eraseAlong = (start: number, step: number, count: number, side: number) => {
    let runStart = 0;
    for (let position = 0; position <= count; position++) {
      if (position < count && pixels[start + position * step]! < INK_LEVEL) continue;
      if (position - runStart >= RULE_MIN_LENGTH) {
        for (let at = runStart; at < position; at++) {
          const index = start + at * step;
          for (const target of [index - side, index, index + side]) {
            if (target >= 0 && target < pixels.length) pixels[target] = BACKGROUND_LEVEL;
          }
        }
      }
      runStart = position + 1;
    }
  };
  for (let y = 0; y < height; y++) eraseAlong(y * width, 1, width, width);
  for (let x = 0; x < width; x++) eraseAlong(x, width, height, 1);
}

/**
 * Bước 6–8: làm sáng đều nền, xóa đường kẻ bảng, khử nhiễu (median rồi Gaussian nhẹ).
 * @param normalized  ảnh đã qua normalizeImage (và đã xoay đứng)
 * @returns           ảnh PNG xám, cùng cỡ
 * @throws            Error ảnh hỏng
 */
export async function prepareImage(normalized: Buffer): Promise<Buffer> {
  const gray = await grayPixels(sharp(normalized));
  await flattenBackground(gray);
  eraseRules(gray);
  return sharp(gray.pixels, { raw: gray.raw }).median(MEDIAN_SIZE).blur(NOISE_BLUR).png({ compressionLevel: 1 }).toBuffer();
}

/**
 * Xoay hẳn ảnh chụp ngang, ngược cho đứng.
 * @param image    ảnh PNG (đã xoay theo hướng chụp)
 * @param degrees  xoay thêm theo chiều kim đồng hồ: 90, 180, 270
 * @returns        ảnh PNG đã đứng
 */
export function turnImage(image: Buffer, degrees: number): Promise<Buffer> {
  return sharp(image).autoOrient().rotate(degrees).png({ compressionLevel: 1 }).toBuffer();
}

/** Vùng cắt tính bằng px. */
export interface PixelArea {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Đổi khung theo % thành vùng px, nới ra cho trọn điểm ảnh, không ra ngoài ảnh, ít nhất 1 px.
 * @param box     [x, y, rộng, cao] theo % của ảnh
 * @param width   bề ngang ảnh (px)
 * @param height  bề cao ảnh (px)
 * @returns       vùng cắt
 */
export function boxToPixels([x, y, boxWidth, boxHeight]: CiteBox, width: number, height: number): PixelArea {
  const left = Math.min(width - 1, Math.max(0, Math.floor((x / 100) * width)));
  const top = Math.min(height - 1, Math.max(0, Math.floor((y / 100) * height)));
  const right = Math.min(width, Math.max(left + 1, Math.ceil(((x + boxWidth) / 100) * width)));
  const bottom = Math.min(height, Math.max(top + 1, Math.ceil(((y + boxHeight) / 100) * height)));
  return { left, top, width: right - left, height: bottom - top };
}

/**
 * Cắt vùng khung của đoạn trích rồi xoay cho chữ đứng như người nộp đã thấy.
 * @param image  ảnh JPG / PNG (ảnh tải lên, hoặc trang PDF đã đổi thành ảnh); xoay theo hướng chụp trước, như trình duyệt hiện
 * @param box    khung theo % của ảnh đã xoay theo hướng chụp
 * @param turn   góc người nộp đã xoay ảnh lúc kéo khung
 * @returns      ảnh PNG của vùng khung
 * @throws       Error ảnh hỏng
 */
export async function cropRegion(image: Buffer, box: CiteBox, turn: CiteTurn): Promise<Buffer> {
  const upright = await sharp(image).rotate().png({ compressionLevel: 1 }).toBuffer();
  const { width, height } = await sharp(upright).metadata();
  const cropped = await sharp(upright).extract(boxToPixels(box, width, height)).png({ compressionLevel: 1 }).toBuffer();
  return sharp(cropped).rotate(turn).flatten({ background: '#fff' }).png({ compressionLevel: 1 }).toBuffer();
}

/**
 * Thêm viền trắng quanh vùng khung đã xử lí: Tesseract đọc sót chữ sát mép ảnh.
 * Thêm sau khi xử lí, không thêm trước: viền trắng sát vùng tối làm sai độ sáng nền.
 * @param image  ảnh vùng khung đã xử lí
 * @returns      ảnh PNG có viền
 */
export function padRegion(image: Buffer): Promise<Buffer> {
  const padding = { top: REGION_PADDING, bottom: REGION_PADDING, left: REGION_PADDING, right: REGION_PADDING, background: '#fff' };
  return sharp(image).extend(padding).png({ compressionLevel: 1 }).toBuffer();
}
