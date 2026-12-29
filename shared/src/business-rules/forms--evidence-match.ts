/* So câu trả lời với minh chứng, ba bước: ghép nhãn → so giá trị → cùng hàng (các ô của bảng gom chung một khung).
   Một luật cho mọi key; chỉ khác chỗ lấy giá trị để so: câu trả lời, hồ sơ, hoặc chữ người nộp nhập lúc trích.
   Nhãn minh chứng: chữ in trên giấy, máy tìm (MachineCell.labels). Nhãn câu hỏi: list người soạn đặt (EvidencePart.labels).
   Không chắc thì không báo Khớp, vì chỗ Khớp thì cán bộ không xem lại. Kết quả không chặn gửi đơn. */
import type { FileCheck, Question } from '../aux-schema/form-types--question-types';
import type { FormSection } from '../aux-schema/form-types--sections';
import type { AnswerValue, EvidenceCite, EvidenceFile, FileRef, FormAnswers, FormEvidence, MachineCell } from '../aux-schema/forms--answers';
import { CITE_MATCH_LABEL, findCites, normalizeCiteText, parseCiteDate, type CiteMatch } from './forms--cite-match';
import { evidenceItems, fileCheckFrames, fileCheckLabels, isBlankAnswer, isCiteOf, needsEvidence, withTypedTexts, type EvidenceApplicant, type EvidenceItem, type EvidencePart } from './forms--evidence-items';

/** Kết quả của một key: thêm Cần xem lại (máy không chắc) và Không có minh chứng (chưa nộp tệp, chưa trích). */
export type EvidenceMatch = CiteMatch | 'review' | 'missing';

/** Tên kết quả hiện cho người dùng. */
export const EVIDENCE_MATCH_LABEL: Record<EvidenceMatch, string> = {
  ...CITE_MATCH_LABEL,
  review: 'Cần xem lại',
  missing: 'Không có minh chứng',
};

/* ---------- So giá trị ---------- */

/**
 * Cả đoạn chữ là một con số thì viết về một dạng: dấu phẩy thành dấu chấm, bỏ số 0 thừa cuối phần thập phân. Số 0 ở đầu giữ nguyên (CCCD 079 không thành 79).
 * @param text  vd '8,40'
 * @returns     vd '8.4'; có kèm chữ hoặc không phải một số: null
 */
function plainNumber(text: string): string | null {
  const [, whole, decimals = ''] = /^(-?\d+)(?:[.,](\d+))?$/.exec(text.trim()) ?? [];
  if (!whole) return null;
  const kept = decimals.replace(/0+$/, '');
  return kept ? `${whole}.${kept}` : whole;
}

/**
 * Giá trị trên giấy có giống giá trị cần so không, một luật cho mọi key. Cả hai là một con số: so theo số; cả hai là một ngày: so theo ngày;
 * còn lại: giống nguyên cả đoạn sau khi chuẩn hóa như nhãn (hoa thường, dấu, dấu câu, khoảng trắng), không tính chứa một phần.
 * @param paper     chữ trong box
 * @param expected  câu trả lời, hồ sơ hoặc chữ người nộp nhập
 * @returns         true: giống
 */
