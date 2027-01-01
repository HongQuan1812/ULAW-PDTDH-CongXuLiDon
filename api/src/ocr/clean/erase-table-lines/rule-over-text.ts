/* Bỏ khúc kẻ giả đè lên chữ: máy nối vệt thẳng xuyên qua chữ, nhưng chỗ trống cạnh chữ không có mực kẻ. */
import { touches, type GridBar } from './grid-bar';
import { findInkComponents } from './ink-components';
import type { Plane } from './pixel-ops';

/** Nét chữ chạm kẻ: mực chữ liền từ mép kẻ ra ít nhất chừng này cỡ chữ. */
const STROKE_DEPTH = 0.15;

/** Chỗ hở có mực kẻ: đậm từ chừng này lần độ đậm của cả đường (ít nhất MIN_RULE_INK mức xám); tỉ lệ có mực từ nửa tỉ lệ của cả đường (kẻ chấm thì cả đường cũng thưa). */
const RULE_INK = 0.35;
const MIN_RULE_INK = 6;

/** Khúc có mực dưới chừng này coi như giấy trắng. */
const NEARLY_BLANK = 0.1;
/** Kẻ cắt vào chữ: phần chữ ở bên nhỏ hơn còn từ chừng này bề ngang chữ. */
const CUT_PART = 0.1;
/** Khúc còn ít hơn chừng này điểm không vướng chữ (px) thì không đo mực được, chuyển sang xét chỗ hở. */
const MIN_CLEAR = 4;
/** Chỗ hở là quá dài khi hơn 1,5 lần chỗ hở thường gặp của chính đường đó, và hơn 0,15 chữ. */
const LONG_HOLE = 1.5;
const MIN_HOLE = 0.15;

/**
 * Khúc kẻ có cắt vào chữ nào không (khác với chỉ sượt mép hoặc đi giữa hai chữ).
 * @param bar         thanh
 * @param first       đầu khúc, tính từ đầu thanh (px)
 * @param last        cuối khúc
 * @param ink         mực trên ảnh, chưa trừ vệt kẻ, cùng trục với thanh
 * @param letterSize  cỡ chữ (px)
 * @returns           true: có cắt vào chữ
 */
function cutsLetter(bar: GridBar, first: number, last: number, ink: Plane, letterSize: number): boolean {
  // Vùng quanh khúc: mỗi bên 2 chữ, chừa hai đầu cho khỏi dính kẻ vuông góc
  const [left, right] = [Math.max(0, bar.from + first + 5), Math.min(ink.width - 1, bar.from + last - 5)];
  const reach = Math.round(2 * letterSize);
  const middle = [bar.center[first]!, bar.center[last]!];
  const [top, bottom] = [Math.max(0, Math.round(Math.min(...middle) - reach)), Math.min(ink.height - 1, Math.round(Math.max(...middle) + reach))];
  const width = right - left + 1;
  if (width < 4) return false;
  const pixels = new Uint8Array(width * (bottom - top + 1));
  for (let y = top; y <= bottom; y++) pixels.set(ink.pixels.subarray(y * ink.width + left, y * ink.width + right + 1), (y - top) * width);
  const blobs = findInkComponents({ pixels, width, height: bottom - top + 1 });
  for (let id = 0; id < blobs.count; id++) {
    // Mẩu vụn, hoặc cụm chạy suốt khúc (chính là kẻ thật): không phải chữ
    if (blobs.area[id]! < 12 || blobs.maxX[id]! - blobs.minX[id]! + 1 >= 0.9 * width) continue;
    let [above, below, touches] = [0, 0, false];
    for (let run = blobs.firstRun[id]!; run < blobs.firstRun[id + 1]!; run++) {
      for (const x of [blobs.runFrom[run]!, blobs.runTo[run]!]) {
        const shift = blobs.runY[run]! + top - bar.center[Math.min(bar.center.length - 1, x + left - bar.from)]!;
        above = Math.max(above, -shift);
        below = Math.max(below, shift);
        if (Math.abs(shift) <= 1.5) touches = true;
      }
    }
    if (touches && Math.min(above, below) >= 3 && Math.min(above, below) >= CUT_PART * (above + below)) return true;
  }
  return false;
}

