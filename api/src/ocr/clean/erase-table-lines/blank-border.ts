/* Viền trơn quanh ảnh (ảnh scan, ảnh ghép nền): bảng bị cắt ở mép trong của viền chứ không phải ở mép ảnh. */
import type { Plane } from './pixel-ops';

/** Bề dày viền trơn bốn phía (px). */
export interface PageBorder {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Ảnh không có viền trơn. */
export const NO_BORDER: PageBorder = { left: 0, right: 0, top: 0, bottom: 0 };

/** Cùng màu với mép: lệch không quá chừng này mức xám; viền: cột / hàng có từ chừng này phần điểm như vậy. */
const SAME_LEVEL = 6;
const SAME_PART = 0.95;
/** Viền chỉ dò tới chừng này phần ảnh; trơn tới đó vẫn chưa hết thì cả ảnh trơn, không phải viền. */
const MAX_PART = 1 / 4;

/**
 * Đo viền trơn: các cột / hàng sát mép gần như cùng màu với mép.
 * @param page  ảnh xám, chưa làm phẳng nền
 * @returns     bề dày viền bốn phía
 */
export function blankBorder({ pixels, width, height }: Plane): PageBorder {
  const depth = (count: number, length: number, levelAt: (line: number, along: number) => number) => {
    const edge = Array.from({ length }, (_, along) => levelAt(0, along)).sort((a, b) => a - b)[length >> 1]!;
    for (let line = 0; line < count * MAX_PART; line++) {
      let same = 0;
      for (let along = 0; along < length; along++) if (Math.abs(levelAt(line, along) - edge) <= SAME_LEVEL) same++;
      if (same < SAME_PART * length) return line;
    }
    return 0;
  };
  return {
    left: depth(width, height, (x, y) => pixels[y * width + x]!),
    right: depth(width, height, (x, y) => pixels[y * width + width - 1 - x]!),
    top: depth(height, width, (y, x) => pixels[y * width + x]!),
    bottom: depth(height, width, (y, x) => pixels[(height - 1 - y) * width + x]!),
  };
}
