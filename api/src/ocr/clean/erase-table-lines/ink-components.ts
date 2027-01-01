/* Cụm mực trên mặt nạ 0 / 1: các điểm chạm nhau (cả chéo góc) là một cụm. Giữ lại từng vệt ngang của cụm để tính tiếp.
   Khác ../ink-blobs.ts (đi trên ảnh xám, chỉ cần khung bao): ở đây cần biết cụm gồm những điểm nào, và ảnh có hàng trăm nghìn cụm. */
import type { Plane } from './pixel-ops';

/** Các cụm mực; mỗi mảng có một số cho mỗi cụm, hoặc cho mỗi vệt. */
export interface InkComponents {
  count: number;
  minX: Int32Array;
  maxX: Int32Array;
  minY: Int32Array;
  maxY: Int32Array;
  /** Số điểm mực của cụm */
  area: Int32Array;
  /** Cụm i gồm các vệt từ firstRun[i] tới trước firstRun[i + 1] */
  firstRun: Int32Array;
  /** Hàng, điểm đầu, điểm cuối (tính cả hai) của từng vệt */
  runY: Int32Array;
  runFrom: Int32Array;
  runTo: Int32Array;
}

/**
 * Tìm các cụm mực.
 * @param mask   mặt nạ 0 / 1
 * @param reach  1: hai điểm chạm chéo góc cũng là một cụm; 0: chỉ tính chạm cạnh
 * @returns      các cụm, theo thứ tự gặp từ trên xuống, trái sang phải
 */
export function findInkComponents({ pixels, width, height }: Plane, reach: 0 | 1 = 1): InkComponents {
  // Gom vệt ngang từng hàng; vệt chạm vệt ở hàng trên thì cùng cụm
  const runY: number[] = [];
  const runFrom: number[] = [];
  const runTo: number[] = [];
  const parent: number[] = [];
  const rootOf = (run: number) => {
    while (parent[run] !== run) run = parent[run] = parent[parent[run]!]!;
    return run;
  };
  let above = 0;
  for (let y = 0; y < height; y++) {
    const rowFirst = runY.length;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (!pixels[row + x]) continue;
      const from = x;
      while (x + 1 < width && pixels[row + x + 1]) x++;
      const run = runY.length;
      runY.push(y);
      runFrom.push(from);
      runTo.push(x);
      parent.push(run);
      while (above < rowFirst && runTo[above]! < from - reach) above++;
      for (let other = above; other < rowFirst && runFrom[other]! <= x + reach; other++) {
        const [a, b] = [rootOf(other), rootOf(run)];
        parent[Math.max(a, b)] = Math.min(a, b);
      }
    }
    above = rowFirst;
  }

  // Đánh số cụm theo vệt đầu tiên, đếm vệt của từng cụm
  const component = new Int32Array(runY.length);
  let count = 0;
  for (let run = 0; run < component.length; run++) component[run] = parent[run] === run ? count++ : component[rootOf(run)]!;
  const firstRun = new Int32Array(count + 1);
  for (const id of component) firstRun[id + 1]!++;
  for (let id = 0; id < count; id++) firstRun[id + 1]! += firstRun[id]!;

  // Xếp vệt theo cụm, tính khung bao và diện tích
  const found: InkComponents = {
    count,
    minX: new Int32Array(count).fill(width),
    maxX: new Int32Array(count).fill(-1),
    minY: new Int32Array(count).fill(height),
    maxY: new Int32Array(count).fill(-1),
    area: new Int32Array(count),
    firstRun,
    runY: new Int32Array(component.length),
    runFrom: new Int32Array(component.length),
    runTo: new Int32Array(component.length),
  };
  const nextSlot = firstRun.slice();
  for (let run = 0; run < component.length; run++) {
    const id = component[run]!;
    const slot = nextSlot[id]!++;
    const [y, from, to] = [runY[run]!, runFrom[run]!, runTo[run]!];
    found.runY[slot] = y;
    found.runFrom[slot] = from;
    found.runTo[slot] = to;
    found.minX[id] = Math.min(found.minX[id]!, from);
    found.maxX[id] = Math.max(found.maxX[id]!, to);
    found.minY[id] = Math.min(found.minY[id]!, y);
    found.maxY[id] = Math.max(found.maxY[id]!, y);
    found.area[id]! += to - from + 1;
  }
  return found;
}
