/* Trang chụp ngược đầu: đọc thử vài ô theo cả hai chiều, chiều ngược tự tin hơn hẳn thì cả trang đang ngược.
   Xoay cả trang chứ không lật riêng từng ô: lật từng ô thì cứu được chữ nhưng chỗ của ô vẫn ngược, header nằm dưới đáy. Số đo: experiments/photo-quality/README.md, mục 8. */
import type { CellBox, CellText } from './cells-in-frame';

/** Số ô đọc thử. */
const PROBE_CELLS = 8;
/** Ô dài là chữ; ô ngắn là số (8, 0, 69), xuôi ngược đều đọc được. Tỉ lệ ngang trên cao nằm trong khoảng này. */
const MIN_ASPECT = 3;
const MAX_ASPECT = 12;
/** Chiều ngược tự tin hơn từ chừng này (trung bình) thì trang ngược đầu. */
const MIN_GAIN = 0.15;

/**
 * Chọn các ô để đọc thử: ô dài, rải đều cả trang.
 * @param boxes  các ô của trang, trên xuống dưới
 * @returns      tối đa PROBE_CELLS ô; trang không có ô dài: lấy trong mọi ô
 */
export function probeBoxes(boxes: readonly CellBox[]): CellBox[] {
  const long = boxes.filter(([x0, y0, x1, y1]) => x1 - x0 >= MIN_ASPECT * (y1 - y0) && x1 - x0 <= MAX_ASPECT * (y1 - y0));
  const pool = long.length ? long : boxes;
  const count = Math.min(PROBE_CELLS, pool.length);
  return Array.from({ length: count }, (_, index) => pool[Math.floor(((index + 0.5) * pool.length) / count)]!);
}

/**
 * Chỗ của các ô sau khi xoay cả trang 180°.
 * @param boxes  các ô
 * @param size   [rộng, cao] của trang
 * @returns      các ô trên trang đã xoay, cùng thứ tự
 */
export function turnedOver(boxes: readonly CellBox[], [width, height]: readonly [number, number]): CellBox[] {
  return boxes.map(([x0, y0, x1, y1]) => [width - x1, height - y1, width - x0, height - y0]);
}

/**
 * Trang có ngược đầu không.
 * @param upright  các ô đọc thử theo chiều đang có
 * @param flipped  cùng các ô đó, đọc ngược lại
 * @returns        true: ngược đầu
 */
export function isUpsideDown(upright: readonly CellText[], flipped: readonly CellText[]): boolean {
  const average = (texts: readonly CellText[]) => texts.reduce((sum, { prob }) => sum + prob, 0) / Math.max(1, texts.length);
  return average(flipped) - average(upright) >= MIN_GAIN;
}
