/* Tìm đường kẻ trên trang chữ của PDF đã đổi thành ảnh. Ảnh này không nhiễu, không nghiêng nên không cần bộ tìm kẻ của ảnh chụp (clean/erase-table-lines):
   hai điểm cạnh nhau khác màu, kéo thẳng hàng đủ dài, là đường kẻ hoặc mép của ô tô nền. Nét chữ ngắn hơn nên không dính.
   Số đo: experiments/pdf-text/README.md. */
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import { findTables } from '../labels/find-tables';
import type { PdfWord } from './pdf-words';

/** Chênh độ sáng từ chừng này (0–255) là hai màu khác nhau. */
const COLOR_STEP = 5;
/** Đường kẻ dài từ chừng này lần cỡ chữ: hơn nét đứng dài nhất (chữ p), kém bề cao một hàng sát chữ. */
const MIN_RULE = 1.9;
/** Kéo dài mỗi đường thêm chừng này lần cỡ chữ ở hai đầu: chỗ hai đường cắt nhau thì mép bị đứt bằng bề dày đường kia. */
const REACH = 0.3;
/** Ô rộng từ chừng này bề ngang bảng là cả hàng không có vạch ngăn. */
const WHOLE_ROW = 0.9;
/** Từ chừng này phần số cột có chữ ở hàng đó thì mới là header. */
const NAMED_COLUMNS = 0.6;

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

  /** Dò một hướng. lines: số đường song song · length: số điểm của mỗi đường · across: bước sang đường bên cạnh · along: bước dọc theo đường. */
  const scan = (lines: number, length: number, across: number, along: number) => {
    for (let line = 0; line + 1 < lines; line++) {
      let from = 0;
      for (let at = 0; at <= length; at++) {
        const here = line * across + at * along;
        if (at < length && Math.abs(pixels[here]! - pixels[here + across]!) >= COLOR_STEP) continue;
        // Hết một đoạn khác màu liền nhau: đủ dài thì là kẻ
        if (at - from >= minLength) {
          for (let spot = Math.max(0, from - reach); spot < Math.min(length, at + reach); spot++) mask[line * across + spot * along] = 255;
        }
        from = at + 1;
      }
    }
  };
  scan(height, width, width, 1);
  scan(width, height, 1, width);
  return { pixels: mask, width, height };
}

/**
 * Header tô nền thường không có vạch ngăn cột: kéo các vạch cột của hàng ngay dưới lên, nếu không vạch nào cắt ngang chữ. Hàng tên bảng (chữ nằm giữa) thì bị cắt nên giữ nguyên.
 * @param mask        mặt nạ đường kẻ, sửa tại chỗ
 * @param words       các từ trên ảnh
 * @param letterSize  cỡ chữ (px)
 */
export function splitHeaderRow(mask: Plane, words: readonly PdfWord[], letterSize: number): void {
  for (const table of findTables(mask, letterSize).tables) {
    const header = table.cells.reduce((highest, cell) => (cell.v0 < highest.v0 ? cell : highest));
    if (header.u1 - header.u0 < WHOLE_ROW * (table.u1 - table.u0)) continue;

    // Các cột của hàng ngay dưới, vạch giữa các cột
    const below = table.cells.filter((cell) => cell.v0 > header.v0);
    const nextTop = Math.min(...below.map((cell) => cell.v0));
    const columns = below.filter((cell) => cell.v0 < nextTop + letterSize / 2).sort((a, b) => a.u0 - b.u0);
    const rules = columns.slice(1).map((column, index) => Math.round((columns[index]!.u1 + column.u0) / 2));

    // Chỉ kéo vạch khi phần lớn các cột có tên và không vạch nào cắt chữ
    const headerWords = words.filter(({ box: [x0, y0, x1, y1] }) => (y0 + y1) / 2 > header.v0 && (y0 + y1) / 2 < header.v1 && x1 > header.u0 && x0 < header.u1);
    const named = columns.filter((column) => headerWords.some(({ box: [x0, , x1] }) => (x0 + x1) / 2 > column.u0 && (x0 + x1) / 2 < column.u1));
    const cutsWord = rules.some((x) => headerWords.some(({ box: [x0, , x1] }) => x0 < x && x < x1));
    if (named.length < NAMED_COLUMNS * columns.length || cutsWord) continue;
    for (const x of rules) {
      for (let y = Math.floor(header.v0); y <= Math.ceil(nextTop); y++) mask.pixels[y * mask.width + x] = 255;
    }
  }
}
