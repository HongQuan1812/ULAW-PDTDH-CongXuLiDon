/* So câu trả lời với minh chứng, ba bước: ghép nhãn → so giá trị → cùng hàng (nhóm cột đi đôi).
   Nhãn minh chứng: chữ in trên giấy, máy tìm (MachineCell.labels). Nhãn câu hỏi: list người soạn đặt (EvidencePart.labels).
   Không chắc thì không báo Khớp, vì chỗ Khớp thì cán bộ không xem lại. Kết quả không chặn gửi đơn. */
import type { CheckKind, FileCheck, Question } from '../aux-schema/form-types--question-types';
import type { AnswerValue, EvidenceCite, EvidenceFile, MachineCell } from '../aux-schema/forms--answers';
import { CITE_MATCH_LABEL, fixDigitLookalikes, normalizeCiteText, parseCiteDate, type CiteMatch } from './forms--cite-match';
import { evidenceItems, identityItems, isBlankAnswer, isCiteOf, needsEvidence, type EvidenceApplicant, type EvidenceItem, type EvidencePart } from './forms--evidence-items';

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

/**
 * Nhãn minh chứng của box có trùng một nhãn câu hỏi không: giống nhau cả nhãn sau khi chuẩn hóa, không tính chứa một phần.
 * @param cell    box chữ
 * @param labels  các nhãn câu hỏi
 * @returns       true: trùng ít nhất một nhãn
 */
export function isLabelMatched(cell: MachineCell, labels: readonly string[]): boolean {
  const wanted = new Set(labels.map(normalizeCiteText).filter(Boolean));
  return cell.labels.some((label) => wanted.has(normalizeCiteText(label)));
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

  // Bước 1, 2: chỉ xét box ghép được nhãn; một box đúng giá trị là đủ
  const compared = parts.map((part) => {
    const labelled = cells.filter((cell) => isLabelMatched(cell, part.labels)).map((cell) => ({ row: cell.row, match: matchValue(part.kind, cell.value, part.value) }));
    const rows = labelled.filter(({ match }) => match === 'match').map(({ row }) => row);
    const isMismatch = labelled.length > 0 && labelled.every(({ match }) => match === 'mismatch');
    const match: EvidenceMatch = rows.length ? 'match' : isMismatch ? 'mismatch' : 'review';
    return { match, rows };
  });

  // Bước 3: mọi giá trị đều đúng mà không có hàng nào chứa đủ thì có thể ghép nhầm dòng
  const isSameRow = compared[0]?.rows.some((row) => compared.every(({ rows }) => rows.includes(row)));
  const isAllMatched = compared.every(({ match }) => match === 'match');
  return compared.map(({ match }) => (isAllMatched && !isSameRow ? 'review' : match));
}

/* ---------- Cả câu hỏi ---------- */

/** Kết quả của một key, kèm chỗ đã trích để mở đúng tệp. */
export interface EvidenceKeyResult {
  key: string;
  /** Tên mục trích chứa key, vd 'Dòng 2 · Môn học + Điểm' */
  itemLabel: string;
  /** Tên câu hỏi, cột hoặc định danh */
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
  /** Kết quả từng key: định danh trên từng tệp trước, rồi tới câu trả lời; minh chứng không key: [] */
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

  /** Kết quả một mục, tìm đoạn trích trong các tệp fileIndexes. */
  const itemResults = (item: EvidenceItem, fileIndexes: readonly number[]): EvidenceKeyResult[] => {
    const found = fileIndexes.flatMap((fileIndex) => (files[fileIndex]!.cites ?? []).filter((cite) => isCiteOf(cite, item)).map((cite) => ({ fileIndex, cite })))[0];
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

  // Định danh: tệp nào cũng phải có; câu trả lời: ở tệp nào cũng được
  const allIndexes = files.map((_, index) => index);
  const identityResults = allIndexes.flatMap((index) => identityItems(question, applicant).flatMap((item) => itemResults(item, [index])));
  const answerResults = evidenceItems(question, answer).flatMap((item) => itemResults(item, allIndexes));
  return { hasFiles: files.length > 0, keys: [...identityResults, ...answerResults] };
}

/**
 * So một thông tin cần xác minh của câu Tải tệp với chữ người nộp ghi, cùng luật với minh chứng của câu trả lời; nhãn câu hỏi là tên thông tin.
 * @param check  thông tin cần xác minh
 * @param cite   đoạn trích, chữ người nộp ghi
 * @returns      kết quả
 */
export function matchFileCheck(check: FileCheck, cite: ReadCite & { typedText: string }): EvidenceMatch {
  return matchEvidenceItem([{ key: check.id, label: check.label, kind: check.kind, value: cite.typedText, labels: [check.label] }], cite)[0]!;
}
