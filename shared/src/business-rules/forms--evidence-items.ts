/* Minh chứng đi theo câu trả lời: câu nào cần, phải trích những mục nào, key của từng mục, giữ đúng đoạn trích khi thêm / xóa dòng.
   Key gồm: key của câu trả lời (câu Bảng: mỗi cột một key) và key thêm (Họ tên, MSSV, key tự đặt). Key cùng nhóm thì chung một khung.
   Mã key do máy sinh từ mã câu hỏi, mã cột và số thứ tự, không lấy chữ người nộp gõ. So khớp: forms--evidence-match.ts. */
import {
  EVIDENCE_IDENTITY_KINDS,
  EVIDENCE_IDENTITY_LABEL,
  type EvidenceExtraKey,
  type EvidenceIdentityKind,
  type EvidenceKey,
  type EvidenceQuestion,
  type EvidenceSettings,
  type FileCheck,
  type Question,
  type QuestionOf,
} from '../aux-schema/form-types--question-types';
import type { FormSection } from '../aux-schema/form-types--sections';
import type { AnswerValue, EvidenceCite, EvidenceFile, FormAnswers, FormEvidence, TableCell } from '../aux-schema/forms--answers';
import { richTextToPlainText, type RichTextDoc } from '../aux-schema/rich-text';
import { columnTag, questionTag } from './exports--tags';
import { formatDate } from './lists--display-text';

/** Key của định danh. Trùng mã chung {ho_ten}, {mssv} nên không câu hỏi, cột nào đặt mã này được. */
export const EVIDENCE_IDENTITY_KEY: Record<EvidenceIdentityKind, string> = { name: 'ho_ten', studentId: 'mssv' };

/** Một giá trị phải có trong khung. */
export interface EvidencePart {
  key: string;
  /** Tên câu hỏi, tên cột hoặc tên key thêm */
  label: string;
  /** Chữ để so; "" = không có gì để so */
  value: string;
  /** Các nhãn câu hỏi */
  labels: readonly string[];
  /** Ô của một dòng trong bảng: các ô chung khung phải nằm cùng một hàng trên giấy */
  isCell?: true;
  /** Key chính của dòng (mainKeyOf): cho biết dòng nào trên giấy, các ô còn lại xét theo nó */
  isMain?: true;
  /** Key người soạn tự thêm: giá trị là chữ người nộp nhập lúc trích, lưu trong đoạn trích */
  isTyped?: true;
}

/** Một mục trích: một khung chứa đủ các giá trị này. */
export interface EvidenceItem {
  /** vd 'Học phần 2 · Môn học + Điểm' */
  label: string;
  /** Dòng của bảng, theo tên dòng người soạn đặt, vd 'Học phần 2'; không phải bảng thì không có */
  rowLabel?: string;
  /** Một giá trị, hoặc các giá trị của những key gom chung một khung */
  parts: EvidencePart[];
}

/**
 * Câu hỏi có bật minh chứng không.
 * @param question  câu hỏi
 * @returns         true: có tùy chọn minh chứng (question.evidence)
 */
export function needsEvidence(question: Question): question is EvidenceQuestion & { evidence: EvidenceSettings } {
  return question.type !== 'file' && question.type !== 'info' && question.evidence !== undefined;
}

/**
 * Nhãn câu hỏi app điền sẵn khi người soạn bật key: chính tên câu hỏi / tên cột.
 * @param label  tên câu hỏi hoặc tên cột
 * @returns      list một nhãn; chưa có tên: []
 */
export function defaultEvidenceLabels(label: string): string[] {
  return label.trim() ? [label.trim()] : [];
}

/** Chữ của câu trả lời / ô bảng, ngày thì dạng dd/mm/yyyy như lúc nhập; trống: "". */
function plainAnswer(value: AnswerValue | TableCell | undefined, type?: string): string {
  if (typeof value === 'string') return type === 'date' && value ? formatDate(value) : value.trim();
  if (typeof value === 'number') return String(value);
  return '';
}

/**
 * Câu trả lời còn trống không (trống thì không đòi minh chứng, không so).
 * @param question  câu hỏi bật được minh chứng, hoặc câu Tải tệp
 * @param answer    câu trả lời; undefined = chưa có
 * @returns         true: chưa trả lời
 */
