/* Tìm các vùng bảng có kẻ của một trang từ mặt nạ đường kẻ (docs/business-rules.md, mục Nhãn minh chứng). Header ở đây chỉ là bản đoán đầu: header-by-layout.ts xét lại.
   Vùng bảng: cụm đường kẻ chạm nhau, có từ 2 hàng × 2 cột ô kín. Không tự nối đường kẻ bị sót.
   Trang chụp nghiêng: mọi so sánh hàng, cột tính theo (u, v) là (x, y) đã xoay theo độ nghiêng của bảng. */
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import type { CellBox } from '../frame/cells-in-frame';

/** Hình chữ nhật theo toạ độ đã xoay: u là chiều ngang, v là chiều dọc (px). */
export interface Range {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/** Một vùng bảng. */
export interface Table extends Range {
  /** true: bảng có kẻ, mỗi ô kín là một ô trên giấy · false: bảng không kẻ (find-text-tables), ô kín dựng theo từng dòng chữ nên một ô trên giấy có thể thành nhiều ô */
  isRuled: boolean;
  /** Độ nghiêng của bảng: đi ngang 1 px thì xuống bao nhiêu px */
  slope: number;
  /** Độ nghiêng riêng của phần đầu bảng (trang cong thì khác phần dưới) */
  headSlope: number;
  /** Đáy header, tính theo headSlope */
  headerBottom: number;
  /** Các ô kín */
  cells: Range[];
}

/** Một ô chữ đã biết nằm ở đâu. */
export interface PlacedCell {
  text: string;
  box: CellBox;
  /** Bảng chứa ô; ngoài bảng: null */
  table: Table | null;
  isHeader: boolean;
  /** Tâm ô, theo toạ độ đã xoay của bảng */
  u: number;
  v: number;
}

/** Một điểm trên trang: [x, y] (px). */
type Point = readonly [number, number];

/** Một mảng điểm liền nhau của mặt nạ đã thu nhỏ. */
interface Region {
  /** true: đường kẻ · false: chỗ trống */
  isRule: boolean;
  /** Chạm mép trang: không phải ô kín */
  touchesEdge: boolean;
  /** Vị trí các điểm, điểm đầu là điểm trên cùng */
  points: number[];
}

/** Thu nhỏ mặt nạ chừng này lần: nhanh, và nối các kẽ hở vài px. */
export const SHRINK = 4;
/** Lệch không quá chừng này lần cỡ chữ thì coi là cùng một đường. */
export const SAME_LINE = 0.7;
/** Ô hẹp hơn chừng này lần cỡ chữ là khe giữa kẻ đôi. */
const MIN_CELL = 0.6;
/** Ô rộng từ chừng này lần cỡ chữ mới đo được độ nghiêng. */
const MIN_SLOPE_WIDTH = 4;
/** Ô bắt đầu trong khoảng này (lần cỡ chữ) từ mép trên bảng thì thuộc phần đầu bảng. */
const HEAD_DEPTH = 5;
/** Header lấy thêm tối đa chừng này tầng. */
const MAX_HEADER_TIERS = 4;

/** Điểm giữa hai số. */
export const middle = (first: number, second: number) => (first + second) / 2;

/** Số đứng giữa; không có số nào: 0. */
const median = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[numbers.length >> 1] ?? 0;

/** Hình chữ nhật nhỏ nhất bao các ô. */
const boundsOf = (cells: readonly Range[]): Range => ({
  u0: Math.min(...cells.map((cell) => cell.u0)),
  u1: Math.max(...cells.map((cell) => cell.u1)),
  v0: Math.min(...cells.map((cell) => cell.v0)),
  v1: Math.max(...cells.map((cell) => cell.v1)),
});

/**
 * Thu nhỏ mặt nạ SHRINK lần: điểm nhỏ là kẻ nếu có ít nhất một điểm kẻ trong đó.
 * @param mask  mặt nạ, trên 127 là đường kẻ
 * @returns     mặt nạ nhỏ, 1 là đường kẻ
 */
function shrink({ pixels, width, height }: Plane): Plane {
  const [smallWidth, smallHeight] = [Math.ceil(width / SHRINK), Math.ceil(height / SHRINK)];
  const small = new Uint8Array(smallWidth * smallHeight);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[y * width + x]! > 127) small[Math.floor(y / SHRINK) * smallWidth + Math.floor(x / SHRINK)] = 1;
    }
  }
  return { pixels: small, width: smallWidth, height: smallHeight };
}

