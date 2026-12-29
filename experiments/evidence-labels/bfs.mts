/* Thử hai luật so khớp tới kết quả cuối (README, Kết quả 4). Giả lập: người nộp khoanh cả dòng một môn, gõ đúng / gõ sai điểm.
   Đáp án cột điểm hệ 10 (khoảng x tâm ô) chỉ tay từng trang, không dựa vào nhãn máy gắn. So giá trị dùng nguyên code app. */
import { readFileSync, writeFileSync } from 'node:fs';
import { matchEvidenceItem } from './shared/business-rules/forms--evidence-match';
import { normalizeCiteText as norm } from './shared/business-rules/forms--cite-match';

const TRUTH = `1:1668-1680 3:1068-1082,2042-2050 4:1948-1950 7:1618-1622 9:1603-1612 10:1932-1934 11:2237-2252 12:1732-1769 13:1312-1324 14:1903-1927 15:1750-1784 17:2410-2442 18:2290-2340 20:1206-1216,2432-2434 21:1358-1369 23:2142-2146 24:2018-2128 25:1674-1688 27:2396-2496 28:1190-1226 29:1910-1914 31:1300-1314,2664-2748 33:2645-2659 34:1768-1772,3816-3820 35:1096-1100,2476-2479 36:2736-2751 37:1798-1805 38:1341-1350,2631-2634 39:2082-2111 40:1950-1972,3306-3358 42:2334-2369 43:2144-2200 45:2572-2650 46:2357-2378 48:1142-1168,2448-2462 49:1140-1150,2512-2530 50:1310-1320 52:1265-1304 53:2486-2498 55:2445-2468 56:1789-1796 57:1811-1822,3586-3597 58:1112-1138,2428-2452 59:1268-1278,2605-2610 60:1686-1708 61:1240-1243,2650-2656 63:1254-1296,2449-2504 64:1982-2084 66:1588-1614 67:2300-2306 68:1908-1928 69:1949-1978 70:2218-2232 71:1096-1122,2435-2454 72:2222-2244 73:1266-1288,2458-2471 74:1770-1772,3740-3744 75:2417-2542 77:2124-2192 78:1626-1636,2803-2870 79:1862-1872,3768-3778 80:2275-2387 81:2554-2581 82:2302-2326 83:1938-2022 84:1742-1744 85:1350-1368,2682-2701 87:3182-3214 88:1174-1191,2566-2622 89:2582-2599 92:1675-1690 93:1506-1520,3591-3596 94:1407-1413,3253-3286 95:1561-1597,3392-3473 97:2074-2078 98:2018-2064 101:2308-2338 102:1582-1602,3480-3485 103:1697-1711 105:1402-1404 106:1652-1660 108:1280-1287,2456-2470 109:1335-1352,2620-2637 110:1758-1828 111:1290-1296,2748-2766 112:2262-2388 113:2342-2358 114:1015-1017,2336-2357 115:1674-1688 116:2428-2459 117:1430-1436,2734-2746 118:2207-2218 120:1363-1422 121:1184-1192 122:2605-2608 123:2075-2122 124:1843-1860,3764-3772 126:1212-1256 129:1668-1670 130:1146-1150,2482-2486 131:2012-2028 132:1808-1814 133:1486-1502 134:1922-1927 135:2147-2168 136:2262-2270 137:2240-2321 138:1225-1261,2510-2554 139:1648-1654 140:1064-1121,2254-2321 141:1890-1932 142:1170-1229,2482-2514 143:1090-1108,2436-2442 144:1920-1984 145:1766-1790,3798-3894 146:2070-2099 147:1140-1148 148:2656-2658 149:2615-2909 150:1100-1126,2390-2408`;
const SCORE = ['Điểm', 'Điểm số', 'Điểm 10', 'Điểm hệ 10', 'Hệ 10', 'Thang 10', 'Thang điểm 10', 'Đ.10', 'ĐTK', 'Điểm thi', 'Điểm tổng kết', 'Điểm HP', 'Điểm L1', 'Điểm lần 1', 'Lần 1', 'TB', 'Điểm số hệ 10'];
const wanted = new Set(SCORE.map(norm));

type Cell = { value: string; labels: string[]; pieces: string[]; box: number[]; row: number };
type Outcome = 'match' | 'mismatch' | 'review' | 'unread' | 'missing';
const center = (cell: Cell) => (cell.box[0]! + cell.box[2]!) / 2;

