/* So câu trả lời với minh chứng, ba bước: ghép nhãn → so giá trị → cùng hàng (các ô của bảng gom chung một khung).
   Key tự đặt không qua ba bước: trong khung có một trong các chữ người soạn ghi sẵn là khớp.
   Nhãn minh chứng: chữ in trên giấy, máy tìm (MachineCell.labels). Nhãn câu hỏi: list người soạn đặt (EvidencePart.labels).
   Không chắc thì không báo Khớp, vì chỗ Khớp thì cán bộ không xem lại. Kết quả không chặn gửi đơn. */
import type { CheckKind, FileCheck, Question } from '../aux-schema/form-types--question-types';
import type { FormSection } from '../aux-schema/form-types--sections';
import type { AnswerValue, EvidenceCite, EvidenceFile, FileRef, FormAnswers, FormEvidence, MachineCell } from '../aux-schema/forms--answers';
import { CITE_MATCH_LABEL, findCites, fixDigitLookalikes, normalizeCiteText, parseCiteDate, type CiteMatch } from './forms--cite-match';
import { evidenceItems, fileCheckFrames, fileCheckLabels, isBlankAnswer, isCiteOf, needsEvidence, type EvidenceApplicant, type EvidenceItem, type EvidencePart } from './forms--evidence-items';

/** Kết quả của một key: thêm Cần xem lại (máy không chắc) và Không có minh chứng (chưa nộp tệp, chưa trích). */
export type EvidenceMatch = CiteMatch | 'review' | 'missing';

/** Tên kết quả hiện cho người dùng. */
export const EVIDENCE_MATCH_LABEL: Record<EvidenceMatch, string> = {
  ...CITE_MATCH_LABEL,
  review: 'Cần xem lại',
  missing: 'Không có minh chứng',
};

/* ---------- So giá trị ---------- */

/** Một số viết trên giấy hoặc trong câu trả lời. */
interface WrittenNumber {
  value: number;
  /** Giá trị khi coi dấu là dấu ngàn: '2.500' → 2500; không mơ hồ: null */
  ungrouped: number | null;
  /** Viết liền, không có dấu: có thể máy sót dấu chấm */
  isPlain: boolean;
}

/**
 * Các số trong một đoạn chữ.
 * @param text  vd '8,4', '2.500.000 đồng'
 * @returns     các số; cụm không đọc được thành số (vd 15.06.2026) thì bỏ
 */
function numbersIn(text: string): WrittenNumber[] {
  const tokens = text.match(/(?:(?<![^\s])-)?\d+(?:[.,]\d+)*/g) ?? [];
  return tokens.flatMap((token): WrittenNumber[] => {
    const separators = token.match(/[.,]/g) ?? [];
    if (!separators.length) return [{ value: Number(token), ungrouped: null, isPlain: true }];
    if (separators.length === 1) {
      const value = Number(token.replace(',', '.'));
      return [{ value, ungrouped: /[.,]\d{3}$/.test(token) ? Number(token.replace(/[.,]/, '')) : null, isPlain: false }];
    }
    // Từ 2 dấu: phải là dấu ngàn, vd 2.500.000 hoặc 1.234.567,8
    const [, whole, decimals] = /^(-?\d{1,3}(?:([.,])\d{3})(?:\2\d{3})*)(?:(?!\2)[.,](\d+))?$/.exec(token)?.filter((_, i) => i !== 2) ?? [];
    return whole ? [{ value: Number(`${whole.replace(/[.,]/g, '')}.${decimals ?? 0}`), ungrouped: null, isPlain: false }] : [];
  });
}

/** Hai số bằng nhau (bỏ qua sai số của số thập phân). */
const isSameNumber = (first: number, second: number) => Math.abs(first - second) < 1e-9;

/** So một box với một số: box có nhiều số khác nhau, có thể sót dấu chấm hoặc dấu có thể là dấu ngàn thì không chắc. */
function matchNumber(cellText: string, answer: string): 'match' | 'mismatch' | 'review' {
  const expected = numbersIn(answer)[0]?.value;
  if (expected === undefined) return 'review';
  const written = numbersIn(fixDigitLookalikes(cellText));
  if (written.some(({ value }) => isSameNumber(value, expected))) return written.every(({ value }) => isSameNumber(value, expected)) ? 'match' : 'review';
  const isUncertain = written.some(
    ({ value, ungrouped, isPlain }) =>
      (ungrouped !== null && isSameNumber(ungrouped, expected)) || (isPlain && expected !== 0 && [10, 100, 1000].some((scale) => isSameNumber(value, expected * scale))),
  );
  return isUncertain ? 'review' : 'mismatch';
}