/**
 * Chia mặt nạ thành các mảng liền nhau. Đường kẻ nối cả chéo, chỗ trống thì không (khỏi lọt qua góc ô).
 * @param mask  mặt nạ nhỏ
 * @returns     số thứ tự mảng của từng điểm, các mảng
 */
function findRegions({ pixels, width, height }: Plane): { ids: Int32Array; regions: Region[] } {
  const ids = new Int32Array(width * height).fill(-1);
  const regions: Region[] = [];
  for (let first = 0; first < ids.length; first++) {
    if (ids[first] !== -1) continue;
    const isRule = pixels[first]! > 0;
    const region: Region = { isRule, touchesEdge: false, points: [first] };
    ids[first] = regions.length;
    // Loang từ điểm đầu; points vừa là kết quả vừa là hàng chờ
    for (let index = 0; index < region.points.length; index++) {
      const point = region.points[index]!;
      const [x, y] = [point % width, Math.floor(point / width)];
      if (!x || !y || x === width - 1 || y === height - 1) region.touchesEdge = true;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const isDiagonal = dx !== 0 && dy !== 0;
          if ((!dx && !dy) || (isDiagonal && !isRule)) continue;
          if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
          const next = point + dy * width + dx;
          if (ids[next] !== -1 || pixels[next]! > 0 !== isRule) continue;
          ids[next] = regions.length;
          region.points.push(next);
        }
      }
    }
    regions.push(region);
  }
  return { ids, regions };
}

/**
 * Số khoảng không chồng nhau: đếm số hàng hoặc số cột của bảng.
 * @param spans  các khoảng [từ, tới]
 * @returns      số khoảng
 */
function countApart(spans: Point[]): number {
  let count = 0;
  let end = -Infinity;
  for (const [from, to] of [...spans].sort((a, b) => a[1] - b[1])) {
    if (from < end - 2 * SHRINK) continue;
    count++;
    end = to;
  }
  return count;
}

/**
 * Độ nghiêng của từng ô đủ rộng: so mép trên ở 1/5 trái với 1/5 phải.
 * @param shapes      điểm của từng ô
 * @param letterSize  cỡ chữ (px)
 * @returns           độ nghiêng các ô đủ rộng
 */
