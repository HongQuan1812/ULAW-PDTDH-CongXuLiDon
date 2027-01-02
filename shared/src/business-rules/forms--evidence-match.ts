/* So câu trả lời với minh chứng, ba bước: ghép nhãn → so giá trị → xét theo key chính của dòng (các ô của bảng gom chung một khung).
   Một luật cho mọi key; chỉ khác chỗ lấy giá trị để so: câu trả lời, hồ sơ, hoặc chữ người nộp nhập lúc trích.
   Nhãn minh chứng: chữ in trên giấy, máy tìm (MachineCell.labels). Nhãn câu hỏi: list người soạn đặt (EvidencePart.labels).
   Không chắc thì không báo Khớp, vì chỗ Khớp thì cán bộ không xem lại.
   Còn chỗ Lệch, Chưa thấy trong khung, Không đọc được thì không gửi được đơn (REDO_MATCHES, validators/forms--answers.ts); Cần xem lại thì vẫn gửi được. */
import type { FileCheck, Question, QuestionOf } from '../aux-schema/form-types--question-types';
import type { FormSection } from '../aux-schema/form-types--sections';
import type { AnswerValue, EvidenceCite, EvidenceFile, FileRef, FormAnswers, FormEvidence, MachineCell } from '../aux-schema/forms--answers';
import { CITE_MATCH_LABEL, findCites, normalizeCiteText, parseCiteDate, type CiteMatch } from './forms--cite-match';
import { TITLE_LABEL, evidenceItems, fileCheckFrames, fileCheckLabels, isBlankAnswer, isCiteOf, needsEvidence, withTypedTexts, type EvidenceApplicant, type EvidenceItem, type EvidencePart } from './forms--evidence-items';

/** Kết quả của một key: thêm Cần xem lại (máy không chắc), Chưa thấy trong khung (không thấy cả nhãn lẫn giá trị: khoanh thiếu) và Không có minh chứng (chưa nộp tệp, chưa trích). */
export type EvidenceMatch = CiteMatch | 'review' | 'absent' | 'missing';

