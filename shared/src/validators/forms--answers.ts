/* Kiểm tra câu trả lời của lá đơn theo cấu trúc loại đơn.
   Trang nộp đơn và backend cùng dùng validateAnswers(), nên câu báo lỗi giống nhau ở mọi nơi. */
import { CITE_EXTENSIONS, type AnswerableQuestion, type Question, type QuestionOf, type TableColumn } from '../aux-schema/form-types--question-types';
import type { FormSection } from '../aux-schema/form-types--sections';
import { RichTextDocSchema, isRichTextEmpty, type RichTextDoc } from '../aux-schema/rich-text';
import { fileExtension, isWordFile, withoutWord } from './files';
import { isAnswerable, type AnswerValue, type EvidenceFile, type FileCite, type FileRef, type FormAnswers, type FormEvidence, type TableCell } from '../aux-schema/forms--answers';
import { findCites } from '../business-rules/forms--cite-match';
import { evidenceItems, evidenceKeyFrames, evidenceKeySlots, isBlankAnswer, isCiteOf, needsEvidence, usedChecks, withTypedTexts, type EvidenceApplicant } from '../business-rules/forms--evidence-items';
import { EVIDENCE_MATCH_LABEL, evidenceToRedo, type EvidenceMatch } from '../business-rules/forms--evidence-match';

