/* Ước lượng chặn oan: giả làm người nộp gõ đúng như giấy, khoanh đúng từng dòng (tên môn + điểm), họ tên, MSSV, ngày sinh trên các ảnh có đáp án; code app gắn nhãn, nối bảng, xếp cụm, so khớp.
   Mỗi khung so hai lần: không ghép box (bỏ block) và có ghép. Thêm các kiểu cố ý gõ sai để đếm Khớp nhầm.
   Dùng chữ đã đọc (out/app/read), không OCR lại. Chạy: JOBS=5 sh app-check.sh false-block.mts && python3 false-block.py. Từng chỗ ở out/app/false-block/ (có dữ liệu cá nhân). */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { readJson, truthFiles, type Box, type TruthBox, type TruthPage } from './boxes.mts';
import { cellsInFrame, joinRows, machineCells } from './ocr/frame/cells-in-frame';
import { labelCells } from './ocr/labels/label-cells';
import { withJoinedLabels } from './ocr/labels/join-tables';
import { readingIssue } from './ocr/quality/page-verdict';
import { normalizeCiteText } from './shared/business-rules/forms--cite-match';
import { isSameValue, readEvidenceItem } from './shared/business-rules/forms--evidence-match';

/** Nhãn người soạn đặt: như Kết quả 8 của evidence-labels. */
const LABELS: Record<string, string[]> = {
  'Điểm': ['Điểm', 'Điểm số', 'Điểm 10', 'Điểm hệ 10', 'Hệ 10', 'Thang 10', 'Thang điểm 10', 'Đ.10', 'ĐTK', 'Điểm thi', 'Điểm tổng kết', 'Điểm HP', 'Điểm L1', 'Điểm lần 1', 'Lần 1', 'TB', 'Điểm số hệ 10'],
  'Tên môn': ['Tên môn học', 'Môn học', 'Tên học phần', 'Học phần', 'Tên môn', 'Tên MH'],
  'Họ tên': ['Họ tên', 'Họ và tên'],
  MSSV: ['MSSV', 'Mã số sinh viên', 'Mã sinh viên'],
  'Ngày sinh': ['Ngày sinh'],
  'Tiêu đề': ['#tiêu đề'],
};
const isCourse = (label: string) => /ten (mon|hoc phan|mh)|^(mon hoc|hoc phan|mon|cac mon)|ten hoc|course title|course name|subject/.test(label) && !/^(ma|so|diem|code)\b|code/.test(label);
const isScore10 = (label: string) => /diem|\bdtk\b|thang|^he |\bd ?10\b|score|grade|lan 1/.test(label) && !/\b0?4\b|chu\b|letter|xep|loai|ren luyen|tin chi/.test(label);
/** Nhiều cột điểm: ưu tiên cột ghi hệ 10, rồi cột tổng kết. */
const scoreRank = (label: string) => (/10/.test(label) ? 3 : /tong ket|\bdtk\b|\btk\b|hoc phan|\bhp\b|ket thuc/.test(label) ? 2 : 1);
const identityKind = (label: string) =>
  /ho (va )?ten|full name/.test(label) && !/cha|me\b/.test(label) ? 'Họ tên' : /ngay sinh|date of birth/.test(label) ? 'Ngày sinh' : /mssv|ma (so )?(sinh vien|sv)|student (id|code)/.test(label) ? 'MSSV' : null;
const labelOf = (box: TruthBox) => (box.nhan[0]?.startsWith('#') ? '' : normalizeCiteText(box.nhan.join(' ')));

const cases: object[] = [];
const [part, parts] = [Number(process.env.PART), Number(process.env.JOBS)];
const allNames = readdirSync('/out/read').map((file) => file.slice(0, -5));
const folderOf = (name: string) => /^BDIEM_[A-Z0-9]+?2(LU|NA)\d{6}/.exec(name)?.[0] ?? name;
const readOf = (name: string) => readJson<any>(`/out/read/${name}.json`);
let changedLabels = 0;

