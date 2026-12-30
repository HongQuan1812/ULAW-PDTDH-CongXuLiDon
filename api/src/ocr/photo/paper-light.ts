/* Độ sáng của nền giấy trên ảnh gốc. */
import { median, percentileOfCounts } from '../clean/erase-table-lines/number-stats';
import type { Plane } from '../clean/erase-table-lines/pixel-ops';

/** Chia ảnh thành lưới chừng này hàng, chừng này cột. */
const GRID = 16;

/** Ô lưới có chữ: chỗ sáng hơn chỗ tối ít nhất chừng này, và chỗ sáng không tối hơn mức này (mặt bàn). */
const MIN_CONTRAST = 40;
const MIN_PAPER = 90;

/** Ít ô có chữ hơn chừng này thì không đủ tin. */
const MIN_TILES = 10;

/**
 * Độ sáng nền giấy: chỗ sáng của từng ô lưới có chữ, lấy ô ở giữa.
 * @param page  ảnh gốc xám đã thu nhỏ
 * @returns     0–255; ít ô có chữ quá: null
 */
export function paperLight({ pixels, width, height }: Plane): number | null {
  const papers: number[] = [];
  for (let row = 0; row < GRID; row++) {
    for (let column = 0; column < GRID; column++) {
      const counts = new Uint32Array(256);
      for (let y = Math.floor((row * height) / GRID); y < Math.floor(((row + 1) * height) / GRID); y++) {
        for (let x = Math.floor((column * width) / GRID); x < Math.floor(((column + 1) * width) / GRID); x++) counts[pixels[y * width + x]!]!++;
      }
      const paper = percentileOfCounts(counts, 0.9);
      if (paper > MIN_PAPER && paper - percentileOfCounts(counts, 0.02) > MIN_CONTRAST) papers.push(paper);
    }
  }
  return papers.length < MIN_TILES ? null : median(papers);
}
