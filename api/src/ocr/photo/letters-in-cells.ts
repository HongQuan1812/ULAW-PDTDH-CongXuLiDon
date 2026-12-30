/* Chiều cao chữ và độ mờ của chữ, đo trên ảnh gốc ở chỗ các ô chữ. */
import { median, percentileOfCounts } from '../clean/erase-table-lines/number-stats';
import { closeSquare, mirrorIndex, type Plane } from '../clean/erase-table-lines/pixel-ops';
import type { CellBox } from '../frame/cells-in-frame';
import { percentile } from './percentile';

/** Một chữ là mờ khi mép nhòe rộng hơn chừng này phần chiều cao chữ, và rộng hơn chừng này px (ảnh nét thì mép vẫn rộng khoảng 2,5 px). */
const BLUR_RATIO = 0.25;
const BLUR_PX = 3.5;

/** Hàng điểm ảnh có hơn chừng này phần là mực thì tính vào chiều cao chữ. */
const MIN_ROW_INK = 0.02;

/** Ô có mực nhạt hơn mức này thì không đo độ mờ; từng chữ thì nhạt hơn mức sau. */
const MIN_CELL_INK = 15;
const MIN_LETTER_INK = 12;

/** Số chữ đo được độ mờ trong một ô, và số chữ mờ trong đó. */
export interface CellSharpness {
  letters: number;
  blurred: number;
}

/** Khung chữ nhật của một vết mực trong ô, kèm các điểm của nó. */
interface InkMark {
  left: number;
  top: number;
  width: number;
  height: number;
  points: number[];
}

/**
 * Cắt một vùng ảnh, phần ra ngoài ảnh thì bỏ.
 * @param photo  ảnh xám
 * @param box    [x0, y0, x1, y1], x1, y1 không tính
 * @returns      ảnh mới; vùng nằm ngoài ảnh: ảnh rỗng
 */
function cropPlane({ pixels, width, height }: Plane, [x0, y0, x1, y1]: CellBox): Plane {
  const [left, top] = [Math.max(0, x0), Math.max(0, y0)];
  const cropWidth = Math.max(0, Math.min(width, x1) - left);
  const cropHeight = Math.max(0, Math.min(height, y1) - top);
  const cropped = new Uint8Array(cropWidth * cropHeight);
  for (let y = 0; y < cropHeight; y++) cropped.set(pixels.subarray((top + y) * width + left, (top + y) * width + left + cropWidth), y * cropWidth);
  return { pixels: cropped, width: cropWidth, height: cropHeight };
}

/**
 * Bảng đếm độ sáng của các điểm ảnh.
 * @param pixels  điểm ảnh
 * @returns       counts[n] = số điểm có độ sáng n
 */
function countLevels(pixels: Uint8Array): Uint32Array {
  const counts = new Uint32Array(256);
  for (const level of pixels) counts[level]!++;
  return counts;
}

/**
 * Chiều cao chữ của trang: phần có mực trong từng ô, lấy ô ở giữa.
 * @param photo  ảnh gốc xám theo hướng đọc
 * @param boxes  khung các ô trên ảnh gốc
 * @returns      px; có ô mà ô nào cũng bé quá: 0; không có ô nào: null
 */
export function letterHeight(photo: Plane, boxes: CellBox[]): number | null {
  if (!boxes.length) return null;
  const heights: number[] = [];
  for (const [x0, y0, x1, y1] of boxes) {
    const patch = cropPlane(photo, [Math.floor(x0), Math.floor(y0), Math.floor(x1) + 1, Math.floor(y1) + 1]);
    if (Math.min(patch.width, patch.height) < 4) continue;
    const counts = countLevels(patch.pixels);
    const inkLevel = (percentileOfCounts(counts, 0.85) + percentileOfCounts(counts, 0.03)) / 2;
    let [first, last] = [-1, -1];
    for (let y = 0; y < patch.height; y++) {
      let ink = 0;
      for (let x = 0; x < patch.width; x++) if (patch.pixels[y * patch.width + x]! < inkLevel) ink++;
      if (ink <= MIN_ROW_INK * patch.width) continue;
      if (first < 0) first = y;
      last = y;
    }
    if (first >= 0) heights.push(last - first + 1);
  }
  return heights.length ? median(heights) : 0;
}

/**
 * Độ dốc sáng tối tại mỗi điểm (Sobel 3×3): mỗi px đổi bao nhiêu mức.
 * @param plane  ảnh xám
 * @returns      độ dốc
 */
function slopes({ pixels, width, height }: Plane): Float32Array {
  const slope = new Float32Array(pixels.length);
  for (let y = 0; y < height; y++) {
    const [above, here, below] = [mirrorIndex(y - 1, height) * width, y * width, mirrorIndex(y + 1, height) * width];
    for (let x = 0; x < width; x++) {
      const [left, right] = [mirrorIndex(x - 1, width), mirrorIndex(x + 1, width)];
      const [topLeft, topRight, bottomLeft, bottomRight] = [pixels[above + left]!, pixels[above + right]!, pixels[below + left]!, pixels[below + right]!];
      const across = topRight + 2 * pixels[here + right]! + bottomRight - topLeft - 2 * pixels[here + left]! - bottomLeft;
      const down = bottomLeft + 2 * pixels[below + x]! + bottomRight - topLeft - 2 * pixels[above + x]! - topRight;
      slope[here + x] = Math.hypot(across, down) / 8;
    }
  }
  return slope;
}

