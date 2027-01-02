/* Các mục phải trích trên tệp, chung cho hai nơi: key của câu Tải tệp và minh chứng của một câu trả lời. Key người soạn thêm thì người nộp nhập chữ lúc trích, ở hai nơi như nhau.
   Trình xem tệp và danh sách dưới ô tệp chỉ biết CiteTarget; chỗ lưu đoạn trích của từng nơi nằm ở đây. */
import {
  EVIDENCE_IDENTITY_KEY,
  answerPlaceOf,
  evidenceAfterChoicesChanged,
  evidenceItems,
  fileCheckFrames,
  fileCheckPart,
  findCites,
  isCiteOf,
  isTableCellValueFull,
  readEvidenceItem,
  withTypedTexts,
  suggestTypedTexts,
  type AnswerValue,
  type EvidenceApplicant,
  type EvidenceCite,
  type EvidenceFile,
  type EvidenceItem,
  type EvidencePart,
  type EvidenceQuestion,
  type EvidenceReading,
  type FileCheck,
  type FileCite,
  type FileRef,
  type MachineCell,
  type OptionUsage,
  type Question,
  type QuestionOf,
  type TableCell,
} from '@ulaw/shared';
import type { SimpleType } from '../form-renderer/SimpleAnswer';
import type { CitePlace } from './citePick';

/** Chữ ở chỗ trích. */
export interface CiteRead {
  machineText: string;
  /** Các box máy đọc trong khung; bôi đen: không có */
  cells?: MachineCell[];
  /** Chữ người nộp nhập, theo thứ tự các key phải nhập trong khung; mục không cần nhập: [] */
  typedTexts: string[];
}

/** Đoạn trích của một mục và chỗ trích. */
export interface PlacedCite extends CiteRead {
  /** Tệp chứa đoạn trích, theo thứ tự các tệp */
  fileIndex: number;
  place: CitePlace;
}

/** Những gì người nộp đang sửa ở các ô Nhập tay của một mục, chưa lưu. */
export interface CiteEdits {
  /** Câu trả lời đang sửa; chưa sửa: undefined */
  answer?: AnswerValue;
  /** Chữ của các key phải nhập trong khung, theo thứ tự */
  typedTexts: readonly string[];
}

/** Ô Nhập tay của một giá trị: chữ của key người soạn thêm, hoặc một giá trị của câu trả lời (ô cùng loại với câu đó, cột đó). */
export type CiteInputField =
  | { kind: 'typed'; index: number }
  | {
      kind: 'answer';
      question: QuestionOf<SimpleType>;
      value: AnswerValue | undefined;
      /** Cả câu trả lời sau khi đổi giá trị này */
      answerWith: (value: AnswerValue) => AnswerValue;
      /** Cột Chọn của bảng: lựa chọn đã đủ số lượng tối đa chưa */
      isFull?: (option: string, usage: OptionUsage | undefined) => boolean;
    };

/** Một giá trị phải có trong khung. */
export interface CitePart {
  /** Tên key, vd 'Điểm' */
  name: string;
  /** Giá trị lấy từ đâu, vd 'Nhập tay' */
  source: string;
  /** Giá trị; chưa có: '' */
  text: string;
  /** Người nộp nhập lúc trích, không phải câu trả lời hay hồ sơ */
  isTyped: boolean;
  /** Ô để sửa trong trình xem; định danh lấy ở hồ sơ, không sửa: null */
  input: CiteInputField | null;
}

/** Một mục phải trích. */
export interface CiteTarget {
  id: string;
  /** vd 'Số CCCD', 'Học phần 2 · Môn học + Điểm' */
  label: string;
  /** Dòng đầu của mục trong danh sách: 'Học phần 2', không phải bảng thì tên các key */
  heading: string;
  /** Các giá trị phải có trong khung, để người nộp biết cần chỉ chỗ nào; key người nộp nhập lúc trích: chữ ở đoạn đã lưu */
  parts: CitePart[];
  /** Đoạn đã trích; chưa trích: null */
  found: PlacedCite | null;
  /** Các giá trị theo những gì đang sửa, chưa lưu */
  partsWith: (edits: CiteEdits) => CitePart[];
  /** Chữ điền sẵn cho từng key người nộp phải nhập; mục không có key đó: null */
  suggest: ((read: Pick<CiteRead, 'machineText' | 'cells'>) => string[]) | null;
  /** Kết quả so và chữ máy đọc theo thứ tự các key trong khung, chữ chưa xác định; đang sửa câu trả lời thì so với câu đang sửa */
  readingOf: (read: CiteRead & Pick<CiteEdits, 'answer'>) => EvidenceReading;
}

