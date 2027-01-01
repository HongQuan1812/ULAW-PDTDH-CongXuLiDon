/* Thanh kẻ: ghép các vệt thẳng hàng thành một thanh, dò tim thanh theo từng đoạn (giấy cong, gấp), đo bề dày.
   Thanh nằm ngang; đường kẻ dọc thì tính trên ảnh đã đổi trục. */
import type { InkComponents } from './ink-components';
import { median } from './number-stats';
import type { Plane } from './pixel-ops';

/** Một thanh kẻ, đi từ from tới to (px, tính cả hai) theo chiều dài. */
export interface RuleBar {
  from: number;
  to: number;
  /** Vị trí tim thanh tại từng điểm từ from tới to */
  center: Float64Array;
  /** Bề dày từ tim ra hai phía (px) */
  above: number;
  below: number;
}

/** Vệt mực: hai đầu, đường thẳng khớp nhất (y = slope·x + offset), các điểm tim. */
interface Segment {
  from: number;
  to: number;
  slope: number;
  offset: number;
  pointsX: number[];
  pointsY: number[];
}

/**
 * Đường thẳng khớp nhất với các điểm (bình phương nhỏ nhất).
 * @param pointsX  hoành độ
 * @param pointsY  tung độ
 * @param weights  1: tính, 0: bỏ qua
 * @returns        độ dốc và độ cao tại x = 0
 */
function fitLine(pointsX: number[], pointsY: number[], weights: Uint8Array): { slope: number; offset: number } {
  let [count, sumX, sumY] = [0, 0, 0];
  for (let at = 0; at < pointsX.length; at++) {
    if (!weights[at]) continue;
    count++;
    sumX += pointsX[at]!;
    sumY += pointsY[at]!;
  }
  const [meanX, meanY] = [sumX / count, sumY / count];
  let [spreadX, spreadXY] = [0, 0];
  for (let at = 0; at < pointsX.length; at++) {
    if (!weights[at]) continue;
    spreadX += (pointsX[at]! - meanX) ** 2;
    spreadXY += (pointsX[at]! - meanX) * (pointsY[at]! - meanY);
  }
  const slope = spreadX ? spreadXY / spreadX : 0;
  return { slope, offset: meanY - slope * meanX };
}

/**
 * Đổi một cụm mực thành vệt: tim ở từng cột, đường thẳng khớp nhất sau khi bỏ dần các điểm lệch.
 * @param traces  các cụm
 * @param id      số thứ tự cụm
 * @returns       vệt
 */
function toSegment(traces: InkComponents, id: number): Segment {
  const from = traces.minX[id]!;
  const to = traces.maxX[id]!;
  const thickness = new Float64Array(to - from + 1);
  const sumY = new Float64Array(to - from + 1);
  for (let run = traces.firstRun[id]!; run < traces.firstRun[id + 1]!; run++) {
    for (let x = traces.runFrom[run]!; x <= traces.runTo[run]!; x++) {
      thickness[x - from]!++;
      sumY[x - from]! += traces.runY[run]!;
    }
  }
  // Cụm liền nhau nên cột nào cũng có mực
  const pointsX = Array.from(thickness, (_, at) => from + at);
  const pointsY = Array.from(thickness, (count, at) => sumY[at]! / count);

  const kept = new Uint8Array(pointsX.length).fill(1);
  let fitted = fitLine(pointsX, pointsY, kept);
  for (let round = 0; round < 3; round++) {
    const offsets = pointsY.map((y, at) => Math.abs(y - fitted.slope * pointsX[at]! - fitted.offset));
    const limit = Math.max(1.5, median(offsets) * 2);
    offsets.forEach((offset, at) => (kept[at] = offset <= limit ? 1 : 0));
    fitted = fitLine(pointsX, pointsY, kept);
  }
  return { from, to, ...fitted, pointsX, pointsY };
}

/** Hai đoạn hở nhau từ chừng này (chữ) thì không nối. */
const MAX_GAP = 1.5;

/** Đoạn kẻ kèm số đo. */
interface Piece extends Segment {
  /** Độ đậm ở tim */
  level: number;
  /** Bề dày (px) */
  thick: number;
  /** Các đoạn gốc đã nối vào */
  pieces: Segment[];
}

/**
 * Đo một đoạn: sắp điểm theo chiều dài, độ đậm ở tim, bề dày.
 * @param segment     đoạn, có thể vừa nối xong
 * @param pieces      các đoạn gốc của nó
 * @param darkness    độ đậm so với nền giấy
 * @param letterSize  cỡ chữ (px)
 * @returns           đoạn kèm số đo
 */
