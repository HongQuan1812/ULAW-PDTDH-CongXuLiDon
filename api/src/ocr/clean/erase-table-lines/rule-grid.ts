/* Lưới bảng: chỉ xóa đoạn kẻ có hai đầu nằm trên đường kẻ vuông góc (cạnh của một ô bảng) và đậm đều suốt đoạn.
   Nét chữ thẳng (chữ in hoa, gạch chân) không nằm giữa hai đường kẻ, hoặc đậm nhạt nhấp nhô, nên không bị xóa. */
import { median } from './number-stats';
import { centerAt, type RuleBar } from './rule-bars';

/** Thanh kẻ kèm số liệu để xét từng đoạn. */
export interface GridBar extends RuleBar {
  /** Thanh dài: khung bảng; thanh ngắn: phải neo vào khung */
  long: boolean;
  /** Độ đậm dọc theo tim */
  darkness: Float64Array;
  /** Phần nằm trong vùng chữ dọc theo tim (0–1) */
  letters: Float64Array;
  /** Các đoạn sẽ xóa [đầu, cuối] */
  spans: [number, number][];
}

/** Điểm nhấp nhô cao nhất vẫn coi là đường kẻ; điểm của đoạn nằm trong vùng chữ; điểm của đoạn không xét được. */
const MAX_WAVE = 0.9;
const LETTER_WAVE = 3;
const UNKNOWN_WAVE = 99;

/** Bộ lọc đo nhấp nhô: đạo hàm của Gaussian (cửa sổ 7, độ nhòe 1,2), chạy dọc theo tim thanh. */
const WAVE_FILTER = (() => {
  const bell = Array.from({ length: 7 }, (_, at) => Math.exp(-((at - 3) ** 2) / (2 * 1.2 ** 2)));
  const total = bell.reduce((sum, weight) => sum + weight, 0);
  return Array.from({ length: 9 }, (_, at) => ((bell[at] ?? 0) - (bell[at - 2] ?? 0)) / 2 / total);
})();

/**
 * Đo độ nhấp nhô đậm nhạt của một đoạn thanh: đường kẻ thì đều, nét chữ cắt ngang thì nhấp nhô.
 * @param bar         thanh
 * @param start       đầu đoạn (px)
 * @param end         cuối đoạn (px)
 * @param letterSize  cỡ chữ (px)
 * @returns           điểm nhấp nhô, càng nhỏ càng giống đường kẻ
 */
function waveScore(bar: GridBar, start: number, end: number, letterSize: number): number {
  const first = Math.round(Math.max(start, bar.from) - bar.from);
  const last = Math.round(Math.min(end, bar.to) - bar.from);
  const whole = bar.darkness.subarray(first, Math.max(first, last + 1));
  if (whole.length < 9 || whole.length < 0.75 * (end - start)) return UNKNOWN_WAVE;

  // Bỏ hai đầu (dính đường kẻ vuông góc); chữ đen cắt qua kẻ mờ không bị tính là nhấp nhô mạnh
  const trim = Math.min(4, Math.floor(whole.length / 6));
  const levels = whole.slice(trim, whole.length - trim);
  const typical = median(levels);
  if (typical < 5) return UNKNOWN_WAVE;
  const capped = levels.map((level) => Math.min(level, typical * 1.2));

  let total = 0;
  for (let at = 0; at < capped.length; at++) {
    let change = 0;
    for (let tap = 0; tap < WAVE_FILTER.length; tap++) {
      change += WAVE_FILTER[tap]! * capped[Math.min(capped.length - 1, Math.max(0, at + tap - 4))]!;
    }
    total += Math.abs(change);
  }
  const score = ((total / capped.length) * letterSize) / typical;

  // Đoạn nằm phần lớn trong vùng chữ là nét chữ, trừ thanh dài đậm rất đều
  const inLetters = bar.letters.subarray(Math.trunc(Math.max(0, start - bar.from)), Math.trunc(Math.max(0, end - bar.from)) + 1);
  const letterPart = inLetters.reduce((sum, part) => sum + part, 0) / inLetters.length;
  return letterPart > 0.5 && (!bar.long || score > 0.4) ? Math.max(score, LETTER_WAVE) : score;
}

/**
 * Chỗ hai thanh vuông góc cắt nhau.
 * @param bar    thanh đang xét
 * @param other  thanh vuông góc
 * @returns      along: vị trí trên thanh đang xét; across: vị trí trên thanh vuông góc
 */