/** Phần trích của trình xem: các mục, các tệp, ghi lại khi lưu / xoá đoạn trích. */
export interface CiteEditing {
  /** Tên danh sách, vd 'Thông tin cần xác minh' */
  title: string;
  targets: readonly CiteTarget[];
  /** các tệp, cùng thứ tự với dải tab của trình xem */
  files: readonly { id: string; name: string }[];
  /** lưu (cite, kèm câu trả lời nếu vừa sửa) hoặc xoá (null) đoạn trích của một mục; không có: chỉ xem các đoạn đã trích */
  onCiteChange?: (targetId: string, cite: PlacedCite | null, answer?: AnswerValue) => void;
}

/** Tệp có đoạn trích. */
type CitedFile<Cite> = { cites?: Cite[] };

/** Đổi đoạn trích đã lưu ra chỗ trích. */
const placeOf = (cite: FileCite | EvidenceCite): CitePlace =>
  cite.kind === 'box'
    ? { kind: 'box', page: cite.page, box: cite.box, turn: cite.turn }
    : { kind: 'text', page: cite.page, quote: cite.quote, occurrence: cite.occurrence };

/**
 * Các tệp sau khi bỏ đoạn trích cũ của một mục, rồi (nếu có) thêm các đoạn mới vào một tệp.
 * @param files  các tệp
 * @param isOld  đoạn trích này có phải của mục đang ghi không
 * @param added  các đoạn mới và tệp nhận; chỉ xoá: null
 * @returns      các tệp mới; tệp hết đoạn trích thì bỏ trường cites
 */
function replaceCites<Cite, File extends CitedFile<Cite>>(files: readonly File[], isOld: (cite: Cite) => boolean, added: { fileIndex: number; cites: Cite[] } | null): File[] {
  return files.map((file, fileIndex) => {
    const cites = (file.cites ?? []).filter((cite) => !isOld(cite));
    if (added?.fileIndex === fileIndex) cites.push(...added.cites);
    const { cites: _oldCites, ...fileInfo } = file;
    return (cites.length ? { ...fileInfo, cites } : fileInfo) as File;
  });
}

/** Nhãn trước giá trị phải có: định danh lấy ở hồ sơ, còn lại người nộp nhập. */
function sourceOf({ key }: EvidencePart): string {
  return Object.values(EVIDENCE_IDENTITY_KEY).includes(key) ? 'Hồ sơ' : 'Nhập tay';
}

/** Người nộp sửa được giá trị này ở câu trả lời: không phải hồ sơ, không phải key người soạn thêm. */
const isAnswerPart = (part: EvidencePart): boolean => !part.isTyped && sourceOf(part) !== 'Hồ sơ';

/**
 * Các giá trị để hiện, kèm ô Nhập tay của từng giá trị.
 * @param parts     các giá trị của một mục
 * @param answerOf  ô của một giá trị trong câu trả lời; mục không có giá trị nào của câu trả lời: bỏ trống
 * @returns         theo thứ tự các key trong khung
 */
function citePartsOf(parts: readonly EvidencePart[], answerOf?: (part: EvidencePart) => CiteInputField): CitePart[] {
  const typedParts = parts.filter(({ isTyped }) => isTyped);
  return parts.map((part) => ({
    name: part.label,
    source: sourceOf(part),
    text: part.value,
    isTyped: Boolean(part.isTyped),
    input: part.isTyped ? { kind: 'typed', index: typedParts.indexOf(part) } : isAnswerPart(part) && answerOf ? answerOf(part) : null,
  }));
}

/** Chữ điền sẵn cho các key phải nhập, xem CiteTarget.suggest. */
const suggestOf = (parts: readonly EvidencePart[]): CiteTarget['suggest'] => (parts.some(({ isTyped }) => isTyped) ? (read) => suggestTypedTexts(parts, read) : null);

/**
 * Ô Nhập tay của một giá trị trong câu trả lời: cùng loại với câu hỏi, câu Bảng thì theo loại của cột; Chọn một, Danh sách chọn, Chọn nhiều là ô chọn.
 * @param question  câu hỏi có minh chứng
 * @param answer    câu trả lời đang có / đang sửa
 * @param key       key của giá trị
 * @returns         ô, giá trị trong ô, cách ghi giá trị mới vào câu trả lời
 */