export function isBlankAnswer(question: KeyedQuestion, answer: AnswerValue | undefined): boolean {
  if (question.type === 'check' || question.type === 'table' || question.type === 'file') return !Array.isArray(answer) || !answer.length;
  if (question.type === 'para' && Array.isArray(answer)) return !richTextToPlainText(answer as RichTextDoc).trim();
  return !plainAnswer(answer);
}

/* ---------- Các key của câu hỏi ---------- */

/** Câu hỏi có danh sách key: câu bật được minh chứng, câu Tải tệp. */
export type KeyedQuestion = EvidenceQuestion | QuestionOf<'file'>;

/** Một key người soạn chọn được cho câu hỏi. */
export interface EvidenceKeySlot {
  /** Phân biệt các key trong một câu hỏi: 'answer' · 'column-0' · 'name' · 'studentId' · id của key tự đặt */
  id: string;
  /** Tên câu hỏi, tên cột, tên định danh hoặc tên key tự đặt */
  label: string;
  /** Key của cột thứ mấy; không phải cột: null */
  columnIndex: number | null;
  /** Key thêm loại nào; 'custom': key người soạn tự thêm, kể cả ở câu Tải tệp; key của câu trả lời: null */
  extraKind: EvidenceExtraKey['kind'] | null;
  /** Tùy chọn của key; chưa chọn: null */
  key: EvidenceKey | null;
  /** Key người soạn thêm đang bỏ tick: tùy chọn giữ lại để tick lại không phải nhập lại */
  kept?: EvidenceKey;
}

/** Nhãn có sẵn người soạn chọn khi cần so chính tiêu đề của giấy (vd 'Giấy xác nhận'), vì tiêu đề không có nhãn nào đứng cạnh. */
export const TITLE_LABEL = '#tiêu đề';

/** Key người soạn tự thêm, ở câu Tải tệp hay ở minh chứng đều như nhau. */
function addedKeySlot(added: FileCheck): EvidenceKeySlot {
  const { id, label, group, unused } = added;
  const labels = fileCheckLabels(added);
  const base = { id, label, columnIndex: null, extraKind: 'custom' as const };
  return unused ? { ...base, key: null, kept: { labels } } : { ...base, key: { labels, ...(group !== undefined && { group }) } };
}

/**
 * Các key đang dùng của câu Tải tệp.
 * @param question  câu Tải tệp
 * @returns         các key không bị bỏ tick
 */
export function usedChecks({ checks = [] }: QuestionOf<'file'>): FileCheck[] {
  return checks.filter(({ unused }) => !unused);
}

/**
 * Nhãn câu hỏi của một key câu Tải tệp.
 * @param check  key
 * @returns      list người soạn đặt; loại đơn cũ chưa có list: tên key
 */
export function fileCheckLabels({ labels, label }: Pick<FileCheck, 'labels' | 'label'>): string[] {
  return labels ?? defaultEvidenceLabels(label);
}

/**
 * Mọi key chọn được của câu hỏi, theo thứ tự hiện: câu trả lời (câu Bảng: từng cột), Họ tên, MSSV, các key tự đặt.
 * Câu Tải tệp: chỉ các key người soạn đã thêm.
 * @param question  câu hỏi có danh sách key
 * @returns         các key, kể cả key chưa chọn
 */
export function evidenceKeySlots(question: KeyedQuestion): EvidenceKeySlot[] {
  if (question.type === 'file') return (question.checks ?? []).map(addedKeySlot);
  const extraKeys = question.evidence?.extraKeys ?? [];
  const answerSlots: EvidenceKeySlot[] =
    question.type === 'table'
      ? question.columns.map((column, index) => ({ id: `column-${index}`, label: column.label, columnIndex: index, extraKind: null, key: column.evidence ?? null }))
      : [{ id: 'answer', label: question.label, columnIndex: null, extraKind: null, key: question.evidence?.answerKey ?? null }];
  return [
    ...answerSlots,
    ...EVIDENCE_IDENTITY_KINDS.map((kind) => ({ id: kind, label: EVIDENCE_IDENTITY_LABEL[kind], columnIndex: null, extraKind: kind, key: extraKeys.find((extraKey) => extraKey.kind === kind) ?? null })),
    ...extraKeys.flatMap((extraKey) => (extraKey.kind === 'custom' ? [addedKeySlot(extraKey)] : [])),
  ];
}

