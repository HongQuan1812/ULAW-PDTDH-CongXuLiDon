/* Dựng bảng từ chữ thẳng hàng, cho bảng không có kẻ dọc nên findTables không thấy. Chỉ xét chữ nằm ngoài các bảng có kẻ.
   Dòng: chữ cạnh nhau, ngang tầm. Cột: dải dọc có chữ, hai bên là khe trống suốt các dòng. Kết quả cùng kiểu với bảng có kẻ nên tìm header, nối bảng dùng chung cách. */
import type { CellBox } from '../frame/cells-in-frame';
import { looksLikeValue } from './cell-text';
import { middle, type Range, type Table } from './find-tables';

/** Một ô chữ của trang. */
interface Word {
  text: string;
  box: CellBox;
}

/** Một ô chữ theo toạ độ đã xoay. */
interface Piece extends Range { text: string; mid: number; isValue: boolean }
/** Một dòng chữ, trái sang phải. */
type Line = Piece[];
/** Một cột: phần có chữ [from, to], ranh giới hai bên [left, right]. */
interface Column { from: number; to: number; left: number; right: number }

/** Dòng dữ liệu có từ chừng này ô. */
const MIN_CELLS = 3;
/** Bảng có từ chừng này dòng dữ liệu. */
const MIN_LINES = 4;
/** Từ chừng này phần ô là số, mã, điểm thì là cột giá trị; bảng phải có từ 2 cột như vậy. */
const VALUE_COLUMN = 0.6;
/** Dòng cùng bố cục với dữ liệu: từ chừng này phần cột số (chỗ dòng có chữ) cũng là số. */
const SAME_KINDS = 0.5;
/** Khe giữa hai cột: dưới chừng này phần dòng có chữ lấn qua. */
const MAX_CROSSING = 0.12;
/** Cột phải có chữ ở từ chừng này phần dòng. */
const MIN_FILLED = 0.2;
/** Một dòng thuộc bảng khi có chữ ở từ chừng này phần số cột. */
const LINE_FILLED = 0.6;
/** Từ chừng này phần dòng trong vùng bảng phải là dòng dữ liệu. */
const MIN_DATA_LINES = 0.4;
/** Cột ngoài rìa phải có chữ ở từ chừng này phần dòng, không thì là chữ rác ngoài tờ giấy. */
const EDGE_FILLED = 0.5;
/** Mọi cột có tên rồi thì dòng trên cách quá chừng này lần cỡ chữ không còn là header. */
const SAME_HEADER = 1.8;
/** Hai dòng dữ liệu cách nhau quá chừng này lần khoảng cách dòng thì xét xem có còn chung cột không. */
const MAX_GAP = 3;
/** Header nằm trên dòng dữ liệu đầu, cao không quá chừng này dòng. */
const MAX_HEADER_LINES = 4;

const median = (numbers: readonly number[]) => [...numbers].sort((a, b) => a - b)[numbers.length >> 1] ?? 0;
const midOf = (line: Line) => median(line.map(({ mid }) => mid));