/** Câu báo lỗi khi kiểm tra câu trả lời (hiện ngay dưới câu hỏi, hoặc dưới nút Gửi đơn). */
export const ANSWER_MESSAGES = {
  required: 'Câu hỏi này bắt buộc.',
  pickOne: 'Chọn một mục.',
  pickAtLeastOne: 'Chọn ít nhất một mục.',
  invalidChoice: 'Lựa chọn không hợp lệ.',
  /** Ghi sau lựa chọn đã đủ số lượng tối đa (không chọn được), vd "Lớp A (đã đủ)" */
  optionFullMark: 'đã đủ',
  /** Nộp / sửa đơn mà lựa chọn đã đủ số lượng tối đa (409), vd người khác vừa nộp trước */
  optionFull: (questionLabel: string, option: string) =>
    `Câu “${questionLabel}”: lựa chọn “${option}” đã đủ số lượng tối đa. Hãy chọn lựa chọn khác.`,
  notNumber: 'Nhập một số.',
  invalidDate: 'Ngày không hợp lệ.',
  fileRequired: 'Tải lên ít nhất một tệp.',
  /** Câu cần minh chứng, đã trả lời mà chưa tải tệp nào */
  evidenceRequired: 'Tải lên ít nhất một tệp minh chứng.',
  /** Câu tải tệp còn key chưa trích, vd "Chưa trích đoạn cho: Họ tên, Số CCCD." */
  citeMissing: (checkLabels: readonly string[]) => `Chưa trích đoạn cho: ${checkLabels.join(', ')}.`,
  /** Minh chứng chưa đạt, phải làm lại mới gửi được, vd "Lệch: Học phần 1 · Môn học. Chưa thấy trong khung: Học phần 1 · Điểm. Sửa lại nếu nhập sai, …" */
  citeRedo: (toRedo: readonly { match: EvidenceMatch; keyNames: readonly string[] }[]) =>
    `${toRedo.map(({ match, keyNames }) => `${EVIDENCE_MATCH_LABEL[match]}: ${keyNames.join(', ')}.`).join(' ')} Sửa lại nếu nhập sai, hoặc trích lại cho đủ; vẫn không được thì tải tệp rõ hơn rồi trích lại.`,
  /** Đoạn trích chưa ghi chữ */
  citeTextEmpty: (checkLabel: string) => `“${checkLabel}”: ghi chữ của đoạn trích.`,
  /** Một thông tin có hơn một đoạn trích */
  citeDuplicate: (checkLabel: string) => `“${checkLabel}” chỉ được trích một đoạn.`,
  /** Đoạn trích nằm trên tệp không trích được */
  citeFileType: (fileName: string) => `${fileName}: chỉ trích được đoạn trên ảnh JPG, PNG hoặc tệp PDF.`,
  /** Đoạn trích không thuộc key nào của câu hỏi */
  citeUnknown: 'Có đoạn trích không thuộc thông tin cần xác minh nào.',
  /** Nộp / sửa đơn: câu trả lời có tệp mà máy chủ không nhận được nội dung, vd "bang-diem.pdf: không nhận được tệp. Gỡ tệp này rồi chọn lại." */
  fileMissing: (fileName: string) => `${fileName}: không nhận được tệp. Gỡ tệp này rồi chọn lại.`,
  /** Nộp / sửa đơn: có tệp gửi kèm không thuộc câu hỏi nào */
  unexpectedFiles: 'Có tệp gửi kèm không thuộc câu hỏi nào.',
  /** Tệp sai định dạng, vd "a.exe: định dạng không hỗ trợ, hãy dùng PDF · JPG · PNG." */
  fileType: (fileName: string, acceptedText: string) => `${fileName}: định dạng không hỗ trợ, hãy dùng ${acceptedText}.`,
  /** Tệp Word ở câu nhận PDF: chỉ cách đổi */
  wordFile: (fileName: string) => `${fileName}: không nhận tệp Word. Mở tệp bằng Word, chọn Lưu thành (Save As) dạng PDF rồi tải tệp PDF lên.`,
  /** Tệp quá lớn, vd "a.pdf: 12.4 MB, vượt quá 10 MB." */
  fileTooLarge: (fileName: string, sizeText: string, maxMB: number) => `${fileName}: ${sizeText}, vượt quá ${maxMB} MB.`,
  /** Bảng bắt buộc mà chưa có dòng nào, vd "Thêm ít nhất một môn." */
  tableRowRequired: (rowName: string) => `Thêm ít nhất một ${rowName}.`,
  /** Bảng có ô còn trống */
  tableCellsMissing: (columnCount: number) => `Điền đủ ${columnCount} cột cho các ô được tô đỏ.`,
  /** Cột số có ô không phải số không âm */
  tableNumberInvalid: (columnLabel: string) => `Cột “${columnLabel}” chỉ nhận số không âm.`,
  /** Cột chọn có ô không thuộc danh sách lựa chọn */
  tableChoiceInvalid: (columnLabel: string) => `Cột “${columnLabel}”: chọn một giá trị trong danh sách.`,
  /** Cột ngày có ô không phải ngày có thật */
  tableDateInvalid: (columnLabel: string) => `Cột “${columnLabel}”: nhập ngày dạng ngày/tháng/năm.`,
  /** Câu báo chung dưới nút Gửi đơn cho phần có lỗi */
  section: (sectionTitle: string) => `Kiểm tra lại phần “${sectionTitle}”.`,
  /** Một câu gộp các phần có lỗi (toast khi bấm Gửi đơn), vd "Kiểm tra lại các phần “A”, “B”." */
  sectionsToCheck: (sectionTitles: readonly string[]) =>
    sectionTitles.length === 1
      ? `Kiểm tra lại phần “${sectionTitles[0]}”.`
      : `Kiểm tra lại các phần ${sectionTitles.map((title) => `“${title}”`).join(', ')}.`,
  /** Chưa đánh dấu ô cam đoan ở cuối lá đơn */
  commitmentRequired: 'Đánh dấu ô cam đoan trước khi gửi.',
} as const;

/**
 * Ô của bảng còn trống chưa.
 * @param cell  giá trị ô
 * @returns     true nếu null hoặc chuỗi chỉ có khoảng trắng
 */
export function isEmptyCell(cell: TableCell | undefined): boolean {
  return cell === null || cell === undefined || (typeof cell === 'string' && cell.trim() === '');
}