/**
 * Các khung phải trích: key cùng nhóm chung một khung, đứng ở chỗ key đầu của nhóm.
 * @param slots  các key của câu hỏi
 * @returns      mỗi khung là các key trong khung; key chưa chọn thì không có
 */
export function evidenceKeyFrames(slots: readonly EvidenceKeySlot[]): EvidenceKeySlot[][] {
  const frames: EvidenceKeySlot[][] = [];
  slots.forEach((slot) => {
    if (!slot.key) return;
    const { group } = slot.key;
    const sameGroup = group === undefined ? undefined : frames.find(([first]) => first!.key!.group === group);
    if (sameGroup) sameGroup.push(slot);
    else frames.push([slot]);
  });
  return frames;
}

/**
 * Key chính của một khung: cột cho biết dòng nào trên giấy, vd tên môn. Người soạn chọn; chưa chọn thì cột đầu tiên.
 * @param frame  các key trong khung (evidenceKeyFrames)
 * @returns      key chính; khung có dưới hai cột của bảng thì không cần: null
 */
export function mainKeyOf(frame: readonly EvidenceKeySlot[]): EvidenceKeySlot | null {
  const columns = frame.filter(({ columnIndex }) => columnIndex !== null);
  if (columns.length < 2) return null;
  return columns.find(({ key }) => key?.isMain) ?? columns[0]!;
}

/**
 * Các khung phải trích của câu Tải tệp.
 * @param question  câu Tải tệp
 * @returns         mỗi khung là các key đang dùng gom chung; câu không có key: []
 */
export function fileCheckFrames(question: QuestionOf<'file'>): FileCheck[][] {
  const checkById = new Map(usedChecks(question).map((check) => [check.id, check]));
  return evidenceKeyFrames(evidenceKeySlots(question)).map((frame) => frame.map(({ id }) => checkById.get(id)!));
}

/* ---------- Các mục phải trích ---------- */

/** Người nộp đơn theo hồ sơ của đơn, để so định danh trên giấy. */
export interface EvidenceApplicant {
  name: string;
  /** null = đơn không có MSSV */
  studentId: string | null;
}

/**
 * Mã key của một key thêm trong đoạn trích, kết quả so.
 * @param slot  key thêm (định danh hoặc key người soạn tự thêm)
 * @returns     vd 'ho_ten', 'them-qd'
 */
export function extraKeyOf({ id, extraKind }: Pick<EvidenceKeySlot, 'id' | 'extraKind'>): string {
  return extraKind === 'custom' ? `them-${id}` : EVIDENCE_IDENTITY_KEY[extraKind as EvidenceIdentityKind];
}

/** Giá trị phải có trong khung của một key thêm: định danh lấy ở hồ sơ; key người soạn thêm thì để trống, chờ chữ người nộp nhập lúc trích (withTypedTexts). */
function extraPart(slot: EvidenceKeySlot, applicant: EvidenceApplicant | undefined): EvidencePart {
  const { label, extraKind } = slot;
  const key = extraKeyOf(slot);
  const labels = slot.key!.labels;
  if (extraKind === 'custom') return { key, label, value: '', labels, isTyped: true };
  return { key, label, value: applicant?.[extraKind as EvidenceIdentityKind] ?? '', labels };
}

/** Một lượt trích các key của câu trả lời: mỗi dòng của bảng, mỗi lựa chọn đã tick một lượt; câu khác một lượt. */
interface AnswerRound {
  /** Dòng của bảng, theo tên dòng người soạn đặt, vd 'Học phần 2' */
  rowLabel?: string;
  /** Tên mục trích từ tên các key trong khung */
  labelOf: (slots: readonly EvidenceKeySlot[]) => string;
  /** Giá trị của key câu trả lời ở lượt này */
  partOf: (slot: EvidenceKeySlot) => EvidencePart;
}