function measurePiece(segment: Segment, pieces: Segment[], darkness: Plane, letterSize: number): Piece {
  const order = segment.pointsX.map((_, at) => at).sort((a, b) => segment.pointsX[a]! - segment.pointsX[b]!);
  const pointsX = order.map((at) => segment.pointsX[at]!);
  const pointsY = order.map((at) => segment.pointsY[at]!);
  const levelAt = (shift: number) => median(pointsX.map((x, at) => {
    const y = Math.round(pointsY[at]! + shift);
    return y >= 0 && y < darkness.height ? darkness.pixels[y * darkness.width + x]! : 0;
  }));
  const level = Math.max(levelAt(-1), levelAt(0), levelAt(1));
  const reach = Math.trunc(Math.max(6, letterSize * 0.6));
  let [above, below] = [0, 0];
  while (above < reach && levelAt(-above - 1) > 0.3 * level) above++;
  while (below < reach && levelAt(below + 1) > 0.3 * level) below++;
  return { ...segment, pointsX, pointsY, level, thick: above + below + 1, pieces };
}

/**
 * Kéo dài tim tới x, theo hướng của khúc gần đầu mút đó nhất (4 chữ).
 * @param piece       đoạn
 * @param x           kéo tới đâu (px)
 * @param atEnd       true: kéo từ đầu cuối; false: từ đầu trước
 * @param letterSize  cỡ chữ (px)
 * @returns           vị trí tim tại x
 */
function reachTo(piece: Piece, x: number, atEnd: boolean, letterSize: number): number {
  const count = Math.min(piece.pointsX.length, Math.trunc(4 * letterSize));
  const xs = atEnd ? piece.pointsX.slice(-count) : piece.pointsX.slice(0, count);
  const ys = atEnd ? piece.pointsY.slice(-count) : piece.pointsY.slice(0, count);
  const weights = new Uint8Array(xs.length).fill(1);
  const { slope, offset } = fitLine(xs, ys, weights);
  // Khúc ngắn thì hướng không tin được: đi ngang từ giữa khúc
  return xs.length < 2 * letterSize ? median(ys) + Math.sign(slope) * Math.min(Math.abs(slope), 0.05) * (x - median(xs)) : slope * x + offset;
}

/**
 * Hai đoạn có cùng một đường kẻ không.
 * @param a           đoạn thứ nhất
 * @param b           đoạn thứ hai
 * @param letters     vùng chữ, cùng trục
 * @param letterSize  cỡ chữ (px)
 * @returns           độ lệch (px, càng nhỏ càng khớp); không cùng: Infinity
 */
function mismatch(a: Piece, b: Piece, letters: Plane, letterSize: number): number {
  const [left, right] = a.from <= b.from ? [a, b] : [b, a];
  const gap = right.from - left.to;
  if (gap >= MAX_GAP * letterSize) return Infinity;
  // Chỗ hở đè lên chữ: không nối
  if (gap > 1) {
    const [startY, endY] = [left.pointsY.at(-1)!, right.pointsY[0]!];
    let onLetters = 0;
    for (let at = 1; at < gap; at++) {
      const y = Math.round(startY + ((endY - startY) * at) / gap);
      onLetters += letters.pixels[y * letters.width + left.to + at]!;
    }
    if (onLetters > 0.2 * gap) return Infinity;
  }
  // Hở không quá 30% cả đường sau khi nối
  if (gap > 0.3 * (Math.max(left.to, right.to) - left.from)) return Infinity;
  // Cả hai đủ dài mới so độ đậm, bề dày
  if (Math.min(a.to - a.from, b.to - b.from) >= 4 * letterSize) {
    if (Math.max(a.level, b.level) > 2.5 * Math.min(a.level, b.level) || Math.abs(a.thick - b.thick) > 4) return Infinity;
  }
  if (gap <= 0) {
    // Nằm cạnh nhau: chỉ cùng đường khi hai tim gần như trùng
    const from = right.from;
    const to = Math.min(left.to, right.to);
    const inside = (piece: Piece) => median(piece.pointsY.filter((_, at) => piece.pointsX[at]! >= from && piece.pointsX[at]! <= to));
    const apart = Math.abs(inside(left) - inside(right));
    return apart <= 4 ? apart : Infinity;
  }
  const middle = (left.to + right.from) / 2;
  const apart = Math.abs(reachTo(left, middle, true, letterSize) - reachTo(right, middle, false, letterSize));
  return apart <= Math.max(3, 0.25 * letterSize) ? apart : Infinity;
}

/**
 * Nối các đoạn cùng đường kẻ: đo, kiểm rồi mới nối; nối xong đo lại, so tiếp tới khi không nối thêm được.
 * @param segments    các đoạn
 * @param darkness    độ đậm so với nền giấy
 * @param letters     vùng chữ, cùng trục
 * @param letterSize  cỡ chữ (px)
 * @returns           các đường đã nối
 */
