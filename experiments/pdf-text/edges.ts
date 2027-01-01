/* Tìm đường kẻ trên trang PDF chữ đã đổi thành ảnh. Ảnh này không nhiễu, không nghiêng nên không cần bộ tìm kẻ của ảnh chụp:
   hai điểm cạnh nhau khác màu, kéo thẳng hàng đủ dài, là đường kẻ hoặc mép của ô tô nền. Nét chữ ngắn hơn nên không dính. */
import type { Plane } from './ocr/clean/erase-table-lines/pixel-ops';
import { findTables } from './ocr/labels/find-tables';
import type { Box } from './words';

/** Chênh độ sáng từ chừng này là hai màu khác nhau. */
const COLOR_STEP = 5;
/** Đường kẻ dài từ chừng này lần cỡ chữ: hơn nét đứng dài nhất (chữ p), kém bề cao một hàng sát chữ. */
const MIN_RULE = 1.9;
/** Kéo dài mỗi đường thêm chừng này lần cỡ chữ ở hai đầu: chỗ hai đường cắt nhau thì mép bị đứt bằng bề dày đường kia. */
const REACH = 0.3;

/**
 * Mặt nạ đường kẻ.
 * @param page        ảnh xám của trang
 * @param letterSize  cỡ chữ (px)
 * @returns           mặt nạ cùng cỡ, 255 là kẻ
 */
export function rulesByEdges({ pixels, width, height }: Plane, letterSize: number): Plane {
  const mask = new Uint8Array(pixels.length);
  const minLength = Math.round(MIN_RULE * letterSize);
  const reach = Math.ceil(REACH * letterSize);
  // along: bước dọc theo đường kẻ · across: bước sang hai bên đường kẻ
  const scan = (lines: number, length: number, across: number, along: number) => {
    for (let line = 0; line + 1 < lines; line++) {
      let from = 0;
      for (let at = 0; at <= length; at++) {
        const here = line * across + at * along;
        const isEdge = at < length && Math.abs(pixels[here]! - pixels[here + across]!) >= COLOR_STEP;
        if (isEdge) continue;
        if (at - from >= minLength) for (let spot = Math.max(0, from - reach); spot < Math.min(length, at + reach); spot++) mask[line * across + spot * along] = 255;
        from = at + 1;
      }
    }
  };
  scan(height, width, width, 1);
  scan(width, height, 1, width);
  return { pixels: mask, width, height };
}

/** Ô rộng từ chừng này bề ngang bảng là cả hàng không có vạch ngăn. */
const WHOLE_ROW = 0.9;
/** Từ chừng này phần số cột có chữ ở hàng đó thì mới là header. */
const NAMED_COLUMNS = 0.6;

/**
 * Header tô nền thường không có vạch ngăn cột: kéo các vạch cột của hàng ngay dưới lên, nếu không vạch nào cắt ngang chữ. Hàng tên bảng (chữ nằm giữa) thì bị cắt nên giữ nguyên.
 * @param mask        mặt nạ đường kẻ (sửa tại chỗ)
 * @param words       khung các từ (px)
 * @param letterSize  cỡ chữ (px)
 */
export function splitHeaderRow(mask: Plane, words: readonly Box[], letterSize: number): void {
  for (const table of findTables(mask, letterSize).tables) {
    const top = table.cells.reduce((first, cell) => (cell.v0 < first.v0 ? cell : first));
    if (top.u1 - top.u0 < WHOLE_ROW * (table.u1 - table.u0)) continue;
    const under = table.cells.filter((cell) => cell.v0 > top.v0);
    const nextTop = Math.min(...under.map((cell) => cell.v0));
    const columns = under.filter((cell) => cell.v0 < nextTop + letterSize / 2).sort((a, b) => a.u0 - b.u0);
    const inRow = words.filter(([x0, y0, x1, y1]) => (y0 + y1) / 2 > top.v0 && (y0 + y1) / 2 < top.v1 && x1 > top.u0 && x0 < top.u1);
    const rules = columns.slice(1).map((cell, index) => Math.round((columns[index]!.u1 + cell.u0) / 2));
    const named = columns.filter((cell) => inRow.some(([x0, , x1]) => (x0 + x1) / 2 > cell.u0 && (x0 + x1) / 2 < cell.u1));
    if (named.length < NAMED_COLUMNS * columns.length || rules.some((x) => inRow.some(([x0, , x1]) => x0 < x && x < x1))) continue;
    for (const x of rules) for (let y = Math.floor(top.v0); y <= Math.ceil(nextTop); y++) mask.pixels[y * mask.width + x] = 255;
  }
}
