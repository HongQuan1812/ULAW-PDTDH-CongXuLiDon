/* Tờ giấy bị nghiêng bao nhiêu độ, đo từ các đường thẳng dài trên ảnh (đường kẻ, dòng chữ). Chụp xoay ngang hẳn 90° không tính là nghiêng. */
import { median } from '../clean/erase-table-lines/number-stats';
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import { findLineSegments } from './line-segments';

/** Chỉ tính đoạn dài hơn chừng này phần cạnh dài của ảnh; ngắn hơn là nét chữ. */
const MIN_LINE_SHARE = 0.03;

/** Ít hơn chừng này đường thì không đủ tin. */
const MIN_LINES = 8;

/** Đường dài nặng hơn: cứ chừng này phần cạnh dài của ảnh thì tính một lần. */
const WEIGHT_SHARE = 0.02;

/**
 * Góc ở giữa của một họ đường, đường dài nặng hơn.
 * @param lines  góc (độ) và số lần tính của từng đường
 * @returns      góc; ít đường quá: 0
 */
function middleAngle(lines: { angle: number; weight: number }[]): number {
  if (lines.length < MIN_LINES) return 0;
  return median(lines.flatMap(({ angle, weight }) => Array<number>(weight).fill(angle)));
}

/**
 * Độ nghiêng của tờ giấy.
 * @param page  ảnh gốc xám đã thu nhỏ, làm mịn nhẹ
 * @returns     độ lệch lớn hơn trong hai họ đường: gần ngang, gần dọc (độ, 0–45); không đủ đường: 0
 */
export function pageTilt(page: Plane): number {
  const longSide = Math.max(page.width, page.height);
  const flat: { angle: number; weight: number }[] = [];
  const upright: { angle: number; weight: number }[] = [];
  for (const { x1, y1, x2, y2 } of findLineSegments(page, longSide * MIN_LINE_SHARE)) {
    // Đưa về −45° tới 135°: dưới 45° là gần ngang, còn lại gần dọc
    const angle = ((((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + 45) % 180) + 180) % 180 - 45;
    const weight = Math.max(1, Math.floor(Math.hypot(x2 - x1, y2 - y1) / (longSide * WEIGHT_SHARE)));
    if (angle < 45) flat.push({ angle, weight });
    else upright.push({ angle: angle - 90, weight });
  }
  return Math.max(Math.abs(middleAngle(flat)), Math.abs(middleAngle(upright)));
}
