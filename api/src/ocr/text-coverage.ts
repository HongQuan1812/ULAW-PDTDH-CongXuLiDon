/* Độ phủ chữ: bao nhiêu phần nét chữ trên ảnh đã được Tesseract đọc ra. Bắt lỗi bỏ sót chữ, là lỗi mà độ tự tin không thấy
   (chữ nào không đọc thì không có điểm nào để tính). Đếm theo vết mực có cỡ như một chữ cái, nên kẻ bảng, con dấu, hình không tính. */
import sharp from 'sharp';
import { textSize, type OcrWord } from './tesseract-tsv';

/** Cạnh dài nhất của ảnh khi đếm (px), để ảnh lớn vẫn nhanh. */
const MAX_SIDE = 2000;
/** Điểm ảnh tối hơn mức này là mực (nền đã làm phẳng ở mức 235). */
const INK_LEVEL = 160;
/** Vết mực phải có điểm tối hơn mức này: chữ thì đậm, vân bàn, vết ố thì nhạt đều. */
const DARKEST_LEVEL = 110;
/** Từ độ tự tin thấp hơn mức này coi như chưa đọc được. */
const MIN_WORD_CONFIDENCE = 30;

/**
 * Tính độ phủ chữ.
 * @param preparedImage  ảnh đã tiền xử lí (prepareImage), cùng cỡ với ảnh Tesseract đọc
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

  // Đi hết từng vết mực liền nhau; vết cỡ một chữ cái thì đếm, tâm nằm trong vùng đã đọc là đã đọc
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const isInk = (index: number) => data[index * channels]! < INK_LEVEL;
  let letterCount = 0;
  let readCount = 0;
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || !isInk(start)) continue;
    let [minX, maxX, minY, maxY] = [width, 0, height, 0];
    let darkest = 255;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const index = stack.pop()!;
      const x = index % width;
      const y = (index - x) / width;
      darkest = Math.min(darkest, data[index * channels]!);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      for (const next of [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, y > 0 ? index - width : -1, y < height - 1 ? index + width : -1]) {
        if (next < 0 || seen[next] || !isInk(next)) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }

    const [shortSide, longSide] = [maxX - minX + 1, maxY - minY + 1].sort((a, b) => a - b) as [number, number];
    if (longSide < letterSize * 0.35 || longSide > letterSize * 2 || shortSide < letterSize * 0.08) continue;
    if (darkest > DARKEST_LEVEL) continue;
    letterCount++;
    if (isRead[Math.round((minY + maxY) / 2) * width + Math.round((minX + maxX) / 2)]) readCount++;
  }
  return letterCount ? Math.floor((readCount / letterCount) * 100) : 0;
}
