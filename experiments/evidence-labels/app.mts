/* Đo so khớp bằng chính code app (nhãn: api/src/ocr/labels, so: matchEvidenceItem), cột điểm và tên môn trong bảng (README, Kết quả 6).
   Hai kiểu khung: khoanh đúng một dòng; khoanh dòng đó kèm header. Đáp án là khoảng ngang của cột điểm, chỉ tay từng trang.
   SET=rounds: 118 trang của bfs.mts · SET=unseen: out/unseen/truth.txt (cùng cách ghi). */
import { existsSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { labelCells } from './ocr/labels/label-cells';
import { matchEvidenceItem } from './shared/business-rules/forms--evidence-match';
const SET = process.env.SET ?? 'rounds', DIR = `/out/${SET}`;
const names = (JSON.parse(readFileSync(`${DIR}/rounds.json`, 'utf8')) as string[][]).flat();
const truth = SET === 'rounds' ? /const TRUTH = `([^`]+)`/.exec(readFileSync('/code/bfs.mts', 'utf8'))![1]! : readFileSync(`${DIR}/truth.txt`, 'utf8').trim();
const LISTS = {
  'Điểm': ['Điểm', 'Điểm số', 'Điểm 10', 'Điểm hệ 10', 'Hệ 10', 'Thang 10', 'Thang điểm 10', 'Đ.10', 'ĐTK', 'Điểm thi', 'Điểm tổng kết', 'Điểm HP', 'Điểm L1', 'Điểm lần 1', 'Lần 1', 'TB', 'Điểm số hệ 10'],
  'Tên môn': ['Tên môn học', 'Môn học', 'Tên học phần', 'Học phần', 'Tên môn', 'Tên MH'],
};
type Cell = { row: number; box: number[]; text: string; value: string; labels: string[]; inTable: boolean };
const center = (cell: Cell) => (cell.box[0]! + cell.box[2]!) / 2, letters = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;
const count: Record<string, Record<string, number>> = {}, wrong: Record<string, string[]> = {};
function test(page: string, way: string, frame: Cell[], kind: keyof typeof LISTS, typing: string, typed: string) {
  const [match] = matchEvidenceItem([{ key: 'k', label: kind, kind: kind === 'Điểm' ? 'number' : 'text', value: typed, labels: LISTS[kind] }], { machineText: 'x', cells: frame });
  const key = `${kind} | ${way} | ${typing}`, slot = (count[key] ??= {});
  slot[match!] = (slot[match!] ?? 0) + 1;
  if ((typing === 'gõ đúng') === (match === 'mismatch') && match !== 'review') (wrong[key] ??= []).push(`#${page} ${typed}`);
}
let pages = 0;
for (const entry of truth.split(/\s+/)) {
  const [page, spans] = entry.split(':') as [string, string], file = names[+page - 1]!;
  if (!existsSync(`${DIR}/pages/${file}.json`)) { console.log('thiếu trang', page); continue; }
  const saved = JSON.parse(readFileSync(`${DIR}/pages/${file}.json`, 'utf8'));
  const { data, info } = await sharp(`/read/clean/${file}.grid.png`).rotate(saved.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const labels = labelCells(saved.cells, { pixels: data, width: info.width, height: info.height } as any, saved.letter);
  const cells: Cell[] = saved.cells.map((cell: Cell, at: number) => ({ ...cell, ...labels[at] })).filter((cell: Cell) => cell.text.trim());
  const isHeader = (cell: Cell) => saved.tables.some((t: any) => { const x = center(cell), y = (cell.box[1]! + cell.box[3]!) / 2, u = x + t.slope * y, v = y - t.slope * x; return u > t.u0 && u < t.u1 && v > t.v0 && v < t.v1 && y - t.headSlope * x < t.headerBottom; });
  const ranges = spans.split(',').map((span) => span.split('-').map(Number) as [number, number]);
  const width = Math.max(...cells.map((cell) => cell.box[2]!));
  let split = Infinity;
  if (ranges.length > 1) {
    const order = cells.filter((cell) => /^\d{2}$/.test(cell.value.trim()) && +cell.value > 10 && center(cell) > ranges[0]![1] + 40 && center(cell) < ranges[1]![0] - 200).map(center).sort((a, b) => a - b);
    split = order.length > 3 ? order[Math.floor(order.length / 2)]! - 0.025 * width : (ranges[0]![1] + ranges[1]![0]) / 2 - 0.1 * width;
  }
  let rows = 0;
  ranges.forEach(([from, to], half) => {
    const isInHalf = (cell: Cell) => ranges.length < 2 || (half ? center(cell) >= split : center(cell) < split);
    for (const answer of cells.filter((cell) => center(cell) >= from - 8 && center(cell) <= to + 8 && !isHeader(cell))) {
      const value = answer.value.trim(), right = Number(value.replace(',', '.'));
      if (!/^\d{1,2}([.,]\d{1,2})?$/.test(value) || right > 10) continue;
      const row = cells.filter((cell) => cell.row === answer.row && isInHalf(cell));
      const [course] = row.filter((cell) => center(cell) < center(answer) && letters(cell.value) >= 5).sort((a, b) => letters(b.value) - letters(a.value));
      if (!course) continue;
      rows++;
      const numbers = row.map((cell) => Number(cell.value.trim().replace(',', '.')));
      const absent = [right - 1, right + 1, right - 2, right + 2, right - 0.5].find((n) => n >= 0 && n <= 10 && !numbers.includes(n))!;
      const near = row.filter((cell) => center(cell) > to + 8 && /^\d{1,2}([.,]\d{1,2})?$/.test(cell.value.trim())).sort((a, b) => center(a) - center(b))[0];
      const nearValue = near && Number(near.value.trim().replace(',', '.'));
      for (const [way, frame] of [['một dòng', row], ['kèm header', [...cells.filter((cell) => isHeader(cell) && isInHalf(cell) && cell.row !== answer.row), ...row]]] as const) {
        test(page, way, frame, 'Điểm', 'gõ đúng', String(right));
        test(page, way, frame, 'Điểm', 'gõ sai', String(+absent.toFixed(2)));
        if (nearValue !== undefined && nearValue !== right) test(page, way, frame, 'Điểm', 'gõ số cột bên phải', String(nearValue));
        test(page, way, frame, 'Tên môn', 'gõ đúng', course.value);
        test(page, way, frame, 'Tên môn', 'gõ sai', 'Đàm phán thương mại quốc tế nâng cao');
      }
    }
  });
  if (rows) pages++; else console.log('không có dòng nào', page);
}
console.log(SET, pages, 'trang');
for (const [key, slot] of Object.entries(count).sort()) {
  const n = Object.values(slot).reduce((a, b) => a + b, 0), show = (name: string, k: string) => `${name} ${slot[k] ?? 0} (${((100 * (slot[k] ?? 0)) / n).toFixed(1)}%)`;
  console.log(key.padEnd(44), String(n).padStart(5), show('Khớp', 'match'), '·', show('Lệch', 'mismatch'), '·', show('Cần xem lại', 'review'));
}
for (const [key, list] of Object.entries(wrong)) {
  const byPage: Record<string, number> = {}; for (const line of list) { const p = line.split(' ')[0]!; byPage[p] = (byPage[p] ?? 0) + 1; }
  console.log('báo sai:', key, JSON.stringify(byPage));
}
process.exit(0);