/**
 * Ô đã điền của bảng có đúng kiểu cột không (ô trống thì kiểm tra riêng bằng isEmptyCell).
 * @param column  cột chứa ô
 * @param cell    giá trị ô
 * @returns       cột số: số không âm · cột ngày: ngày có thật 'YYYY-MM-DD' · cột chọn: một giá trị trong danh sách lựa chọn · cột chữ: luôn đúng
 */
export function isValidTableCell(column: Pick<TableColumn, 'type' | 'options'>, cell: TableCell | undefined): boolean {
  if (column.type === 'number') return typeof cell === 'number' && Number.isFinite(cell) && cell >= 0;
  if (column.type === 'date') return typeof cell === 'string' && isValidDate(cell);
  if (column.type === 'select') return typeof cell === 'string' && (column.options ?? []).includes(cell);
  return true;
}

/**
 * Chuỗi có phải ngày có thật dạng 'YYYY-MM-DD' không (câu hỏi ngày, cột ngày của bảng).
 * @param text  chuỗi cần xem
 * @returns     true nếu đúng dạng và ngày có thật
 */
export function isValidDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

/* ---------- Tệp tải lên ---------- */

/** Luật nhận tệp: của câu tải tệp, hoặc của minh chứng một câu hỏi (EvidenceSettings). */
export type FileRules = Pick<QuestionOf<'file'>, 'accept' | 'maxMB'>;

/**
 * Các đuôi tệp câu hỏi nhận (nhận jpg thì nhận cả jpeg; loại đơn cũ cho nộp Word thì nhận PDF).
 * @param rules  luật nhận tệp
 * @returns      đuôi tệp chữ thường, vd ['pdf', 'jpg', 'png', 'jpeg']
 */
export function acceptedExtensions(rules: Pick<FileRules, 'accept'>): string[] {
  const extensions = withoutWord(rules.accept.map((extension) => extension.toLowerCase()));
  if (extensions.includes('jpg') && !extensions.includes('jpeg')) extensions.push('jpeg');
  return extensions;
}

/**
 * Các định dạng nhận, để ghi cho người nộp đơn đọc.
 * @param rules  luật nhận tệp
 * @returns      vd 'PDF · JPG · PNG'
 */
export function acceptedExtensionsText(rules: Pick<FileRules, 'accept'>): string {
  return withoutWord(rules.accept).map((extension) => extension.toUpperCase()).join(' · ');
}

/**
 * Dung lượng tệp để ghi cho người đọc.
 * @param sizeBytes  dung lượng (byte)
 * @returns          vd '820 KB', '12.4 MB'
 */
export function formatFileSize(sizeBytes: number): string {
  const megabyte = 1024 * 1024;
  return sizeBytes < megabyte ? `${Math.max(1, Math.round(sizeBytes / 1024))} KB` : `${(sizeBytes / megabyte).toFixed(1)} MB`;
}

/**
 * Kiểm tra một tệp trước khi tải lên: đúng định dạng và không quá dung lượng.
 * @param rules      luật nhận tệp
 * @param fileName   tên tệp, vd 'bang-diem.pdf'
 * @param sizeBytes  dung lượng (byte)
 * @returns          "" nếu nhận được, ngược lại là câu báo lỗi có tên tệp
 */
export function validateFile(rules: FileRules, fileName: string, sizeBytes: number): string {
  const extensions = acceptedExtensions(rules);
  if (!extensions.includes(fileExtension(fileName))) {
    if (isWordFile(fileName) && extensions.includes('pdf')) return ANSWER_MESSAGES.wordFile(fileName);
    return ANSWER_MESSAGES.fileType(fileName, acceptedExtensionsText(rules));
  }
  return validateFileSize(rules, fileName, sizeBytes);
}

/**
 * Kiểm tra dung lượng một tệp.
 * @param rules      luật nhận tệp
 * @param fileName   tên tệp
 * @param sizeBytes  dung lượng (byte)
 * @returns          "" nếu không quá mức, ngược lại là câu báo lỗi có tên tệp
 */
