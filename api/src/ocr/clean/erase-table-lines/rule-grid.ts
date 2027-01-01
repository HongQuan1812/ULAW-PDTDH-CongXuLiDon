/* Lưới bảng: trong các thanh kẻ tìm được, chọn thanh là kẻ của bảng, theo cách các thanh xếp với nhau (thẳng đầu, cách đều, chạm nhau).
   Gọt hai đầu ở rule-ends.ts, bỏ khúc kẻ giả đè chữ ở rule-over-text.ts. Cách chọn các mức: experiments/table-grid/README.md, bản 12. */
import type { PageBorder } from './blank-border';
import { END_SHIFT, LEAN, STACK_FAR, crossing, touches, type GridBar } from './grid-bar';
import type { LetterZones } from './letter-zones';
import { transpose, type Plane } from './pixel-ops';
import { centerAt } from './rule-bars';
import { squareUp } from './rule-ends';
import { dropOverText } from './rule-over-text';

/** Những gì cần biết về ảnh để chọn kẻ; mọi mặt nạ theo trục ảnh gốc. */
export interface GridPage extends LetterZones {
  /** Mực trên ảnh, chưa trừ vệt kẻ */
  ink: Plane;
  border: PageBorder;
}

/** Gạch chân: hai đầu lệch hai đầu dòng chữ không quá chừng này (chữ). */
const TEXT_END = 1.5;

/**
 * Thanh ngang có phải gạch chân: chữ nằm sát ngay trên, dài gần bằng dòng chữ đó.
 * @param bar         thanh ngang (đã biết là không chạm kẻ dọc nào)
 * @param letters     vùng chữ
 * @param letterSize  cỡ chữ (px)
 * @returns           true: gạch chân
 */
function isUnderline(bar: GridBar, letters: Plane, letterSize: number): boolean {
  const margin = Math.round(4 * letterSize);
  const [first, last] = [Math.max(0, bar.from - margin), Math.min(letters.width - 1, bar.to + margin)];
  const hasText = (x: number) => {
    const bottom = Math.round(centerAt(bar, x) - bar.above - 1);
    for (let y = Math.max(0, Math.round(bottom - 0.8 * letterSize)); y <= bottom; y++) if (letters.pixels[y * letters.width + x]) return true;
    return false;
  };
  // Dòng chữ: các chỗ có chữ cách nhau không quá TEXT_END, lấy dòng phủ lên thanh nhiều nhất
  const lines: { from: number; to: number; count: number }[] = [];
  for (let x = first; x <= last; x++) {
    if (!hasText(x)) continue;
    const inside = x >= bar.from && x <= bar.to ? 1 : 0;
    const line = lines.at(-1);
    if (line && x - line.to <= TEXT_END * letterSize) [line.to, line.count] = [x, line.count + inside];
    else lines.push({ from: x, to: x, count: inside });
  }
  const text = lines.sort((a, b) => b.count - a.count)[0];
  if (!text || text.count < 0.6 * (bar.to - bar.from + 1)) return false;
  return Math.abs(text.from - bar.from) <= TEXT_END * letterSize && Math.abs(text.to - bar.to) <= TEXT_END * letterSize;
}

/**
 * Thanh nằm quá nửa trên vùng chữ (nét chữ).
 * @param bar  thanh
 * @returns    true: nét chữ
 */
function onLetters(bar: GridBar): boolean {
  return bar.letters.reduce((sum, letter) => sum + letter, 0) > 0.5 * bar.letters.length;
}

/**
 * Hai đầu thanh đều chạm một thanh vuông góc.
 * @param bar         thanh ngắn
 * @param others      các thanh vuông góc
 * @param letterSize  cỡ chữ (px)
 * @returns           true: cả hai đầu đều chạm
 */
function reachesBoth(bar: GridBar, others: GridBar[], letterSize: number): boolean {
  const at = touches(bar, others, letterSize);
  return at.length > 1 && at[0]!.along <= bar.from + letterSize && at.at(-1)!.along >= bar.to - letterSize;
}

/** Hai kẻ ngang thành hai hàng của bảng: cách nhau từ chừng này (chữ). */
const STACK_NEAR = 1;

/**
 * Hai thanh ngang có xếp chồng và thẳng hai đầu không (hai hàng của một bảng).
 * @param a           thanh thứ nhất
 * @param b           thanh thứ hai
 * @param letterSize  cỡ chữ (px)
 * @returns           true: thẳng cả hai đầu
 */