/** Bỏ ít mảnh nhất mà trùng nhãn câu hỏi: 0 = đủ mảnh; không trùng: Infinity. Trên 10 mảnh thì chỉ thử đủ mảnh và từng mảnh. */
const memo = new Map<string, number>();
function levelOf(cell: Cell): number {
  const parts = cell.pieces.map(norm).filter(Boolean);
  const key = parts.join('|');
  if (memo.has(key)) return memo.get(key)!;
  let best = Infinity;
  if (parts.length > 10) best = wanted.has(parts.join(' ')) ? 0 : parts.some((part) => wanted.has(part)) ? parts.length - 1 : Infinity;
  else for (let mask = 1; mask < 1 << parts.length; mask++) {
    const picked = parts.filter((_, at) => mask & (1 << at));
    if (wanted.has(picked.join(' '))) best = Math.min(best, parts.length - picked.length);
  }
  memo.set(key, best);
  return best;
}
/** Số mảnh thừa: mảnh không nằm trong cách ghép nào trùng nhãn câu hỏi. 'Điểm' + 'Đ.10' cả hai đều trùng: 0; 'Điểm' + 'Đ.4': 1. */
const spareMemo = new Map<string, number>();
function spareOf(cell: Cell): number {
  const parts = cell.pieces.map(norm).filter(Boolean);
  const key = parts.join('|');
  if (spareMemo.has(key)) return spareMemo.get(key)!;
  let covered = 0;
  if (parts.length > 10) parts.forEach((part, at) => { if (wanted.has(part)) covered |= 1 << at; });
  else for (let mask = 1; mask < 1 << parts.length; mask++) if (wanted.has(parts.filter((_, at) => mask & (1 << at)).join(' '))) covered |= mask;
  const spare = covered ? parts.filter((_, at) => !(covered & (1 << at))).length : Infinity;
  spareMemo.set(key, spare);
  return spare;
}
/** So giá trị bằng code app, chỉ trên các ô đã chọn. */
const compare = (frame: Cell[], chosen: (cell: Cell) => boolean, typed: string) =>
  matchEvidenceItem([{ key: 'k', label: 'Điểm', kind: 'number', value: typed, labels: ['Điểm'] }] as any, {
    machineText: 'x', cells: frame.map((cell) => ({ ...cell, labels: chosen(cell) ? ['Điểm'] : [] })) as any })[0] as Outcome;
/** BFS trên mọi ô trong khung, dừng ở tầng đầu tiên trùng; tầng dưới mà khác giá trị thì Cần xem lại. */
function bfs(frame: Cell[], typed: string, level: (cell: Cell) => number): Outcome {
  const found = Math.min(...frame.map(level));
  if (found === Infinity) return 'review';
  const outcome = compare(frame, (cell) => level(cell) === found, typed);
  return outcome === 'mismatch' && found > 0 ? 'review' : outcome;
}
const isOld = (cell: Cell) => cell.labels.some((label) => wanted.has(norm(label)));
const WAYS: Record<string, (frame: Cell[], typed: string) => Outcome> = {
  'App đang có': (frame, typed) => compare(frame, isOld, typed),
  'Mảnh rời, chưa có luật': (frame, typed) => compare(frame, (cell) => levelOf(cell) < Infinity, typed),
  'Mảnh rời + luật 1': (frame, typed) => { const found = Math.min(...frame.map(levelOf)); return found === Infinity ? 'review' : compare(frame, (cell) => levelOf(cell) === found, typed); },
  'Mảnh rời + luật 1 + 2': (frame, typed) => bfs(frame, typed, levelOf),
  // Đủ mảnh của MỘT tầng header (vd ĐIỂM › Thang 10) cũng tính là đủ
  'Như trên, đủ một tầng = đủ': (frame, typed) => bfs(frame, typed, (cell) => (isOld(cell) ? 0 : levelOf(cell))),
  // Tầng = số mảnh thừa
  'Đếm mảnh thừa + luật 2': (frame, typed) => bfs(frame, typed, spareOf),
  // Thêm: chỉ trùng một phần mà các ô tìm được ghi số khác nhau thì không biết ô nào, Cần xem lại
  'Như trên + nhiều ô thì xem lại': (frame, typed) => {
    const found = Math.min(...frame.map(spareOf));
    const values = new Set(frame.filter((cell) => spareOf(cell) === found).map((cell) => cell.value.trim()));
    return found > 0 && values.size > 1 ? 'review' : bfs(frame, typed, spareOf);
  },
};

