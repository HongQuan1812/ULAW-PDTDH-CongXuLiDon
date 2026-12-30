/* Tìm các đoạn thẳng trên ảnh xám (đường kẻ, mép dòng chữ), theo cách LSD (Line Segment Detector, Grompone von Gioi 2010):
   mỗi điểm có một hướng là hướng của mép sáng tối đi qua nó · gom các điểm liền nhau cùng hướng thành vùng, bắt đầu từ mép đậm nhất · vùng dài mảnh là một đoạn thẳng. */
import type { Plane } from '../clean/erase-table-lines/pixel-ops';

/** Một đoạn thẳng: hai đầu (px). */
export interface LineSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Hai điểm lệch hướng không quá chừng này (radian) thì cùng một đường. */
const ANGLE_TOLERANCE = Math.PI / 8;

/** Sáng tối đổi ít hơn mức này thì hướng không đáng tin, bỏ. */
const MIN_CONTRAST = 2 / Math.sin(ANGLE_TOLERANCE);

/** Vùng phải kín chừng này phần khung chữ nhật bao quanh; thưa hơn là đường cong. */
const MIN_DENSITY = 0.7;

/** Vùng ít điểm hơn chừng này thì chỉ là nhiễu. */
const MIN_POINTS = 18;

/** Mỗi lần cắt vùng thưa thì bán kính còn chừng này phần. */
const TRIM_STEP = 0.75;

/** Điểm không có hướng. */
const NO_ANGLE = -10;

/** Hướng và độ đậm của mép tại mỗi điểm. */
interface EdgeMap {
  angles: Float32Array;
  strengths: Float32Array;
  width: number;
  height: number;
}

/** Khung chữ nhật nghiêng bao một vùng. */
interface RegionShape extends LineSegment {
  angle: number;
  length: number;
  density: number;
}

/**
 * Góc giữa hai hướng.
 * @param a  hướng (radian)
 * @param b  hướng (radian)
 * @returns  0 tới π
 */
function angleBetween(a: number, b: number): number {
  const turn = Math.abs(a - b) % (2 * Math.PI);
  return turn > Math.PI ? 2 * Math.PI - turn : turn;
}

/**
 * Hướng của mép sáng tối tại mỗi điểm, tính từ ô 2×2.
 * @param plane  ảnh xám
 * @returns      hướng, độ đậm
 */
function findEdges({ pixels, width, height }: Plane): EdgeMap {
  const angles = new Float32Array(pixels.length).fill(NO_ANGLE);
  const strengths = new Float32Array(pixels.length);
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const at = y * width + x;
      const falling = pixels[at + width + 1]! - pixels[at]!;
      const rising = pixels[at + 1]! - pixels[at + width]!;
      const across = (falling + rising) / 2;
      const down = (falling - rising) / 2;
      const strength = Math.hypot(across, down);
      if (strength <= MIN_CONTRAST) continue;
      strengths[at] = strength;
      angles[at] = Math.atan2(across, -down);
    }
  }
  return { angles, strengths, width, height };
}

/**
 * Các điểm có hướng, mép đậm nhất trước.
 * @param strengths  độ đậm từng điểm
 * @returns          vị trí các điểm
 */
function strongestFirst(strengths: Float32Array): Uint32Array {
  // Đếm theo mức nguyên rồi xếp vào chỗ: nhanh hơn sort trên vài triệu điểm
  const starts = new Uint32Array(258);
  const levelOf = (strength: number) => 255 - Math.min(255, Math.floor(strength));
  for (const strength of strengths) if (strength > 0) starts[levelOf(strength) + 1]!++;
  for (let level = 1; level < starts.length; level++) starts[level]! += starts[level - 1]!;
  const order = new Uint32Array(starts[256]!);
  for (let at = 0; at < strengths.length; at++) if (strengths[at]! > 0) order[starts[levelOf(strengths[at]!)]!++] = at;
  return order;
}

