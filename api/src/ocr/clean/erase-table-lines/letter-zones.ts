/* Cỡ chữ và vùng chữ của ảnh. Vùng chữ: chỗ mực đổi sáng tối theo cả hai chiều (nét chữ), khác đường kẻ chỉ đổi theo một chiều.
   Đoạn kẻ ứng viên nằm phần lớn trong vùng chữ thì coi là nét chữ, không xóa (rule-grid.ts). */
import { findInkComponents } from './ink-components';
import { letterSizeByInk, type InkBlob } from './letter-size';
import { percentileOfCounts } from './number-stats';
import { boxMean, closeGaps, closeSquare, dropShortRuns, maskAbove, mirrorIndex, subtractPaper, thickenVertically, type Plane } from './pixel-ops';

/** Cửa sổ lấy nền giấy: ô lấp chữ, rồi ô làm mượt (px). */
const PAPER_CLOSE = 41;
const PAPER_SMOOTH = 21;

/** Đậm hơn nền chừng này (mức xám) mới xét khi tìm ngưỡng mực; ngưỡng mực thấp nhất; phần của ngưỡng tự tìm. */
const MIN_CONTRAST = 12;
const MIN_INK = 18;
const INK_PART = 0.6;

/** Đậm hơn nền chừng này đã là vết mờ, đủ để đường kẻ mờ không bị đứt. */
const FAINT_INK = 6;

/** Cụm mực cỡ chữ cái: cạnh dài từ 8 px, dưới 1/15 bề cao ảnh, dưới 4 lần cạnh ngắn. */
const MIN_LETTER = 8;
const LETTERS_PER_HEIGHT = 15;
const MAX_LETTER_ASPECT = 4;

/** Cỡ chữ khi ảnh không có cụm nào cỡ chữ cái (px). */
const DEFAULT_LETTER = 16;

/** Chữ trên ảnh, hai mặt nạ 0 / 1. */
export interface LetterZones {
  /** Nét chữ */
  strokes: Plane;
  /** Vùng chữ: nét chữ đã loang ra cho liền nhau */
  zones: Plane;
}

/** Mực trên ảnh: độ đậm so với nền giấy, mặt nạ mực, cỡ chữ (px). */
export interface PageInk {
  darkness: Plane;
  ink: Plane;
  letterSize: number;
}

/**
 * Ngưỡng chia dãy mức xám thành hai nhóm tách nhau rõ nhất (Otsu).
 * @param counts  counts[n] = số điểm có mức n
 * @returns       mức cuối cùng của nhóm nhạt
 */
function splitLevel(counts: Int32Array): number {
  let total = 0;
  let weighted = 0;
  counts.forEach((count, level) => {
    total += count;
    weighted += count * level;
  });
  let [best, bestSpread, lowTotal, lowWeighted] = [0, 0, 0, 0];
  for (let level = 0; level < counts.length; level++) {
    lowTotal += counts[level]!;
    lowWeighted += counts[level]! * level;
    if (!lowTotal || lowTotal === total) continue;
    const gap = lowWeighted / lowTotal - (weighted - lowWeighted) / (total - lowTotal);
    const spread = lowTotal * (total - lowTotal) * gap * gap;
    if (spread > bestSpread) [best, bestSpread] = [level, spread];
  }
  return best;
}

/**
 * Tách mực khỏi nền giấy, đo cỡ chữ.
 * @param gray  ảnh xám
 * @returns     mực trên ảnh
 */
export function findPageInk({ pixels, width, height }: Plane): PageInk {
  // Độ đậm: nền giấy (đã lấp chữ, làm mượt) trừ điểm ảnh
  const paper = boxMean(closeSquare({ pixels, width, height }, PAPER_CLOSE).pixels, width, height, PAPER_SMOOTH);
  const darkness: Plane = { pixels: subtractPaper(paper, pixels), width, height };

  // Mực: đậm hơn ngưỡng tự tìm theo ảnh
  const counts = new Int32Array(256);
  for (const level of darkness.pixels) if (level > MIN_CONTRAST) counts[level]!++;
  const inkLevel = Math.max(MIN_INK, INK_PART * splitLevel(counts));
  const ink: Plane = { pixels: maskAbove(darkness.pixels, inkLevel), width, height };

  // Cỡ chữ: chỉ tính các cụm mực cỡ chữ cái
  const blobs: InkBlob[] = [];
  const components = findInkComponents(ink);
  for (let id = 0; id < components.count; id++) {
    const componentWidth = components.maxX[id]! - components.minX[id]! + 1;
    const componentHeight = components.maxY[id]! - components.minY[id]! + 1;
    const longSide = Math.max(componentWidth, componentHeight);
    const shortSide = Math.min(componentWidth, componentHeight);
    if (longSide >= MIN_LETTER && longSide < height / LETTERS_PER_HEIGHT && longSide < MAX_LETTER_ASPECT * shortSide) {
      blobs.push({ width: componentWidth, height: componentHeight, area: components.area[id]! });
    }
  }
  return { darkness, ink, letterSize: letterSizeByInk(blobs) ?? DEFAULT_LETTER };
}

