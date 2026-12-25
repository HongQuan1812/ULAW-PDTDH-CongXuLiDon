/* Đọc kết quả dạng TSV của Tesseract: mỗi dòng một từ, kèm khung và độ tự tin. */

/** Dòng TSV cấp "từ" (các cấp khác là trang, khối, đoạn, dòng). */
const WORD_LEVEL = '5';

/** Một từ đọc được; khung tính bằng px trên ảnh đưa vào Tesseract. */
export interface OcrWord {
  text: string;
  /** 0–100 */
  confidence: number;
  left: number;
  top: number;
  width: number;
  height: number;
  /** Dòng Tesseract xếp từ này vào, vd '1.2.1.3' (trang, khối, đoạn, dòng) */
  line: string;
}

/**
 * Cỡ chữ của trang: cạnh ngắn của khung từ (ảnh xoay ngang thì khung đứng), lấy từ ở giữa.
 * @param words  các từ, ít nhất một từ
 * @returns      cỡ chữ (px trên ảnh đưa vào Tesseract)
 */
export function textSize(words: readonly OcrWord[]): number {
  const sizes = words.map((word) => Math.min(word.width, word.height)).sort((a, b) => a - b);
  return sizes[Math.floor(sizes.length / 2)]!;
}

/**
 * Đọc các từ.
 * @param tsv  đầu ra của `tesseract … tsv`: level page block par line word left top width height conf text
 * @returns    các từ, theo thứ tự Tesseract đọc
 */
export function parseTesseractTsv(tsv: string): OcrWord[] {
  const words: OcrWord[] = [];
  for (const row of tsv.split(/\r?\n/)) {
    const cells = row.split('\t');
    const word = cells.slice(11).join('\t').trim();
    if (cells[0] !== WORD_LEVEL || !word) continue;
    const [left, top, width, height, confidence] = cells.slice(6, 11).map(Number) as [number, number, number, number, number];
    words.push({ text: word, confidence: Math.min(100, Math.max(0, confidence)), left, top, width, height, line: cells.slice(1, 5).join('.') });
  }
  return words;
}