function validateFileSize(rules: FileRules, fileName: string, sizeBytes: number): string {
  if (sizeBytes > rules.maxMB * 1024 * 1024) {
    return ANSWER_MESSAGES.fileTooLarge(fileName, formatFileSize(sizeBytes), rules.maxMB);
  }
  return '';
}

/** Thông tin một tệp gửi kèm khi nộp hoặc sửa đơn, đủ để kiểm tra. */
export interface SentFileInfo {
  name: string;
  sizeBytes: number;
}

/**
 * Kiểm tra các tệp khi nộp hoặc sửa đơn (máy chủ dùng): mỗi tệp trong câu trả lời, minh chứng phải là tệp đã lưu của chính đơn đó (khi sửa),
 * hoặc có nội dung gửi kèm; đúng định dạng và dung lượng của từng câu dùng nó. Một tệp dùng được ở nhiều câu, nhưng không lặp lại trong một câu; không có tệp gửi kèm nào thừa.
 * @param sections       các phần của loại đơn
 * @param answers        câu trả lời theo id câu hỏi; tệp mới mang id tạm, tệp giữ lại mang id ở máy chủ
 * @param sentFiles      tệp gửi kèm theo id tạm (tên, dung lượng lấy từ tệp thật)
 * @param savedFiles     tệp đơn đang có ở máy chủ theo id (sửa đơn); nộp đơn mới thì không có
 * @param evidence       minh chứng theo id câu hỏi
 * @returns              "" nếu mọi tệp đều được, ngược lại là câu báo lỗi đầu tiên
 */
export function validateSentFiles(
  sections: readonly FormSection[],
  answers: FormAnswers,
  sentFiles: ReadonlyMap<string, SentFileInfo>,
  savedFiles: ReadonlyMap<string, SentFileInfo> = new Map(),
  evidence: FormEvidence = {},
): string {
  const referencedIds = new Set<string>();
  for (const question of sections.flatMap((section) => section.questions)) {
    // Tệp của câu tải tệp theo luật của câu, tệp minh chứng theo luật của minh chứng
    const answer = answers[question.id];
    const [rules, files] =
      question.type === 'file' ? [question, isFileList(answer) ? answer : []] : needsEvidence(question) ? [question.evidence, evidence[question.id] ?? []] : [null, []];
    if (!rules) continue;
    const idsInQuestion = new Set<string>();
    for (const file of files) {
      // Tệp mới có nội dung gửi kèm, hoặc tệp đã lưu của đơn; mỗi câu chỉ dùng một lần
      const fileInfo = sentFiles.get(file.id) ?? savedFiles.get(file.id);
      if (!fileInfo || idsInQuestion.has(file.id)) return ANSWER_MESSAGES.fileMissing(file.name);

      // Đúng định dạng, không quá dung lượng của câu này (tệp đã lưu có thể vừa lấy từ câu khác sang)
      // Tệp Word đơn cũ đã nộp, câu lúc đó cho nộp Word: giữ lại được, chỉ xét dung lượng
      const isOldWordFile = !sentFiles.has(file.id) && isWordFile(fileInfo.name) && rules.accept.includes(fileExtension(fileInfo.name));
      const message = (isOldWordFile ? validateFileSize : validateFile)(rules, fileInfo.name, fileInfo.sizeBytes);
      if (message) return message;
      idsInQuestion.add(file.id);
      referencedIds.add(file.id);
    }
  }

  // Tệp gửi kèm mà không thuộc câu trả lời, minh chứng nào
  return [...sentFiles.keys()].every((id) => referencedIds.has(id)) ? '' : ANSWER_MESSAGES.unexpectedFiles;
}

/* ---------- Câu trả lời ---------- */

/** Chuỗi hay không. */
const isText = (value: unknown): value is string => typeof value === 'string';
/** Mảng chuỗi hay không. */
const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);
/** Văn bản có định dạng hay không (đúng hình dạng; nội dung lạ đã bị schema của API từ chối). */
const isRichTextDoc = (value: unknown): value is RichTextDoc => RichTextDocSchema.safeParse(value).success;
/** Danh sách tệp đã tải lên hay không. */
const isFileList = (value: unknown): value is FileRef[] =>
  Array.isArray(value) && value.every((file) => typeof file === 'object' && file !== null && 'id' in file);

