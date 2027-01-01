/* Cắt các vết chữ của trang thành ô, mỗi ô một dòng chữ. Đường kẻ chia trang thành vùng; trong mỗi vùng cắt lặp từng mảnh:
   cắt ngang theo khe trống → cắt dọc theo khe rộng → cắt ngang ở chỗ mực thưa → không cắt được nữa thì mảnh là một ô.
   Mọi ngưỡng nhân với cỡ chữ. Thuật toán: bản 9 của thực nghiệm tách ô (experiments/vietocr/README.md). */
import { median } from '../clean/erase-table-lines/number-stats';
import { findInkComponents, type InkComponents } from '../clean/erase-table-lines/ink-components';
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import type { CellBox } from '../frame/cells-in-frame';
import { markHeight, type LetterMarks } from './letter-marks';

/** Khe dọc từ chừng này lần cỡ chữ của mảnh thì cắt. */
const COLUMN_GAP = 1.8;
/** Mảnh ít vết hơn chừng này thì dùng cỡ chữ của lượt, không đo trong mảnh. */
const MIN_PIECE_MARKS = 5;
/** Dải ngang mỏng hơn chừng này lần cỡ chữ (dấu thanh) thì nhập vào hàng bên cạnh. */
const THIN_BAND = 0.5;
/** Dòng có mực không quá một phần chừng này của đỉnh thấp hơn hai bên là chỗ thưa. */
const SPARSE_PART = 4;
/** Cắt ở chỗ thưa thì hai phần đều phải cao từ chừng này lần cỡ chữ. */
const MIN_SPARSE_HEIGHT = 0.55;
/** Viền chừa quanh ô cho dấu, lần cỡ chữ. */
const PAD_X = 0.5;
const PAD_Y = 0.45;
/** Ô cao hơn chừng này lần cỡ chữ là dính nhiều dòng (ô một dòng kèm viền cao khoảng 2 lần, hai dòng khoảng 3,5 lần). */
const MERGED_HEIGHT = 4;

/** Một ô vừa cắt. */
export interface CutCell {
  box: CellBox;
  /** Số vết chữ trong ô */
  letters: number;
  /** Ô dính nhiều dòng, không cắt ra được */
  isMerged: boolean;
}

/** Một đoạn [đầu, cuối), cuối không tính. */
type Span = [number, number];

/**
 * Các đoạn liền có mực.
 * @param counts  số mực từng hàng / từng cột
 * @returns       các đoạn
 */
function inkSpans(counts: Int32Array): Span[] {
  const spans: Span[] = [];
  for (let at = 0; at < counts.length; at++) {
    if (!counts[at]) continue;
    const start = at;
    while (at < counts.length && counts[at]) at++;
    spans.push([start, at]);
  }
  return spans;
}

/**
 * Dải mỏng (dấu thanh) nhập vào dải có khe nhỏ hơn; hai khe bằng nhau thì dải dưới.
 * @param bands   các dải từ trên xuống
 * @param letter  cỡ chữ của lượt
 * @returns       các dải sau khi nhập
 */
function mergeThinBands(bands: Span[], letter: number): Span[] {
  const merged = [...bands];
  const thinHeight = Math.trunc(THIN_BAND * letter);
  while (merged.length > 1) {
    const thin = merged.findIndex(([top, bottom]) => bottom - top < thinHeight);
    if (thin < 0) break;
    const above = thin > 0 ? merged[thin]![0] - merged[thin - 1]![1] : Infinity;
    const below = thin + 1 < merged.length ? merged[thin + 1]![0] - merged[thin]![1] : Infinity;
    const first = below <= above ? thin : thin - 1;
    merged.splice(first, 2, [merged[first]![0], merged[first + 1]![1]]);
  }
  return merged;
}

/**
 * Chia theo khe dọc đủ rộng; khe hẹp hơn thì nối hai đoạn.
 * @param columns  các đoạn cột có mực
 * @param minGap   khe nhỏ nhất để cắt (px)
 * @returns        các nhóm cột
 */
function columnGroups(columns: Span[], minGap: number): Span[] {
  const groups: Span[] = [];
  for (const [left, right] of columns) {
    const last = groups.at(-1);
    if (last && left - last[1] < minGap) last[1] = right;
    else groups.push([left, right]);
  }
  return groups;
}

/**
 * Chỗ mực thưa để cắt ngang khi không còn khe trống (hai dòng chạm nhau ở vài nét).
 * @param rowInk  số mực từng hàng của mảnh
 * @param letter  cỡ chữ của lượt
 * @returns       các hàng cắt, từ trên xuống
 */