/** Các lượt trích của một câu trả lời đã có. */
function answerRounds(question: EvidenceQuestion, answer: AnswerValue | undefined): AnswerRound[] {
  const tag = questionTag(question);
  const joinNames = (slots: readonly EvidenceKeySlot[]) => slots.map(({ label }) => label).join(' + ');

  if (question.type === 'table') {
    const rowLabelAt = (rowIndex: number) => `${question.rowName.charAt(0).toLocaleUpperCase('vi')}${question.rowName.slice(1)} ${rowIndex + 1}`;
    return (answer as TableCell[][]).map((row, rowIndex) => ({
      rowLabel: rowLabelAt(rowIndex),
      labelOf: (slots) => `${rowLabelAt(rowIndex)} · ${joinNames(slots)}`,
      partOf: ({ label, columnIndex, key }) => {
        const column = question.columns[columnIndex!]!;
        return { key: `${columnTag(question, column)}_${rowIndex + 1}`, label, value: plainAnswer(row[columnIndex!], column.type), labels: key!.labels, isCell: true };
      },
    }));
  }
  if (question.type === 'check') {
    return (answer as string[]).map((choice, index) => ({
      labelOf: (slots) => joinNames(slots.map((slot) => (slot.extraKind ? slot : { ...slot, label: choice }))),
      partOf: ({ key }) => ({ key: `${tag}_${index + 1}`, label: choice, value: choice, labels: key!.labels }),
    }));
  }
  const value = Array.isArray(answer) ? richTextToPlainText(answer as RichTextDoc).trim() : plainAnswer(answer, question.type);
  return [{ labelOf: joinNames, partOf: ({ label, key }) => ({ key: tag, label, value, labels: key!.labels }) }];
}

/**
 * Các mục người nộp phải trích, mỗi mục một khung, ở tệp nào cũng được.
 * Khung chỉ có key thêm: trích một lần cho cả câu, đứng trước. Khung có key của câu trả lời: mỗi dòng của bảng, mỗi lựa chọn một lần.
 * @param question   câu hỏi
 * @param answer     câu trả lời hiện tại
 * @param applicant  hồ sơ của đơn, để so định danh; lúc chỉ cần biết phải trích gì thì bỏ trống
 * @returns          các mục; câu không bật minh chứng cần khớp: []; chưa trả lời: chỉ các khung trích một lần
 */
export function evidenceItems(question: Question, answer: AnswerValue | undefined, applicant?: EvidenceApplicant): EvidenceItem[] {
  if (!needsEvidence(question) || !question.evidence.hasKeys) return [];
  const frames = evidenceKeyFrames(evidenceKeySlots(question));
  const isOnce = (slots: readonly EvidenceKeySlot[]) => slots.every(({ extraKind }) => extraKind);

  const onceItems = frames.filter(isOnce).map((slots) => ({ label: `${slots.map(({ label }) => label).join(' + ')} trên giấy`, parts: slots.map((slot) => extraPart(slot, applicant)) }));
  if (isBlankAnswer(question, answer)) return onceItems;
  const answerFrames = frames.filter((slots) => !isOnce(slots));
  const answerItems = answerRounds(question, answer).flatMap(({ rowLabel, labelOf, partOf }) =>
    answerFrames.map((slots) => {
      const mainKey = mainKeyOf(slots);
      const parts = slots.map((slot) => (slot.extraKind ? extraPart(slot, applicant) : { ...partOf(slot), ...(slot === mainKey && { isMain: true as const }) }));
      return { label: labelOf(slots), ...(rowLabel && { rowLabel }), parts };
    }),
  );
  return [...onceItems, ...answerItems];
}

/**
 * Các giá trị của một mục, điền chữ người nộp nhập lúc trích cho key người soạn thêm.
 * @param item        mục trích
 * @param typedTexts  key → chữ người nộp nhập, lưu trong đoạn trích; không có: bỏ trống
 * @returns           các giá trị đủ để so
 */
export function withTypedTexts({ parts }: EvidenceItem, typedTexts: EvidenceCite['typedTexts'] = {}): EvidencePart[] {
  return parts.map((part) => (part.isTyped ? { ...part, value: typedTexts[part.key] ?? '' } : part));
}

/**
 * Đoạn trích có phải của mục này không: cùng bộ key, không xét thứ tự.
 * @param cite  đoạn trích
 * @param item  mục trích
 * @returns     true: đúng mục này
 */
export function isCiteOf(cite: Pick<EvidenceCite, 'keys'>, item: EvidenceItem): boolean {
  return cite.keys.length === item.parts.length && item.parts.every((part) => cite.keys.includes(part.key));
}