function answerInputOf(question: EvidenceQuestion, answer: AnswerValue | undefined, key: string): CiteInputField {
  const { index, columnIndex } = answerPlaceOf(question, key);
  if (question.type === 'table' && columnIndex !== null) {
    const rows = answer as TableCell[][];
    const { label, type, options, placeholder } = question.columns[columnIndex]!;
    return {
      kind: 'answer',
      question: { id: key, type, label, required: true, placeholder, ...(type === 'select' && { options: options ?? [] }) } as QuestionOf<SimpleType>,
      value: rows[index]?.[columnIndex] as AnswerValue | undefined,
      answerWith: (value) => rows.map((row, rowIndex) => (rowIndex === index ? question.columns.map((_, cellIndex) => (cellIndex === columnIndex ? (value as TableCell) : (row[cellIndex] ?? null))) : row)),
      isFull: (option, usage) => isTableCellValueFull(question, rows, index, columnIndex, option, usage),
    };
  }
  if (question.type === 'check') {
    // Mỗi lựa chọn đã tick một ô; lựa chọn đã tick ở ô khác thì không có trong ô này
    const choices = answer as string[];
    const others = choices.filter((_, choiceIndex) => choiceIndex !== index);
    return {
      kind: 'answer',
      question: { ...question, type: 'select', options: question.options.filter((option) => !others.includes(option)) } as QuestionOf<SimpleType>,
      value: choices[index],
      answerWith: (value) => choices.map((choice, choiceIndex) => (choiceIndex === index ? (value as string) : choice)),
    };
  }
  return { kind: 'answer', question: (question.type === 'radio' ? { ...question, type: 'select' } : question) as QuestionOf<SimpleType>, value: answer, answerWith: (value) => value };
}

/** Phần máy đọc của đoạn trích đem lưu. */
const machineOf = ({ machineText, cells }: CiteRead) => ({ machineText, ...(cells && { cells }) });

/**
 * Phần trích của câu Tải tệp: mỗi khung một mục (key gom chung thì chung một khung), ở tệp nào cũng được.
 * Lưu mỗi key một đoạn trích, các key chung khung thì cùng một chỗ.
 * @param question       câu Tải tệp
 * @param files          các tệp của câu trả lời
 * @param onFilesChange  ghi lại các tệp; chỉ xem: undefined
 * @returns              phần trích; câu không có key: không có mục nào
 */
export function fileCheckCiting(question: QuestionOf<'file'>, files: readonly FileRef[], onFilesChange?: (files: FileRef[]) => void): CiteEditing {
  const frames = fileCheckFrames(question);
  const idOf = (checks: readonly FileCheck[]) => checks.map(({ id }) => id).join('+');

  return {
    title: 'Thông tin cần xác minh',
    files,
    targets: frames.map((checks) => {
      const found = findCites(files, checks.map(({ id }) => id));
      const [first] = found?.cites ?? [];
      const evidenceParts = (typedTexts: readonly string[]) => checks.map((check, index) => fileCheckPart(check, typedTexts[index] ?? ''));
      const parts = evidenceParts(found?.cites.map(({ typedText }) => typedText) ?? []);
      return {
        id: idOf(checks),
        label: checks.map(({ label }) => label).join(' + '),
        heading: checks.map(({ label }) => label).join(' + '),
        parts: citePartsOf(parts),
        partsWith: ({ typedTexts }) => citePartsOf(evidenceParts(typedTexts)),
        found: found && first ? { fileIndex: found.fileIndex, place: placeOf(first), machineText: first.machineText, cells: first.cells, typedTexts: found.cites.map(({ typedText }) => typedText) } : null,
        suggest: suggestOf(parts),
        readingOf: (read) => readEvidenceItem(evidenceParts(read.typedTexts), read),
      };
    }),
    onCiteChange:
      onFilesChange &&
      ((targetId, cite) => {
        const checks = frames.find((frame) => idOf(frame) === targetId);
        if (!checks) return;
        const added = cite && {
          fileIndex: cite.fileIndex,
          cites: checks.map(({ id }, index): FileCite => ({ checkId: id, typedText: cite.typedTexts[index] ?? '', ...machineOf(cite), ...cite.place })),
        };
        onFilesChange(replaceCites<FileCite, FileRef>(files, (oldCite) => checks.some(({ id }) => id === oldCite.checkId), added));
      }),
  };
}

/**
 * Phần trích minh chứng của một câu hỏi: các mục trích một lần (vd họ tên) trước, rồi các mục của câu trả lời; mục nào cũng trích một lần, ở tệp nào cũng được.
 * @param question       câu hỏi
 * @param answer         câu trả lời
 * @param files          các tệp minh chứng
 * @param applicant      hồ sơ của đơn, để so định danh
 * @param onFilesChange  ghi lại các tệp, kèm câu trả lời nếu vừa sửa trong trình xem; chỉ xem: undefined
 * @returns              phần trích; minh chứng không key, câu chưa trả lời mà không cần định danh: không có mục nào
 */