/** Độ nghiêng làm các ô dồn vào ít dòng nhất. */
function slopeOf(words: readonly Word[], letterSize: number): number {
  const points = words.map(({ box: [x0, y0, x1, y1] }) => [middle(x0, x1), middle(y0, y1)] as const);
  let best = { slope: 0, score: -1 };
  for (let step = 0; step <= 60; step++) {
    const slope = (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 0.004;
    const bins = new Map<number, number>();
    for (const [x, y] of points) {
      const bin = Math.round((y - slope * x) / (letterSize / 3));
      for (const near of [bin - 1, bin, bin + 1]) bins.set(near, (bins.get(near) ?? 0) + (near === bin ? 2 : 1));
    }
    const score = [...bins.values()].reduce((sum, count) => sum + count * count, 0);
    if (score > best.score) best = { slope, score };
  }
  return best.slope;
}

/** Nối ô thành dòng: ô kế bên phải gần nhất mà ngang tầm. */
function linesOf(pieces: readonly Piece[]): Line[] {
  const sorted = [...pieces].sort((a, b) => a.u0 - b.u0);
  const taken = new Set<Piece>();
  return sorted.flatMap((first): Line[] => {
    if (taken.has(first)) return [];
    const line = [first];
    for (let last: Piece | undefined = first; last; ) {
      taken.add(last);
      const from: Piece = last;
      last = sorted.find((next) => !taken.has(next) && next.u0 > from.u1 - (from.u1 - from.u0) * 0.2
        && Math.min(next.v1, from.v1) - Math.max(next.v0, from.v0) > 0.5 * Math.min(next.v1 - next.v0, from.v1 - from.v0));
      if (last) line.push(last);
    }
    return [line];
  }).sort((a, b) => midOf(a) - midOf(b));
}

/**
 * Các cột chung của nhiều dòng.
 * @param lines       các dòng dữ liệu
 * @param header      các dòng header: chỉ dùng để đặt ranh giới trong khe cho khỏi cắt ngang tên cột
 * @param letterSize  cỡ chữ (px)
 */
function columnsOf(lines: readonly Line[], header: readonly Line[], letterSize: number): Column[] {
  const step = letterSize / 4;
  const [start, end] = [Math.min(...lines.flat().map(({ u0 }) => u0)), Math.max(...lines.flat().map(({ u1 }) => u1))];
  const size = Math.ceil((end - start) / step) + 1;
  const cover = (rows: readonly Line[]) => {
    const counts = new Array<number>(size).fill(0);
    for (const row of rows) for (const { u0, u1 } of row) for (let bin = Math.max(0, Math.round((u0 - start) / step)); bin < Math.min(size, Math.round((u1 - start) / step)); bin++) counts[bin]!++;
    return counts;
  };
  const counts = cover(lines);
  const peaks: { from: number; to: number }[] = [];
  counts.forEach((count, bin) => {
    if (count <= MAX_CROSSING * lines.length) return;
    const last = peaks.at(-1);
    if (last && bin - last.to <= 1) last.to = bin;
    else peaks.push({ from: bin, to: bin });
  });
  const real = peaks.filter(({ from, to }) => lines.filter((line) => line.some(({ u0, u1 }) => { const center = (middle(u0, u1) - start) / step; return center >= from - 1 && center <= to + 1; })).length >= MIN_FILLED * lines.length);
  const names = cover(header);
  const borders = real.slice(1).map((next, index) => {
    const [from, to] = [real[index]!.to + 1, next.from];
    // Chỗ ít chữ nhất trong khe; bằng nhau thì lấy giữa đoạn
    const cost = (bin: number) => counts[bin]! + names[bin]! * lines.length;
    const bins = Array.from({ length: to - from + 1 }, (_, offset) => from + offset);
    const least = Math.min(...bins.map(cost));
    return start + step * median(bins.filter((bin) => cost(bin) === least));
  });
  return real.map(({ from, to }, index) => ({ from: start + from * step, to: start + (to + 1) * step, left: borders[index - 1] ?? start - letterSize, right: borders[index] ?? end + letterSize }));
}

/** Các cột mà một ô chữ nằm lên. @returns [đầu, cuối] */
function spanOf(piece: Piece, columns: readonly Column[]): [number, number] {
  const center = middle(piece.u0, piece.u1);
  const covered = columns.flatMap(({ from, to }, index) => (Math.min(piece.u1, to) - Math.max(piece.u0, from) > 0.6 * (to - from) ? [index] : []));
  const home = columns.findIndex(({ left, right }) => center >= left && center < right);
  const own = home < 0 ? (center < columns[0]!.left ? 0 : columns.length - 1) : home;
  return [Math.min(own, ...covered), Math.max(own, ...covered)];
}

/** Số cột mà dòng có chữ. */
const filledBy = (line: Line, columns: readonly Column[]) => columns.filter(({ left, right }) => line.some(({ u0, u1 }) => middle(u0, u1) >= left && middle(u0, u1) < right)).length;

/** Bỏ dần các dòng không lấp đủ cột (chữ rác, khối thông tin cá nhân) cho tới khi các dòng còn lại khớp nhau. */
function keepFitting(lines: Line[], letterSize: number): Line[] {
  for (let turn = 0; turn < 5 && lines.length >= MIN_LINES; turn++) {
    const columns = columnsOf(lines, [], letterSize);
    const kept = lines.filter((line) => filledBy(line, columns) >= Math.max(MIN_CELLS, LINE_FILLED * columns.length));
    if (kept.length === lines.length) break;
    lines = kept;
  }
  return lines;
}

/** Bỏ các cột thưa chữ ở hai rìa. */
function trimEdges(columns: Column[], lines: readonly Line[]): Column[] {
  const isFull = (column: Column) => lines.filter((line) => filledBy(line, [column])).length >= EDGE_FILLED * lines.length;
  return columns.slice(Math.max(0, columns.findIndex(isFull)), columns.findLastIndex(isFull) + 1);
}

/** Các ô chữ của dòng nằm trong cột. */
const piecesAt = (line: Line, { left, right }: Column) => line.filter(({ u0, u1 }) => middle(u0, u1) >= left && middle(u0, u1) < right);

/** Các cột số: đa số dòng có chữ ở cột đó, và chữ đó là số, mã, điểm. */
const valueColumns = (lines: readonly Line[], columns: readonly Column[]) => columns.filter((column) => {
  const pieces = lines.flatMap((line) => piecesAt(line, column));
  return pieces.length >= 0.5 * lines.length && pieces.filter(({ isValue }) => isValue).length >= VALUE_COLUMN * pieces.length;
});

/**
 * Cách xét một dòng có cùng bố cục với các dòng dữ liệu không: ở các cột số, dòng đó cũng là số.
 * Dòng thông tin chung ("Ngành … | Niên khóa | 2003 | 2006") có thể nằm đúng cột mà vẫn có chữ ở cột số.
 * @param group       các dòng dữ liệu, trên xuống dưới
 * @param letterSize  cỡ chữ (px)
 * @returns           hàm: dòng → cùng bố cục hay không
 */
function layoutOf(group: readonly Line[], letterSize: number): (line: Line) => boolean {
  // Lấy mẫu ở nửa dưới: dòng lẫn vào từ phần đầu tờ giấy nằm ở trên
  const sample = group.slice(-Math.max(MIN_LINES, Math.ceil(group.length / 2)));
  const numeric = valueColumns(sample, columnsOf(sample, [], letterSize));
  return (line) => {
    const filled = numeric.map((column) => piecesAt(line, column)).filter((pieces) => pieces.length);
    return filled.filter((pieces) => pieces.some(({ isValue }) => isValue)).length >= SAME_KINDS * filled.length;
  };
}

/**
 * Tìm các bảng không có kẻ dọc.
 * @param words       chữ nằm ngoài bảng có kẻ
 * @param letterSize  cỡ chữ (px)
 * @returns           các bảng, ô kín là ô dựng từ dòng và cột
 */
export function findTextTables(words: readonly Word[], letterSize: number): Table[] {
  const shown = words.filter(({ text }) => text.trim());
  if (shown.length < MIN_CELLS * MIN_LINES) return [];
  const slope = slopeOf(shown, letterSize);
  const pieces = shown.map(({ text, box: [x0, y0, x1, y1] }): Piece => {
    const [x, y, halfWidth, halfHeight] = [middle(x0, x1), middle(y0, y1), (x1 - x0) / 2, (y1 - y0) / 2];
    const [u, v] = [x + slope * y, y - slope * x];
    return { text, mid: v, isValue: looksLikeValue(text), u0: u - halfWidth, u1: u + halfWidth, v0: v - halfHeight, v1: v + halfHeight };
  });
  const lines = linesOf(pieces);
  const data = lines.filter((line) => line.length >= MIN_CELLS && line.filter(({ isValue }) => isValue).length >= 2 && !line.some(({ text, isValue }) => /:/.test(text) && !isValue));
  if (data.length < MIN_LINES) return [];
  const pitch = Math.max(letterSize, median(data.slice(1).map((line, index) => midOf(line) - midOf(data[index]!))));

  // Cụm dòng gần nhau; hai cụm xa nhau mà gộp lại không mất cột nào thì là một bảng
  const groups: Line[][] = [];
  for (const line of data) {
    const last = groups.at(-1);
    if (last && midOf(line) - midOf(last.at(-1)!) < MAX_GAP * pitch) last.push(line);
    else groups.push([line]);
  }
  const merged: Line[][] = [];
  for (const group of groups) {
    const last = merged.at(-1);
    const count = (rows: Line[]) => columnsOf(rows, [], letterSize).length;
    if (last && count([...last, ...group]) >= Math.max(count(last), count(group))) last.push(...group);
    else merged.push(group);
  }

  return merged.flatMap((found): Table[] => {
    let group = keepFitting(found, letterSize);
    if (group.length < MIN_LINES) return [];
    // Mép trên của bảng: dòng đầu tiên cùng bố cục với dữ liệu; các dòng khác bố cục ở trên nó là thông tin chung của tờ giấy
    const isSameLayout = layoutOf(group, letterSize);
    const first = group.findIndex(isSameLayout);
    const start = first > 0 ? midOf(group[first - 1]!) : -Infinity;
    group = keepFitting(group.slice(Math.max(0, first)), letterSize);
    if (group.length < MIN_LINES) return [];
    // Dòng đọc sai điểm nên chưa được tính là dữ liệu: lấp đủ cột và có ít nhất một giá trị thì nhận vào
    const core = columnsOf(group, [], letterSize);
    const [above, below] = [Math.max(start, midOf(group[0]!) - MAX_GAP * pitch), midOf(group.at(-1)!) + MAX_GAP * pitch];
    group = lines.filter((line) => group.includes(line) || (midOf(line) > above && midOf(line) < below && line.some(({ isValue }) => isValue) && isSameLayout(line) && filledBy(line, core) >= Math.max(MIN_CELLS, LINE_FILLED * core.length)));
    const [top, bottom] = [lines.indexOf(group[0]!), lines.indexOf(group.at(-1)!)];
    if (group.length < MIN_DATA_LINES * (bottom - top + 1)) return [];
    const body = trimEdges(columnsOf(group, [], letterSize), group);
    if (body.length < MIN_CELLS) return [];
    const inBody = (line: Line) => line.filter(({ u0, u1 }) => middle(u0, u1) > body[0]!.left && middle(u0, u1) < body.at(-1)!.right);
    const header: Line[] = [];
    for (let index = top - 1; index >= 0 && header.length < MAX_HEADER_LINES; index--) {
      const line = inBody(lines[index]!);
      if (!line.length) continue;
      const gap = midOf(header[0] ?? group[0]!) - midOf(line);
      const isNamed = header.length > 0 && body.every((column) => header.some((other) => filledBy(other, [column])));
      if (gap > 2.5 * pitch || (isNamed && gap > SAME_HEADER * letterSize) || (line.length > 1 && line.some(({ text, isValue }) => isValue || /:/.test(text)))) break;
      // Dòng một ô thì bước qua: hàng chia "2009", "Học kỳ 1", hay chữ header rớt dòng
      header.unshift(line);
    }
    while (header.length && header[0]!.length < 2) header.shift();
    const columns = trimEdges(columnsOf(group, header, letterSize), group);
    if (columns.length < MIN_CELLS || valueColumns(group, columns).length < 2) return [];
    const [left, right] = [columns[0]!.left, columns.at(-1)!.right];
    const rows = [...header, ...lines.slice(top, bottom + 1)].map((line) => line.filter(({ u0, u1 }) => middle(u0, u1) > left && middle(u0, u1) < right)).filter((line) => line.length);

    // Trang cong: tầm của dòng ở mỗi cột lấy theo ô gần nhất
    const levelAt = (line: Line, u: number) => line.reduce((best, piece) => (Math.abs(middle(piece.u0, piece.u1) - u) < Math.abs(middle(best.u0, best.u1) - u) ? piece : best)).mid;
    const cells = rows.flatMap((line, row) => {
      const spans = line.map((piece) => spanOf(piece, columns));
      const result: Range[] = [];
      for (let index = 0; index < columns.length; index++) {
        const last = Math.max(index, ...spans.filter(([from, to]) => from === index && !spans.some(([other]) => other > from && other <= to)).map(([, to]) => to));
        const center = middle(columns[index]!.left, columns[last]!.right);
        const level = levelAt(line, center);
        const [before, after] = [rows[row - 1], rows[row + 1]].map((other) => other && levelAt(other, center));
        const v0 = before !== undefined && before < level ? Math.max(middle(before, level), level - pitch) : level - pitch / 2;
        const v1 = after !== undefined && after > level ? Math.min(middle(after, level), level + pitch) : level + pitch / 2;
        result.push({ u0: columns[index]!.left, u1: columns[last]!.right, v0, v1 });
        index = last;
      }
      return result;
    });
    const v0 = Math.min(...cells.map((cell) => cell.v0));
    return [{ isRuled: false, u0: left, u1: right, v0, v1: Math.max(...cells.map((cell) => cell.v1)), slope, headSlope: slope, headerBottom: v0, cells }];
  });
}