/**
 * Tệp có trích được đoạn trích không (ảnh, PDF).
 * @param fileName  tên tệp
 * @returns         true: đuôi thuộc CITE_EXTENSIONS
 */
export function isCitableFile(fileName: string): boolean {
  return (CITE_EXTENSIONS as readonly string[]).includes(fileExtension(fileName));
}

/**
 * Kiểu trích có làm được trên tệp không: kéo khung trên ảnh, PDF. Đơn cũ bôi đen trên Word .docx, PDF thì vẫn nhận.
 * @param fileName  tên tệp
 * @param kind      kiểu đoạn trích
 * @returns         true: làm được
 */
function canCiteOn(fileName: string, kind: FileCite['kind']): boolean {
  const extension = fileExtension(fileName);
  if (extension === 'pdf') return true;
  if (extension === 'docx') return kind === 'text';
  return isCitableFile(fileName) && kind === 'box';
}

/** Câu tải tệp chỉ có key tự đặt, không so với hồ sơ. */
const NO_APPLICANT: EvidenceApplicant = { name: '', studentId: null };

/**
 * Kiểm tra đoạn trích của câu tải tệp: mỗi key đúng một đoạn (ở tệp nào cũng được), có chữ người nộp ghi, máy tìm thấy trên giấy; key gom chung một khung thì trích cùng một chỗ.
 * @param question  câu tải tệp
 * @param files     các tệp của câu trả lời (đã có ít nhất một tệp)
 * @returns         "" nếu đủ, ngược lại là câu báo lỗi
 */
function validateCites(question: QuestionOf<'file'>, files: readonly FileRef[]): string {
  const uncitableFile = files.find((file) => file.cites?.some((cite) => !canCiteOn(file.name, cite.kind)));
  if (uncitableFile) return ANSWER_MESSAGES.citeFileType(uncitableFile.name);
  const cites = files.flatMap((file) => file.cites ?? []);
  const checkById = new Map(usedChecks(question).map((check) => [check.id, check]));

  // Đoạn trích phải thuộc một key của câu hỏi, mỗi key một đoạn, có chữ
  const citedIds = new Set<string>();
  for (const cite of cites) {
    const check = checkById.get(cite.checkId);
    if (!check) return ANSWER_MESSAGES.citeUnknown;
    if (citedIds.has(cite.checkId)) return ANSWER_MESSAGES.citeDuplicate(check.label);
    if (!cite.typedText.trim()) return ANSWER_MESSAGES.citeTextEmpty(check.label);
    citedIds.add(cite.checkId);
  }

  // Khung chưa trích, hoặc các key chung khung mà trích khác chỗ
  const missingLabels = evidenceKeyFrames(evidenceKeySlots(question))
    .filter((frame) => !findCites(files, frame.map(({ id }) => id)))
    .flatMap((frame) => frame.map(({ label }) => label));
  if (missingLabels.length) return ANSWER_MESSAGES.citeMissing(missingLabels);

  // Trích đủ rồi: chữ người nộp ghi không được khác chữ trên giấy, khung không được thiếu
  const toRedo = evidenceToRedo(question, [...files], [], NO_APPLICANT);
  return toRedo.length ? ANSWER_MESSAGES.citeRedo(toRedo) : '';
}

/**
 * Kiểm tra câu trả lời của một câu hỏi.
 * @param question  câu hỏi
 * @param value     câu trả lời; undefined = chưa có
 * @returns         "" nếu hợp lệ, ngược lại là câu báo lỗi hiện ngay dưới câu hỏi
 */