/* ---------- Giữ đúng đoạn trích khi câu trả lời thêm, bớt dòng / lựa chọn ---------- */

/** Key có số thứ tự ở cuối: phần đầu và số. */
const NUMBERED_KEY = /^(.+_)(\d+)$/;

/**
 * Chỗ của một key trong câu trả lời, để sửa đúng ô đó.
 * @param question  câu hỏi có minh chứng
 * @param key       key của câu trả lời
 * @returns         dòng của bảng / thứ tự lựa chọn đã tick (từ 0; câu khác: 0), cột của bảng (không phải bảng: null)
 */
export function answerPlaceOf(question: EvidenceQuestion, key: string): { index: number; columnIndex: number | null } {
  const [, prefix = '', number = '1'] = question.type === 'table' || question.type === 'check' ? (NUMBERED_KEY.exec(key) ?? []) : [];
  const columnIndex = question.type === 'table' ? question.columns.findIndex((column) => `${columnTag(question, column)}_` === prefix) : null;
  return { index: Number(number) - 1, columnIndex };
}

/**
 * Đánh số lại key của các đoạn trích, bỏ đoạn trích của dòng / lựa chọn đã mất. Key thêm không có số nên giữ nguyên.
 * @param files       các tệp minh chứng của câu Bảng / Chọn nhiều
 * @param newIndexOf  vị trí cũ (từ 0) → vị trí mới; đã mất: null
 * @returns           các tệp, đủ như cũ, đoạn trích đã đổi key
 */
function renumberCites(files: readonly EvidenceFile[], newIndexOf: (oldIndex: number) => number | null): EvidenceFile[] {
  const renumberKey = (key: string): string | null => {
    const [, prefix, number] = NUMBERED_KEY.exec(key) ?? [];
    if (!prefix) return key;
    const newIndex = newIndexOf(Number(number) - 1);
    return newIndex === null ? null : `${prefix}${newIndex + 1}`;
  };
  return files.map((file) => {
    if (!file.cites) return file;
    const cites = file.cites.flatMap((cite) => {
      const keys = cite.keys.map(renumberKey);
      return keys.every((key) => key !== null) ? [{ ...cite, keys }] : [];
    });
    return { ...file, cites };
  });
}

/**
 * Minh chứng sau khi xóa một dòng của bảng: bỏ đoạn trích của dòng đó, các dòng dưới dồn số lên.
 * @param files     các tệp minh chứng của câu Bảng
 * @param rowIndex  dòng bị xóa (từ 0)
 * @returns         các tệp mới
 */
export function evidenceAfterRowRemoved(files: readonly EvidenceFile[], rowIndex: number): EvidenceFile[] {
  return renumberCites(files, (index) => (index === rowIndex ? null : index > rowIndex ? index - 1 : index));
}

/**
 * Minh chứng sau khi tick / bỏ tick ở câu Chọn nhiều: đoạn trích đi theo lựa chọn của nó, lựa chọn bị bỏ thì mất đoạn trích.
 * @param files          các tệp minh chứng của câu Chọn nhiều
 * @param choicesBefore  các lựa chọn đã tick lúc trước
 * @param choicesAfter   các lựa chọn đang tick
 * @returns              các tệp mới
 */
export function evidenceAfterChoicesChanged(files: readonly EvidenceFile[], choicesBefore: readonly string[], choicesAfter: readonly string[]): EvidenceFile[] {
  return renumberCites(files, (index) => {
    const newIndex = choicesAfter.indexOf(choicesBefore[index] ?? '');
    return newIndex < 0 ? null : newIndex;
  });
}

/**
 * Minh chứng đem gửi: bỏ phần của câu không bật minh chứng, câu để trống, câu không có tệp.
 * @param sections  các phần của loại đơn
 * @param answers   câu trả lời theo id câu hỏi
 * @param evidence  minh chứng đang có
 * @returns         minh chứng còn dùng
 */
export function evidenceInUse(sections: readonly FormSection[], answers: FormAnswers, evidence: FormEvidence): FormEvidence {
  const questions = sections.flatMap((section) => section.questions).filter(needsEvidence);
  return Object.fromEntries(
    questions.flatMap((question) => {
      const files = evidence[question.id] ?? [];
      return files.length && !isBlankAnswer(question, answers[question.id]) ? [[question.id, files]] : [];
    }),
  );
}
