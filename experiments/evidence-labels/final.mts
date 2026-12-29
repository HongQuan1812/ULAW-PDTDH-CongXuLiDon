/* Đo cả luồng trên 30 ảnh chưa dùng (README, Kết quả 8): khung giả người nộp kéo → chữ máy đọc → nhãn → matchEvidenceItem, đều là code app.
   Đáp án đọc bằng mắt từ ảnh gốc (out/final/truth.json), nên tính cả lỗi máy đọc sai chữ. Ra bảng đếm và out/final/result.json (từng chỗ, có dữ liệu cá nhân). */
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { cellsInFrame, joinRows, machineCells } from './ocr/frame/cells-in-frame';
import { labelCells } from './ocr/labels/label-cells';
import { readEvidenceItem } from './shared/business-rules/forms--evidence-match';
const DIR = '/out/final';
const items = JSON.parse(readFileSync(`${DIR}/truth.json`, 'utf8')) as any[];
const lists = new Function(`return ${/const LISTS = (\{[\s\S]*?\n\});/.exec(readFileSync('/code/app.mts', 'utf8'))![1]!}`)() as Record<string, string[]>;
/* Nhãn: điểm, tên môn như các lần đo trước; họ tên, MSSV là list app điền sẵn */
const LABELS: Record<string, string[]> = { diem: lists['Điểm']!, mon: lists['Tên môn']!, ten: ['Họ tên', 'Họ và tên'], ms: ['MSSV', 'Mã số sinh viên', 'Mã sinh viên'], ns: ['Ngày sinh'] };
const pages = new Map<string, any[]>();
for (const { file } of items) {
  if (pages.has(file)) continue;
  const saved = JSON.parse(readFileSync(`${DIR}/pages/${file}.json`, 'utf8'));
  const { data, info } = await sharp(`/read/clean/${file}.grid.png`).rotate(saved.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const labels = labelCells(saved.cells, { pixels: data, width: info.width, height: info.height } as any, saved.letter);
  pages.set(file, saved.cells.map((cell: any, at: number) => ({ ...cell, ...labels[at] })));
}
const count: Record<string, Record<string, number>> = {}, result: any[] = [];
const part = (key: string, value: string, isCell: boolean) => ({ key, label: key, value, labels: LABELS[key]!, ...(isCell && { isCell: true as const }) });
/** Ngày hiện dd/mm/yyyy như app đem so. */
const shown = (kind: string, value: string) => (kind === 'ns' ? value.split('-').reverse().join('/') : value);
const nudge = (value: string) => value.replace(/\d(?=\D*$)/, (digit) => String((+digit + 1) % 10));
function test(item: any, typing: string, parts: any[], judged: string[], cite: any) {
  const reading = readEvidenceItem(parts, cite);
  parts.forEach(({ key, value }, at) => {
    if (!judged.includes(key)) return;
    const { match, machineText } = reading.parts[at]!, slot = (count[`${key} | ${typing}`] ??= {});
    slot[match] = (slot[match] ?? 0) + 1;
    result.push({ page: item.page, key, typing, typed: value, match, machineText, all: cite.machineText });
  });
}
const rows = items.filter(({ kind }) => kind === 'dong');
for (const item of items) {
  const [w, h] = item.size, [x0, y0, x1, y1] = item.frame;
  const picked = cellsInFrame(pages.get(item.file)!, [(x0 / 100) * w, (y0 / 100) * h, (x1 / 100) * w, (y1 / 100) * h]);
  const cite = { machineText: joinRows(picked), cells: machineCells(picked) };
  if (item.kind !== 'dong') {
    const sameKind = items.filter(({ kind, page }) => kind === item.kind && page !== item.page), other = sameKind[(items.indexOf(item) * 7) % sameKind.length]!;
    const right = shown(item.kind, item.value);
    test(item, 'gõ đúng', [part(item.kind, right, false)], [item.kind], cite);
    test(item, 'gõ của người khác', [part(item.kind, shown(item.kind, other.value), false)], [item.kind], cite);
    test(item, 'gõ sai một chữ', [part(item.kind, item.kind === 'ten' ? item.value.replace(/\S+$/, 'Khanh') : item.kind === 'ns' ? shown('ns', `${nudge(item.value.slice(0, 4))}${item.value.slice(4)}`) : nudge(right), false)], [item.kind], cite);
    continue;
  }
  const mon = part('mon', item.course, true), sameScoreNot = rows.find(({ course, score }) => course !== item.course && score !== item.score)!;
  if (item.score === null) { test(item, 'gõ đúng', [mon], ['mon'], cite); continue; }
  const wrong = [item.score - 1, item.score + 1].find((n) => n >= 0 && n <= 10 && n !== item.credits)!;
  const diem = (n: number) => part('diem', String(+n.toFixed(2)), true);
  test(item, 'gõ đúng', [mon, diem(item.score)], ['mon', 'diem'], cite);
  test(item, 'gõ sai 1 điểm', [mon, diem(wrong)], ['diem'], cite);
  if (item.credits !== null && item.credits !== item.score) test(item, 'gõ nhầm số tín chỉ', [mon, diem(item.credits)], ['diem'], cite);
  if (item.scale4 !== null && item.scale4 !== item.score) test(item, 'gõ nhầm điểm hệ 4', [mon, diem(item.scale4)], ['diem'], cite);
  test(item, 'gõ môn khác', [part('mon', sameScoreNot.course, true), diem(item.score)], ['mon'], cite);
}
writeFileSync(`${DIR}/result.json`, JSON.stringify(result, null, 1));
for (const [key, slot] of Object.entries(count).sort()) console.log(key.padEnd(28), String(Object.values(slot).reduce((a, b) => a + b, 0)).padStart(4), ...(['match', 'mismatch', 'review', 'unread'].map((name) => `${name} ${slot[name] ?? 0}`)));
process.exit(0);
