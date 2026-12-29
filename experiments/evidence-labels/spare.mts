/* Thử cách đếm mảnh thừa, dùng CHUNG cho mọi ô, trong bảng và ngoài bảng (README, Kết quả 5).
   Điểm, tên môn: khoanh cả dòng. Họ tên, mã số, ngày sinh: khoanh cả dòng và khoanh đúng một ô.
   Đáp án chỉ tay (ô số mấy của trang), không dựa vào nhãn máy gắn; so giá trị bằng code app. */
import { readFileSync } from 'node:fs';
import { matchEvidenceItem } from './shared/business-rules/forms--evidence-match';
import { normalizeCiteText as norm } from './shared/business-rules/forms--cite-match';

const SCORES = /const TRUTH = `([^`]+)`/.exec(readFileSync('/code/bfs.mts', 'utf8'))![1]!;
// trang:họ tên,mã số,ngày sinh (thứ tự ô trong trang; - là không có)
const PEOPLE = `1:21,26,23 3:7,9,11 4:8,7,- 6:9,-,18 7:11,10,13 9:23,25,- 10:9,11,13 11:13,17,10 12:18,-,21 13:6,4,11 14:19,18,20 15:16,-,17 17:9,8,10 18:9,7,13 21:19,41,30 23:1,3,5 24:2,3,6 25:20,21,22 27:7,-,6 28:39,47,36 29:7,6,8 31:6,16,9 33:9,-,10 37:7,6,8 39:-,25,20 43:18,19,21 45:18,28,22 46:9,15,10 48:8,10,12 49:14,10,18 50:6,7,8 52:20,24,21 53:12,-,13 56:9,8,10 57:41,-,42 58:6,13,9 60:8,7,10 61:9,-,11 64:14,16,18 65:7,6,8 66:9,11,13 70:13,15,17 71:14,12,18 73:10,-,11 74:40,41,49 75:12,10,15 77:6,7,8 78:14,16,19 79:57,59,- 82:18,23,15 83:9,8,11 84:9,8,10 85:15,12,- 87:10,-,12 88:9,11,13 89:0,5,2 91:11,13,16 92:22,27,24 93:23,27,- 94:7,31,22 98:8,10,9 99:12,16,14 100:0,-,1 101:11,10,12 102:9,18,13 105:8,7,9 106:14,16,19 110:8,7,10 111:9,10,12 115:52,57,54 117:7,15,11 120:25,29,26 122:3,8,5 124:17,-,21 125:8,7,10 127:9,8,11 128:2,1,3 129:9,8,11 130:11,-,15 131:16,-,17 132:17,18,20 133:21,22,24 134:12,11,- 135:10,14,11 137:11,9,15 138:36,41,- 139:15,20,17 140:5,6,11 142:10,9,12 143:12,-,14 144:15,14,16 146:25,-,27 147:9,11,13 148:15,17,18 150:18,20,22`;
const setOf = (labels: string[]) => new Set(labels.map(norm));
const LISTS = {
  'Điểm': setOf(['Điểm', 'Điểm số', 'Điểm 10', 'Điểm hệ 10', 'Hệ 10', 'Thang 10', 'Thang điểm 10', 'Đ.10', 'ĐTK', 'Điểm thi', 'Điểm tổng kết', 'Điểm HP', 'Điểm L1', 'Điểm lần 1', 'Lần 1', 'TB', 'Điểm số hệ 10']),
  'Tên môn': setOf(['Tên môn học', 'Môn học', 'Tên học phần', 'Học phần', 'Tên môn', 'Tên MH']),
  'Họ tên': setOf(['Họ tên', 'Họ và tên', 'Họ và tên sinh viên', 'Họ tên sinh viên', 'Sinh viên', 'Full name']),
  'Mã số': setOf(['MSSV', 'Mã số sinh viên', 'Mã sinh viên', 'Mã SV', 'Mã số SV', 'Mã số', 'Student ID']),
  'Ngày sinh': setOf(['Ngày sinh', 'Sinh ngày', 'Date of birth']),
};
type Kind = keyof typeof LISTS;
const COMPARE: Record<Kind, string> = { 'Điểm': 'number', 'Tên môn': 'text', 'Họ tên': 'text', 'Mã số': 'text', 'Ngày sinh': 'date' };
type Cell = { value: string; labels: string[]; pieces: string[]; box: number[]; row: number };
type Outcome = 'match' | 'mismatch' | 'review' | 'unread' | 'missing';
const center = (cell: Cell) => (cell.box[0]! + cell.box[2]!) / 2;
const letters = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;

/** Số mảnh thừa của ô; không mảnh nào trùng: Infinity. */
function spareOf(cell: Cell, wanted: Set<string>): number {
  const parts = cell.pieces.map(norm).filter(Boolean);
  const covered = new Set<number>();
  if (parts.length > 10) parts.forEach((part, at) => wanted.has(part) && covered.add(at));
  else for (let mask = 1; mask < 1 << parts.length; mask++) {
    const picked = parts.flatMap((_, at) => (mask & (1 << at) ? [at] : []));
    if (wanted.has(picked.map((at) => parts[at]).join(' '))) picked.forEach((at) => covered.add(at));
  }
  return covered.size ? parts.length - covered.size : Infinity;
}
const compare = (frame: Cell[], chosen: (cell: Cell) => boolean, kind: Kind, typed: string) =>
  matchEvidenceItem([{ key: 'k', label: 'x', kind: COMPARE[kind], value: typed, labels: ['x'] }] as any, { machineText: 'x', cells: frame.map((cell) => ({ ...cell, labels: chosen(cell) ? ['x'] : [] })) as any })[0] as Outcome;
const WAYS: Record<string, (frame: Cell[], kind: Kind, typed: string) => Outcome> = {
  'App đang có': (frame, kind, typed) => compare(frame, (cell) => cell.labels.some((label) => LISTS[kind].has(norm(label))), kind, typed),
  'Đếm mảnh thừa': (frame, kind, typed) => {
    const spares = new Map(frame.map((cell) => [cell, spareOf(cell, LISTS[kind])]));
    const least = Math.min(...spares.values());
    if (least === Infinity) return 'review';
    const outcome = compare(frame, (cell) => spares.get(cell) === least, kind, typed);
    return outcome === 'mismatch' && least > 0 ? 'review' : outcome;
  },
};
const count: Record<string, Record<string, number>> = {};
const seen: Record<string, Set<string>> = {};
const wrong: string[] = [];
function test(name: string, page: string, frame: Cell[], kind: Kind, right: string, bad: string) {
  (seen[name] ??= new Set()).add(page);
  for (const [way, run] of Object.entries(WAYS)) for (const [typing, typed] of [['gõ đúng', right], ['gõ sai', bad]] as const) {
    const outcome = run(frame, kind, typed);
    const slot = (count[`${name} | ${typing} | ${way}`] ??= {});
    slot[outcome] = (slot[outcome] ?? 0) + 1;
    if ((typing === 'gõ đúng' && outcome === 'mismatch') || (typing === 'gõ sai' && outcome === 'match')) wrong.push(`${name} #${page} ${way} ${typing} → ${outcome}: ${typed} | ${frame.map((c) => `${c.value}←${c.pieces.join('+')}`).join(' ; ').slice(0, 260)}`);
  }
}
const grades = new Map(JSON.parse(readFileSync('/out/rounds/grades.json', 'utf8')).map((g: any) => [String(g.so), g]));
const cellsOf = (page: string): Cell[] => JSON.parse(readFileSync(`/out/rounds/pieces/${(grades.get(page) as any).anh}.json`, 'utf8'));