const grades = new Map(JSON.parse(readFileSync('/out/rounds/grades.json', 'utf8')).map((g: any) => [g.so, g]));
const count: Record<string, Record<string, Record<string, number>>> = {};
const bad: any[] = [];
let lines = 0, pages = 0, withOther = 0;
for (const entry of TRUTH.split(' ')) {
  const [no, spans] = entry.split(':') as [string, string];
  const cells: Cell[] = JSON.parse(readFileSync(`/out/rounds/pieces/${(grades.get(+no) as any).anh}.json`, 'utf8'));
  const width = Math.max(...cells.map((cell) => cell.box[2]!));
  const ranges = spans.split(',').map((span) => span.split('-').map(Number) as [number, number]);
  // Bảng chia hai nửa: ranh giới là cột STT của nửa phải (số nguyên, có số trên 10)
  let split = Infinity;
  if (ranges.length > 1) {
    const order = cells.filter((cell) => /^\d{2}$/.test(cell.value.trim()) && +cell.value > 10 && center(cell) > ranges[0]![1] + 40 && center(cell) < ranges[1]![0] - 200).map(center).sort((a, b) => a - b);
    split = order.length > 3 ? order[Math.floor(order.length / 2)]! - 0.025 * width : (ranges[0]![1] + ranges[1]![0]) / 2 - 0.1 * width;
  }
  let used = 0;
  ranges.forEach(([from, to], half) => {
    for (const truth of cells.filter((cell) => center(cell) >= from - 8 && center(cell) <= to + 8)) {
      const value = truth.value.trim();
      if (!/^\d{1,2}([.,]\d{1,2})?$/.test(value) || Number(value.replace(',', '.')) > 10 || truth.labels.includes(value)) continue;
      const frame = cells.filter((cell) => cell.row === truth.row && (ranges.length < 2 || (half ? center(cell) >= split : center(cell) < split)));
      if (!frame.some((cell) => cell !== truth && /[^\W\d]{3}/u.test(cell.value.normalize('NFD')))) continue; // không phải dòng môn học
      lines++; used++;
      const right = Number(value.replace(',', '.'));
      const numbers = frame.map((cell) => Number(cell.value.trim().replace(',', '.')));
      const absent = [right - 1, right + 1, right - 2, right + 2, right - 0.5].find((n) => n >= 0 && n <= 10 && !numbers.includes(n))!;
      const other = frame.find((cell) => center(cell) > to + 20 && /^\d([.,]\d{1,2})?$/.test(cell.value.trim()) && Number(cell.value.trim().replace(',', '.')) !== right);
      const typed: Record<string, string | undefined> = { 'gõ đúng': String(right), 'gõ sai': String(+absent.toFixed(2)), 'gõ nhầm số cột bên phải (hệ 4)': other?.value.trim() };
      if (other) withOther++;
      for (const [way, run] of Object.entries(WAYS)) for (const [kind, text] of Object.entries(typed)) {
        if (text === undefined) continue;
        const outcome = run(frame, text);
        ((count[kind] ??= {})[way] ??= {})[outcome] = (count[kind]![way]![outcome] ?? 0) + 1;
        if ((kind === 'gõ đúng') === (outcome === 'mismatch') && outcome !== 'review' && !(kind !== 'gõ đúng' && outcome === 'mismatch')) bad.push({ no, way, kind, outcome, text, frame: frame.filter((c) => /\d/.test(c.value)).map((c) => `${c.value}←${c.pieces.join('+')}`) });
      }
    }
  });
  if (used) pages++; else console.log('không có dòng dùng được: #' + no);
}
console.log(`${pages} trang, ${lines} dòng môn, ${withOther} dòng có số khác bên phải`);
for (const [kind, ways] of Object.entries(count)) {
  console.log('\n' + kind);
  for (const [way, c] of Object.entries(ways)) { const n = Object.values(c).reduce((a, b) => a + b, 0); console.log(' ', way.padEnd(30), ['match', 'mismatch', 'review', 'unread'].map((k) => `${k} ${c[k] ?? 0} (${((100 * (c[k] ?? 0)) / n).toFixed(1)}%)`).join(' · ')); }
}
const group: Record<string, any> = {};
for (const b of bad) { const k = `${b.way} | ${b.kind} → ${b.outcome}`; (group[k] ??= {})[b.no] = ((group[k] ?? {})[b.no] ?? 0) + 1; }
console.log('\nBáo sai, theo trang:'); for (const [k, v] of Object.entries(group)) console.log(' ', k, JSON.stringify(v));
writeFileSync('/out/rounds/bfs-bad.json', JSON.stringify(bad));