function joinChecked(segments: Segment[], darkness: Plane, letters: Plane, letterSize: number): Piece[] {
  const waiting = segments.sort((a, b) => b.to - b.from - (a.to - a.from)).map((segment) => measurePiece(segment, [segment], darkness, letterSize));
  const lines: Piece[] = [];
  while (waiting.length) {
    let line = waiting.shift()!;
    for (;;) {
      let [best, bestAt] = [Infinity, -1];
      waiting.forEach((piece, at) => {
        const apart = mismatch(line, piece, letters, letterSize);
        if (apart < best) [best, bestAt] = [apart, at];
      });
      if (bestAt < 0) break;
      const next = waiting.splice(bestAt, 1)[0]!;
      line = measurePiece({ ...line, from: Math.min(line.from, next.from), to: Math.max(line.to, next.to),
        pointsX: line.pointsX.concat(next.pointsX), pointsY: line.pointsY.concat(next.pointsY) }, [...line.pieces, ...next.pieces], darkness, letterSize);
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Nội suy: giá trị tại x trên đường gấp khúc qua các nút; ngoài hai đầu thì lấy giá trị ở đầu.
 * @param from      hoành độ đầu tiên cần tính
 * @param count     số điểm cần tính, cách nhau 1
 * @param knotsX    hoành độ các nút, tăng dần
 * @param knotsY    giá trị tại các nút
 * @returns         giá trị tại từng điểm
 */
function interpolate(from: number, count: number, knotsX: number[], knotsY: number[]): Float64Array {
  let next = 0;
  return Float64Array.from({ length: count }, (_, at) => {
    const x = from + at;
    while (next < knotsX.length && knotsX[next]! < x) next++;
    if (next === 0) return knotsY[0]!;
    if (next === knotsX.length) return knotsY[next - 1]!;
    const part = (x - knotsX[next - 1]!) / (knotsX[next]! - knotsX[next - 1]!);
    return knotsY[next - 1]! + part * (knotsY[next]! - knotsY[next - 1]!);
  });
}

/**
 * Kéo các nút lệch hẳn khỏi hàng về đường nối các nút lân cận.
 * @param knotsX  hoành độ các nút
 * @param knotsY  tung độ các nút
 * @returns       tung độ đã sửa
 */
function pullBackOutliers(knotsX: number[], knotsY: number[]): number[] {
  const pulled = [...knotsY];
  for (let knot = 0; knot < pulled.length; knot++) {
    const near: number[] = [];
    for (let other = Math.max(0, knot - 3); other <= Math.min(pulled.length - 1, knot + 3); other++) if (other !== knot) near.push(other);
    if (near.length < 3) continue;
    const slopes = near.flatMap((a, at) => near.slice(at + 1).map((b) => (pulled[b]! - pulled[a]!) / (knotsX[b]! - knotsX[a]!)));
    const slope = median(slopes);
    const expected = median(near.map((other) => pulled[other]! + slope * (knotsX[knot]! - knotsX[other]!)));
    if (Math.abs(pulled[knot]! - expected) > 1.2) pulled[knot] = expected;
  }
  return pulled;
}

/**
 * Đọc ảnh dọc theo một đường song song với tim thanh, nội suy giữa hai hàng; ngoài ảnh tính là 0.
 * @param plane   ảnh
 * @param from    hoành độ đầu
 * @param center  tim thanh tại từng điểm
 * @param shift   cách tim bao nhiêu (px, dương là xuống dưới)
 * @returns       giá trị tại từng điểm
 */
export function readAlong({ pixels, width, height }: Plane, from: number, center: Float64Array, shift: number): Float64Array {
  const read = new Float64Array(center.length);
  for (let at = 0; at < center.length; at++) {
    const y = center[at]! + shift;
    const top = Math.floor(y);
    const part = y - top;
    const upper = top >= 0 && top < height ? pixels[top * width + from + at]! : 0;
    const lower = top >= -1 && top + 1 < height ? pixels[(top + 1) * width + from + at]! : 0;
    read[at] = upper * (1 - part) + lower * part;
  }
  return read;
}

/**
 * Dò tim và bề dày của một vệt đã gộp.
 * @param segment     vệt
 * @param darkness    độ đậm so với nền giấy
 * @param letterSize  cỡ chữ (px)
 * @returns           thanh kẻ; vệt quá mờ, đứt nhiều: null
 */
function toBar({ from, to, pointsX, pointsY }: Segment, darkness: Plane, letterSize: number): RuleBar | null {
  const length = to - from + 1;
  const reach = Math.trunc(Math.max(6, letterSize * 0.6));

  // Mỗi khúc dài chừng hai chữ đặt một nút ở giữa các điểm tim của khúc
  const chunk = Math.trunc(Math.max(20, 2 * letterSize));
  const chunkX: number[][] = Array.from({ length: Math.ceil(length / chunk) }, () => []);
  const chunkY: number[][] = chunkX.map(() => []);
  pointsX.forEach((x, at) => {
    const index = Math.floor((x - from) / chunk);
    chunkX[index]!.push(x);
    chunkY[index]!.push(pointsY[at]!);
  });
  const filledChunks = chunkX.map((_, index) => index).filter((index) => chunkX[index]!.length >= chunk * 0.3);
  if (filledChunks.length < 2) return null;
  const knotsX = filledChunks.map((index) => median(chunkX[index]!));
  let knotsY = filledChunks.map((index) => median(chunkY[index]!));
  knotsY = pullBackOutliers(knotsX, pullBackOutliers(knotsX, knotsY));

  // Nhích từng nút tối đa 2 px về chỗ nét đậm nhất
  const nearShifts = [-2, -1, 0, 1, 2];
  const roughCenter = interpolate(from, length, knotsX, knotsY);
  const nearRows = nearShifts.map((shift) => readAlong(darkness, from, roughCenter, shift));
  knotsY = knotsY.map((y, knot) => {
    const middle = Math.trunc(knotsX[knot]! - from);
    const levels = nearRows.map((row) => median(row.subarray(Math.max(0, middle - (chunk >> 1)), middle + (chunk >> 1))));
    if (Math.max(...levels) <= 4) return y;
    const total = levels.reduce((sum, level) => sum + level, 0);
    return y + levels.reduce((sum, level, at) => sum + level * nearShifts[at]!, 0) / total;
  });
  const center = interpolate(from, length, knotsX, pullBackOutliers(knotsX, knotsY));

  // Tim phải đậm hơn nền, và đậm gần suốt thanh
  const levelAt = new Map<number, number>();
  const level = (shift: number) => {
    if (!levelAt.has(shift)) levelAt.set(shift, median(readAlong(darkness, from, center, shift)));
    return levelAt.get(shift)!;
  };
  const centerLevel = Math.max(level(-1), level(0), level(1));
  if (centerLevel < 5) return null;
  const centerRows = nearShifts.map((shift) => readAlong(darkness, from, center, shift));
  const minLevel = Math.max(4, 0.35 * centerLevel);
  let inked = 0;
  for (let at = 0; at < length; at++) if (centerRows.some((row) => row[at]! > minLevel)) inked++;
  if (inked < 0.7 * length) return null;

  // Bề dày: đi ra hai phía tới khi nhạt còn dưới 30% tim
  let [above, below] = [0, 0];
  while (above < reach && level(-above - 1) > 0.3 * centerLevel) above++;
  while (below < reach && level(below + 1) > 0.3 * centerLevel) below++;
  return { from, to, center, above: above + 1, below: below + 1 };
}

/**
 * Tìm các thanh kẻ nằm ngang.
 * @param traces      các cụm mực trên mặt nạ vệt thẳng
 * @param use         chọn cụm nào để xét (theo số thứ tự)
 * @param darkness    độ đậm so với nền giấy
 * @param letters     vùng chữ, cùng trục: không nối qua chỗ hở có chữ
 * @param letterSize  cỡ chữ (px)
 * @returns           các thanh; bề dày không quá thanh thường gặp 1 px (chỗ dính chữ bị phình)
 */
export function findBars(traces: InkComponents, use: (id: number) => boolean, darkness: Plane, letters: Plane, letterSize: number): RuleBar[] {
  const segments: Segment[] = [];
  for (let id = 0; id < traces.count; id++) {
    if (traces.maxX[id]! - traces.minX[id]! + 1 >= 3 * letterSize && use(id)) segments.push(toSegment(traces, id));
  }
  const bars = joinChecked(segments, darkness, letters, letterSize).flatMap((line) => {
    const bar = toBar(line, darkness, letterSize);
    // Nối xong mà không đạt thì trả về từng đoạn, không bỏ
    return bar ? [bar] : line.pieces.map((piece) => toBar(piece, darkness, letterSize)).filter((piece) => piece !== null);
  });
  if (!bars.length) return [];

  const maxAbove = median(bars.map((bar) => bar.above)) + 1;
  const maxBelow = median(bars.map((bar) => bar.below)) + 1;
  return bars.map((bar) => ({ ...bar, above: Math.min(bar.above, maxAbove), below: Math.min(bar.below, maxBelow) }));
}

/**
 * Vị trí tim thanh tại một chỗ; ngoài hai đầu thì lấy ở đầu.
 * @param bar  thanh
 * @param x    vị trí theo chiều dài (px)
 * @returns    vị trí tim (px)
 */
export function centerAt({ from, to, center }: RuleBar, x: number): number {
  const at = Math.min(to, Math.max(from, x)) - from;
  const index = Math.min(center.length - 1, Math.floor(at));
  const next = Math.min(center.length - 1, index + 1);
  return center[index]! + (at - index) * (center[next]! - center[index]!);
}