for (const entry of SCORES.split(' ')) {
  const [page, spans] = entry.split(':') as [string, string];
  const cells = cellsOf(page), width = Math.max(...cells.map((cell) => cell.box[2]!));
  const ranges = spans.split(',').map((span) => span.split('-').map(Number) as [number, number]);
  let split = Infinity;
  if (ranges.length > 1) {
    const order = cells.filter((cell) => /^\d{2}$/.test(cell.value.trim()) && +cell.value > 10 && center(cell) > ranges[0]![1] + 40 && center(cell) < ranges[1]![0] - 200).map(center).sort((a, b) => a - b);
    split = order.length > 3 ? order[Math.floor(order.length / 2)]! - 0.025 * width : (ranges[0]![1] + ranges[1]![0]) / 2 - 0.1 * width;
  }
  ranges.forEach(([from, to], half) => {
    for (const truth of cells.filter((cell) => center(cell) >= from - 8 && center(cell) <= to + 8)) {
      const value = truth.value.trim(), right = Number(value.replace(',', '.'));
      if (!/^\d{1,2}([.,]\d{1,2})?$/.test(value) || right > 10 || truth.labels.includes(value)) continue;
      const frame = cells.filter((cell) => cell.row === truth.row && (ranges.length < 2 || (half ? center(cell) >= split : center(cell) < split)));
      const [course] = frame.filter((cell) => center(cell) < center(truth) && letters(cell.value) >= 5).sort((a, b) => letters(b.value) - letters(a.value));
      if (!course) continue;
      const numbers = frame.map((cell) => Number(cell.value.trim().replace(',', '.')));
      const absent = [right - 1, right + 1, right - 2, right + 2, right - 0.5].find((n) => n >= 0 && n <= 10 && !numbers.includes(n))!;
      test('Điểm', page, frame, 'Điểm', String(right), String(+absent.toFixed(2)));
      test('Tên môn', page, frame, 'Tên môn', course.value, 'Đàm phán thương mại quốc tế nâng cao');
    }
  });
}
for (const entry of PEOPLE.split(' ')) {
  const [page, places] = entry.split(':') as [string, string];
  const cells = cellsOf(page);
  places.split(',').forEach((place, at) => {
    if (place === '-') return;
    const cell = cells[+place]!, kind = (['Họ tên', 'Mã số', 'Ngày sinh'] as const)[at]!;
    const right = kind === 'Họ tên' ? cell.value.replace(/^Họ và tên |^BÀ\/MS\. /, '') : kind === 'Mã số' ? cell.value.split(' ').find((word) => /\d{3}/.test(word))! : /\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}/.exec(cell.value)?.[0];
    if (!right) { console.log('không lấy được đáp án', page, kind, cell.value); return; }
    const bad = kind === 'Họ tên' ? 'Đỗ Quang Vinh Hiển' : kind === 'Mã số' ? '9988776655' : '31/12/1970';
    test(`${kind}, khoanh cả dòng`, page, cells.filter((other) => other.row === cell.row), kind, right, bad);
    test(`${kind}, khoanh một ô`, page, [cell], kind, right, bad);
  });
}
for (const [key, c] of Object.entries(count)) {
  const n = Object.values(c).reduce((a, b) => a + b, 0);
  console.log(key.padEnd(58), `${seen[key.split(' | ')[0]!]!.size} trang, ${n} lần:`, ['match', 'mismatch', 'review'].map((k) => `${k} ${c[k] ?? 0} (${Math.round((100 * (c[k] ?? 0)) / n)}%)`).join(' · '));
}
const byPage: Record<string, number> = {};
for (const line of wrong) { const key = line.split(":")[0]!; byPage[key] = (byPage[key] ?? 0) + 1; }
console.log("\nBáo sai, theo trang:", byPage);
for (const line of wrong.filter((l) => !l.includes("#74") && l.includes("mảnh thừa"))) console.log(line);
