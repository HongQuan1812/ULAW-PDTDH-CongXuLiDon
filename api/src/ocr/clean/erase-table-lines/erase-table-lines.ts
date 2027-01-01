/* Xóa đường kẻ bảng khỏi ảnh xám, giữ nét chữ (kẻ dính vào chữ thì máy đọc sai). Các bước:
   0 làm mịn nền chấm trên bản sao dùng để tìm kẻ (smooth-dots) · 1 tách mực, đo cỡ chữ (letter-zones, letter-size) · 2 lọc cạnh, giữ vệt thẳng theo hai chiều (rule-traces)
   · 3 tìm vùng chữ (letter-zones) · 4 ghép vệt thành thanh kẻ (rule-bars) · 5 chọn đoạn là kẻ của bảng (rule-grid, rule-ends, rule-over-text) · 6 tô đoạn đó bằng màu giấy sát bên.
   Cách này là bản 12 trong experiments/table-grid/README.md.
   Tính nặng, chiếm CPU vài giây: máy chủ gọi qua erase-table-lines-in-worker.ts, không gọi thẳng. */
import { NO_BORDER, type PageBorder } from './blank-border';
import type { GridBar } from './grid-bar';
import { findInkComponents } from './ink-components';
import { findLetterZones, findPageInk, inkOnTraces } from './letter-zones';
import { median } from './number-stats';
import { closeSquare, median5, subtractPaper, transpose, type Plane } from './pixel-ops';
import { findBars, readAlong, type RuleBar } from './rule-bars';
import { selectGrid } from './rule-grid';
import { findLineEdges, traceLines } from './rule-traces';
import { smoothDots } from './smooth-dots';

/** Kết quả tìm vệt thẳng theo một chiều; mọi ảnh cùng trục với chiều đó. */
interface DirectionTraces {
  /** Vệt dài: khung bảng */
  long: Plane;
  /** Vệt ngắn hơn: cạnh ô nhỏ, lẫn nét chữ */
  short: Plane;
  /** Mực nằm trên vệt dài: không tính là chữ. Vệt ngắn chưa chắc là kẻ nên không tính */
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
  return { long, short, ink: inkOnTraces(long, darkness, letterSize) };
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
  const longBars = findBars(findInkComponents(traces.long), () => true, darkness, letters, letterSize);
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
  const shortBars = findBars(shortTraces, isNew, darkness, letters, letterSize * 0.6).map((bar) => ({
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

/** Ảnh đã xóa kẻ, kèm mặt nạ đường kẻ đã xóa (1 là kẻ): tách ô (ai-vietocr), tìm bảng dùng kẻ làm ranh giới. */
export interface ErasedWithGrid {
  erased: Plane;
  grid: Plane;
}

/**
 * Xóa đường kẻ bảng, trả kèm mặt nạ đường kẻ.
 * @param page    ảnh xám đã làm phẳng nền, chữ đã về cỡ chuẩn
 * @param border  viền trơn quanh ảnh (blankBorder)
 * @returns       ảnh mới cùng cỡ (ảnh không có bảng thì giống hệt), mặt nạ đường kẻ
 */
export function eraseRulesWithGrid(page: Plane, border: PageBorder = NO_BORDER): ErasedWithGrid {
  const { width, height } = page;
  // Chỉ tìm kẻ trên ảnh đã làm mịn nền chấm; xóa kẻ thì trên ảnh gốc
  const gray = smoothDots(page);

  // Vệt thẳng theo hai chiều, vùng chữ
  const pageInk = findPageInk(gray);
  const { ink, letterSize } = pageInk;
  const across = traceDirection(gray, pageInk.darkness, letterSize);
  const down = traceDirection(transpose(gray), transpose(pageInk.darkness), letterSize);
  const letters = findLetterZones(pageInk, across.ink, transpose(down.ink));

  // Độ đậm so với nền giấy sát bên từng nét, để dò tim và bề dày thanh
  const paper = median5(closeSquare(gray, Math.trunc(letterSize * 3) | 1));
  const darkness: Plane = { width, height, pixels: subtractPaper(paper.pixels, gray.pixels) };

  const horizontalBars = findGridBars(across, darkness, letters.zones, letterSize);
  const verticalBars = findGridBars(down, transpose(darkness), transpose(letters.zones), letterSize);
  const bars = selectGrid(horizontalBars, verticalBars, { ...letters, ink, border }, letterSize);

  // Tô đường ngang trên ảnh, rồi đổi trục tô đường dọc
  const erased: Plane = { width, height, pixels: new Uint8Array(page.pixels) };
  const grid: Plane = { width, height, pixels: new Uint8Array(width * height) };
  if (!bars.horizontal.length && !bars.vertical.length) return { erased, grid };
  paintOver(erased, bars.horizontal);
  markBars(grid, bars.horizontal);
  const [turnedErased, turnedGrid] = [transpose(erased), transpose(grid)];
  paintOver(turnedErased, bars.vertical);
  markBars(turnedGrid, bars.vertical);
  return { erased: transpose(turnedErased), grid: transpose(turnedGrid) };
}
