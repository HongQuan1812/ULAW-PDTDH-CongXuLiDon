/* Minh chứng đi theo câu trả lời: câu nào cần, phải trích những mục nào, key của từng mục, giữ đúng đoạn trích khi thêm / xóa dòng.
   Key do máy sinh từ mã câu hỏi, mã cột và số thứ tự, không lấy chữ người nộp gõ. So khớp: forms--evidence-match.ts. */
import {
  EVIDENCE_IDENTITY_LABEL,
  type CheckKind,
  type EvidenceIdentityKind,
  type EvidenceQuestion,
  type EvidenceSettings,
  type Question,
  type QuestionOf,
  type TableColumn,
} from '../aux-schema/form-types--question-types';
import type { FormSection } from '../aux-schema/form-types--sections';
import type { AnswerValue, EvidenceCite, EvidenceFile, FormAnswers, FormEvidence, TableCell } from '../aux-schema/forms--answers';
import { richTextToPlainText, type RichTextDoc } from '../aux-schema/rich-text';
import { columnTag, questionTag } from './exports--tags';

/** Key của định danh. Trùng mã chung {ho_ten}, {mssv} nên không câu hỏi, cột nào đặt mã này được. */
export const EVIDENCE_IDENTITY_KEY: Record<EvidenceIdentityKind, string> = { name: 'ho_ten', studentId: 'mssv' };

/** Một giá trị phải có trong khung. */
export interface EvidencePart {
  key: string;
  /** Tên câu hỏi, tên cột hoặc tên định danh */
  label: string;
  kind: CheckKind;
  /** Chữ để so; "" = không có gì để so */
  value: string;
  /** Các nhãn câu hỏi */
  labels: readonly string[];
}

/** Một mục trích: một khung chứa đủ các giá trị này. */
export interface EvidenceItem {
  /** vd 'Dòng 2 · Môn học + Điểm' */
  label: string;
  /** Một giá trị, hoặc nhiều giá trị cùng dòng của nhóm cột đi đôi */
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

/** Chữ của câu trả lời / ô bảng; trống: "". */
function plainAnswer(value: AnswerValue | TableCell | undefined): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return '';
}

/** Kiểu so theo loại câu hỏi, loại cột: Số, Ngày giữ nguyên, còn lại là Chữ. */
const checkKindOf = (type: string): CheckKind => (type === 'number' || type === 'date' ? type : 'text');

/**
 * Câu trả lời còn trống không (trống thì không đòi minh chứng, không so).
 * @param question  câu hỏi bật được minh chứng
 * @param answer    câu trả lời; undefined = chưa có
 * @returns         true: chưa trả lời
 */
export function isBlankAnswer(question: EvidenceQuestion, answer: AnswerValue | undefined): boolean {
  if (question.type === 'check' || question.type === 'table') return !Array.isArray(answer) || !answer.length;
  if (question.type === 'para' && Array.isArray(answer)) return !richTextToPlainText(answer as RichTextDoc).trim();
  return !plainAnswer(answer);
}

/**
 * Các khung phải trích ở mỗi dòng của bảng: cột cùng nhóm chung một khung, đứng ở chỗ cột đầu của nhóm.
 * @param columns  các cột của bảng
 * @returns        mỗi khung là vị trí các cột trong khung; cột không cần khớp thì không có
 */
export function evidenceColumnGroups(columns: readonly TableColumn[]): number[][] {
  const columnGroups: number[][] = [];
  columns.forEach((column, index) => {
    if (!column.evidence) return;
    const { group } = column.evidence;
    const sameGroup = group === undefined ? undefined : columnGroups.find((indexes) => columns[indexes[0]!]!.evidence!.group === group);
    if (sameGroup) sameGroup.push(index);
    else columnGroups.push([index]);
  });
  return columnGroups;
}

/**
 * Các mục trích của bảng: mỗi dòng, mỗi cột có key một mục; các cột cùng nhóm gộp thành một mục, đứng ở chỗ cột đầu của nhóm.
 * @param question  câu Bảng
 * @param rows      các dòng của câu trả lời
 * @returns         các mục, theo dòng rồi theo cột
 */
function tableItems(question: QuestionOf<'table'>, rows: readonly TableCell[][]): EvidenceItem[] {
  const columnGroups = evidenceColumnGroups(question.columns);

  // Mỗi dòng một bộ mục
  return rows.flatMap((row, rowIndex) =>
    columnGroups.map((indexes) => ({
      label: `Dòng ${rowIndex + 1} · ${indexes.map((index) => question.columns[index]!.label).join(' + ')}`,
      parts: indexes.map((index) => {
        const column = question.columns[index]!;
        return {
          key: `${columnTag(question, column)}_${rowIndex + 1}`,
          label: column.label,
          kind: checkKindOf(column.type),
          value: plainAnswer(row[index]),
          labels: column.evidence!.labels,
        };
      }),
    })),
  );
}

/**
 * Các mục người nộp phải trích cho câu trả lời (chưa kể định danh).
 * @param question  câu hỏi
 * @param answer    câu trả lời hiện tại
 * @returns         các mục; câu không bật minh chứng có key, hoặc chưa trả lời: []
 */
export function evidenceItems(question: Question, answer: AnswerValue | undefined): EvidenceItem[] {
  if (!needsEvidence(question) || !question.evidence.hasKeys || isBlankAnswer(question, answer)) return [];
  const tag = questionTag(question);
  const labels = question.evidence.labels ?? [];

  if (question.type === 'table') return tableItems(question, answer as TableCell[][]);
  if (question.type === 'check') {
    return (answer as string[]).map((choice, index) => ({ label: choice, parts: [{ key: `${tag}_${index + 1}`, label: choice, kind: 'text', value: choice, labels }] }));
  }
  const value = Array.isArray(answer) ? richTextToPlainText(answer as RichTextDoc).trim() : plainAnswer(answer);
  return [{ label: question.label, parts: [{ key: tag, label: question.label, kind: checkKindOf(question.type), value, labels }] }];
}

/** Người nộp đơn theo hồ sơ của đơn, để so định danh trên giấy. */
export interface EvidenceApplicant {
  name: string;
  /** null = đơn không có MSSV */
  studentId: string | null;
}

/**
 * Các mục định danh phải trích trên MỖI tệp minh chứng của câu hỏi.
 * @param question   câu hỏi
 * @param applicant  hồ sơ của đơn; lúc chỉ cần biết phải trích gì thì bỏ trống
 * @returns          các mục; câu không có key hoặc không bật định danh: []
 */
export function identityItems(question: Question, applicant?: EvidenceApplicant): EvidenceItem[] {
  if (!needsEvidence(question) || !question.evidence.hasKeys) return [];
  return (question.evidence.identities ?? []).map(({ kind, labels }) => {
    const label = EVIDENCE_IDENTITY_LABEL[kind];
    return { label: `${label} trên giấy`, parts: [{ key: EVIDENCE_IDENTITY_KEY[kind], label, kind: 'text', value: applicant?.[kind] ?? '', labels }] };
  });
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
 * Đánh số lại key của các đoạn trích, bỏ đoạn trích của dòng / lựa chọn đã mất. Định danh không có số nên giữ nguyên.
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