/**
 * Phần mực mờ nằm đúng trên vệt thẳng ngang (vệt có thể lệch ra ngoài nét một hai điểm).
 * @param traces      mặt nạ vệt
 * @param darkness    độ đậm so với nền, cùng trục với vệt
 * @param letterSize  cỡ chữ (px)
 * @returns           mặt nạ 0 / 1
 */
export function inkOnTraces(traces: Plane, darkness: Plane, letterSize: number): Plane {
  const faint: Plane = { ...darkness, pixels: maskAbove(darkness.pixels, FAINT_INK) };
  closeGaps(faint, 5);
  dropShortRuns(faint, Math.max(9, Math.trunc(letterSize)));
  for (let index = 0; index < faint.pixels.length; index++) faint.pixels[index]! &= traces.pixels[index]!;
  return thickenVertically(faint);
}

/**
 * Tìm vùng chữ: bỏ mực nằm trên vệt thẳng, giữ chỗ mực còn lại đổi sáng tối theo cả hai chiều.
 * @param pageInk         mực trên ảnh
 * @param horizontalInk   mực trên vệt ngang (inkOnTraces)
 * @param verticalInk     mực trên vệt dọc, đã đổi về trục của ảnh
 * @returns               nét chữ và vùng chữ
 */
export function findLetterZones({ darkness, ink, letterSize }: PageInk, horizontalInk: Plane, verticalInk: Plane): LetterZones {
  const { width, height } = ink;
  const onTrace = (index: number) => horizontalInk.pixels[index]! | verticalInk.pixels[index]!;

  // Độ đậm làm mượt nhẹ (1-2-1 hai chiều, chưa chia 16), bỏ chỗ có vệt thẳng
  const letterInk = new Uint16Array(ink.pixels.length);
  for (let y = 0; y < height; y++) {
    const above = mirrorIndex(y - 1, height) * width;
    const row = y * width;
    const below = mirrorIndex(y + 1, height) * width;
    const column = (x: number) => darkness.pixels[above + x]! + 2 * darkness.pixels[row + x]! + darkness.pixels[below + x]!;
    for (let x = 0; x < width; x++) {
      if (!ink.pixels[row + x] || onTrace(row + x)) continue;
      letterInk[row + x] = column(mirrorIndex(x - 1, width)) + 2 * column(x) + column(mirrorIndex(x + 1, width));
    }
  }

  // Độ đổi sáng tối theo từng chiều (Sobel), lấy trung bình trong ô cỡ một chữ
  const changeX = new Uint16Array(letterInk.length);
  const changeY = new Uint16Array(letterInk.length);
  for (let y = 0; y < height; y++) {
    const above = mirrorIndex(y - 1, height) * width;
    const row = y * width;
    const below = mirrorIndex(y + 1, height) * width;
    for (let x = 0; x < width; x++) {
      const left = x ? x - 1 : mirrorIndex(-1, width);
      const right = x + 1 < width ? x + 1 : mirrorIndex(width, width);
      const rising = letterInk[above + right]! - letterInk[below + left]!;
      const falling = letterInk[below + right]! - letterInk[above + left]!;
      changeX[row + x] = Math.abs(rising + falling + 2 * (letterInk[row + right]! - letterInk[row + left]!));
      changeY[row + x] = Math.abs(falling - rising + 2 * (letterInk[below + x]! - letterInk[above + x]!));
    }
  }
  const windowSize = Math.trunc(letterSize) | 1;
  const bothWays = boxMean(changeX, width, height, windowSize);
  const meanY = boxMean(changeY, width, height, windowSize);
  for (let index = 0; index < bothWays.length; index++) bothWays[index] = Math.min(bothWays[index]!, meanY[index]!);

  // Mức đổi thường gặp ở chỗ có mực; yếu hơn 1/4 mức đó thì không phải chữ
  const counts = new Int32Array(65536);
  for (let index = 0; index < bothWays.length; index++) if (ink.pixels[index]) counts[Math.round(bothWays[index]!)]!++;
  const minChange = 0.25 * percentileOfCounts(counts, 0.75);
  const letterPixels = maskAbove(letterInk, 0);
  for (let index = 0; index < letterPixels.length; index++) if (bothWays[index]! <= minChange) letterPixels[index] = 0;
  const strokes: Plane = { pixels: letterPixels, width, height };
  return { strokes, zones: closeSquare(strokes, Math.trunc(letterSize * 0.7) | 1) };
}
