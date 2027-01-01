/* Tìm vết chữ trên ảnh sạch để tách ô: mọi cụm mực dính nhau là một vết mực, vết nào cỡ chữ cái thì là vết chữ.
   Cỡ chữ đo trên từng ảnh: chiều cao ở giữa của các vết cỡ chữ. Thuật toán: bản 9 của thực nghiệm tách ô (experiments/vietocr/README.md). */
import { median } from '../clean/erase-table-lines/number-stats';
import { findInkComponents, type InkComponents } from '../clean/erase-table-lines/ink-components';
import { mirrorIndex, type Plane } from '../clean/erase-table-lines/pixel-ops';

/** Vết cao trong khoảng này (px) và không quá dẹt thì dùng để đo cỡ chữ; không có vết nào: lấy DEFAULT_LETTER. */
const MIN_LETTER_HEIGHT = 12;
const MAX_LETTER_HEIGHT = 70;
const MAX_LETTER_ASPECT = 4;
const DEFAULT_LETTER = 24;

/** Vết cao hơn chừng này lần cỡ chữ là vết quá to (tiêu đề), cắt riêng một lượt theo cỡ của chúng. */
const BIG_HEIGHT = 2.2;

/** Ngưỡng mực: cao hơn ngưỡng tự tìm một chút, nằm trong khoảng này. */
const INK_MARGIN = 10;
const MIN_INK_LEVEL = 130;
const MAX_INK_LEVEL = 200;

/** Đường kẻ nới ra mỗi bên chừng này (px) để chữ hai bên không dính nhau. */
const RULE_REACH = 2;

/** Mực và chỗ gần đường kẻ của một trang, mặt nạ 0 / 1. */
export interface PageInk {
  ink: Plane;
  nearRules: Plane;
}

/** Các vết chữ của một lượt cắt. */
export interface LetterMarks {
  /** Cỡ chữ (px) */
  letter: number;
  /** Số thứ tự các vết được giữ trong components */
  kept: number[];
}

/** Chiều cao, bề rộng của một vết. */
export const markHeight = (marks: InkComponents, id: number): number => marks.maxY[id]! - marks.minY[id]! + 1;
export const markWidth = (marks: InkComponents, id: number): number => marks.maxX[id]! - marks.minX[id]! + 1;

/**
 * Nới mặt nạ ra RULE_REACH điểm về mọi phía.
 * @param mask  mặt nạ 0 / 1
 * @returns     mặt nạ mới
 */
function widen({ pixels, width, height }: Plane): Plane {
  const wide = new Uint8Array(pixels.length);
  for (let index = 0; index < pixels.length; index++) {
    if (!pixels[index]) continue;
    const x = index % width;
    const y = (index - x) / width;
    const [left, right] = [Math.max(0, x - RULE_REACH), Math.min(width, x + RULE_REACH + 1)];
    for (let row = Math.max(0, y - RULE_REACH); row <= Math.min(height - 1, y + RULE_REACH); row++) wide.fill(1, row * width + left, row * width + right);
  }
  return { pixels: wide, width, height };
}

/**
 * Ngưỡng chia mực và giấy (Otsu): mức làm hai nhóm điểm ảnh khác nhau nhất.
 * @param counts  số điểm ảnh của từng độ sáng 0–255
 * @returns       mức 0–255
 */
function otsuLevel(counts: Int32Array): number {
  const total = counts.reduce((sum, count) => sum + count, 0);
  let mean = 0;
  for (let level = 0; level < 256; level++) mean += level * counts[level]!;
  mean /= total;
  let [darkShare, darkMean, bestSpread, best] = [0, 0, 0, 0];
  for (let level = 0; level < 256; level++) {
    const share = counts[level]! / total;
    darkMean *= darkShare;
    darkShare += share;
    const lightShare = 1 - darkShare;
    if (Math.min(darkShare, lightShare) < 1.1920928955078125e-7 || Math.max(darkShare, lightShare) > 1 - 1.1920928955078125e-7) continue;
    darkMean = (darkMean + level * share) / darkShare;
    const lightMean = (mean - darkShare * darkMean) / lightShare;
    const spread = darkShare * lightShare * (darkMean - lightMean) ** 2;
    if (spread > bestSpread) [bestSpread, best] = [spread, level];
  }
  return best;
}