/**
 * Chuẩn bị đo mực kẻ ở những chỗ không vướng chữ.
 * @param bar         thanh
 * @param touched     từng điểm dọc thanh: có chạm chữ không
 * @param letterSize  cỡ chữ (px)
 * @returns           hàm đo một khúc (đầu, cuối tính từ đầu thanh): touches là khúc có chạm chữ; clear là số điểm trống đo được; inkLevel là mức đậm coi là có mực; ink là tỉ lệ chỗ trống có mực kẻ; blank là khúc trắng hơn hẳn cả đường (chữ phủ kín, không còn chỗ trống để đo thì không tính là trắng)
 */
function inkBesideText(bar: GridBar, touched: boolean[], letterSize: number) {
  const near = Math.max(2, Math.round(0.1 * letterSize));
  const free = touched.map((_, at) => !touched.slice(Math.max(0, at - near), at + near + 1).some(Boolean));
  const levels = Array.from(bar.darkness).filter((_, at) => free[at]).sort((a, b) => a - b);
  const inkLevel = Math.max(MIN_RULE_INK, RULE_INK * (levels[Math.floor(levels.length * 0.75)] ?? 0));
  const inkPart = levels.filter((level) => level >= inkLevel).length / Math.max(1, levels.length);
  return (first: number, last: number) => {
    let [hits, clear, inked] = [0, 0, 0];
    for (let at = first; at <= last; at++) {
      if (touched[at]) hits++;
      if (free[at] && at > first + 2 && at < last - 2) { clear++; if (bar.darkness[at]! >= inkLevel) inked++; }
    }
    const ink = inked / Math.max(1, clear);
    return { touches: hits >= 2, clear, inkLevel, ink, blank: hits >= 2 && clear >= MIN_CLEAR && ink < 0.5 * inkPart };
  };
}

/**
 * Độ dài các chỗ hở (không có mực) dọc theo thanh.
 * @param bar       thanh
 * @param first     điểm đầu, tính từ đầu thanh (px)
 * @param last      điểm cuối
 * @param inkLevel  mức đậm coi là có mực
 * @param skipped   điểm nào không xét (cắt đôi chỗ hở)
 * @returns         độ dài từng chỗ hở (px)
 */
function findHoles(bar: GridBar, first: number, last: number, inkLevel: number, skipped: (at: number) => boolean = () => false): number[] {
  const holes: number[] = [];
  let length = 0;
  for (let at = first; at <= last + 1; at++) {
    if (at <= last && !skipped(at) && bar.darkness[at]! < inkLevel) { length++; continue; }
    if (length) holes.push(length);
    length = 0;
  }
  return holes;
}

/**
 * Khúc bị chữ phủ gần kín có chỗ hở dài hơn hẳn chỗ hở thường gặp của chính đường đó không. Nét chữ chỉ thêm mực, nên chỗ trắng dài là bằng chứng không có kẻ.
 * @param bar         thanh
 * @param touched     từng điểm dọc thanh: có chạm chữ không
 * @param first       đầu khúc, tính từ đầu thanh (px)
 * @param last        cuối khúc
 * @param inkLevel    mức đậm coi là có mực
 * @param letterSize  cỡ chữ (px)
 * @returns           true: hở quá dài, không phải kẻ thật
 */
function hasLongHole(bar: GridBar, touched: boolean[], first: number, last: number, inkLevel: number, letterSize: number): boolean {
  const kept = (at: number) => bar.spans.some(([start, end]) => bar.from + at >= start && bar.from + at <= end);
  const usual = findHoles(bar, 0, bar.center.length - 1, inkLevel, (at) => touched[at]! || !kept(at)).sort((a, b) => a - b);
  const usualHole = Math.max(1, usual[Math.floor(0.9 * (usual.length - 1))] ?? 0);
  const longest = Math.max(0, ...findHoles(bar, first + 2, last - 2, inkLevel));
  return longest > LONG_HOLE * usualHole && longest > MIN_HOLE * letterSize;
}