function isSameValue(paper: string, expected: string): boolean {
  for (const read of [plainNumber, parseCiteDate]) {
    const [first, second] = [read(paper), read(expected)];
    if (first !== null && second !== null) return first === second;
  }
  return normalizeCiteText(paper) === normalizeCiteText(expected);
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

/** Chữ hiện cho người xem của một box: đủ như trên giấy, kể cả nhãn đứng trước dấu ':'. */
const cellText = (cell: MachineCell): string => cell.text ?? cell.value;

/** Kết quả đọc và so một mục trích. */
export interface EvidenceReading {
  /** Theo thứ tự các giá trị: kết quả so, chữ máy đọc của riêng giá trị đó (máy không biết phần nào là của nó: '') */
  parts: { match: EvidenceMatch; machineText: string }[];
  /** Có giá trị máy chưa tìm ra: các chữ còn lại trong khung, mỗi box một chữ, để người xem tự tìm. Giá trị nào cũng tìm ra rồi: [] (chữ dư, vd số tín chỉ nằm giữa môn và điểm, không ai hỏi) */
  unassigned: string[];
}

/**
 * So các giá trị của một mục trích với chữ trong khung, kèm chữ máy đọc của từng giá trị.
 * @param parts  các giá trị phải có trong khung
 * @param cite   đoạn trích: chữ máy đọc và các box kèm nhãn minh chứng
 * @returns      kết quả, chữ máy đọc từng giá trị; phần chữ chưa xác định
 */
export function readEvidenceItem(parts: readonly EvidencePart[], cite: ReadCite): EvidenceReading {
  const cells = cite.cells ?? [];
  if (!normalizeCiteText([cite.machineText, ...cells.map((cell) => cell.value)].join(' '))) return { parts: parts.map(() => ({ match: 'unread', machineText: '' })), unassigned: [] };

  // Bước 1, 2: chỉ xét box ghép được nhãn; một box đúng giá trị là đủ. Còn mảnh thừa thì chưa chắc đúng cột nên không báo Lệch
  const compared = parts.map(({ isCell = false, ...part }): { match: EvidenceMatch; rows: number[]; isCell: boolean; shown: MachineCell[] } => {
    const { picked, spare } = pickCells(cells, part.labels);
    // Không có gì để so (vd đơn không có MSSV) thì không báo Khớp, không báo Lệch
    const hasValue = Boolean(normalizeCiteText(part.value));
    const matched = hasValue ? picked.filter((cell) => isSameValue(cell.value, part.value)) : [];
    const match: EvidenceMatch = matched.length ? 'match' : hasValue && picked.length && spare === 0 ? 'mismatch' : 'review';
    return { match, rows: matched.map(({ row }) => row), isCell, shown: matched.length ? matched : picked };
  });

  // Bước 3: mọi ô của dòng đều đúng mà không có hàng nào chứa đủ thì có thể ghép nhầm dòng. Key thêm (vd họ tên) không nằm trong bảng nên không xét
  const rowCells = compared.filter(({ isCell }) => isCell);
  const isSameRow = rowCells[0]?.rows.some((row) => rowCells.every(({ rows }) => rows.includes(row))) ?? true;
  const isWrongRow = !isSameRow && rowCells.every(({ match }) => match === 'match');

  const isAllFound = compared.every(({ shown }) => shown.length > 0);
  const assigned = new Set(compared.flatMap(({ shown }) => shown));
  return {
    parts: compared.map(({ match, isCell, shown }) => ({ match: isCell && isWrongRow ? 'review' : match, machineText: shown.map(cellText).join(', ') })),
    // Bôi đen chữ thì không có box: cả đoạn là chưa xác định
    unassigned: isAllFound ? [] : cells.length ? cells.filter((cell) => !assigned.has(cell)).map(cellText) : [cite.machineText.trim()],
  };
}

/**
 * Chỉ lấy kết quả so các giá trị của một mục trích (readEvidenceItem).
 * @param parts  các giá trị phải có trong khung
 * @param cite   đoạn trích
 * @returns      kết quả từng giá trị, theo thứ tự parts
 */
export function matchEvidenceItem(parts: readonly EvidencePart[], cite: ReadCite): EvidenceMatch[] {
  return readEvidenceItem(parts, cite).parts.map(({ match }) => match);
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
    const matches = found && matchEvidenceItem(withTypedTexts(item, found.cite.typedTexts), found.cite);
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
 * Chữ điền sẵn cho người nộp ở các key phải nhập lúc trích (câu Tải tệp, key người soạn thêm ở minh chứng): giá trị của box đúng nhãn, vd khung 'Họ tên: Nguyễn Văn A' thì 'Nguyễn Văn A'.
 * @param parts  các giá trị của mục trích
 * @param cite   chữ máy đọc và các box trong khung
 * @returns      mỗi key phải nhập một chữ. Không box nào ghép được nhãn (hoặc bôi đen): khung một key thì cả đoạn chữ máy đọc, khung nhiều key thì '' (không biết phần nào của key nào)
 */
export function suggestTypedTexts(parts: readonly EvidencePart[], cite: ReadCite): string[] {
  return parts.filter(({ isTyped }) => isTyped).map(({ labels }) => {
    const { picked } = pickCells(cite.cells ?? [], labels);
    if (picked.length) return picked.map((cell) => cell.value).join(' ');
    return parts.length === 1 ? cite.machineText : '';
  });
}

/**
 * Giá trị phải có trong khung của một key câu Tải tệp: chữ người nộp ghi, để so cùng luật với minh chứng của câu trả lời.
 * @param check      key
 * @param typedText  chữ người nộp ghi; chưa ghi: ''
 * @returns          giá trị để so
 */
export function fileCheckPart(check: FileCheck, typedText: string): EvidencePart {
  return { key: check.id, label: check.label, value: typedText, labels: fileCheckLabels(check), isTyped: true };
}

/**
 * So một key của câu Tải tệp với chữ người nộp ghi.
 * @param check  key
 * @param cite   đoạn trích, chữ người nộp ghi
 * @returns      kết quả
 */
export function matchFileCheck(check: FileCheck, cite: ReadCite & { typedText: string }): EvidenceMatch {
  return matchEvidenceItem([fileCheckPart(check, cite.typedText)], cite)[0]!;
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
