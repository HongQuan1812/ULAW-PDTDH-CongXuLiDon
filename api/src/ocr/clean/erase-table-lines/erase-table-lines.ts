/* Xóa đường kẻ bảng khỏi ảnh xám, giữ nét chữ (Tesseract bỏ sót chữ trong ô kẻ). Các bước:
   1 tách mực, đo cỡ chữ (letter-zones) · 2 lọc cạnh, giữ vệt thẳng theo hai chiều (rule-traces) · 3 tìm vùng chữ (letter-zones)
   · 4 ghép vệt thành thanh kẻ (rule-bars) · 5 chọn đoạn là cạnh ô bảng (rule-grid) · 6 tô đoạn đó bằng màu giấy sát bên.
   Tính nặng, chiếm CPU vài giây: máy chủ gọi qua erase-table-lines-in-worker.ts, không gọi thẳng. */
import { findInkComponents } from './ink-components';
import { findLetterZones, findPageInk, inkOnTraces } from './letter-zones';
import { median } from './number-stats';
import { closeSquare, median5, subtractPaper, transpose, type Plane } from './pixel-ops';
import { findBars, readAlong, type RuleBar } from './rule-bars';
import { selectGrid, type GridBar } from './rule-grid';
import { findLineEdges, traceLines } from './rule-traces';

/** Kết quả tìm vệt thẳng theo một chiều; mọi ảnh cùng trục với chiều đó. */
interface DirectionTraces {
  /** Vệt dài: khung bảng */
  long: Plane;
  /** Vệt ngắn hơn: cạnh ô nhỏ, lẫn nét chữ */
  short: Plane;
  /** Mực nằm trên cả hai loại vệt */
  ink: Plane;
}

/**
 * Tìm vệt thẳng nằm ngang của ảnh.
 * @param gray        ảnh xám, đã đổi trục nếu tìm đường kẻ dọc
 * @param darkness    độ đậm so với nền, cùng trục
 * @param letterSize  cỡ chữ (px)
 * @returns           vệt dài, vệt ngắn, mực trên vệt
 */
function traceDirection(gray: Plane, darkness: Plane, letterSize: number): DirectionTraces {
  const edges = findLineEdges(gray, letterSize);
  const long = traceLines(edges, letterSize, { length: Math.trunc(Math.max(60, letterSize * 6)) | 1, minFill: 0.85, minRatio: 2.5 });
  const short = traceLines(edges, letterSize, { length: Math.trunc(Math.max(21, letterSize * 2)) | 1, minFill: 0.9, minRatio: 2 });
  const both: Plane = { ...long, pixels: long.pixels.map((traced, index) => traced | short.pixels[index]!) };
  return { long, short, ink: inkOnTraces(both, darkness, letterSize) };
}

/**
 * Ghép vệt theo một chiều thành thanh kẻ dài và ngắn.
 * @param traces      vệt thẳng
 * @param darkness    độ đậm so với nền giấy sát bên, cùng trục
 * @param letters     vùng chữ, cùng trục
 * @param letterSize  cỡ chữ (px)
 * @returns           các thanh; không có thanh dài (không có bảng): rỗng
 */
function findGridBars(traces: DirectionTraces, darkness: Plane, letters: Plane, letterSize: number): GridBar[] {
  const longBars = findBars(findInkComponents(traces.long), () => true, darkness, letterSize);
  if (!longBars.length) return [];

  // Vệt ngắn nằm phần lớn trên thanh dài thì đã tính rồi
  const covered = new Uint8Array(darkness.pixels.length);
  const reach = Math.trunc(letterSize * 0.3);
  for (const bar of longBars) {
    bar.center.forEach((center, at) => {
      for (let shift = -reach; shift <= reach; shift++) {
        const y = Math.min(darkness.height - 1, Math.max(0, Math.round(center + shift)));
        covered[y * darkness.width + bar.from + at] = 1;
      }
    });
  }
  const shortTraces = findInkComponents(traces.short);
  const isNew = (id: number) => {
    if (shortTraces.maxX[id]! - shortTraces.minX[id]! + 1 < 1.8 * letterSize) return false;
    let hidden = 0;
    for (let run = shortTraces.firstRun[id]!; run < shortTraces.firstRun[id + 1]!; run++) {
      const row = shortTraces.runY[run]! * darkness.width;
      for (let x = shortTraces.runFrom[run]!; x <= shortTraces.runTo[run]!; x++) hidden += covered[row + x]!;
    }
    return hidden < 0.5 * shortTraces.area[id]!;
  };

  // Thanh ngắn không dày hơn thanh dài thường gặp
  const maxAbove = median(longBars.map((bar) => bar.above));
  const maxBelow = median(longBars.map((bar) => bar.below));
  const shortBars = findBars(shortTraces, isNew, darkness, letterSize * 0.6).map((bar) => ({
    ...bar,
    above: Math.min(bar.above, maxAbove),
    below: Math.min(bar.below, maxBelow),
  }));

  const averageAlong = (plane: Plane, bar: RuleBar) => {
    const rows = [-1, 0, 1].map((shift) => readAlong(plane, bar.from, bar.center, shift));
    return rows[0]!.map((level, at) => (level + rows[1]![at]! + rows[2]![at]!) / 3);
  };
  const toGridBar = (bar: RuleBar, long: boolean): GridBar => {
    return { ...bar, long, darkness: averageAlong(darkness, bar), letters: averageAlong(letters, bar), spans: [] };
  };
  return [...longBars.map((bar) => toGridBar(bar, true)), ...shortBars.map((bar) => toGridBar(bar, false))];
}