/** Các ngày trong một box: 6/5/1993, 06-05-93, 1993.05.06, 'ngày 6 tháng 5 năm 1993'. */
function datesIn(cellText: string): (string | null)[] {
  const text = fixDigitLookalikes(cellText);
  const numeric = text.match(/(?<!\d)\d{1,4}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{1,4}(?!\d)/g) ?? [];
  const spelled = normalizeCiteText(text).match(/\b\d{1,2} thang \d{1,2} nam \d{4}\b/g) ?? [];
  return [...numeric, ...spelled].map((date) => parseCiteDate(date, false));
}

/**
 * So giá trị của một box với giá trị cần tìm.
 * @param kind      kiểu so
 * @param cellText  chữ trong box
 * @param answer    chữ của câu trả lời
 * @returns         đúng · sai · không chắc
 */
function matchValue(kind: CheckKind, cellText: string, answer: string): 'match' | 'mismatch' | 'review' {
  if (kind === 'number') return matchNumber(cellText, answer);
  if (kind === 'date') {
    const expected = parseCiteDate(answer, false);
    if (!expected) return 'review';
    return datesIn(cellText).includes(expected) ? 'match' : 'mismatch';
  }
  // Chữ: có đúng cụm từ đó, không cắt giữa từ
  const phrase = normalizeCiteText(answer);
  if (!phrase) return 'review';
  return ` ${normalizeCiteText(cellText)} `.includes(` ${phrase} `) ? 'match' : 'mismatch';
}

/* ---------- Ba bước cho một đoạn trích ---------- */

/** Phần của đoạn trích cần để so. */
type ReadCite = { machineText: string; cells?: readonly MachineCell[] };

/** Tên cột nhiều mảnh hơn chừng này (thường do đọc hỏng header) thì chỉ thử từng mảnh: số cách ghép gấp đôi theo mỗi mảnh. */
const MAX_JOINED_PIECES = 10;

/**
 * Ghép nhãn minh chứng của box với nhãn câu hỏi. Trùng: giống nhau cả nhãn sau khi chuẩn hóa, không tính chứa một phần.
 * Ngoài bảng: so từng nhãn riêng. Trong bảng: tên cột bị cắt thành nhiều mảnh nên thử từng mảnh và mọi cách ghép theo thứ tự đọc.
 * @param cell    box chữ
 * @param labels  các nhãn câu hỏi
 * @returns       số mảnh thừa: mảnh không nằm trong cách ghép nào trùng (ngoài bảng luôn 0) · không trùng nhãn nào: null
 */
export function countSparePieces(cell: Pick<MachineCell, 'labels' | 'inTable'>, labels: readonly string[]): number | null {
  const wanted = new Set(labels.map(normalizeCiteText).filter(Boolean));
  const pieces = cell.labels.map(normalizeCiteText).filter(Boolean);
  const isAnyMatched = pieces.some((piece) => wanted.has(piece));
  if (!cell.inTable) return isAnyMatched ? 0 : null;
  if (pieces.length > MAX_JOINED_PIECES) return isAnyMatched ? pieces.filter((piece) => !wanted.has(piece)).length : null;

  // Mỗi số từ 1 tới 2^n - 1 là một cách ghép: bit thứ i bật là có mảnh i
  const used = new Set<number>();
  for (let picked = 1; picked < 1 << pieces.length; picked++) {
    const indexes = pieces.flatMap((_, index) => (picked & (1 << index) ? [index] : []));
    if (wanted.has(indexes.map((index) => pieces[index]).join(' '))) indexes.forEach((index) => used.add(index));
  }
  return used.size ? pieces.length - used.size : null;
}

/**
 * Chọn các box để so giá trị: box trùng nhãn câu hỏi, thừa ít mảnh nhất; bằng nhau thì lấy hết.
 * Vd list có 'Điểm', 'Đ.10': cột 'Điểm' + 'Đ.10' thừa 0, cột 'Điểm' + 'Đ.4' thừa 1, nên chỉ lấy cột trước.
 * @param cells   các box trong khung
 * @param labels  các nhãn câu hỏi
 * @returns       các box được chọn và số mảnh thừa của chúng; không box nào trùng: [], 0
 */
function pickCells(cells: readonly MachineCell[], labels: readonly string[]): { picked: MachineCell[]; spare: number } {
  // Các box cùng cột có tên giống nhau: chỉ tính một lần
  const spareByName = new Map<string, number | null>();
  const matched = cells.flatMap((cell) => {
    const name = JSON.stringify([cell.inTable, cell.labels]);
    if (!spareByName.has(name)) spareByName.set(name, countSparePieces(cell, labels));
    const spare = spareByName.get(name) ?? null;
    return spare === null ? [] : [{ cell, spare }];
  });
  if (!matched.length) return { picked: [], spare: 0 };
  const least = matched.reduce((min, { spare }) => Math.min(min, spare), Infinity);
  return { picked: matched.filter(({ spare }) => spare === least).map(({ cell }) => cell), spare: least };
}