function isStacked(a: GridBar, b: GridBar, letterSize: number): boolean {
  const middle = (Math.max(a.from, b.from) + Math.min(a.to, b.to)) / 2;
  const apart = Math.abs(centerAt(a, middle) - centerAt(b, middle));
  if (apart < STACK_NEAR * letterSize) return false;
  const shift = END_SHIFT * letterSize + LEAN * Math.min(apart, STACK_FAR * letterSize);
  return Math.abs(a.from - b.from) <= shift && Math.abs(a.to - b.to) <= shift;
}

/**
 * Thanh ngang có cách đều các kẻ của bảng ngay sát nó không: khoảng tới kẻ gần nhất bằng khoảng giữa hai kẻ kế tiếp cùng phía.
 * @param bar         thanh đang xét
 * @param rows        các kẻ ngang của bảng
 * @param letterSize  cỡ chữ (px)
 * @returns           true: cách đều
 */
function isEvenlySpaced(bar: GridBar, rows: GridBar[], letterSize: number): boolean {
  const middle = (bar.from + bar.to) / 2;
  const slack = END_SHIFT * letterSize;
  const gaps = rows
    .filter((row) => row !== bar && row.from <= bar.from + slack && row.to >= bar.to - slack)
    .map((row) => centerAt(row, middle) - centerAt(bar, middle));
  return [gaps.filter((gap) => gap < 0).map((gap) => -gap), gaps.filter((gap) => gap > 0)].some((side) => {
    const [near, next] = side.sort((a, b) => a - b);
    return near !== undefined && next !== undefined && near >= STACK_NEAR * letterSize && Math.abs(next - 2 * near) <= Math.max(0.15 * near, 0.3 * letterSize);
  });
}

/** Khung có chia cột: ít nhất chừng này kẻ dọc cùng cắt cả hai kẻ ngang (khung mộc chỉ có 2). */
const FRAME_COLUMNS = 3;

/**
 * Hai kẻ ngang có cùng bị ít nhất 3 kẻ dọc cắt qua không (bảng ít kẻ ngang).
 * @param a           kẻ ngang thứ nhất
 * @param b           kẻ ngang thứ hai
 * @param down        các thanh dọc dài
 * @param letterSize  cỡ chữ (px)
 * @returns           true: là hai kẻ ngang của một bảng
 */
function isFrame(a: GridBar, b: GridBar, down: GridBar[], letterSize: number): boolean {
  const onB = touches(b, down, letterSize).map(({ other }) => other);
  let count = 0;
  let last = -Infinity;
  for (const { along, other } of touches(a, down, letterSize)) {
    const [low, high] = [centerAt(a, along), centerAt(b, crossing(b, other).along)];
    // Hai thanh dọc sát nhau (kẻ đôi, một kẻ đứt khúc) chỉ tính một; hai kẻ ngang phải cách nhau
    if (!onB.includes(other) || Math.abs(low - high) < STACK_NEAR * letterSize || along - last < STACK_NEAR * letterSize) continue;
    [count, last] = [count + 1, along];
  }
  return count >= FRAME_COLUMNS;
}

/**
 * Kẻ chính thuộc bảng: kẻ ngang thẳng đầu với ít nhất 2 kẻ ngang khác, hoặc cùng một kẻ ngang khác bị 3 kẻ dọc cắt qua, hoặc chạm 2 kẻ dọc của bảng, hoặc cách đều các kẻ của bảng sát nó; kẻ dọc chạm ít nhất 2 kẻ ngang của bảng.
 * @param across      các thanh ngang dài
 * @param down        các thanh dọc dài
 * @param shortDown   các thanh dọc ngắn không nằm trên chữ
 * @param letterSize  cỡ chữ (px)
 * @returns           các thanh thuộc bảng
 */