function sparseCuts(rowInk: Int32Array, letter: number): number[] {
  const height = rowInk.length;
  // Làm mượt 3 hàng. Nhân 1/3 từng số rồi mới cộng, đúng thứ tự này: hai hàng mực ngang nhau thì phần lẻ quyết định cắt ở đâu, tính kiểu khác là lệch với bản đã đo trên 546 ảnh
  const third = 1 / 3;
  const smooth = Float64Array.from(rowInk, (ink, y) => (rowInk[y - 1] ?? 0) * third + ink * third + (rowInk[y + 1] ?? 0) * third);
  const most = (from: number, to: number) => {
    let peak = 0;
    for (let y = Math.max(0, from); y < Math.min(height, to); y++) peak = Math.max(peak, smooth[y]!);
    return peak;
  };
  const isLowest = (at: number, reach: number) => {
    for (let y = Math.max(0, at - reach); y <= Math.min(height - 1, at + reach); y++) if (smooth[y]! < smooth[at]!) return false;
    return true;
  };
  const [reach, span, least] = [Math.trunc(0.5 * letter), Math.max(1, Math.trunc(letter)), MIN_SPARSE_HEIGHT * letter];
  const cuts: number[] = [];
  let last = 0;
  for (let y = 0; y < height; y++) {
    if (y - last < least || height - y < least || !isLowest(y, reach)) continue;
    if (SPARSE_PART * smooth[y]! > Math.min(most(y - span, y), most(y + 1, y + 1 + span))) continue;
    cuts.push(y);
    last = y;
  }
  return cuts;
}

/**
 * Cắt các vết chữ của một lượt thành ô.
 * @param marks      mọi vết mực của trang
 * @param pass       cỡ chữ, các vết chữ của lượt
 * @param nearRules  chỗ gần đường kẻ, mặt nạ 0 / 1: ranh giới các vùng
 * @returns          các ô đã chừa viền
 */
export function cutCells(marks: InkComponents, { letter, kept }: LetterMarks, nearRules: Plane): CutCell[] {
  const { width, height } = nearRules;

  // Mỗi điểm mực của vết chữ thuộc vết nào (số thứ tự + 1), vùng nào
  const markAt = new Int32Array(width * height);
  for (const id of kept) {
    for (let run = marks.firstRun[id]!; run < marks.firstRun[id + 1]!; run++) {
      const row = marks.runY[run]! * width;
      markAt.fill(id + 1, row + marks.runFrom[run]!, row + marks.runTo[run]! + 1);
    }
  }
  const regions = findInkComponents({ pixels: nearRules.pixels.map((isNear) => 1 - isNear), width, height }, 0);
  const regionAt = new Int32Array(width * height);

  const cells: CutCell[] = [];
  const seenIn = new Int32Array(marks.count + 1);
  let serial = 0;
  for (let region = 0; region < regions.count; region++) {
    let hasLetters = false;
    for (let run = regions.firstRun[region]!; run < regions.firstRun[region + 1]!; run++) {
      const row = regions.runY[run]! * width;
      for (let at = row + regions.runFrom[run]!; at <= row + regions.runTo[run]!; at++) {
        if (!markAt[at]) continue;
        regionAt[at] = region + 1;
        hasLetters = true;
      }
    }
    if (!hasLetters) continue;

    const pieces: CellBox[] = [[regions.minX[region]!, regions.minY[region]!, regions.maxX[region]! + 1, regions.maxY[region]! + 1]];
    while (pieces.length) {
      const [left, top, right, bottom] = pieces.pop()!;

      // Một lượt quét: mực từng hàng, từng cột, các vết có trong mảnh
      serial++;
      const rowInk = new Int32Array(bottom - top);
      const columnInk = new Int32Array(right - left);
      const heights: number[] = [];
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const at = y * width + x;
          if (regionAt[at] !== region + 1) continue;
          rowInk[y - top]!++;
          columnInk[x - left]!++;
          const mark = markAt[at]!;
          if (seenIn[mark] === serial) continue;
          seenIn[mark] = serial;
          heights.push(markHeight(marks, mark - 1));
        }
      }
      if (!heights.length) continue;

      // Cắt ngang được thì mỗi dải là mảnh mới
      const bands = mergeThinBands(inkSpans(rowInk), letter);
      const columns = inkSpans(columnInk);
      const [x0, x1] = [left + columns[0]![0], left + columns.at(-1)![1]];
      const [y0, y1] = [top + bands[0]![0], top + bands.at(-1)![1]];
      if (bands.length > 1) {
        for (const [from, to] of bands) pieces.push([x0, top + from, x1, top + to]);
        continue;
      }

      // Không thì cắt dọc
      const groups = columnGroups(columns, COLUMN_GAP * (heights.length >= MIN_PIECE_MARKS ? median(heights) : letter));
      if (groups.length > 1) {
        for (const [from, to] of groups) pieces.push([left + from, y0, left + to, y1]);
        continue;
      }

      // Hết khe trống thì cắt ngang ở chỗ mực thưa
      const cuts = sparseCuts(rowInk.subarray(y0 - top, y1 - top), letter);
      if (cuts.length) {
        const edges = [0, ...cuts, y1 - y0];
        for (let index = 1; index < edges.length; index++) pieces.push([x0, y0 + edges[index - 1]!, x1, y0 + edges[index]!]);
        continue;
      }

      const [padX, padY] = [Math.trunc(PAD_X * letter), Math.trunc(PAD_Y * letter)];
      const box: CellBox = [Math.max(0, x0 - padX), Math.max(0, y0 - padY), Math.min(width, x1 + padX), Math.min(height, y1 + padY)];
      cells.push({ box, letters: heights.length, isMerged: box[3] - box[1] > MERGED_HEIGHT * letter });
    }
  }
  return cells;
}
