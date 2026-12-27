/* Vệt thẳng nằm ngang: lọc cạnh ngang (Sobel), rồi chỉ giữ chỗ nét tối chạy liền một đoạn dài mà ít cạnh dọc chen vào.
   Nét chữ cũng có cạnh ngang nhưng ngắn và lẫn nhiều cạnh dọc, nên phần lớn rụng ở đây; phần còn lại do rule-grid.ts lọc tiếp. */
import { percentileOfCounts } from './number-stats';
import { closeGaps, dropShortRuns, maskAbove, mirrorIndex, thickenVertically, type Plane } from './pixel-ops';

/** Độ mạnh của cạnh tính theo phần tư mức xám, để giữ số nguyên. */
const EDGE_UNIT = 4;

/** Nét tối dày tối thiểu chừng này (px) vẫn nhận ra. */
const MIN_STROKE = 3;

/** Độ mạnh cạnh thấp nhất để coi là có nét (mức xám), và gấp mấy lần cạnh thường gặp trên ảnh. */
const MIN_EDGE = 8;
const EDGE_OVER_TYPICAL = 4;

/** Cách nhận vệt: đoạn xét dài bao nhiêu (px, số lẻ), nét liền ít nhất mấy phần, cạnh ngang mạnh gấp mấy lần cạnh dọc. */
export interface TraceRule {
  length: number;
  minFill: number;
  minRatio: number;
}

/** Cạnh trên ảnh, theo phần tư mức xám. */
export interface LineEdges {
  width: number;
  height: number;
  /** Độ mạnh của nét tối nằm ngang */
  line: Uint16Array;
  /** Độ mạnh của cạnh dọc */
  across: Uint16Array;
  /** 1: chỗ có nét tối nằm ngang rõ */
  strong: Uint8Array;
}

/**
 * Lọc cạnh: nét tối nằm ngang là chỗ sáng → tối ở phía trên và tối → sáng ở phía dưới, cách nhau không quá bề dày nét.
 * @param plane       ảnh xám
 * @param letterSize  cỡ chữ (px)
 * @returns           cạnh trên ảnh
 */
export function findLineEdges({ pixels, width, height }: Plane, letterSize: number): LineEdges {
  const slope = new Int16Array(pixels.length);
  const across = new Uint16Array(pixels.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const above = mirrorIndex(y - 1, height) * width;
    const below = mirrorIndex(y + 1, height) * width;
    for (let x = 0; x < width; x++) {
      const left = x ? x - 1 : mirrorIndex(-1, width);
      const right = x + 1 < width ? x + 1 : mirrorIndex(width, width);
      const topLeft = pixels[above + left]!;
      const topRight = pixels[above + right]!;
      const bottomLeft = pixels[below + left]!;
      const bottomRight = pixels[below + right]!;
      slope[row + x] = bottomLeft + 2 * pixels[below + x]! + bottomRight - topLeft - 2 * pixels[above + x]! - topRight;
      across[row + x] = Math.abs(topRight + 2 * pixels[row + right]! + bottomRight - topLeft - 2 * pixels[row + left]! - bottomLeft);
    }
  }

  // Ghép cạnh trên với cạnh dưới của cùng một nét
  const stroke = Math.max(MIN_STROKE, Math.round(letterSize / 6));
  const line = new Uint16Array(pixels.length);
  const counts = new Int32Array(256 * EDGE_UNIT);
  const darkening = new Int16Array(width);
  const brightening = new Int16Array(width);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    darkening.fill(0);
    brightening.fill(0);
    for (let step = 0; step <= stroke; step++) {
      const above = row - step * width;
      const below = row + step * width;
      if (above >= 0) for (let x = 0; x < width; x++) if (-slope[above + x]! > darkening[x]!) darkening[x] = -slope[above + x]!;
      if (below < slope.length) for (let x = 0; x < width; x++) if (slope[below + x]! > brightening[x]!) brightening[x] = slope[below + x]!;
    }
    for (let x = 0; x < width; x++) {
      const strength = Math.min(darkening[x]!, brightening[x]!);
      line[row + x] = strength;
      counts[strength]!++;
    }
  }

  const minStrong = Math.max(MIN_EDGE * EDGE_UNIT, EDGE_OVER_TYPICAL * percentileOfCounts(counts, 0.5));
  return { width, height, line, across, strong: maskAbove(line, minStrong) };
}

/**
 * Giữ lại các vệt thẳng nằm ngang.
 * @param edges       cạnh trên ảnh
 * @param letterSize  cỡ chữ (px)
 * @param rule        cách nhận vệt
 * @returns           mặt nạ 0 / 1 của các vệt
 */
export function traceLines({ width, height, line, across, strong }: LineEdges, letterSize: number, rule: TraceRule): Plane {
  const { length, minFill, minRatio } = rule;
  const radius = length >> 1;

  // Trên đoạn dài quanh mỗi điểm: nét có liền không, cạnh ngang có át cạnh dọc không. Cho nghiêng một điểm: xét cả hàng trên, hàng dưới
  const core = new Uint8Array(line.length);
  const rowHasCore = new Uint8Array(height + 2); // hàng y ở vị trí y + 1, thừa hai đầu để khỏi xét mép
  const nearStrong = new Uint8Array(width);
  const nearLine = new Uint16Array(width);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const above = y ? row - width : row;
    const below = y + 1 < height ? row + width : row;
    let anyStrong = 0;
    for (let x = 0; x < width; x++) {
      anyStrong |= strong[row + x]!;
      nearStrong[x] = strong[above + x]! | strong[row + x]! | strong[below + x]!;
      nearLine[x] = Math.max(line[above + x]!, line[row + x]!, line[below + x]!);
    }
    if (!anyStrong) continue;
    let [filled, lineSum, acrossSum] = [0, 0, 0];
    for (let x = -radius; x < width; x++) {
      const entering = x + radius;
      if (entering < width) {
        filled += nearStrong[entering]!;
        lineSum += nearLine[entering]!;
        acrossSum += across[row + entering]!;
      }
      if (x < 0) continue;
      if (strong[row + x] && filled >= minFill * length && lineSum >= minRatio * (acrossSum + EDGE_UNIT * length)) {
        core[row + x] = 1;
        rowHasCore[y + 1] = 1;
      }
      const leaving = x - radius;
      if (leaving < 0) continue;
      filled -= nearStrong[leaving]!;
      lineSum -= nearLine[leaving]!;
      acrossSum -= across[row + leaving]!;
    }
  }

  // Lan ra tới hết nét: mọi chỗ có nét cách vệt vừa nhận không quá nửa đoạn xét
  const traces: Plane = { pixels: new Uint8Array(line.length), width, height };
  for (let y = 0; y < height; y++) {
    if (!rowHasCore[y] && !rowHasCore[y + 1] && !rowHasCore[y + 2]) continue;
    const row = y * width;
    const coreNear = (x: number) => core[row + x]! + (y ? core[row - width + x]! : 0) + (y + 1 < height ? core[row + width + x]! : 0);
    let reaching = 0;
    for (let x = -radius; x < width; x++) {
      if (x + radius < width) reaching += coreNear(x + radius);
      if (x < 0) continue;
      if (reaching && strong[row + x]) traces.pixels[row + x] = 1;
      if (x >= radius) reaching -= coreNear(x - radius);
    }
  }
  closeGaps(traces, Math.trunc(letterSize) | 1);
  dropShortRuns(traces, Math.max(3, Math.trunc(letterSize)));
  return thickenVertically(traces);
}
