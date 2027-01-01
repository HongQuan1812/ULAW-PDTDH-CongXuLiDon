/* Gọt hai đầu các thanh kẻ cho bảng vuông: phần giữa chỗ cắt đầu và chỗ cắt cuối là chắc chắn, phần thò ra chỉ giữ khi các thanh cùng nhóm cũng thò như vậy hoặc bảng bị cắt ở mép ảnh. */
import { END_SHIFT, LEAN, STACK_FAR, touches, type GridBar } from './grid-bar';
import { median } from './number-stats';

/**
 * Một đoạn của thanh có đè lên chữ không.
 * @param bar    thanh
 * @param start  đầu đoạn (px)
 * @param end    cuối đoạn (px)
 * @returns      true: đè chữ, dù chỉ một chút
 */
function isOverText(bar: GridBar, start: number, end: number): boolean {
  const part = bar.letters.subarray(Math.max(0, Math.round(start - bar.from)), Math.max(0, Math.round(end - bar.from)) + 1);
  return part.some((letter) => letter > 0);
}

/** Một thanh khi gọt: phần chắc chắn (giữa chỗ cắt đầu và cuối) và hai phần thò ra. */
interface Trimmed {
  bar: GridBar;
  /** Phần chắc chắn; thanh không cắt ai thì là cả thanh */
  sure: [number, number];
  /** Bề dày thanh vuông góc ở hai đầu, để góc khít */
  pad: [number, number];
  /** Phần thò ra ở hai đầu (px) */
  tail: [number, number];
  /** Kết quả */
  ends: [number, number];
  /** Đầu nào không dừng ở chỗ cắt thì phải gọt theo nhóm */
  free: [boolean, boolean];
}

/**
 * Hai đầu chuẩn tại vị trí một thanh, theo các thanh gần nó trong nhóm (đường thẳng qua các đầu, để ảnh nghiêng không cắt vào kẻ thật).
 * @param item   thanh đang xét
 * @param group  cả nhóm
 * @param side   0: đầu trước, 1: đầu sau
 * @returns      vị trí chuẩn; nhóm dưới 3 thanh: null
 */
function standardEnd(item: Trimmed, group: Trimmed[], side: 0 | 1): number | null {
  const at = ({ bar }: Trimmed) => bar.center[bar.center.length >> 1]!;
  const near = group.filter((other) => other !== item).sort((a, b) => Math.abs(at(a) - at(item)) - Math.abs(at(b) - at(item))).slice(0, 8);
  if (near.length < 2) return null;
  const slopes = near.flatMap((a, index) => near.slice(index + 1).filter((b) => at(a) !== at(b)).map((b) => (a.ends[side] - b.ends[side]) / (at(a) - at(b))));
  const slope = slopes.length ? median(slopes) : 0;
  return median(near.map((other) => other.ends[side] + slope * (at(item) - at(other))));
}

/**
 * Gọt các thanh cùng chiều cho vuông: nhóm theo phần chắc chắn, phần thò ra chỉ giữ khi hơn nửa các thanh khác trong nhóm cũng có. Ghi vào bar.spans.
 * @param bars        các thanh giữ lại
 * @param others      các thanh vuông góc giữ lại
 * @param edges       hai mép ảnh theo chiều của thanh, đã bỏ viền trơn (px)
 * @param letterSize  cỡ chữ (px)
 */
export function squareUp(bars: GridBar[], others: GridBar[], edges: [number, number], letterSize: number): void {
  const slack = END_SHIFT * letterSize;
  const items = bars.map((bar): Trimmed => {
    const at = touches(bar, others, letterSize);
    const [head, last] = [at[0], at.at(-1)];
    if (!head || !last || at.length < 2) return { bar, sure: [bar.from, bar.to], pad: [0, 0], tail: [0, 0], ends: [bar.from, bar.to], free: [true, true] };
    return {
      bar, sure: [head.along, last.along], pad: [head.other.above, last.other.below], tail: [Math.max(0, head.along - bar.from), Math.max(0, bar.to - last.along)],
      ends: [head.along - head.other.above, last.along + last.other.below], free: [false, false],
    };
  });
  // Nhóm: phần chắc chắn gần bằng nhau, cùng một khoảng (nối dần qua thanh gần)
  const isAlike = (a: Trimmed, b: Trimmed) => {
    const apart = Math.abs(a.bar.center[a.bar.center.length >> 1]! - b.bar.center[b.bar.center.length >> 1]!);
    const shift = slack + LEAN * Math.min(apart, STACK_FAR * letterSize);
    return Math.abs(a.sure[0] - b.sure[0]) <= shift && Math.abs(a.sure[1] - b.sure[1]) <= shift;
  };
  const left = new Set(items);
  for (const first of items) {
    if (!left.delete(first)) continue;
    const group = [first];
    for (const item of group) for (const other of left) if (isAlike(item, other)) { left.delete(other); group.push(other); }

    for (const side of [0, 1] as const) {
      for (const item of group) {
        if (item.tail[side] <= item.pad[side] + 0.5 * letterSize) continue;
        const overText = side ? isOverText(item.bar, item.sure[1], item.bar.to) : isOverText(item.bar, item.bar.from, item.sure[0]);
        const same = overText ? [] : group.filter((other) => other !== item && other.tail[side] > other.pad[side] + 0.5 * letterSize && Math.abs(other.tail[side] - item.tail[side]) <= slack);
        if (!same.length || same.length * 2 < group.length - 1) {
          // Sắp bị gọt: chỉ giữ khi thanh chạy tới mép ảnh (bảng bị cắt ở đó)
          const [end, toEdge] = side ? [item.bar.to, edges[1] - item.bar.to] : [item.bar.from, item.bar.from - edges[0]];
          if (!overText && toEdge <= letterSize) item.ends[side] = end;
          continue;
        }
        item.ends[side] = side ? item.bar.to : item.bar.from;
        item.free[side] = true;
      }
      const wanted = group.map((item) => (item.free[side] ? standardEnd(item, group, side) : null));
      group.forEach((item, index) => {
        const end = wanted[index];
        if (end === null || end === undefined) return;
        const missing = side ? end - item.ends[1] : item.ends[0] - end;
        // Dài hơn chuẩn thì gọt; thiếu không quá 1 chữ thì kéo cho khít
        if (missing <= letterSize) item.ends[side] = end;
      });
    }
  }
  for (const { bar, ends } of items) bar.spans = [ends];
}
