/* Gắn nhãn cho từng box chữ, chỉ dựa vào tờ giấy (plan.md, mục Nhãn trên minh chứng).
   1 phân vùng bảng từ grid mask · 2 tìm header mỗi bảng · 3 nhãn: trong bảng dóng lên header, ngoài bảng xét dấu ":" rồi trái và trên.
   Trang nghiêng: mọi so sánh hàng, cột tính theo (u, v) là (x, y) đã xoay theo độ nghiêng của bảng. */
export interface Mask { pixels: Uint8Array; width: number; height: number }
export interface TextBox { row: number; box: [number, number, number, number]; text: string }
interface Range { u0: number; u1: number; v0: number; v1: number }
/** headSlope: độ nghiêng riêng của phần đầu bảng (trang cong thì khác phần dưới); headerBottom tính theo độ nghiêng đó. */
export interface Table extends Range { slope: number; headSlope: number; headerBottom: number; cells: Range[] }
export type Place = 'header' | 'table' | 'outside';
export interface Labelled extends TextBox { place: Place; table: number; value: string; labels: string[]; unsure?: string }

/** Thu nhỏ mặt nạ chừng này lần: nhanh, và nối các kẽ hở vài px. */
const SHRINK = 4;
/** Lệch không quá chừng này lần cỡ chữ thì coi là cùng một đường. */
const SAME_LINE = 0.7;
/** Ô hẹp hơn chừng này lần cỡ chữ là khe giữa kẻ đôi. */
const MIN_CELL = 0.6;
/** Nhãn bên trên cách không quá chừng này lần chiều cao box. */
const MAX_ABOVE = 2;

const middle = (a: number, b: number) => (a + b) / 2;
const median = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[numbers.length >> 1] ?? 0;

/** Đánh số các mảng liền nhau có cùng giá trị kẻ / không kẻ. Kẻ nối cả chéo, chỗ trống thì không (khỏi lọt qua góc ô). */
function regions({ pixels, width, height }: Mask) {
  const ids = new Int32Array(width * height).fill(-1);
  const list: { rule: boolean; edge: boolean; points: number[] }[] = [];
  for (let first = 0; first < ids.length; first++) {
    if (ids[first] !== -1) continue;
    const rule = pixels[first]! > 0;
    const region = { rule, edge: false, points: [first] };
    ids[first] = list.length;
    for (let at = 0; at < region.points.length; at++) {
      const point = region.points[at]!;
      const [x, y] = [point % width, Math.floor(point / width)];
      if (!x || !y || x === width - 1 || y === height - 1) region.edge = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || (!rule && dx && dy) || x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
        const next = point + dy * width + dx;
        if (ids[next] !== -1 || pixels[next]! > 0 !== rule) continue;
        ids[next] = list.length;
        region.points.push(next);
      }
    }
    list.push(region);
  }
  return { ids, list };
}

const shrink = ({ pixels, width, height }: Mask): Mask => {
  const [w, h] = [Math.ceil(width / SHRINK), Math.ceil(height / SHRINK)];
  const small = new Uint8Array(w * h);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (pixels[y * width + x]! > 127) small[Math.floor(y / SHRINK) * w + Math.floor(x / SHRINK)] = 1;
  return { pixels: small, width: w, height: h };
};

/** Số nhóm không chồng nhau của các khoảng: đếm hàng (v) hoặc cột (u) của bảng. */
function groups(ranges: [number, number][]): number {
  let [count, end] = [0, -Infinity];
  for (const [from, to] of [...ranges].sort((a, b) => a[1] - b[1])) if (from >= end - 2 * SHRINK) { count++; end = to; }
  return count;
}

/** Đáy header: từ các ô chạm mép trên xuống đáy ô cao nhất. Các ô ở đáy mà phần lớn bề ngang là ô gộp ngang (dưới có từ 2 ô) thì lấy thêm một hàng.
    Phần lớn, vì chỉ một ô như vậy thường là sót một vạch dọc chứ không phải gộp. */
function findHeaderBottom(cells: Range[], near: number): number {
  const top = Math.min(...cells.map((cell) => cell.v0));
  let bottom = Math.max(...cells.filter((cell) => cell.v0 - top < near).map((cell) => cell.v1));
  for (let round = 0; round < 4; round++) {
    const last = cells.filter((cell) => Math.abs(cell.v1 - bottom) < near);
    const under = last.map((cell) => cells.filter((other) => Math.abs(other.v0 - cell.v1) < near && middle(other.u0, other.u1) > cell.u0 && middle(other.u0, other.u1) < cell.u1));
    const wide = (picked: Range[]) => picked.reduce((sum, cell) => sum + cell.u1 - cell.u0, 0);
    const merged = last.filter((_, at) => under[at]!.length >= 2);
    if (!merged.length || wide(merged) <= wide(last) / 2) break;
    bottom = Math.min(...under.filter((list) => list.length >= 2).flat().map((cell) => cell.v1));
  }
  return bottom;
}