/**
 * So các giá trị của một mục trích với chữ trong khung.
 * @param parts  các giá trị phải có trong khung
 * @param cite   đoạn trích: chữ máy đọc và các box kèm nhãn minh chứng
 * @returns      kết quả từng giá trị, theo thứ tự parts
 */
export function matchEvidenceItem(parts: readonly EvidencePart[], cite: ReadCite): EvidenceMatch[] {
  const cells = cite.cells ?? [];
  if (!normalizeCiteText([cite.machineText, ...cells.map((cell) => cell.value)].join(' '))) return parts.map(() => 'unread');

  // Bước 1, 2: chỉ xét box ghép được nhãn; một box đúng giá trị là đủ. Còn mảnh thừa thì chưa chắc đúng cột nên không báo Lệch
  const compared = parts.map(({ isCell = false, ...part }): { match: EvidenceMatch; rows: number[]; isCell: boolean } => {
    if (part.anyOf) return { match: part.anyOf.some((text) => matchValue('text', cite.machineText, text) === 'match') ? 'match' : 'review', rows: [], isCell };
    const { picked, spare } = pickCells(cells, part.labels);
    const labelled = picked.map((cell) => ({ row: cell.row, match: matchValue(part.kind, cell.value, part.value) }));
    const rows = labelled.filter(({ match }) => match === 'match').map(({ row }) => row);
    const isMismatch = labelled.length > 0 && spare === 0 && labelled.every(({ match }) => match === 'mismatch');
    const match: EvidenceMatch = rows.length ? 'match' : isMismatch ? 'mismatch' : 'review';
    return { match, rows, isCell };
  });

  // Bước 3: mọi ô của dòng đều đúng mà không có hàng nào chứa đủ thì có thể ghép nhầm dòng. Key thêm (vd họ tên) không nằm trong bảng nên không xét
  const rowCells = compared.filter(({ isCell }) => isCell);
  const isSameRow = rowCells[0]?.rows.some((row) => rowCells.every(({ rows }) => rows.includes(row))) ?? true;
  const isWrongRow = !isSameRow && rowCells.every(({ match }) => match === 'match');
  return compared.map(({ match, isCell }) => (isCell && isWrongRow ? 'review' : match));
}

/* ---------- Cả câu hỏi ---------- */

/** Kết quả của một key, kèm chỗ đã trích để mở đúng tệp. */
export interface EvidenceKeyResult {
  key: string;
  /** Tên mục trích chứa key, vd 'Dòng 2 · Môn học + Điểm' */
  itemLabel: string;
  /** Tên câu hỏi, cột hoặc key thêm */
  label: string;
  match: EvidenceMatch;
  /** Tệp chứa đoạn trích (thứ tự trong các tệp của câu hỏi); chưa trích, chưa nộp: null */
  fileIndex: number | null;
  cite: EvidenceCite | null;
}

/** Kết quả minh chứng của một câu hỏi. */
export interface QuestionEvidenceResult {
  /** Đã nộp ít nhất một tệp */
  hasFiles: boolean;
  /** Kết quả từng key: các khung trích một lần trước, rồi tới câu trả lời; minh chứng không key: [] */
  keys: EvidenceKeyResult[];
}

/**
 * Kết quả minh chứng của một câu hỏi.
 * @param question   câu hỏi
 * @param answer     câu trả lời
 * @param files      các tệp minh chứng của câu này
 * @param applicant  hồ sơ của đơn, để so định danh
 * @returns          kết quả; câu không bật minh chứng hoặc để trống: null
 */
export function questionEvidenceResult(
  question: Question,
  answer: AnswerValue | undefined,
  files: readonly EvidenceFile[],
  applicant: EvidenceApplicant,
): QuestionEvidenceResult | null {
  if (!needsEvidence(question) || isBlankAnswer(question, answer)) return null;

  /** Kết quả một mục, đoạn trích ở tệp nào cũng được. */
  const itemResults = (item: EvidenceItem): EvidenceKeyResult[] => {
    const found = files.flatMap((file, fileIndex) => (file.cites ?? []).filter((cite) => isCiteOf(cite, item)).map((cite) => ({ fileIndex, cite })))[0];
    const matches = found && matchEvidenceItem(item.parts, found.cite);
    return item.parts.map((part, index) => ({
      key: part.key,
      itemLabel: item.label,
      label: part.label,
      match: matches?.[index] ?? 'missing',
      fileIndex: found?.fileIndex ?? null,
      cite: found?.cite ?? null,
    }));
  };

  return { hasFiles: files.length > 0, keys: evidenceItems(question, answer, applicant).flatMap(itemResults) };
}