/**
 * Mực của trang: tô trắng đường kẻ (nới RULE_REACH), rồi lấy các điểm tối hơn ngưỡng tự tìm.
 * @param clean  ảnh sạch xám
 * @param rules  mặt nạ đường kẻ 0 / 1, cùng cỡ
 * @returns      mực, chỗ gần đường kẻ
 */
export function findPageInk(clean: Plane, rules: Plane): PageInk {
  const { width, height } = clean;
  const nearRules = widen(rules);
  const page = new Uint8Array(clean.pixels);
  for (let index = 0; index < page.length; index++) if (nearRules.pixels[index]) page[index] = 255;

  // Làm mịn 3 × 3 (trọng số 1 2 1) chỉ để tìm ngưỡng
  const counts = new Int32Array(256);
  for (let y = 0; y < height; y++) {
    const [above, row, below] = [mirrorIndex(y - 1, height) * width, y * width, mirrorIndex(y + 1, height) * width];
    const column = (x: number) => page[above + x]! + 2 * page[row + x]! + page[below + x]!;
    let [left, middle] = [column(mirrorIndex(-1, width)), column(0)];
    for (let x = 0; x < width; x++) {
      const right = column(x + 1 < width ? x + 1 : mirrorIndex(width, width));
      counts[(left + 2 * middle + right + 8) >> 4]!++;
      [left, middle] = [middle, right];
    }
  }

  const level = Math.min(MAX_INK_LEVEL, Math.max(MIN_INK_LEVEL, otsuLevel(counts) + INK_MARGIN));
  const ink = new Uint8Array(page.length);
  for (let index = 0; index < page.length; index++) if (page[index]! < level) ink[index] = 1;
  return { ink: { pixels: ink, width, height }, nearRules };
}

/**
 * Vết có giống chữ theo cỡ chữ không: bỏ vết nhỏ, nét kẻ ngang, nét kẻ dọc, chữ bị mép ảnh cắt cụt.
 * @param marks       các vết mực
 * @param id          số thứ tự vết
 * @param letter      cỡ chữ (px)
 * @param pageHeight  bề cao ảnh
 * @returns           true: giữ
 */
function isLetter(marks: InkComponents, id: number, letter: number, pageHeight: number): boolean {
  const [width, height] = [markWidth(marks, id), markHeight(marks, id)];
  if (height < 0.55 * letter || height > 2.2 * letter || width > 6 * letter || marks.area[id]! < 0.08 * width * height) return false;
  if (height > 1.5 * letter && width < 0.2 * letter) return false;
  const touchesEdge = marks.minY[id]! <= 1 || marks.maxY[id]! + 1 >= pageHeight - 1;
  return !(touchesEdge && height < 0.75 * letter);
}

/**
 * Các vết chữ của trang: lượt thường theo cỡ chữ của trang, lượt to cho các vết quá to theo cỡ của chính chúng.
 * @param ink  mực của trang
 * @returns    mọi vết mực; các lượt: lượt thường luôn có, lượt to chỉ có khi trang có vết quá to giống chữ
 */
export function findLetterMarks(ink: Plane): { marks: InkComponents; passes: LetterMarks[] } {
  const marks = findInkComponents(ink);
  const ids = Array.from({ length: marks.count }, (_, id) => id);
  const heights = ids.filter((id) => markHeight(marks, id) >= MIN_LETTER_HEIGHT && markHeight(marks, id) <= MAX_LETTER_HEIGHT && markWidth(marks, id) <= MAX_LETTER_ASPECT * markHeight(marks, id)).map((id) => markHeight(marks, id));
  const letter = heights.length ? median(heights) : DEFAULT_LETTER;
  const passes: LetterMarks[] = [{ letter, kept: ids.filter((id) => isLetter(marks, id, letter, ink.height)) }];

  const big = ids.filter((id) => markHeight(marks, id) > BIG_HEIGHT * letter && markWidth(marks, id) <= MAX_LETTER_ASPECT * markHeight(marks, id));
  const bigLetter = median(big.map((id) => markHeight(marks, id)));
  const keptBig = big.filter((id) => isLetter(marks, id, bigLetter, ink.height));
  if (keptBig.length) passes.push({ letter: bigLetter, kept: keptBig });
  return { marks, passes };
}