/**
 * Bỏ khúc kẻ (từ chỗ cắt này tới chỗ cắt kế) đè chữ mà trên giấy không có mực kẻ. Hỏi hai cách, một cách bảo bỏ là bỏ:
 * - chỉ nhìn nét chữ sát kẻ: khúc trắng thì bỏ;
 * - nhìn thêm vùng chữ đã loang (nét chữ nằm ngay trên vệt kẻ đã bị coi là vệt kẻ): khúc trắng hẳn thì bỏ, còn mực lưng chừng thì chỉ bỏ khi kẻ cắt vào chữ.
 * Kẻ dọc bị chữ phủ gần kín, không còn chỗ trống để đo: xét chỗ hở (hasLongHole). Kẻ ngang thì không, vì bỏ nhầm nhiều hơn bỏ đúng.
 * Ghi vào bar.spans.
 * @param bar         thanh đã gọt xong
 * @param others      các thanh vuông góc giữ lại
 * @param strokes     nét chữ chưa loang, cùng trục với thanh
 * @param pageInk     mực trên ảnh, chưa trừ vệt kẻ, cùng trục với thanh
 * @param letterSize  cỡ chữ (px)
 * @param isDown      thanh là kẻ dọc
 */
export function dropOverText(bar: GridBar, others: GridBar[], strokes: Plane, pageInk: Plane, letterSize: number, isDown: boolean): void {
  const depth = Math.max(3, Math.round(STROKE_DEPTH * letterSize));
  const steps = Array.from({ length: depth }, (_, step) => step + 1);
  const isInk = (x: number, y: number) => y >= 0 && y < strokes.height && strokes.pixels[y * strokes.width + x]! > 0;
  const byStrokes = Array.from(bar.center, (center, at) => {
    const [top, bottom] = [Math.round(center - bar.above), Math.round(center + bar.below)];
    return steps.every((step) => isInk(bar.from + at, top - step)) || steps.every((step) => isInk(bar.from + at, bottom + step));
  });
  const besideStrokes = inkBesideText(bar, byStrokes, letterSize);
  const byZones = byStrokes.map((touched, at) => touched || (bar.letters[at] ?? 0) > 0);
  const besideZones = inkBesideText(bar, byZones, letterSize);

  const crossings = touches(bar, others, letterSize);
  const spans: [number, number][] = [];
  for (const [start, end] of bar.spans) {
    const inside = crossings.filter(({ along }) => along > start + 0.5 * letterSize && along < end - 0.5 * letterSize);
    const head = crossings.find(({ along }) => Math.abs(along - start) <= 0.5 * letterSize);
    const tail = crossings.findLast(({ along }) => Math.abs(along - end) <= 0.5 * letterSize);
    // Khúc tính từ hết bề dày kẻ vuông góc này tới đầu bề dày kẻ kế
    const stops = [...(head ? [head] : []), ...inside, ...(tail ? [tail] : [])];
    const froms = [...(head ? [] : [start]), ...stops.map(({ along, other }) => along + other.below + 1)];
    const tos = [...stops.slice(head ? 1 : 0).map(({ along, other }) => along - other.above - 1), ...(tail ? [] : [end])];
    let open = start;
    tos.forEach((to, index) => {
      const from = froms[index]!;
      const [first, last] = [Math.max(0, Math.round(from - bar.from)), Math.min(bar.center.length - 1, Math.round(to - bar.from))];
      const zones = besideZones(first, last);
      if (!zones.touches) return;
      const isHollow = isDown && zones.clear < MIN_CLEAR && hasLongHole(bar, byZones, first, last, zones.inkLevel, letterSize);
      const isFalse = isHollow || besideStrokes(first, last).blank || (zones.blank && (zones.ink < NEARLY_BLANK || cutsLetter(bar, first, last, pageInk, letterSize)));
      if (!isFalse) return;
      if (from - 1 > open) spans.push([open, from - 1]);
      open = to + 1;
    });
    if (open < end) spans.push([open, end]);
  }
  bar.spans = spans;
}
