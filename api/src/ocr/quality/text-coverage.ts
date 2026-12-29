/* Độ phủ chữ: bao nhiêu phần nét chữ trên ảnh đã được đọc ra. Bắt lỗi bỏ sót chữ, là lỗi mà độ tự tin không thấy
   (chữ nào không đọc thì không có điểm nào để tính). Đếm theo vết mực có cỡ như một chữ cái, nên kẻ bảng, con dấu, hình không tính. */
import sharp from 'sharp';
import { blobSides, forEachInkBlob } from '../clean/ink-blobs';
import type { OcrWord } from './words-in-cells';

/** Cạnh dài nhất của ảnh khi đếm (px), để ảnh lớn vẫn nhanh. */
const MAX_SIDE = 2000;
/** Điểm ảnh tối hơn mức này là mực (nền đã làm phẳng ở mức 235). */
const INK_LEVEL = 160;
/** Vết mực phải có điểm tối hơn mức này: chữ thì đậm, vân bàn, vết ố thì nhạt đều. */
const DARKEST_LEVEL = 110;
/** Từ độ tự tin thấp hơn mức này coi như chưa đọc được. */
const MIN_WORD_CONFIDENCE = 30;

/**
 * Cỡ chữ của trang: cạnh ngắn của khung từ, lấy từ ở giữa.
 * @param words  các từ, ít nhất một từ
 * @returns      cỡ chữ (px)
 */
function textSize(words: readonly OcrWord[]): number {
  const sizes = words.map((word) => Math.min(word.width, word.height)).sort((a, b) => a - b);
  return sizes[Math.floor(sizes.length / 2)]!;
}

/**
 * Tính độ phủ chữ.
 * @param preparedImage  ảnh đã tiền xử lí (prepareImage), cùng cỡ, cùng hướng với khung các từ
 * @param words          các từ đọc được, kèm khung
 * @returns              0–100, làm tròn xuống; không đọc được từ nào: 0
 */
export async function textCoverage(preparedImage: Buffer, words: readonly OcrWord[]): Promise<number> {
  const readWords = words.filter((word) => word.confidence >= MIN_WORD_CONFIDENCE);
  if (!readWords.length) return 0;

  const original = await sharp(preparedImage).metadata();
  const { data, info } = await sharp(preparedImage)
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const scale = width / original.width;

  // Vùng đã đọc: khung các từ, nới thêm một chút cho dấu thanh
  const letterSize = textSize(readWords) * scale;
  const margin = letterSize * 0.25;
  const isRead = new Uint8Array(width * height);
  for (const word of readWords) {
    const left = Math.max(0, Math.floor(word.left * scale - margin));
    const right = Math.min(width, Math.ceil((word.left + word.width) * scale + margin));
    const bottom = Math.min(height, Math.ceil((word.top + word.height) * scale + margin));
    for (let y = Math.max(0, Math.floor(word.top * scale - margin)); y < bottom; y++) isRead.fill(1, y * width + left, y * width + right);
  }

  // Vết cỡ một chữ cái thì đếm, tâm nằm trong vùng đã đọc là đã đọc
  let letterCount = 0;
  let readCount = 0;
  forEachInkBlob(data, width, height, channels, INK_LEVEL, (blob) => {
    const [shortSide, longSide] = blobSides(blob);
    if (longSide < letterSize * 0.35 || longSide > letterSize * 2 || shortSide < letterSize * 0.08) return;
    if (blob.darkest > DARKEST_LEVEL) return;
    letterCount++;
    if (isRead[Math.round((blob.minY + blob.maxY) / 2) * width + Math.round((blob.minX + blob.maxX) / 2)]) readCount++;
  });
  return letterCount ? Math.floor((readCount / letterCount) * 100) : 0;
}