function slopesOf(shapes: readonly Point[][], letterSize: number): number[] {
  return shapes.flatMap((points) => {
    let [left, right] = [Infinity, -Infinity];
    for (const [x] of points) {
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    const width = right - left;
    if (width < MIN_SLOPE_WIDTH * letterSize) return [];
    const topBetween = (from: number, to: number) => {
      const tops = new Map<number, number>();
      for (const [x, y] of points) if (x >= from && x <= to) tops.set(x, Math.min(tops.get(x) ?? Infinity, y));
      return median([...tops.values()]);
    };
    return [(topBetween(right - width / 5, right) - topBetween(left, left + width / 5)) / (0.8 * width)];
  });
}

/**
 * Hình chữ nhật bao một ô, theo toạ độ đã xoay.
 * @param points  điểm của ô
 * @param slope   độ nghiêng
 * @returns       hình chữ nhật
 */
function rangeOf(points: readonly Point[], slope: number): Range {
  const range = { u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity };
  for (const [x, y] of points) {
    const [u, v] = [x + slope * y, y - slope * x];
    range.u0 = Math.min(range.u0, u);
    range.u1 = Math.max(range.u1, u + SHRINK);
    range.v0 = Math.min(range.v0, v);
    range.v1 = Math.max(range.v1, v + SHRINK);
  }
  return range;
}

/**
 * Đáy header: từ các ô chạm mép trên kéo xuống tới đáy ô cao nhất. Ở đáy đó mà phần lớn bề ngang là ô gộp ngang (ngay dưới có từ 2 ô) thì lấy thêm một tầng.
 * Phải là phần lớn, vì chỉ một ô như vậy thường là sót một vạch dọc chứ không phải ô gộp.
 * @param cells  các ô kín của bảng
 * @param near   lệch không quá chừng này px thì coi là cùng một đường
 * @returns      v của đáy header
 */
function findHeaderBottom(cells: readonly Range[], near: number): number {
  const top = Math.min(...cells.map((cell) => cell.v0));
  let bottom = Math.max(...cells.filter((cell) => cell.v0 - top < near).map((cell) => cell.v1));
  const totalWidth = (picked: readonly { cell: Range }[]) => picked.reduce((sum, { cell }) => sum + cell.u1 - cell.u0, 0);
  for (let tier = 0; tier < MAX_HEADER_TIERS; tier++) {
    const lastTier = cells
      .filter((cell) => Math.abs(cell.v1 - bottom) < near)
      .map((cell) => {
        const below = cells.filter((other) => {
          const center = middle(other.u0, other.u1);
          return Math.abs(other.v0 - cell.v1) < near && center > cell.u0 && center < cell.u1;
        });
        return { cell, below };
      });
    const merged = lastTier.filter(({ below }) => below.length >= 2);
    if (!merged.length || totalWidth(merged) <= totalWidth(lastTier) / 2) break;
    bottom = Math.min(...merged.flatMap(({ below }) => below).map((cell) => cell.v1));
  }
  return bottom;
}

/**
 * Các vùng bảng của trang.
 * @param mask        mặt nạ đường kẻ theo hướng đọc, trên 127 là kẻ
 * @param letterSize  cỡ chữ của trang (px)
 * @returns           các bảng; mặt nạ đã thu nhỏ SHRINK lần, để dò đường kẻ của ô hở
 */
export function findTables(mask: Plane, letterSize: number): { tables: Table[]; smallMask: Plane } {
  const smallMask = shrink(mask);
  const { ids, regions } = findRegions(smallMask);

  // Gom ô kín theo cụm đường kẻ: đường nằm ngay trên điểm trên cùng của ô
  const cellsByRule = new Map<number, Point[][]>();
  for (const region of regions) {
    if (region.isRule || region.touchesEdge) continue;
    const ruleId = ids[region.points[0]! - smallMask.width]!;
    const shape = region.points.map((point): Point => [(point % smallMask.width) * SHRINK, Math.floor(point / smallMask.width) * SHRINK]);
    cellsByRule.set(ruleId, [...(cellsByRule.get(ruleId) ?? []), shape]);
  }

  const tables = [...cellsByRule.values()].flatMap((shapes): Table[] => {
    const slope = median(slopesOf(shapes, letterSize));
    const placed = shapes
      .map((points) => ({ points, range: rangeOf(points, slope) }))
      .filter(({ range }) => Math.min(range.u1 - range.u0, range.v1 - range.v0) >= MIN_CELL * letterSize);
    const cells = placed.map(({ range }) => range);
    if (countApart(cells.map((cell) => [cell.u0, cell.u1])) < 2 || countApart(cells.map((cell) => [cell.v0, cell.v1])) < 2) return [];

    const bounds = boundsOf(cells);
    const headShapes = placed.filter(({ range }) => range.v0 < bounds.v0 + HEAD_DEPTH * letterSize).map(({ points }) => points);
    const headSlopes = slopesOf(headShapes, letterSize);
    const headSlope = headSlopes.length >= 2 ? median(headSlopes) : slope;
    const headerBottom = findHeaderBottom(placed.map(({ points }) => rangeOf(points, headSlope)), SAME_LINE * letterSize);
    return [{ ...bounds, isRuled: true, slope, headSlope, headerBottom, cells }];
  });
  return { tables, smallMask };
}