export function validateAnswer(question: AnswerableQuestion, value: AnswerValue | undefined): string {
  switch (question.type) {
    case 'text': {
      const text = isText(value) ? value.trim() : '';
      return question.required && !text ? ANSWER_MESSAGES.required : '';
    }
    case 'para': {
      // Đoạn văn là văn bản có định dạng; đơn cũ còn lưu dạng chuỗi
      const isEmpty = isText(value) ? !value.trim() : !isRichTextDoc(value) || isRichTextEmpty(value);
      return question.required && isEmpty ? ANSWER_MESSAGES.required : '';
    }
    case 'number': {
      if (value === null || value === undefined || value === '') return question.required ? ANSWER_MESSAGES.required : '';
      return typeof value === 'number' && Number.isFinite(value) ? '' : ANSWER_MESSAGES.notNumber;
    }
    case 'date': {
      const text = isText(value) ? value : '';
      if (!text) return question.required ? ANSWER_MESSAGES.required : '';
      return isValidDate(text) ? '' : ANSWER_MESSAGES.invalidDate;
    }
    case 'radio':
    case 'select': {
      const choice = isText(value) ? value : '';
      if (!choice) return question.required ? ANSWER_MESSAGES.pickOne : '';
      return question.options.includes(choice) ? '' : ANSWER_MESSAGES.invalidChoice;
    }
    case 'check': {
      const choices = isTextList(value) ? value : [];
      if (!choices.length) return question.required ? ANSWER_MESSAGES.pickAtLeastOne : '';
      return choices.every((choice) => question.options.includes(choice)) ? '' : ANSWER_MESSAGES.invalidChoice;
    }
    case 'file': {
      const files = isFileList(value) ? value : [];
      if (!files.length) return question.required ? ANSWER_MESSAGES.fileRequired : '';
      return validateCites(question, files);
    }
    case 'table': {
      const rows = Array.isArray(value) ? (value as unknown[]) : [];
      if (!rows.length) return question.required ? ANSWER_MESSAGES.tableRowRequired(question.rowName) : '';

      // Mỗi dòng đủ ô, không ô nào trống
      const columns = question.columns;
      const allFilled = rows.every(
        (row) => Array.isArray(row) && columns.every((_, index) => !isEmptyCell(row[index] as TableCell)),
      );
      if (!allFilled) return ANSWER_MESSAGES.tableCellsMissing(columns.length);

      // Cột số chỉ nhận số không âm; cột ngày chỉ nhận ngày có thật; cột chọn chỉ nhận giá trị có trong danh sách
      for (const [index, column] of columns.entries()) {
        if (column.type === 'text') continue;
        const valid = rows.every((row) => isValidTableCell(column, (row as TableCell[])[index]));
        if (valid) continue;
        if (column.type === 'number') return ANSWER_MESSAGES.tableNumberInvalid(column.label);
        if (column.type === 'date') return ANSWER_MESSAGES.tableDateInvalid(column.label);
        return ANSWER_MESSAGES.tableChoiceInvalid(column.label);
      }
      return '';
    }
  }
}

/**
 * Kiểm tra minh chứng của một câu hỏi.
 * @param question  câu hỏi
 * @param answer    câu trả lời; để trống thì không đòi minh chứng
 * @param files     các tệp minh chứng của câu này
 * @param applicant  hồ sơ của đơn, để so khớp; bỏ trống = chỉ kiểm đủ tệp, đủ đoạn trích, chưa so
 * @returns         "" nếu đủ và không chỗ nào phải làm lại (hoặc không cần minh chứng), ngược lại là câu báo lỗi
 */