export function evidenceCiting(
  question: Question,
  answer: AnswerValue | undefined,
  files: readonly EvidenceFile[],
  applicant: EvidenceApplicant,
  onFilesChange?: (files: EvidenceFile[], answer?: AnswerValue) => void,
): CiteEditing {
  const items = evidenceItems(question, answer, applicant);
  // Chọn nhiều: mục nhận theo lựa chọn, vì số thứ tự trong key đổi khi sửa một lựa chọn khác
  const idOf = (item: EvidenceItem) => item.parts.map((part) => (question.type === 'check' && isAnswerPart(part) ? part.value : part.key)).join('+');
  const typedKeysOf = (item: EvidenceItem) => item.parts.filter(({ isTyped }) => isTyped).map(({ key }) => key);
  /** Chữ người nộp nhập của một mục, đổi từ danh sách sang key → chữ để lưu. */
  const typedRecord = (item: EvidenceItem, typedTexts: readonly string[]) => Object.fromEntries(typedKeysOf(item).map((key, index) => [key, typedTexts[index] ?? '']));

  /** Các giá trị của mục thứ itemIndex theo những gì đang sửa; tên key giữ như lúc chưa sửa. */
  const editedParts = (itemIndex: number, edits: CiteEdits): EvidencePart[] => {
    const item = items[itemIndex]!;
    // Xoá trắng câu trả lời thì câu đó không còn mục nào: giữ mục cũ với giá trị trống
    const edited = edits.answer === undefined ? item : (evidenceItems(question, edits.answer, applicant)[itemIndex] ?? { ...item, parts: item.parts.map((part) => (isAnswerPart(part) ? { ...part, value: '' } : part)) });
    return withTypedTexts(edited, typedRecord(item, edits.typedTexts)).map((part, index) => ({ ...part, label: item.parts[index]!.label }));
  };
  /** Các giá trị để hiện, kèm ô Nhập tay. */
  const editedCiteParts = (itemIndex: number, edits: CiteEdits) =>
    citePartsOf(editedParts(itemIndex, edits), ({ key }) => answerInputOf(question as EvidenceQuestion, edits.answer === undefined ? answer : edits.answer, key));

  return {
    title: onFilesChange ? 'Minh chứng cần trích' : 'Minh chứng đã trích',
    files,
    targets: items.map((item, itemIndex) => {
      const found = files.flatMap((file, fileIndex) => (file.cites ?? []).filter((cite) => isCiteOf(cite, item)).map((cite) => ({ fileIndex, cite })))[0];
      const foundTexts = typedKeysOf(item).map((key) => found?.cite.typedTexts?.[key] ?? '');
      return {
        id: idOf(item),
        label: item.label,
        heading: item.rowLabel ?? item.parts.map((part) => part.label).join(' + '),
        parts: editedCiteParts(itemIndex, { typedTexts: foundTexts }),
        partsWith: (edits) => editedCiteParts(itemIndex, edits),
        found: found ? { fileIndex: found.fileIndex, place: placeOf(found.cite), machineText: found.cite.machineText, cells: found.cite.cells, typedTexts: foundTexts } : null,
        suggest: suggestOf(item.parts),
        readingOf: (read) => readEvidenceItem(editedParts(itemIndex, read), read),
      };
    }),
    onCiteChange:
      onFilesChange &&
      ((targetId, cite, nextAnswer) => {
        const item = items.find((candidate) => idOf(candidate) === targetId);
        if (!item) return;
        const added = cite && {
          fileIndex: cite.fileIndex,
          cites: [{ keys: item.parts.map((part) => part.key), ...(typedKeysOf(item).length && { typedTexts: typedRecord(item, cite.typedTexts) }), ...machineOf(cite), ...cite.place }],
        };
        const nextFiles = replaceCites<EvidenceCite, EvidenceFile>(files, (oldCite) => isCiteOf(oldCite, item), added);
        if (nextAnswer === undefined) return onFilesChange(nextFiles);
        if (question.type !== 'check') return onFilesChange(nextFiles, nextAnswer);
        // Chọn nhiều: xếp lại như thứ tự trong danh sách lựa chọn (giống lúc tick), đoạn trích đi theo lựa chọn của nó
        const choices = nextAnswer as string[];
        const sorted = question.options.filter((option) => choices.includes(option));
        onFilesChange(evidenceAfterChoicesChanged(nextFiles, choices, sorted), sorted);
      }),
  };
}