function pickTable(across: GridBar[], down: GridBar[], shortDown: GridBar[], letterSize: number): { across: GridBar[]; down: GridBar[] } {
  const rows = new Set(across.filter((bar) => across.filter((other) => other !== bar && isStacked(bar, other, letterSize)).length >= 2 || across.some((other) => other !== bar && isFrame(bar, other, down, letterSize))));
  const columns = new Set<GridBar>();
  const edges = new Set<GridBar>();
  for (let before = -1; before !== rows.size + columns.size + edges.size; ) {
    before = rows.size + columns.size + edges.size;
    for (const bar of shortDown) if (reachesBoth(bar, [...rows], letterSize)) edges.add(bar);
    for (const bar of down) if (touches(bar, [...rows], letterSize).length >= 2) columns.add(bar);
    for (const bar of across) if (touches(bar, [...columns, ...edges], letterSize).length >= 2 || isEvenlySpaced(bar, [...rows], letterSize)) rows.add(bar);
  }
  return { across: [...rows], down: [...columns] };
}

/**
 * Kẻ dọc lạc loài: chỉ dài một hàng của bảng nhiều hàng, cùng hàng không có kẻ dọc nào khác, trên dưới đúng vị trí đó cũng không.
 * @param bar         kẻ dọc đang xét
 * @param down        các kẻ dọc của bảng
 * @param across      các kẻ ngang của bảng
 * @param letterSize  cỡ chữ (px)
 * @returns           true: lạc loài
 */
function isStray(bar: GridBar, down: GridBar[], across: GridBar[], letterSize: number): boolean {
  const at = touches(bar, across, letterSize);
  const [top, bottom] = [at[0], at.at(-1)];
  if (!top || !bottom || at.length > 2) return false;
  const middle = (top.along + bottom.along) / 2;
  const place = centerAt(bar, middle);
  // Bảng chỉ có một hàng ở chỗ này thì kẻ dọc một hàng là bình thường
  if (across.filter((row) => row.from <= place && row.to >= place).length <= 2) return false;
  const [left, right] = [Math.max(top.other.from, bottom.other.from) - letterSize, Math.min(top.other.to, bottom.other.to) + letterSize];
  return !down.some((other) => {
    if (other === bar) return false;
    const beside = other.from <= middle && other.to >= middle && centerAt(other, middle) >= left && centerAt(other, middle) <= right;
    const gap = Math.max(0, other.from - middle, middle - other.to);
    const inLine = gap > 0 && Math.abs(centerAt(other, middle) - place) <= letterSize + LEAN * Math.min(gap, STACK_FAR * letterSize);
    return beside || inLine;
  });
}

/**
 * Chọn các đoạn kẻ của lưới bảng: bỏ gạch chân, nét chữ, kẻ không thuộc bảng nào; gọt hai đầu cho vuông; bỏ khúc đè chữ mà trên giấy không có kẻ.
 * @param horizontal  các thanh ngang
 * @param vertical    các thanh dọc (theo trục đã đổi)
 * @param page        chữ, mực, viền trơn của ảnh
 * @param letterSize  cỡ chữ (px)
 * @returns           các thanh của bảng, đoạn cần xóa ở spans
 */
export function selectGrid(horizontal: GridBar[], vertical: GridBar[], { zones, strokes, ink, border }: GridPage, letterSize: number): { horizontal: GridBar[]; vertical: GridBar[] } {
  // Kẻ dài: bỏ gạch chân, rồi chọn kẻ của bảng
  const allDown = vertical.filter((bar) => bar.long);
  const allAcross = horizontal.filter((bar) => bar.long && (touches(bar, allDown, letterSize).length > 0 || !isUnderline(bar, zones, letterSize)));
  const shortDown = vertical.filter((bar) => !bar.long && !onLetters(bar));
  const { across: longAcross, down: longDown } = pickTable(allAcross, allDown, shortDown, letterSize);

  // Kẻ ngắn: không nằm trên chữ, hai đầu đều chạm kẻ dài của bảng
  const across = [...longAcross, ...horizontal.filter((bar) => !bar.long && !onLetters(bar) && reachesBoth(bar, longDown, letterSize))];
  const allColumns = [...longDown, ...shortDown.filter((bar) => reachesBoth(bar, longAcross, letterSize))];
  const down = allColumns.filter((bar) => !isStray(bar, allColumns, across, letterSize));

  squareUp(across, down, [border.left, zones.width - 1 - border.right], letterSize);
  squareUp(down, across, [border.top, zones.height - 1 - border.bottom], letterSize);
  const [turnedStrokes, turnedInk] = [transpose(strokes), transpose(ink)];
  for (const bar of across) dropOverText(bar, down, strokes, ink, letterSize, false);
  for (const bar of down) dropOverText(bar, across, turnedStrokes, turnedInk, letterSize, true);
  return { horizontal: across, vertical: down };
}