/** Tên kết quả hiện cho người dùng. */
export const EVIDENCE_MATCH_LABEL: Record<EvidenceMatch, string> = {
  ...CITE_MATCH_LABEL,
  review: 'Cần xem lại',
  absent: 'Chưa thấy trong khung',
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

/**
 * Giá trị cần so có nằm đâu đó trong đoạn chữ không, khi máy không tìm được nhãn. Số, ngày: phải là một số / ngày đứng riêng (8 không nằm trong 8.4);
 * còn lại: đủ các từ liền nhau, không xét hoa thường, dấu.
 * @param text      chữ trong khung
 * @param expected  câu trả lời, hồ sơ hoặc chữ người nộp nhập
 * @returns         true: có
 */
function isValueInText(text: string, expected: string): boolean {
  if (isSameValue(text, expected)) return true;
  const isNumberOrDate = plainNumber(expected) !== null || parseCiteDate(expected) !== null;
  if (isNumberOrDate) return text.split(/[\s:;()]+/).some((word) => word !== '' && isSameValue(word, expected));
  return ` ${normalizeCiteText(text)} `.includes(` ${normalizeCiteText(expected)} `);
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
  const wanted = new Set(labels.filter((label) => label !== TITLE_LABEL).map(normalizeCiteText).filter(Boolean));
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
 * Box là tiêu đề của giấy thì chỉ trùng nhãn có sẵn '#tiêu đề'.
 * Vd list có 'Điểm', 'Đ.10': cột 'Điểm' + 'Đ.10' thừa 0, cột 'Điểm' + 'Đ.4' thừa 1, nên chỉ lấy cột trước.
 * @param cells   các box trong khung
 * @param labels  các nhãn câu hỏi
 * @returns       các box được chọn và số mảnh thừa của chúng; không box nào trùng: [], 0
 */
function pickCells(cells: readonly MachineCell[], labels: readonly string[]): { picked: MachineCell[]; spare: number } {
  // Các box cùng cột có tên giống nhau: chỉ tính một lần
  const spareByName = new Map<string, number | null>();
  const matched = cells.flatMap((cell) => {
    if (cell.isTitle) return labels.includes(TITLE_LABEL) ? [{ cell, spare: 0 }] : [];
    const name = JSON.stringify([cell.inTable, cell.labels]);
    if (!spareByName.has(name)) spareByName.set(name, countSparePieces(cell, labels));
    const spare = spareByName.get(name) ?? null;
    return spare === null ? [] : [{ cell, spare }];
  });
  if (!matched.length) return { picked: [], spare: 0 };
  const least = matched.reduce((min, { spare }) => Math.min(min, spare), Infinity);
  return { picked: matched.filter(({ spare }) => spare === least).map(({ cell }) => cell), spare: least };
}

/** Ghép tối đa chừng này box liền nhau trong một cụm. */
const MAX_JOINED_CELLS = 6;

/**
 * Tìm các box liền nhau trong một cụm ghép lại ra đúng giá trị: chữ của một ô trên giấy bị xuống dòng thì mỗi dòng là một box.
 * Không cần biết trước box nào chung một ô: phải giống nguyên giá trị mới tính. Số, ngày thì không ghép ('8' và '5' thành '85').
 * @param cells     các box trong khung
 * @param picked    các box đúng nhãn (pickCells); ngoài bảng chỉ box đầu cần đúng nhãn, vì dòng dưới lấy dòng trên làm nhãn
 * @param expected  giá trị cần so
 * @returns         các box ghép lại, theo thứ tự đọc; không có: []
 */
function findJoinedCells(cells: readonly MachineCell[], picked: readonly MachineCell[], expected: string): MachineCell[] {
  if (plainNumber(expected) !== null || parseCiteDate(expected) !== null) return [];
  for (const start of picked) {
    if (!start.block) continue;
    const { id, at } = start.block;
    const following = cells.filter(({ block }) => block?.id === id && block.at >= at).sort((a, b) => a.block!.at - b.block!.at).slice(0, MAX_JOINED_CELLS);
    for (let count = 2; count <= following.length; count++) {
      const run = following.slice(0, count);
      if (isSameValue(joinedText(run), expected)) return run;
    }
  }
  return [];
}

/** Chữ của các box ghép lại. */
const joinedText = (cells: readonly MachineCell[]): string => cells.map(({ value }) => value).join(' ');

/** Các số từ nhỏ nhất tới lớn nhất: ô xuống dòng thì cao bằng nhiều hàng, điểm in ngang hàng nào của nó cũng là cùng hàng. */
function rowsBetween(rows: readonly number[]): number[] {
  const first = Math.min(...rows);
  return Array.from({ length: Math.max(...rows) - first + 1 }, (_, index) => first + index);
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

  // Chữ để tìm giá trị khi không thấy nhãn: từng box, từng cụm box, cả khung. Bôi đen thì không có box
  const blocks = new Map<number, MachineCell[]>();
  for (const cell of cells) if (cell.block) blocks.set(cell.block.id, [...(blocks.get(cell.block.id) ?? []), cell]);
  const blockTexts = [...blocks.values()].map((block) => joinedText(block.sort((a, b) => a.block!.at - b.block!.at)));
  const texts = cells.length ? [...cells.map((cell) => cell.value), ...blockTexts, cells.map(cellText).join(' ')] : [cite.machineText];

  // Bước 1, 2: chỉ xét box ghép được nhãn; một box đúng giá trị là đủ. Còn mảnh thừa thì chưa chắc đúng cột nên không báo Lệch
  const compared = parts.map(({ isCell = false, ...part }): { match: EvidenceMatch; rows: number[]; isCell: boolean; shown: MachineCell[]; isJoined: boolean } => {
    const { picked, spare } = pickCells(cells, part.labels);
    // Không có gì để so (vd đơn không có MSSV) thì không báo Khớp, không báo Lệch
    const hasValue = Boolean(normalizeCiteText(part.value));
    const single = hasValue ? picked.filter((cell) => isSameValue(cell.value, part.value)) : [];
    const joined = hasValue && !single.length ? findJoinedCells(cells, picked, part.value) : [];
    const matched = joined.length ? joined : single;
    // Không thấy nhãn: giá trị có trong khung thì chưa chắc là của key này, không có luôn thì là khoanh thiếu
    const isAbsent = hasValue && !picked.length && !texts.some((text) => isValueInText(text, part.value));
    // Tiêu đề mỗi nơi ghi một kiểu ('BẢNG ĐIỂM HỌC TẬP'), máy cũng hay sót: chữ cần so có trong khung thì để người xem, không báo Lệch
    const isNearTitle = hasValue && picked.some(({ isTitle }) => isTitle) && texts.some((text) => isValueInText(text, part.value));
    const match: EvidenceMatch = matched.length ? 'match' : isAbsent ? 'absent' : hasValue && picked.length && spare === 0 && !isNearTitle ? 'mismatch' : 'review';
    const rows = matched.map(({ row }) => row);
    return { match, rows: joined.length ? rowsBetween(rows) : rows, isCell, shown: matched.length ? matched : picked, isJoined: joined.length > 0 };
  });

  // Bước 3: key chính cho biết dòng nào trên giấy. Nó chưa Khớp thì chưa biết dòng nào, các ô khác đều Cần xem lại;
  // nó Khớp thì ô khác xét riêng, nhưng giống giá trị ở dòng khác thì cũng chưa chắc. Key thêm (vd họ tên) không nằm trong bảng nên không xét
  const main = compared[parts.findIndex(({ isMain }) => isMain)];
  const settledMatch = (part: (typeof compared)[number]): EvidenceMatch => {
    if (!main || part === main || !part.isCell) return part.match;
    if (main.match !== 'match') return 'review';
    return part.match === 'match' && !part.rows.some((row) => main.rows.includes(row)) ? 'review' : part.match;
  };

  const isAllFound = compared.every(({ shown }) => shown.length > 0);
  const assigned = new Set(compared.flatMap(({ shown }) => shown));
  return {
    parts: compared.map((part) => ({ match: settledMatch(part), machineText: part.shown.map(cellText).join(part.isJoined ? ' ' : ', ') })),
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
  /** Tên mục trích chứa key, vd 'Học phần 2 · Môn học + Điểm' */
  itemLabel: string;
  /** Dòng của bảng chứa key, vd 'Học phần 2'; không phải bảng thì không có */
  rowLabel?: string;
  /** Tên câu hỏi, cột hoặc key thêm */
  label: string;
  /** Chữ đem so: câu trả lời, hồ sơ, hoặc chữ người nộp nhập lúc trích */
  value: string;
  /** Chữ máy đọc của riêng key này; chưa trích, máy chưa tìm ra: '' */
  machineText: string;
  /** Các chữ còn lại trong khung khi có key máy chưa tìm ra (EvidenceReading.unassigned) */
  unassigned: string[];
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
    const parts = withTypedTexts(item, found?.cite.typedTexts);
    const reading = found && readEvidenceItem(parts, found.cite);
    return parts.map((part, index) => ({
      key: part.key,
      itemLabel: item.label,
      ...(item.rowLabel && { rowLabel: item.rowLabel }),
      label: part.label,
      value: part.value,
      machineText: reading?.parts[index]?.machineText ?? '',
      unassigned: reading?.unassigned ?? [],
      match: reading?.parts[index]?.match ?? 'missing',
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

/* ---------- Cả lá đơn ---------- */

/** Kết quả khớp của cả lá đơn, xấu nhất trước: để cán bộ biết nên xem đơn nào trước, không dùng để tự duyệt. */
export const FORM_MATCHES = ['mismatch', 'review', 'match'] as const satisfies readonly EvidenceMatch[];
export type FormMatch = (typeof FORM_MATCHES)[number];

/** Kết quả của một key câu Tải tệp. */
export interface FileCheckResult {
  checkId: string;
  label: string;
  /** Chữ người nộp ghi; chưa trích: '' */
  value: string;
  /** Chữ máy đọc; chưa trích, máy chưa tìm ra: '' */
  machineText: string;
  /** Các chữ còn lại trong khung khi có key máy chưa tìm ra (EvidenceReading.unassigned) */
  unassigned: string[];
  match: EvidenceMatch;
}

/**
 * Kết quả từng key của câu Tải tệp.
 * @param question  câu Tải tệp
 * @param answer    các tệp đã nộp
 * @returns         kết quả các key đang dùng; chưa nộp tệp, không có key: []
 */
export function fileCheckResults(question: QuestionOf<'file'>, answer: AnswerValue | undefined): FileCheckResult[] {
  if (isBlankAnswer(question, answer)) return [];
  return fileCheckFrames(question).flatMap((checks) => {
    const cites = findCites(answer as FileRef[], checks.map(({ id }) => id))?.cites;
    return checks.map((check, index): FileCheckResult => {
      const cite = cites?.[index];
      const reading = cite && readEvidenceItem([fileCheckPart(check, cite.typedText)], cite);
      return { checkId: check.id, label: check.label, value: cite?.typedText ?? '', machineText: reading?.parts[0]?.machineText ?? '', unassigned: reading?.unassigned ?? [], match: reading?.parts[0]?.match ?? 'missing' };
    });
  });
}

/** Kết quả từng key của một câu hỏi, câu Tải tệp hay câu có minh chứng, kèm tên key; câu để trống, không có key: []. */
function questionMatches(question: Question, answer: AnswerValue | undefined, evidence: readonly EvidenceFile[], applicant: EvidenceApplicant): { label: string; rowLabel?: string; match: EvidenceMatch }[] {
  return question.type === 'file' ? fileCheckResults(question, answer) : (questionEvidenceResult(question, answer, evidence, applicant)?.keys ?? []);
}

/** Các kết quả phải làm lại mới gửi được đơn, theo thứ tự báo lỗi. */
export const REDO_MATCHES = ['mismatch', 'absent', 'unread'] as const satisfies readonly EvidenceMatch[];

/**
 * Các key phải làm lại của một câu hỏi, gom theo kết quả.
 * @param question   câu hỏi
 * @param answer     câu trả lời (câu Tải tệp: các tệp)
 * @param evidence   các tệp minh chứng của câu này; câu Tải tệp: []
 * @param applicant  hồ sơ của đơn, để so định danh
 * @returns          mỗi kết quả kèm tên các key, vd [{ match: 'absent', keyNames: ['Học phần 2 · Điểm'] }]; không có: []
 */
export function evidenceToRedo(question: Question, answer: AnswerValue | undefined, evidence: readonly EvidenceFile[], applicant: EvidenceApplicant): { match: EvidenceMatch; keyNames: string[] }[] {
  const keys = questionMatches(question, answer, evidence, applicant);
  return REDO_MATCHES.flatMap((redoMatch) => {
    const keyNames = keys.filter(({ match }) => match === redoMatch).map(({ label, rowLabel }) => (rowLabel ? `${rowLabel} · ${label}` : label));
    return keyNames.length ? [{ match: redoMatch, keyNames }] : [];
  });
}

/**
 * Kết quả khớp của cả lá đơn: lấy chỗ xấu nhất. Chưa thấy trong khung, Không đọc được, Không có minh chứng tính là Cần xem lại.
 * @param sections   các phần của loại đơn lúc nộp
 * @param content    câu trả lời, minh chứng
 * @param applicant  hồ sơ của đơn, để so định danh
 * @returns          Lệch · Cần xem lại · Khớp; không có chỗ nào cần so: null
 */
export function formMatchOf(sections: readonly FormSection[], { answers, evidence }: { answers: FormAnswers; evidence: FormEvidence }, applicant: EvidenceApplicant): FormMatch | null {
  const matches = sections.flatMap((section) => section.questions).flatMap((question) => questionMatches(question, answers[question.id], evidence[question.id] ?? [], applicant)).map(({ match }) => match);
  if (!matches.length) return null;
  if (matches.includes('mismatch')) return 'mismatch';
  return matches.every((match) => match === 'match') ? 'match' : 'review';
}