/** Leo từng ô một từ cột đang đứng lên tới header, theo ô ngay trên có bề ngang gần bằng: trang cong, chụp xéo vẫn đúng cột. Hàng gộp (vd "Học kỳ 2") thì bước qua. */
function climb(table: Table, column: readonly [number, number], v: number, near: number): readonly [number, number] {
  let [from, to] = column;
  let top = v;
  for (;;) {
    const next = table.cells.filter((cell) => {
      const overlap = Math.min(to, cell.u1) - Math.max(from, cell.u0);
      return cell.v1 <= top + near && middle(cell.v0, cell.v1) < top && overlap > 0.6 * Math.max(to - from, cell.u1 - cell.u0);
    }).sort((a, b) => b.v1 - a.v1)[0];
    if (!next) return [from, to];
    [from, to, top] = [next.u0, next.u1, next.v0];
  }
}

/** Các vùng bảng của trang: cụm đường kẻ chạm nhau, có từ 2 hàng × 2 cột ô kín. */
export function findTables(mask: Mask, letter: number) {
  const small = shrink(mask);
  const { ids, list } = regions(small);
  const cellsOf = new Map<number, number[]>();
  list.forEach((region, id) => {
    if (region.rule || region.edge) return;
    // Điểm đầu tiên của ô (trên cùng) nằm ngay dưới một đường kẻ: ô thuộc cụm của đường đó
    const owner = ids[region.points[0]! - small.width]!;
    cellsOf.set(owner, [...(cellsOf.get(owner) ?? []), id]);
  });
  const tables: Table[] = [];
  for (const cellIds of cellsOf.values()) {
    const shapes = cellIds.map((id) => list[id]!.points.map((point) => [(point % small.width) * SHRINK, Math.floor(point / small.width) * SHRINK] as const));
    // Độ nghiêng: mép trên của ô ở 1/5 trái so với 1/5 phải
    const slopesOf = (some: typeof shapes) => some.flatMap((points) => {
      let [x0, x1] = [Infinity, -Infinity];
      for (const [x] of points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      if (x1 - x0 < 4 * letter) return [];
      const topAt = (from: number, to: number) => { const tops = new Map<number, number>(); for (const [x, y] of points) if (x >= from && x <= to) tops.set(x, Math.min(tops.get(x) ?? Infinity, y)); return median([...tops.values()]); };
      const span = x1 - x0;
      return [(topAt(x1 - span / 5, x1) - topAt(x0, x0 + span / 5)) / (0.8 * span)];
    });
    const slope = median(slopesOf(shapes));
    const place = (points: (typeof shapes)[number], slope: number) => {
      const range = { u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity };
      for (const [x, y] of points) {
        const [u, v] = [x + slope * y, y - slope * x];
        range.u0 = Math.min(range.u0, u); range.u1 = Math.max(range.u1, u + SHRINK); range.v0 = Math.min(range.v0, v); range.v1 = Math.max(range.v1, v + SHRINK);
      }
      return range;
    };
    const whole = shapes.map((points) => ({ points, range: place(points, slope) })).filter(({ range }) => Math.min(range.u1 - range.u0, range.v1 - range.v0) >= MIN_CELL * letter);
    const cells = whole.map(({ range }) => range);
    if (groups(cells.map((cell) => [cell.u0, cell.u1])) < 2 || groups(cells.map((cell) => [cell.v0, cell.v1])) < 2) continue;
    const table = { u0: Math.min(...cells.map((c) => c.u0)), u1: Math.max(...cells.map((c) => c.u1)), v0: Math.min(...cells.map((c) => c.v0)), v1: Math.max(...cells.map((c) => c.v1)) };
    const head = whole.filter(({ range }) => range.v0 < table.v0 + 5 * letter).map(({ points }) => points);
    const headSlopes = slopesOf(head);
    const headSlope = headSlopes.length >= 2 ? median(headSlopes) : slope;
    const headerBottom = findHeaderBottom(whole.map(({ points }) => place(points, headSlope)), SAME_LINE * letter);
    tables.push({ ...table, slope, headSlope, cells, headerBottom });
  }
  return { tables, small };
}

/** Gắn nhãn mọi box của trang. */
export function labelBoxes(mask: Mask, boxes: TextBox[], letter: number): { tables: Table[]; boxes: Labelled[] } {
  const { tables, small } = findTables(mask, letter);
  const placed = boxes.map((text) => {
    const [x, y] = [middle(text.box[0], text.box[2]), middle(text.box[1], text.box[3])];
    const at = (table: Table) => ({ u: x + table.slope * y, v: y - table.slope * x });
    const inside = tables.map((table, id) => ({ table, id })).filter(({ table }) => { const { u, v } = at(table); return u > table.u0 && u < table.u1 && v > table.v0 && v < table.v1; });
    const found = inside.sort((a, b) => a.table.cells.length - b.table.cells.length)[0];
    if (!found) return { ...text, table: -1, place: 'outside' as Place, u: x, v: y, column: null };
    const { u, v } = at(found.table);
    // Bề ngang cột: ô kín chứa box; ô hở thì dò đường kẻ gần nhất hai bên
    const cell = found.table.cells.find((c) => u > c.u0 && u < c.u1 && v > c.v0 && v < c.v1);
    const scan = (step: number) => {
      for (let px = Math.floor(x / SHRINK); px >= 0 && px < small.width; px += step) {
        const py = Math.round((y + (px * SHRINK - x) * found.table.slope) / SHRINK);
        if (py < 0 || py >= small.height) return null;
        if (small.pixels[py * small.width + px]) return px * SHRINK + found.table.slope * y;
      }
      return null;
    };
    const [left, right] = cell ? [cell.u0, cell.u1] : [scan(-1), scan(1)];
    return { ...text, table: found.id, place: (y - found.table.headSlope * x < found.table.headerBottom ? 'header' : 'table') as Place, u, v, column: left !== null && right !== null ? ([left, right] as const) : null };
  });

  const labelled = placed.map((item): Labelled => {
    const base = { row: item.row, box: item.box, text: item.text, place: item.place, table: item.table, value: item.text, labels: [] as string[] };
    if (item.place === 'header') return { ...base, labels: [item.text] };
    if (item.place === 'table') {
      if (!item.column) return { ...base, unsure: 'không rõ bề ngang cột' };
      const table = tables[item.table]!;
      const [from, to] = climb(table, item.column, item.v, SAME_LINE * letter);
      const center = middle(from, to);
      const spanning = placed.filter((other) => other.table === item.table && other.place === 'header' && other.text.trim()
        && ((other.column && center > other.column[0] && center < other.column[1]) || (other.u > from && other.u < to))
        // Tên bảng: ô gộp hết bề ngang bảng
        && !(other.column && other.column[1] - other.column[0] > 0.9 * (table.u1 - table.u0)));
      // Header sót vạch dọc, một ô chứa hai tên cột cạnh nhau: chỉ lấy chữ nằm ngay trên cột mình
      const sameCell = (a: (typeof placed)[number], b: (typeof placed)[number]) => a.column && b.column && Math.abs(a.column[0] - b.column[0]) < letter && Math.abs(a.column[1] - b.column[1]) < letter;
      const onColumn = (other: (typeof placed)[number]) => other.u > from && other.u < to;
      const above = spanning.filter((other) => onColumn(other) || !spanning.some((twin) => sameCell(other, twin) && onColumn(twin) && Math.abs(twin.v - other.v) < letter));
      const apart = above.some((a) => above.some((b) => a.column && b.column && a.column[1] <= b.column[0] + letter));
      if (apart) return { ...base, unsure: 'ô nằm dưới nhiều cột' };
      // Chữ cùng một ô header ghép bằng dấu cách, khác tầng ghép bằng ›
      const tiers: { key: string; v: number; parts: typeof above }[] = [];
      for (const other of [...above].sort((a, b) => a.v - b.v)) {
        const cell = table.cells.find((c) => other.u > c.u0 && other.u < c.u1 && other.v > c.v0 && other.v < c.v1);
        const key = cell ? `${cell.u0},${cell.v0}` : 'open';
        const tier = tiers.find((t) => t.key === key);
        if (tier) tier.parts.push(other); else tiers.push({ key, v: other.v, parts: [other] });
      }
      if (!tiers.length) return { ...base, unsure: 'không thấy chữ ở header' };
      return { ...base, labels: [tiers.map((t) => t.parts.sort((a, b) => (Math.abs(a.v - b.v) > letter / 2 ? a.v - b.v : a.u - b.u)).map((part) => part.text.trim()).join(' ')).join(' › ')] };
    }
    // Ngoài bảng: ":" có chữ hai bên thì cắt đôi
    const colon = item.text.indexOf(':');
    const [before, after] = colon < 0 ? ['', ''] : [item.text.slice(0, colon).trim(), item.text.slice(colon + 1).trim()];
    if (before && after) return { ...base, value: after, labels: [before] };
    const [x0, y0, x1, y1] = item.box;
    const others = placed.filter((other) => other !== item && other.place === 'outside' && other.text.trim());
    const left = others.filter(({ box }) => box[2] <= x0 + letter / 2 && Math.min(box[3], y1) - Math.max(box[1], y0) > 0.5 * Math.min(box[3] - box[1], y1 - y0)).sort((a, b) => b.box[2] - a.box[2])[0];
    const overlap = (box: TextBox['box']) => Math.min(box[2], x1) - Math.max(box[0], x0);
    const top = others.filter(({ box }) => box[3] <= y0 + (y1 - y0) / 2 && y0 - box[3] < MAX_ABOVE * (y1 - y0) && overlap(box) > 0).sort((a, b) => (Math.abs(a.box[3] - b.box[3]) > letter / 2 ? b.box[3] - a.box[3] : overlap(b.box) - overlap(a.box)))[0];
    return { ...base, labels: [left, top].flatMap((other) => (other ? [other.text.trim()] : [])) };
  });
  return { tables, boxes: labelled };
}