/**
 * Tô các đoạn kẻ bằng màu giấy sát trên hoặc sát dưới, bên nào sáng hơn; cả hai cùng tối là nét chữ xuyên qua nên nét được nối liền.
 * Sửa thẳng trên ảnh.
 * @param gray  ảnh xám, cùng trục với các thanh
 * @param bars  các thanh có đoạn cần xóa
 */
function paintOver({ pixels, width, height }: Plane, bars: GridBar[]): void {
  /** Trung bình tối đa hai điểm trên một cột, từ hàng first tới last; không có điểm nào: -1 */
  const paperLevel = (x: number, first: number, last: number) => {
    let [sum, count] = [0, 0];
    for (let y = Math.max(0, first); y <= Math.min(height - 1, last); y++, count++) sum += pixels[y * width + x]!;
    return count ? sum / count : -1;
  };
  for (const bar of bars) {
    const columns = new Set<number>();
    for (const [start, end] of bar.spans) {
      for (let x = Math.max(0, Math.round(start)); x <= Math.min(width - 1, Math.round(end)); x++) columns.add(x);
    }
    for (const x of columns) {
      const center = bar.center[Math.min(bar.to, Math.max(bar.from, x)) - bar.from]!;
      const top = Math.max(0, Math.round(center - bar.above));
      const bottom = Math.min(height - 1, Math.round(center + bar.below));
      const paper = Math.max(paperLevel(x, top - 2, top - 1), paperLevel(x, bottom + 1, bottom + 2));
      if (paper < 0) continue;
      for (let y = top; y <= bottom; y++) pixels[y * width + x] = paper;
    }
  }
}

/**
 * Đánh dấu các đoạn kẻ sẽ xóa lên mặt nạ (đúng phần paintOver tô). Sửa thẳng trên mặt nạ.
 * @param mask  mặt nạ 0 / 1, cùng trục với các thanh
 * @param bars  các thanh có đoạn cần xóa
 */
function markBars({ pixels, width, height }: Plane, bars: GridBar[]): void {
  for (const bar of bars) {
    for (const [start, end] of bar.spans) {
      for (let x = Math.max(0, Math.round(start)); x <= Math.min(width - 1, Math.round(end)); x++) {
        const center = bar.center[Math.min(bar.to, Math.max(bar.from, x)) - bar.from]!;
        const top = Math.max(0, Math.round(center - bar.above));
        const bottom = Math.min(height - 1, Math.round(center + bar.below));
        for (let y = top; y <= bottom; y++) pixels[y * width + x] = 1;
      }
    }
  }
}

/** Kết quả xóa kẻ kèm hai mặt nạ (0 / 1, cùng cỡ ảnh) để dùng lại về sau. */
export interface ErasedWithMasks {
  erased: Plane;
  /** Vùng chữ (findLetterZones) */
  letters: Plane;
  /** Đường kẻ bảng đã xóa */
  grid: Plane;
}

/**
 * Xóa đường kẻ bảng, trả kèm mặt nạ vùng chữ và mặt nạ đường kẻ.
 * @param gray  ảnh xám đã làm phẳng nền, chữ đã về cỡ chuẩn
 * @returns     ảnh mới cùng cỡ (ảnh không có bảng thì giống hệt), hai mặt nạ
 */
export function eraseRulesWithMasks(gray: Plane): ErasedWithMasks {
  const { width, height } = gray;
  const turnedGray = transpose(gray);

  // Vệt thẳng theo hai chiều, vùng chữ
  const pageInk = findPageInk(gray);
  const { letterSize } = pageInk;
  const across = traceDirection(gray, pageInk.darkness, letterSize);
  const down = traceDirection(turnedGray, transpose(pageInk.darkness), letterSize);
  const letters = findLetterZones(pageInk, across.ink, transpose(down.ink));

  // Độ đậm so với nền giấy sát bên từng nét, để dò tim và bề dày thanh
  const paper = median5(closeSquare(gray, Math.trunc(letterSize * 3) | 1));
  const darkness: Plane = { width, height, pixels: subtractPaper(paper.pixels, gray.pixels) };

  const horizontalBars = findGridBars(across, darkness, letters, letterSize);
  const verticalBars = findGridBars(down, transpose(darkness), transpose(letters), letterSize);
  const grid = selectGrid(horizontalBars, verticalBars, width, height, letterSize);
  const gridMask: Plane = { width, height, pixels: new Uint8Array(width * height) };
  if (!grid.horizontal.length && !grid.vertical.length) return { erased: { ...gray, pixels: gray.pixels.slice() }, letters, grid: gridMask };

  // Tô đường ngang trên ảnh, rồi đổi trục tô đường dọc
  const erased: Plane = { ...gray, pixels: gray.pixels.slice() };
  paintOver(erased, grid.horizontal);
  markBars(gridMask, grid.horizontal);
  const turnedErased = transpose(erased);
  paintOver(turnedErased, grid.vertical);
  const turnedMask = transpose(gridMask);
  markBars(turnedMask, grid.vertical);
  return { erased: transpose(turnedErased), letters, grid: transpose(turnedMask) };
}

/** Ảnh đã xóa kẻ, kèm mặt nạ đường kẻ đã xóa (1 là kẻ): tách ô (ai-vietocr) dùng kẻ làm ranh giới vùng. */
export interface ErasedWithGrid {
  erased: Plane;
  grid: Plane;
}

/**
 * Xóa đường kẻ bảng, trả kèm mặt nạ đường kẻ (bỏ mặt nạ vùng chữ cho nhẹ khi gửi giữa hai luồng).
 * @param gray  ảnh xám đã làm phẳng nền, chữ đã về cỡ chuẩn
 * @returns     ảnh đã xóa kẻ, mặt nạ đường kẻ
 */
export function eraseRulesWithGrid(gray: Plane): ErasedWithGrid {
  const { erased, grid } = eraseRulesWithMasks(gray);
  return { erased, grid };
}