function crossing(bar: GridBar, other: GridBar): { along: number; across: number } {
  let onOther = (other.from + other.to) / 2;
  let across = onOther;
  for (let round = 0; round < 3; round++) {
    across = centerAt(bar, centerAt(other, onOther));
    onOther = Math.min(other.to, Math.max(other.from, across));
  }
  return { along: centerAt(other, onOther), across };
}

/**
 * Tìm các đoạn cần xóa trên một thanh, ghi vào bar.spans.
 * @param bar         thanh đang xét
 * @param frame       các thanh vuông góc đang được coi là khung
 * @param needSpans   true: chỉ neo vào chỗ thanh vuông góc cũng bị xóa; false: neo vào cả thanh
 * @param pageLength  bề dài ảnh theo chiều của thanh (px)
 * @param letterSize  cỡ chữ (px)
 */
function markSpans(bar: GridBar, frame: GridBar[], needSpans: boolean, pageLength: number, letterSize: number): void {
  const tolerance = 1.5 * letterSize;
  const crossings: { along: number; other: GridBar }[] = [];
  for (const other of frame) {
    const { along, across } = crossing(bar, other);
    if (along < bar.from - tolerance || along > bar.to + tolerance || across < other.from - tolerance || across > other.to + tolerance) continue;
    if (needSpans && !other.spans.some(([start, end]) => start - tolerance <= across && across <= end + tolerance)) continue;
    crossings.push({ along, other });
  }
  crossings.sort((a, b) => a.along - b.along);

  // Hai đường kẻ sát nhau (kẻ đôi) tính là một chỗ cắt
  const corners: typeof crossings = [];
  for (const corner of crossings) if (!corners.length || corner.along - corners.at(-1)!.along > 0.8 * letterSize) corners.push(corner);
  bar.spans = [];
  if (!corners.length) return;

  // Từng cạnh ô, xóa lấn hết bề dày hai đường kẻ ở hai đầu
  const candidates = corners.slice(1).map((right, index) => {
    const left = corners[index]!;
    return { start: left.along - left.other.above, end: right.along + right.other.below, scoreStart: left.along, scoreEnd: right.along };
  });
  // Đầu thừa của thanh dài: chỉ xét khi bảng bị cắt ở mép ảnh
  if (bar.long) {
    const [first, last] = [corners[0]!.along, corners.at(-1)!.along];
    if (bar.from < 2 * letterSize && first - bar.from > tolerance) candidates.push({ start: bar.from, end: first, scoreStart: bar.from, scoreEnd: first });
    if (bar.to > pageLength - 2 * letterSize && bar.to - last > tolerance) candidates.push({ start: last, end: bar.to, scoreStart: last, scoreEnd: bar.to });
  }
  for (const { start, end, scoreStart, scoreEnd } of candidates) {
    if (waveScore(bar, scoreStart, scoreEnd, letterSize) <= MAX_WAVE) bar.spans.push([start, end]);
  }
}

/**
 * Chọn các đoạn kẻ của lưới bảng. Ba lượt: lượt đầu neo vào thanh dài, các lượt sau neo vào thanh đã nhận ở lượt trước.
 * @param horizontal  các thanh ngang
 * @param vertical    các thanh dọc (theo trục đã đổi)
 * @param width       bề ngang ảnh (px)
 * @param height      bề cao ảnh (px)
 * @param letterSize  cỡ chữ (px)
 * @returns           các thanh có đoạn cần xóa (spans)
 */
export function selectGrid(
  horizontal: GridBar[],
  vertical: GridBar[],
  width: number,
  height: number,
  letterSize: number,
): { horizontal: GridBar[]; vertical: GridBar[] } {
  let frame = { horizontal: horizontal.filter((bar) => bar.long), vertical: vertical.filter((bar) => bar.long) };
  for (let round = 0; round < 3; round++) {
    for (const bar of horizontal) markSpans(bar, frame.vertical, round > 0, width, letterSize);
    for (const bar of vertical) markSpans(bar, frame.horizontal, round > 0, height, letterSize);
    frame = { horizontal: horizontal.filter((bar) => bar.spans.length), vertical: vertical.filter((bar) => bar.spans.length) };
  }
  return frame;
}