for (const fileName of truthFiles().filter((_, index) => index % parts === part)) {
  const truth = readJson<TruthPage>(`/labels/${fileName}`);
  if (truth.loai !== 'bang-diem' || !existsSync(`/out/pages/app/${fileName}`)) continue;
  if (readingIssue(readJson<any>(`/out/pages/app/${fileName}`).measure) !== null) continue;
  const page = fileName.slice(0, -5);

  // Gắn nhãn lại bằng code hiện tại (nhãn phải y như đã lưu), nối bảng với các ảnh cùng hồ sơ
  const saved = readOf(page);
  const upright = await sharp(`/clean/${page}.grid.png`).rotate(saved.upsideDown ? 180 : 0).toBuffer();
  const { data, info } = await sharp(upright).rotate(saved.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const labels = labelCells(saved.cells, { pixels: data, width: info.width, height: info.height } as never, saved.letterSize);
  const read = { ...saved, tables: labels.tables, cells: saved.cells.map((cell: object, index: number) => ({ ...cell, ...labels.cells[index] })) };
  if (JSON.stringify(read.cells) !== JSON.stringify(saved.cells)) changedLabels++;
  const cells = withJoinedLabels(read, allNames.filter((other) => other !== page && folderOf(other) === folderOf(page)).map(readOf));

  // Khung đáp án sang toạ độ hướng đọc, như frameInReading
  const [pageWidth, pageHeight] = read.turned ? [read.size[1], read.size[0]] : read.size;
  const toReading = ([x0, y0, x1, y1]: Box): Box => {
    const [a, b, c, d] = [(x0 * pageWidth) / truth.size[0], (y0 * pageHeight) / truth.size[1], (x1 * pageWidth) / truth.size[0], (y1 * pageHeight) / truth.size[1]];
    const [l, t, e, f] = read.upsideDown ? [pageWidth - c, pageHeight - d, pageWidth - a, pageHeight - b] : [a, b, c, d];
    return read.turned ? [t, pageWidth - e, f, pageWidth - l] : [l, t, e, f];
  };
  const pad = read.letterSize * 0.25;
  let row = 0;
  /** Khoanh các box, chừa viền nhỏ; so bằng code app, không ghép rồi có ghép. typed: chữ gõ của từng key. */
  const tryItem = (typing: string, parts: { kind: string; value: string; typed: string; truthBox: TruthBox }[], isRow: boolean, margin = pad) => {
    const boxes = parts.map(({ truthBox }) => toReading(truthBox.box));
    const frame: Box = [Math.min(...boxes.map((box) => box[0])) - margin, Math.min(...boxes.map((box) => box[1])) - margin, Math.max(...boxes.map((box) => box[2])) + margin, Math.max(...boxes.map((box) => box[3])) + margin];
    const picked = cellsInFrame(cells, frame);
    const joinable = machineCells(picked as never, read);
    const asked = parts.map(({ kind, typed }) => ({ key: kind, label: kind, value: typed, labels: LABELS[kind]!, ...(isRow && { isCell: true as const }) }));
    const [before, after] = [joinable.map(({ block: _block, ...cell }) => cell), joinable].map((machine) => readEvidenceItem(asked, { machineText: joinRows(picked), cells: machine }).parts);
    parts.forEach(({ kind, value, typed }, index) => {
      // Ô máy nằm đúng chỗ đọc gì
      const atPlace = cellsInFrame(cells, boxes[index]!);
      const joined = atPlace.map((cell) => cell.value).join(' ');
      const cause = !atPlace.length ? 'không có box' : atPlace.some((cell) => isSameValue(cell.value, value)) ? 'đọc đúng, lấy nhầm cột' : isSameValue(joined, value) ? 'đọc đúng, tách nhiều box' : 'đọc sai chữ';
      cases.push({ page, row, typing, isInTable: atPlace.some((cell) => cell.inTable), blockCells: joinable.filter(({ block }) => block).length, kind, value, typed, isWrong: !isSameValue(value, typed), before: before![index]!.match, after: after![index]!.match, machineText: after![index]!.machineText, frameText: joinRows(picked), cause });
    });
  };

  // Từng dòng: đáp án xếp hết hàng này mới sang hàng kia, nên điểm của một môn nằm giữa môn đó và môn sau
  const rows: { course: TruthBox; score: TruthBox; value: string }[] = [];
  truth.o.forEach((course, at) => {
    if (!isCourse(labelOf(course)) || !normalizeCiteText(course.gia_tri) || course.gia_tri.includes('?')) return;
    const scores: TruthBox[] = [];
    for (let next = at + 1; next < truth.o.length && !isCourse(labelOf(truth.o[next]!)); next++) {
      const box = truth.o[next]!;
      if (isScore10(labelOf(box)) && /^\d{1,2}([.,]\d+)?$/.test(box.gia_tri.trim()) && Number(box.gia_tri.replace(',', '.')) <= 10) scores.push(box);
    }
    const score = scores.sort((a, b) => scoreRank(labelOf(b)) - scoreRank(labelOf(a)))[0];
    if (!score) return;
    const [first, second] = [toReading(course.box), toReading(score.box)];
    if (Math.abs((first[1] + first[3]) / 2 - (second[1] + second[3]) / 2) > read.letterSize + 0.08 * Math.abs(second[0] - first[0])) return;
    rows.push({ course, score, value: String(Number(score.gia_tri.replace(',', '.'))) });
  });
  for (const [index, { course, score, value }] of rows.entries()) {
    row = index;
    const name = course.gia_tri;
    const typeIn = (typing: string, typedName: string, typedScore: string) =>
      tryItem(typing, [{ kind: 'Tên môn', value: name, typed: typedName, truthBox: course }, { kind: 'Điểm', value, typed: typedScore, truthBox: score }], true);
    typeIn('gõ đúng', name, value);
    const next = rows[(index + 1) % rows.length]!;
    typeIn('tên môn dòng dưới', next.course.gia_tri, value);
    typeIn('điểm dòng dưới', name, next.value);
    typeIn('dính tên hai môn', `${name} ${next.course.gia_tri}`, value);
    const words = name.trim().split(/\s+/);
    if (words.length > 2) typeIn('thiếu từ cuối', words.slice(0, -1).join(' '), value);
  }
  // Tiêu đề của giấy, key có nhãn '#tiêu đề'
  const titles = truth.o.filter((box) => box.nhan[0] === '#tieu-de' && normalizeCiteText(box.gia_tri) && !box.gia_tri.includes('?'));
  for (const [index, title] of titles.entries()) {
    const typeIn = (typing: string, typed: string, margin?: number) => tryItem(typing, [{ kind: 'Tiêu đề', value: title.gia_tri, typed, truthBox: title }], false, margin);
    typeIn('tiêu đề: đúng', title.gia_tri);
    typeIn('tiêu đề: đúng, khoanh rộng', title.gia_tri, read.letterSize * 4);
    const words = title.gia_tri.trim().split(/\s+/);
    if (words.length > 2) typeIn('tiêu đề: chỉ hai từ đầu', words.slice(0, 2).join(' '));
    if (titles.length > 1) typeIn('tiêu đề: của dòng khác', titles[(index + 1) % titles.length]!.gia_tri);
  }
  // Định danh
  for (const box of truth.o) {
    const kind = identityKind(labelOf(box));
    if (kind && normalizeCiteText(box.gia_tri) && !box.gia_tri.includes('?')) {
      const typeIn = (typing: string, typed: string, margin?: number) => tryItem(typing, [{ kind, value: box.gia_tri, typed, truthBox: box }], false, margin);
      typeIn('gõ đúng', box.gia_tri);
      // Khoanh rộng: dính thêm vài dòng trên, dưới, hai bên
      const wide = read.letterSize * 4;
      typeIn('rộng: gõ đúng', box.gia_tri, wide);
      const words = box.gia_tri.trim().split(/\s+/);
      const wrongs = { 'thiếu từ cuối': words.slice(0, -1).join(' '), 'thiếu từ đầu': words.slice(1).join(' '), 'thừa một từ': `${box.gia_tri} Anh`, 'đảo hai từ cuối': [...words.slice(0, -2), ...words.slice(-2).reverse()].join(' ') };
      if (words.length > 2) for (const [name, typed] of Object.entries(wrongs)) { typeIn(`định danh ${name}`, typed); typeIn(`rộng: ${name}`, typed, wide); }
    }
  }
}

mkdirSync('/out/false-block', { recursive: true });
writeFileSync(`/out/false-block/${part}.json`, JSON.stringify(cases));
if (changedLabels) console.log('Trang có nhãn khác bản đã lưu:', changedLabels);
process.exit(0);
