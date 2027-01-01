/* Thanh kẻ của lưới bảng và cách biết hai thanh vuông góc chạm nhau. Mọi khoảng cách tính theo cỡ chữ của ảnh. */
import { centerAt, type RuleBar } from './rule-bars';

/** Thanh kẻ kèm số liệu để xét từng đoạn. */
export interface GridBar extends RuleBar {
  /** Thanh dài: khung bảng; thanh ngắn: phải chạm khung ở cả hai đầu */
  long: boolean;
  /** Độ đậm dọc theo tim */
  darkness: Float64Array;
  /** Phần nằm trong vùng chữ dọc theo tim (0–1) */
  letters: Float64Array;
  /** Các đoạn là kẻ thật, sẽ xóa khỏi ảnh [đầu, cuối] */
  spans: [number, number][];
}

/** Khoảng hở vẫn coi là chạm (chữ). */
const TOUCH = 0.25;

/** Hai kẻ cùng một bảng: mỗi đầu lệch nhau không quá chừng này (chữ). */
export const END_SHIFT = 1.5;
/** Bảng chụp nghiêng: cứ cách nhau một quãng thì được lệch thêm chừng này lần quãng đó, tính tới STACK_FAR chữ. */
export const LEAN = 0.06;
export const STACK_FAR = 10;

/**
 * Chỗ hai thanh vuông góc cắt nhau.
 * @param bar    thanh đang xét
 * @param other  thanh vuông góc
 * @returns      along: vị trí trên thanh đang xét; across: vị trí trên thanh vuông góc
 */
export function crossing(bar: GridBar, other: GridBar): { along: number; across: number } {
  let onOther = (other.from + other.to) / 2;
  let across = onOther;
  for (let round = 0; round < 3; round++) {
    across = centerAt(bar, centerAt(other, onOther));
    onOther = Math.min(other.to, Math.max(other.from, across));
  }
  return { along: centerAt(other, onOther), across };
}

/**
 * Khoảng hở vẫn coi là chạm một thanh: TOUCH chữ, ít nhất là hết bề dày của thanh đó.
 * @param rule        thanh được chạm
 * @param letterSize  cỡ chữ (px)
 * @returns           khoảng hở tính từ tim thanh (px)
 */
function slackTo(rule: GridBar, letterSize: number): number {
  return Math.max(TOUCH * letterSize, Math.max(rule.above, rule.below) + 1);
}

/**
 * Các chỗ thanh chạm những thanh vuông góc, từ đầu tới cuối.
 * @param bar         thanh đang xét
 * @param others      các thanh vuông góc
 * @param letterSize  cỡ chữ (px)
 * @returns           vị trí chạm trên thanh, kèm thanh vuông góc
 */
export function touches(bar: GridBar, others: GridBar[], letterSize: number): { along: number; other: GridBar }[] {
  return others
    .map((other) => ({ ...crossing(bar, other), other }))
    .filter(({ along, across, other }) => along >= bar.from - slackTo(other, letterSize) && along <= bar.to + slackTo(other, letterSize) && across >= other.from - slackTo(bar, letterSize) && across <= other.to + slackTo(bar, letterSize))
    .sort((a, b) => a.along - b.along);
}
