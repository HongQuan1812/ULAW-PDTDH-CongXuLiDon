/* Đưa nền chấm về màu nền trơn trước khi tìm kẻ. Nền xám in bằng chấm li ti, vân vải, vân giấy: các hàng chấm dễ bị nhận thành đường kẻ.
   Chỉ làm trên bản sao dùng để tìm kẻ; ảnh đưa đi đọc chữ giữ nguyên. */
import { findInkComponents } from './ink-components';
import { findPageInk } from './letter-zones';
import { boxMean, closeSquare, maskAbove, subtractPaper, type Plane } from './pixel-ops';

/** Chấm: vết không quá 5 px, đậm hơn chỗ quanh nó hơn 25 mức xám. */
const DOT_SIZE = 5;
const DOT_CONTRAST = 25;

/** Vùng nền chấm: chia ảnh thành ô 8 px; trong 5×5 ô quanh đó hơn nửa số ô có chấm. Hàng kẻ chấm đứng riêng chỉ chiếm 1/5 nên không lọt. */
const CELL = 8;
const AROUND = 5;
const DOTTED_PART = 0.5;

/** Mảng nhỏ hơn chừng này (ô) thì bỏ. */
const MIN_ZONE = 2 * AROUND * AROUND;

/** Nền trơn: lấp mọi vết hẹp hơn 15 px rồi làm mượt. */
const PAPER_SIZE = 15;

/** Đậm hơn nền trơn chừng này là nét; nét dài từ 0,35 chữ (ít nhất 6 px) thì giữ. */
const STROKE_CONTRAST = 40;
const STROKE_LENGTH = 0.35;
const MIN_STROKE = 6;

/**
 * Tìm vùng nền chấm.
 * @param page  ảnh xám đã làm phẳng nền
 * @returns     mặt nạ 0 / 1, mỗi điểm là một ô CELL px; không có vùng nào: null
 */
function findDotZones(page: Plane): Plane | null {
  const contrast = subtractPaper(closeSquare(page, DOT_SIZE).pixels, page.pixels);
  const marks = findInkComponents({ ...page, pixels: maskAbove(contrast, DOT_CONTRAST) });
  const [width, height] = [Math.floor(page.width / CELL), Math.floor(page.height / CELL)];
  if (!width || !height) return null;

  // Ô nào có chấm
  const dotted = new Uint8Array(width * height);
  for (let id = 0; id < marks.count; id++) {
    if (Math.max(marks.maxX[id]! - marks.minX[id]!, marks.maxY[id]! - marks.minY[id]!) + 1 > DOT_SIZE) continue;
    for (let run = marks.firstRun[id]!; run < marks.firstRun[id + 1]!; run++) {
      const row = Math.floor(marks.runY[run]! / CELL);
      if (row >= height) continue;
      for (const x of [marks.runFrom[run]!, marks.runTo[run]!]) if (x < width * CELL) dotted[row * width + Math.floor(x / CELL)] = 1;
    }
  }

  // Chỗ chấm rải kín, bỏ mảng nhỏ, nới ra nửa cửa sổ cho trọn mép
  const dense = Uint8Array.from(boxMean(dotted, width, height, AROUND), (part) => (part > DOTTED_PART ? 1 : 0));
  const patches = findInkComponents({ pixels: dense, width, height }, 0);
  const zones: Plane = { pixels: new Uint8Array(width * height), width, height };
  const reach = AROUND >> 1;
  let found = false;
  for (let id = 0; id < patches.count; id++) {
    if (patches.area[id]! < MIN_ZONE) continue;
    found = true;
    for (let run = patches.firstRun[id]!; run < patches.firstRun[id + 1]!; run++) {
      const [from, to] = [Math.max(0, patches.runFrom[run]! - reach), Math.min(width - 1, patches.runTo[run]! + reach)];
      for (let y = Math.max(0, patches.runY[run]! - reach); y <= Math.min(height - 1, patches.runY[run]! + reach); y++) zones.pixels.fill(1, y * width + from, y * width + to + 1);
    }
  }
  return found ? zones : null;
}

/**
 * Làm mịn nền chấm: trong vùng nền chấm chỉ giữ nét đủ dài (chữ, đường kẻ), còn lại đưa về màu nền trơn.
 * @param page  ảnh xám đã làm phẳng nền
 * @returns     ảnh mới; không có nền chấm: chính ảnh đưa vào
 */
export function smoothDots(page: Plane): Plane {
  const zones = findDotZones(page);
  if (!zones) return page;
  const { width, height } = page;
  const paper = boxMean(closeSquare(page, PAPER_SIZE).pixels, width, height, PAPER_SIZE);
  // Chỉ nối các điểm chạm cạnh: chấm chạm chéo góc nhau không thành nét dài
  const strokes = findInkComponents({ ...page, pixels: maskAbove(subtractPaper(paper, page.pixels), STROKE_CONTRAST) }, 0);
  const minStroke = Math.max(MIN_STROKE, Math.round(STROKE_LENGTH * findPageInk(page).letterSize));

  // Nét giữ lại, thêm viền mờ 1 px
  const kept = new Uint8Array(page.pixels.length);
  for (let id = 0; id < strokes.count; id++) {
    if (Math.max(strokes.maxX[id]! - strokes.minX[id]!, strokes.maxY[id]! - strokes.minY[id]!) + 1 < minStroke) continue;
    for (let run = strokes.firstRun[id]!; run < strokes.firstRun[id + 1]!; run++) {
      const [from, to] = [Math.max(0, strokes.runFrom[run]! - 1), Math.min(width - 1, strokes.runTo[run]! + 1)];
      for (let y = Math.max(0, strokes.runY[run]! - 1); y <= Math.min(height - 1, strokes.runY[run]! + 1); y++) kept.fill(1, y * width + from, y * width + to + 1);
    }
  }

  const smooth: Plane = { width, height, pixels: page.pixels.slice() };
  for (let y = 0; y < zones.height * CELL; y++) {
    const zoneRow = Math.floor(y / CELL) * zones.width;
    for (let x = 0; x < zones.width * CELL; x++) {
      const at = y * width + x;
      if (zones.pixels[zoneRow + Math.floor(x / CELL)] && !kept[at]) smooth.pixels[at] = Math.max(page.pixels[at]!, Math.round(paper[at]!));
    }
  }
  return smooth;
}