/**
 * Gom các điểm liền nhau cùng hướng, lan ra từ một điểm. Điểm đã gom được đánh dấu vào used.
 * @param edges      hướng từng điểm
 * @param start      điểm bắt đầu
 * @param tolerance  lệch hướng tối đa (radian)
 * @param used       1: điểm đã thuộc một vùng
 * @returns          vị trí các điểm, hướng chung của vùng
 */
function growRegion({ angles, width, height }: EdgeMap, start: number, tolerance: number, used: Uint8Array): { points: number[]; angle: number } {
  const points = [start];
  used[start] = 1;
  let angle = angles[start]!;
  let sumX = Math.cos(angle);
  let sumY = Math.sin(angle);
  for (let index = 0; index < points.length; index++) {
    const x = points[index]! % width;
    const y = (points[index]! - x) / width;
    for (let nearY = Math.max(0, y - 1); nearY <= Math.min(height - 1, y + 1); nearY++) {
      for (let nearX = Math.max(0, x - 1); nearX <= Math.min(width - 1, x + 1); nearX++) {
        const near = nearY * width + nearX;
        if (used[near] || angles[near] === NO_ANGLE || angleBetween(angles[near]!, angle) > tolerance) continue;
        used[near] = 1;
        points.push(near);
        sumX += Math.cos(angles[near]!);
        sumY += Math.sin(angles[near]!);
        angle = Math.atan2(sumY, sumX);
      }
    }
  }
  return { points, angle };
}

/**
 * Khung chữ nhật nghiêng bao một vùng: tâm và trục dài tính theo độ đậm từng điểm.
 * @param edges   độ đậm từng điểm
 * @param points  các điểm của vùng
 * @param angle   hướng chung của vùng
 * @returns       hai đầu đoạn thẳng, hướng, độ dài, độ kín
 */
function shapeOf({ strengths, width }: EdgeMap, points: number[], angle: number): RegionShape {
  let [weight, centerX, centerY] = [0, 0, 0];
  for (const at of points) {
    weight += strengths[at]!;
    centerX += (at % width) * strengths[at]!;
    centerY += Math.floor(at / width) * strengths[at]!;
  }
  centerX /= weight;
  centerY /= weight;

  // Trục dài của vùng; hai chiều ngược nhau thì chọn chiều gần hướng chung
  let [spreadX, spreadY, spreadXY] = [0, 0, 0];
  for (const at of points) {
    const offsetX = (at % width) - centerX;
    const offsetY = Math.floor(at / width) - centerY;
    spreadX += offsetX * offsetX * strengths[at]!;
    spreadY += offsetY * offsetY * strengths[at]!;
    spreadXY += offsetX * offsetY * strengths[at]!;
  }
  let axis = Math.atan2(2 * spreadXY, spreadX - spreadY) / 2;
  if (angleBetween(axis, angle) > Math.PI / 2) axis += Math.PI;

  const [stepX, stepY] = [Math.cos(axis), Math.sin(axis)];
  let [from, to, low, high] = [0, 0, 0, 0];
  for (const at of points) {
    const offsetX = (at % width) - centerX;
    const offsetY = Math.floor(at / width) - centerY;
    const along = offsetX * stepX + offsetY * stepY;
    const aside = offsetY * stepX - offsetX * stepY;
    from = Math.min(from, along);
    to = Math.max(to, along);
    low = Math.min(low, aside);
    high = Math.max(high, aside);
  }
  const length = to - from;
  return {
    x1: centerX + from * stepX,
    y1: centerY + from * stepY,
    x2: centerX + to * stepX,
    y2: centerY + to * stepY,
    angle: axis,
    length,
    density: points.length / (Math.max(1, length) * Math.max(1, high - low)),
  };
}

/**
 * Khoảng cách giữa hai điểm.
 * @param a      vị trí điểm
 * @param b      vị trí điểm
 * @param width  bề ngang ảnh (px)
 * @returns      px
 */
function distance(a: number, b: number, width: number): number {
  return Math.hypot((a % width) - (b % width), Math.floor(a / width) - Math.floor(b / width));
}