/**
 * Các vết mực liền nhau (nối cả theo đường chéo).
 * @param ink       độ đậm của mực tại mỗi điểm
 * @param width     bề ngang (px)
 * @param minLevel  đậm hơn mức này mới là mực
 * @returns         các vết
 */
function findInkMarks(ink: Uint8Array, width: number, minLevel: number): InkMark[] {
  const height = ink.length / width;
  const seen = new Uint8Array(ink.length);
  const marks: InkMark[] = [];
  for (let start = 0; start < ink.length; start++) {
    if (seen[start] || ink[start]! <= minLevel) continue;
    const points = [start];
    seen[start] = 1;
    let [minX, maxX, minY, maxY] = [width, 0, height, 0];
    for (let index = 0; index < points.length; index++) {
      const x = points[index]! % width;
      const y = (points[index]! - x) / width;
      [minX, maxX, minY, maxY] = [Math.min(minX, x), Math.max(maxX, x), Math.min(minY, y), Math.max(maxY, y)];
      for (let nearY = Math.max(0, y - 1); nearY <= Math.min(height - 1, y + 1); nearY++) {
        for (let nearX = Math.max(0, x - 1); nearX <= Math.min(width - 1, x + 1); nearX++) {
          const near = nearY * width + nearX;
          if (seen[near] || ink[near]! <= minLevel) continue;
          seen[near] = 1;
          points.push(near);
        }
      }
    }
    marks.push({ left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1, points });
  }
  return marks;
}

/**
 * Các điểm ở mép một chữ: điểm có cả mực của chữ đó lẫn chỗ không phải mực trong ô 3×3 quanh nó.
 * @param mark         vết mực
 * @param patchWidth   bề ngang ảnh chứa vết
 * @param patchHeight  bề cao ảnh chứa vết
 * @returns            vị trí các điểm
 */
function edgePoints({ left, top, width, height, points }: InkMark, patchWidth: number, patchHeight: number): number[] {
  const isLetter = new Set(points);
  const [fromX, toX] = [Math.max(0, left - 2), Math.min(patchWidth, left + width + 2)];
  const [fromY, toY] = [Math.max(0, top - 2), Math.min(patchHeight, top + height + 2)];
  const edge: number[] = [];
  for (let y = fromY; y < toY; y++) {
    for (let x = fromX; x < toX; x++) {
      let [inside, outside] = [false, false];
      for (let nearY = Math.max(fromY, y - 1); nearY <= Math.min(toY - 1, y + 1); nearY++) {
        for (let nearX = Math.max(fromX, x - 1); nearX <= Math.min(toX - 1, x + 1); nearX++) {
          if (isLetter.has(nearY * patchWidth + nearX)) inside = true;
          else outside = true;
        }
      }
      if (inside && outside) edge.push(y * patchWidth + x);
    }
  }
  return edge;
}

/**
 * Đếm chữ mờ trong một ô. Bề rộng mép của một chữ = độ đậm của chữ chia độ dốc sáng tối ở mép.
 * @param photo  ảnh gốc xám theo hướng đọc
 * @param box    khung ô trên ảnh gốc
 * @returns      số chữ đo được, số chữ mờ
 */
export function cellSharpness(photo: Plane, [x0, y0, x1, y1]: CellBox): CellSharpness {
  const [left, top, right, bottom] = [Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)];
  const cellHeight = bottom - top;
  const margin = Math.max(2, Math.floor(cellHeight / 8));
  const patch = cropPlane(photo, [left - margin, top - margin, right + margin, bottom + margin]);
  const sharpness: CellSharpness = { letters: 0, blurred: 0 };
  if (Math.min(patch.width, patch.height) < 6) return sharpness;

  // Chữ sáng trên nền tối thì đảo; mực = nền quanh chữ trừ điểm ảnh
  const counts = countLevels(patch.pixels);
  const middle = percentileOfCounts(counts, 0.5);
  if (percentileOfCounts(counts, 0.97) - middle > middle - percentileOfCounts(counts, 0.03)) patch.pixels.forEach((level, at) => (patch.pixels[at] = 255 - level));
  const paper = closeSquare(patch, 2 * Math.floor(cellHeight / 2) + 3).pixels;
  const ink = paper.map((level, at) => level - patch.pixels[at]!);
  const darkest = percentileOfCounts(countLevels(ink), 0.97);
  if (darkest < MIN_CELL_INK) return sharpness;

  const slope = slopes(patch);
  for (const mark of findInkMarks(ink, patch.width, darkest / 2)) {
    // Chỉ lấy vết cỡ một chữ: bỏ dấu, đường kẻ, chữ dính liền, vết chạm mép ô
    if (mark.height < Math.max(5, 0.3 * cellHeight) || mark.height > 1.05 * cellHeight || mark.width > 2.2 * mark.height) continue;
    if (mark.points.length < 8 || mark.left === 0 || mark.left + mark.width === patch.width) continue;
    const contrast = percentile(mark.points.map((at) => ink[at]!), 0.9);
    const steepest = percentile(edgePoints(mark, patch.width, patch.height).map((at) => slope[at]!), 0.75);
    if (contrast < MIN_LETTER_INK || !(steepest > 0)) continue;
    const edgeWidth = contrast / steepest;
    sharpness.letters++;
    if (edgeWidth > BLUR_RATIO * mark.height && edgeWidth > BLUR_PX) sharpness.blurred++;
  }
  return sharpness;
}