/**
 * Chữ điền sẵn cho người nộp ở các key của câu Tải tệp chung một khung: chỉ giá trị của box đúng nhãn câu hỏi, vd khung 'Họ tên: Nguyễn Văn A' thì 'Nguyễn Văn A'.
 * @param checks  các key trong khung
 * @param cite    chữ máy đọc và các box trong khung
 * @returns       mỗi key một giá trị. Không box nào ghép được nhãn (hoặc bôi đen): khung một key thì cả đoạn chữ máy đọc, khung nhiều key thì '' (không biết phần nào của key nào)
 */
export function suggestCheckTexts(checks: readonly Pick<FileCheck, 'label' | 'labels'>[], cite: ReadCite): string[] {
  return checks.map((check) => {
    const { picked } = pickCells(cite.cells ?? [], fileCheckLabels(check));
    if (picked.length) return picked.map((cell) => cell.value).join(' ');
    return checks.length === 1 ? cite.machineText : '';
  });
}

/**
 * Kiểu của chữ người nộp ghi ở câu Tải tệp, máy tự nhận.
 * @param text  vd '8.4', '06/05/1993', 'Nguyễn Văn A'
 * @returns     cả đoạn là một số: 'number' · cả đoạn là một ngày: 'date' · còn lại: 'text'
 */
function typedKindOf(text: string): CheckKind {
  const typed = text.trim();
  if (/^-?\d+(?:[.,]\d+)?$/.test(typed)) return 'number';
  const isDateShape = /^\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4}$/.test(typed) || /^ngày\s/i.test(typed);
  return isDateShape && parseCiteDate(typed, false) ? 'date' : 'text';
}

/**
 * So một key của câu Tải tệp với chữ người nộp ghi, cùng luật với minh chứng của câu trả lời.
 * @param check  key
 * @param cite   đoạn trích, chữ người nộp ghi
 * @returns      kết quả
 */
export function matchFileCheck(check: FileCheck, cite: ReadCite & { typedText: string }): EvidenceMatch {
  return matchEvidenceItem([{ key: check.id, label: check.label, kind: typedKindOf(cite.typedText), value: cite.typedText, labels: fileCheckLabels(check) }], cite)[0]!;
}

/* ---------- Cả lá đơn ---------- */

/** Kết quả khớp của cả lá đơn, xấu nhất trước: để cán bộ biết nên xem đơn nào trước, không dùng để tự duyệt. */
export const FORM_MATCHES = ['mismatch', 'review', 'match'] as const satisfies readonly EvidenceMatch[];
export type FormMatch = (typeof FORM_MATCHES)[number];

/** Kết quả từng key của một câu hỏi, câu Tải tệp hay câu có minh chứng; câu để trống, không có key: []. */
function questionMatches(question: Question, answer: AnswerValue | undefined, evidence: readonly EvidenceFile[], applicant: EvidenceApplicant): EvidenceMatch[] {
  if (question.type !== 'file') return questionEvidenceResult(question, answer, evidence, applicant)?.keys.map(({ match }) => match) ?? [];
  if (isBlankAnswer(question, answer)) return [];
  return fileCheckFrames(question).flatMap((checks): EvidenceMatch[] => {
    const cites = findCites(answer as FileRef[], checks.map(({ id }) => id))?.cites;
    return checks.map((check, index) => (cites ? matchFileCheck(check, cites[index]!) : 'missing'));
  });
}

/**
 * Kết quả khớp của cả lá đơn: lấy chỗ xấu nhất. Không đọc được, Không có minh chứng tính là Cần xem lại.
 * @param sections   các phần của loại đơn lúc nộp
 * @param content    câu trả lời, minh chứng
 * @param applicant  hồ sơ của đơn, để so định danh
 * @returns          Lệch · Cần xem lại · Khớp; không có chỗ nào cần so: null
 */
export function formMatchOf(sections: readonly FormSection[], { answers, evidence }: { answers: FormAnswers; evidence: FormEvidence }, applicant: EvidenceApplicant): FormMatch | null {
  const matches = sections.flatMap((section) => section.questions).flatMap((question) => questionMatches(question, answers[question.id], evidence[question.id] ?? [], applicant));
  if (!matches.length) return null;
  if (matches.includes('mismatch')) return 'mismatch';
  return matches.every((match) => match === 'match') ? 'match' : 'review';
}