/**
 * Độ lệch hướng cho phép khi gom lại một vùng thưa: hai lần độ tản hướng của các điểm quanh điểm bắt đầu.
 * @param edges   hướng từng điểm
 * @param points  các điểm của vùng, điểm bắt đầu đứng đầu
 * @param radius  chỉ xét điểm cách điểm bắt đầu không quá chừng này (px)
 * @returns       độ lệch tối đa (radian)
 */
function tighterTolerance({ angles, width }: EdgeMap, points: number[], radius: number): number {
  const start = points[0]!;
  let [sum, squares, count] = [0, 0, 0];
  for (const at of points) {
    if (distance(at, start, width) >= radius) continue;
    const difference = angles[at]! - angles[start]!;
    const turn = Math.atan2(Math.sin(difference), Math.cos(difference));
    sum += turn;
    squares += turn * turn;
    count++;
  }
  return 2 * Math.sqrt(Math.max(0, squares / count - (sum / count) ** 2));
}

/**
 * Hướng khít hơn rồi mà vùng vẫn thưa: cắt dần các điểm xa điểm bắt đầu cho tới khi vùng đủ kín. Điểm bị cắt được bỏ dấu trong used.
 * @param edges   hướng, độ đậm từng điểm
 * @param points  các điểm của vùng, điểm bắt đầu đứng đầu
 * @param angle   hướng chung của vùng
 * @param shape   khung của vùng
 * @param used    1: điểm đã thuộc một vùng
 * @returns       khung của phần còn lại; cắt gần hết vẫn thưa: null
 */
function trimToDense(edges: EdgeMap, points: number[], angle: number, shape: RegionShape, used: Uint8Array): RegionShape | null {
  const start = points[0]!;
  const [startX, startY] = [start % edges.width, Math.floor(start / edges.width)];
  let radius = Math.max(Math.hypot(shape.x1 - startX, shape.y1 - startY), Math.hypot(shape.x2 - startX, shape.y2 - startY));
  let kept = points;
  let trimmed = shape;
  while (trimmed.density < MIN_DENSITY) {
    radius *= TRIM_STEP;
    const near = kept.filter((at) => distance(at, start, edges.width) <= radius);
    for (const at of kept) used[at] = 0;
    for (const at of near) used[at] = 1;
    if (near.length < 2) return null;
    kept = near;
    trimmed = shapeOf(edges, kept, angle);
  }
  return trimmed;
}

/**
 * Các đoạn thẳng dài trên ảnh.
 * @param plane      ảnh xám đã làm mịn nhẹ
 * @param minLength  đoạn ngắn hơn chừng này (px) thì bỏ
 * @returns          các đoạn thẳng
 */
export function findLineSegments(plane: Plane, minLength: number): LineSegment[] {
  const edges = findEdges(plane);
  const used = new Uint8Array(plane.pixels.length);
  const segments: LineSegment[] = [];
  for (const start of strongestFirst(edges.strengths)) {
    if (used[start]) continue;
    let region = growRegion(edges, start, ANGLE_TOLERANCE, used);
    if (region.points.length < MIN_POINTS) continue;
    let shape: RegionShape | null = shapeOf(edges, region.points, region.angle);

    // Vùng thưa (đường cong, đường dính vết khác): gom lại với hướng khít hơn, vẫn thưa thì cắt bớt phần xa
    if (shape.density < MIN_DENSITY) {
      const tolerance = tighterTolerance(edges, region.points, shape.length * 0.05 + 3);
      for (const at of region.points) used[at] = 0;
      region = growRegion(edges, start, tolerance, used);
      if (region.points.length < 2) continue;
      shape = trimToDense(edges, region.points, region.angle, shapeOf(edges, region.points, region.angle), used);
    }
    if (shape && shape.length > minLength) segments.push({ x1: shape.x1, y1: shape.y1, x2: shape.x2, y2: shape.y2 });
  }
  return segments;
}
