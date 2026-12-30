/* Chấm pipeline (out/pages/app) so với đáp án: box, chữ, nhãn. So chữ, nhãn bằng chính hàm của app. Ghi /out/score.json. */
import { existsSync, writeFileSync } from 'node:fs';
import { matchBoxes, needsExactMatch, readJson, tidy, truthFiles, type PageRun, type TruthPage } from './boxes.mts';
import { normalizeCiteText } from './shared/business-rules/forms--cite-match';
import { countSparePieces, isSameValue } from './shared/business-rules/forms--evidence-match';

/** Ngưỡng nhận tệp của app lúc đo (độ tự tin, từ đúng cấu tạo, độ phủ chữ). */
const APP_MIN = { confidence: 79, realWords: 80, coverage: 85 };

/** Loại giá trị theo nhãn trên giấy, xét từ trên xuống. */
const VALUE_KINDS: [string, (label: string) => boolean][] = [
  ['STT', (label) => /^(stt|tt|so tt|so thu tu|no)\b/.test(label)],
  ['Mã môn', (label) => /^(ma|code)\b/.test(label) && !/sinh vien|sv/.test(label)],
  ['Tên môn', (label) => /ten (mon|hoc phan)|^(mon hoc|hoc phan|mon|cac mon)|ten hoc|course title|subject/.test(label)],
  ['Số tín chỉ', (label) => /tin chi|\btc\b|\bstc\b|dvht|don vi hoc|credit|so tiet/.test(label)],
  ['Điểm', (label) => /diem|\bdtk\b|thang|^he |\bd10\b|score|grade|\bktr\b|\bthi\b/.test(label)],
  ['Họ tên', (label) => /ho (va )?ten|full name|sinh vien$/.test(label) && !/ma/.test(label)],
  ['Ngày sinh', (label) => /ngay sinh|date of birth/.test(label)],
  ['MSSV', (label) => /mssv|ma (so )?(sinh vien|sv)|student (id|code)/.test(label)],
];

/** Số đếm của một nhóm. */
type Tally = { boxes: number; found: number; readApp: number; readExact: number; labelled: number; labelledFound: number; labelledRead: number; labelRight: number; allRight: number };
const tallies = new Map<string, Tally>();

/** Cộng vào mọi nhóm của box. @param groups tên các nhóm @param counts các số đếm tăng thêm 1 khi true */
function addTo(groups: string[], counts: Partial<Record<keyof Tally, boolean>>): void {
  for (const group of groups) {
    const tally = tallies.get(group) ?? { boxes: 0, found: 0, readApp: 0, readExact: 0, labelled: 0, labelledFound: 0, labelledRead: 0, labelRight: 0, allRight: 0 };
    for (const [name, isCounted] of Object.entries(counts)) if (isCounted) tally[name as keyof Tally]++;
    tallies.set(group, tally);
  }
}

const pages: { file: string; labelled: number; allRight: number }[] = [];
let machineBoxCount = 0;
for (const fileName of truthFiles()) {
  if (!existsSync(`/out/pages/app/${fileName}`)) { console.log('Thiếu', fileName); continue; }
  const truth = readJson<TruthPage>(`/labels/${fileName}`);
  const run = readJson<PageRun>(`/out/pages/app/${fileName}`);
  const matched = matchBoxes(truth, run);
  machineBoxCount += run.cells.length;

  // Nhóm của cả ảnh
  const { hasText, confidence, realWords, coverage } = run.measure;
  const isAccepted = hasText && confidence >= APP_MIN.confidence && realWords >= APP_MIN.realWords && coverage >= APP_MIN.coverage;
  const pageGroups = ['Tất cả', truth.loai === 'bang-diem' ? 'Bảng điểm' : 'Giấy khác', isAccepted ? 'App nhận ảnh' : 'App từ chối ảnh'];
  const page = { file: fileName.slice(0, -5), labelled: 0, allRight: 0 };

  truth.o.forEach((truthBox, truthIndex) => {
    const machineIndex = matched.get(truthIndex);
    const machine = machineIndex === undefined ? null : run.cells[machineIndex]!;
    const expected = truthBox.gia_tri;
    // '#header', '#nhan', '#tieu-de', '#khac' và [] không phải nhãn in trên giấy, pipeline không ra các nhãn này nên không chấm nhãn
    const hasPaperLabel = truthBox.nhan.length > 0 && !truthBox.nhan[0]!.startsWith('#');

    // Chữ: y hệt, hoặc giống theo luật của app
    const isExact = !!machine && [machine.value, machine.text].some((text) => tidy(text) === tidy(expected));
    const isRead = needsExactMatch(expected, normalizeCiteText(expected))
      ? isExact
      : !!machine && (isSameValue(machine.value, expected) || (!hasPaperLabel && isSameValue(machine.text, expected)));

    // Nhãn: ghép được với nhãn trên giấy theo luật của app
    const paperLabel = truthBox.nhan.join(' ');
    const isLabelRight = hasPaperLabel && !!machine && countSparePieces(machine, [paperLabel]) !== null;
    const kind = hasPaperLabel ? VALUE_KINDS.find(([, isKind]) => isKind(normalizeCiteText(paperLabel)))?.[0] ?? 'Khác' : truthBox.nhan[0] ?? '[]';

    addTo([...pageGroups, `  ${kind}`], {
      boxes: true, found: !!machine, readApp: isRead, readExact: isExact,
      labelled: hasPaperLabel, labelledFound: hasPaperLabel && !!machine, labelledRead: hasPaperLabel && isRead, labelRight: isLabelRight, allRight: isLabelRight && isRead,
    });
    if (hasPaperLabel) page.labelled++;
    if (isLabelRight && isRead) page.allRight++;
  });
  pages.push(page);
}

const percent = (part: number, whole: number) => (whole ? ((100 * part) / whole).toFixed(1) : '-').padStart(6);
console.log(pages.length, 'ảnh, máy vẽ', machineBoxCount, 'khung');
console.log('Nhóm: box | tìm thấy, đọc đúng (luật app), y hệt | có nhãn trên giấy: box, tìm thấy, + chữ đúng, nhãn đúng, ĐÚNG CẢ 3');
for (const [group, tally] of tallies) {
  console.log(group.padEnd(18), String(tally.boxes).padStart(6), '|', percent(tally.found, tally.boxes), percent(tally.readApp, tally.boxes), percent(tally.readExact, tally.boxes),
    '|', String(tally.labelled).padStart(6), percent(tally.labelledFound, tally.labelled), percent(tally.labelledRead, tally.labelled), percent(tally.labelRight, tally.labelled), percent(tally.allRight, tally.labelled));
}
writeFileSync('/out/score.json', JSON.stringify({ tallies: Object.fromEntries(tallies), pages }));
