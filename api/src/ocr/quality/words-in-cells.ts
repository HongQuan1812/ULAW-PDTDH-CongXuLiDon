/* Chia chữ của từng ô VietOCR đọc thành các từ kèm khung, để đo chất lượng theo từ (page-quality.ts). */
import type { ReadCell } from '../frame/cells-in-frame';

/** Một từ đọc được; khung tính bằng px theo hướng đọc của trang. */
export interface OcrWord {
  text: string;
  /** 0–100 */
  confidence: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Chia các ô thành từ. VietOCR chỉ cho khung và độ tự tin của cả ô, nên bề ngang ô chia cho các từ theo số kí tự (kèm một khoảng trắng), từ nào cũng mang độ tự tin của ô.
 * @param cells  các ô đã đọc
 * @returns      các từ, theo thứ tự ô; ô không có chữ thì bỏ
 */
export function wordsInCells(cells: readonly ReadCell[]): OcrWord[] {
  return cells.flatMap(({ box: [x0, y0, x1, y1], text, prob }) => {
    const words = text.split(/\s+/).filter(Boolean);
    const lengths = words.map((word) => [...word].length + 1);
    const total = lengths.reduce((sum, length) => sum + length, 0);
    let left = x0;
    return words.map((word, index) => {
      const width = ((x1 - x0) * lengths[index]!) / total;
      const placed = { text: word, confidence: prob * 100, left: Math.round(left), top: y0, width: Math.max(1, Math.round(width)), height: y1 - y0 };
      left += width;
      return placed;
    });
  });
}