export function validateEvidence(question: Question, answer: AnswerValue | undefined, files: readonly EvidenceFile[], applicant?: EvidenceApplicant): string {
  if (!needsEvidence(question) || isBlankAnswer(question, answer)) return '';
  if (!files.length) return ANSWER_MESSAGES.evidenceRequired;

  // Tệp phải trích được theo kiểu đã trích
  const uncitableFile = files.find((file) => file.cites?.some((cite) => !canCiteOn(file.name, cite.kind)));
  if (uncitableFile) return ANSWER_MESSAGES.citeFileType(uncitableFile.name);

  // Mỗi đoạn trích thuộc một mục, mỗi mục một đoạn, ở tệp nào cũng được
  const items = evidenceItems(question, answer);
  const cites = files.flatMap((file) => file.cites ?? []);
  if (cites.some((cite) => !items.some((item) => isCiteOf(cite, item)))) return ANSWER_MESSAGES.citeUnknown;
  const needed = items.map((item) => ({ label: item.label, count: cites.filter((cite) => isCiteOf(cite, item)).length }));
  const repeated = needed.find(({ count }) => count > 1);
  if (repeated) return ANSWER_MESSAGES.citeDuplicate(repeated.label);
  // Key người soạn thêm phải có chữ người nộp nhập, như câu Tải tệp
  const emptyPart = cites.flatMap((cite) => items.filter((item) => isCiteOf(cite, item)).flatMap((item) => withTypedTexts(item, cite.typedTexts))).find(({ isTyped, value }) => isTyped && !value.trim());
  if (emptyPart) return ANSWER_MESSAGES.citeTextEmpty(emptyPart.label);
  const missingLabels = needed.filter(({ count }) => !count).map(({ label }) => label);
  if (missingLabels.length) return ANSWER_MESSAGES.citeMissing(missingLabels);

  // Trích đủ rồi: chữ trên giấy không được khác câu trả lời, hồ sơ, khung không được thiếu
  const toRedo = applicant ? evidenceToRedo(question, answer, files, applicant) : [];
  return toRedo.length ? ANSWER_MESSAGES.citeRedo(toRedo) : '';
}

/** Kết quả kiểm tra cả lá đơn. */
export interface AnswersValidation {
  /** Lỗi theo id câu hỏi (chỉ câu có lỗi) */
  questionErrors: Record<string, string>;
  /** Lỗi minh chứng theo id câu hỏi (chỉ câu có lỗi), hiện ở khối Minh chứng dưới câu trả lời */
  evidenceErrors: Record<string, string>;
  /** Câu báo chung cho từng phần có lỗi, theo thứ tự phần */
  sectionErrors: string[];
  /** Tiêu đề các phần có lỗi, theo thứ tự phần (ghép thành câu bằng ANSWER_MESSAGES.sectionsToCheck) */
  invalidSectionTitles: string[];
}

/**
 * Kiểm tra mọi câu trả lời của lá đơn theo cấu trúc loại đơn.
 * @param sections  các phần của loại đơn
 * @param answers   câu trả lời theo id câu hỏi
 * @param evidence  minh chứng theo id câu hỏi; bỏ trống = không kiểm minh chứng (nơi gọi chưa nhận minh chứng)
 * @param applicant  hồ sơ của đơn, để so khớp minh chứng; bỏ trống = chưa so
 * @returns         lỗi từng câu, câu báo chung và tiêu đề từng phần có lỗi; không có lỗi thì đều trống
 */
export function validateAnswers(sections: readonly FormSection[], answers: FormAnswers, evidence?: FormEvidence, applicant?: EvidenceApplicant): AnswersValidation {
  const questionErrors: Record<string, string> = {};
  const evidenceErrors: Record<string, string> = {};
  const sectionErrors: string[] = [];
  const invalidSectionTitles: string[] = [];

  sections.forEach((section) => {
    let sectionHasError = false;
    section.questions.filter(isAnswerable).forEach((question) => {
      const message = validateAnswer(question, answers[question.id]);
      const evidenceMessage = evidence ? validateEvidence(question, answers[question.id], evidence[question.id] ?? [], applicant) : '';
      if (message) questionErrors[question.id] = message;
      if (evidenceMessage) evidenceErrors[question.id] = evidenceMessage;
      if (message || evidenceMessage) sectionHasError = true;
    });
    if (!sectionHasError) return;
    sectionErrors.push(ANSWER_MESSAGES.section(section.title));
    invalidSectionTitles.push(section.title);
  });

  return { questionErrors, evidenceErrors, sectionErrors, invalidSectionTitles };
}
