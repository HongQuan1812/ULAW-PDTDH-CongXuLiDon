/* Câu trả lời ban đầu của lá đơn mới, và vài phép tính nhỏ trên câu trả lời dùng khi vẽ đơn, khi sửa đơn. */
import {
  emptyAnswer,
  evidenceAfterChoicesChanged,
  evidenceAfterRowRemoved,
  isAnswerable,
  needsEvidence,
  type AnswerValue,
  type FormAnswers,
  type FormEvidence,
  type FormSection,
  type Question,
  type QuestionOf,
  type TableCell,
  type TableColumn,
} from '@ulaw/shared';

/** Nội dung đơn trên trang. */
export interface FormContent {
  answers: FormAnswers;
  /** Minh chứng theo id câu hỏi */
  evidence: FormEvidence;
}

/**
 * Nội dung đơn sau khi đổi một câu trả lời: xóa dòng của bảng, bỏ lựa chọn thì đoạn trích của nó mất theo, các đoạn còn lại đi đúng dòng, đúng lựa chọn.
 * @param content          nội dung đang có
 * @param question         câu hỏi vừa đổi; không tìm thấy: undefined
 * @param questionId       id câu hỏi
 * @param answerValue      câu trả lời mới
 * @param removedRowIndex  bảng vừa xóa dòng này (từ 0); đổi kiểu khác: undefined
 * @returns                nội dung mới
 */
export function contentWithAnswer({ answers, evidence }: FormContent, question: Question | undefined, questionId: string, answerValue: AnswerValue, removedRowIndex?: number): FormContent {
  const nextAnswers = { ...answers, [questionId]: answerValue };
  const files = evidence[questionId];
  if (!files || !question) return { answers: nextAnswers, evidence };
  if (question.type === 'table' && removedRowIndex !== undefined) {
    return { answers: nextAnswers, evidence: { ...evidence, [questionId]: evidenceAfterRowRemoved(files, removedRowIndex) } };
  }
  if (question.type === 'check') {
    const choicesOf = (value: AnswerValue | undefined) => (Array.isArray(value) ? (value as string[]) : []);
    return { answers: nextAnswers, evidence: { ...evidence, [questionId]: evidenceAfterChoicesChanged(files, choicesOf(answers[questionId]), choicesOf(answerValue)) } };
  }
  return { answers: nextAnswers, evidence };
}

/**
 * Một dòng trống của bảng nhiều dòng.
 * @param columns  các cột của bảng
 * @returns        mỗi cột một ô trống: cột chữ "", cột số null
 */
export function emptyTableRow(columns: readonly TableColumn[]): TableCell[] {
  return columns.map((column) => (column.type === 'number' ? null : ''));
}

/**
 * Câu trả lời ban đầu của lá đơn mới: mọi câu đều trống, bảng chưa có dòng nào (giống câu tải tệp chưa có tệp nào).
 * Câu bắt buộc mà vẫn trống thì báo lỗi khi bấm Gửi đơn, vd bảng: "Thêm ít nhất một môn."
 * @param sections  các phần của loại đơn
 * @returns         câu trả lời trống theo id câu hỏi (không có khối thông báo)
 */
export function initialAnswers(sections: readonly FormSection[]): FormAnswers {
  const answers: FormAnswers = {};
  sections.forEach((section) => {
    section.questions.filter(isAnswerable).forEach((question) => {
      answers[question.id] = emptyAnswer(question);
    });
  });
  return answers;
}

/**
 * Tổng của một cột số trong bảng (ô trống hoặc không phải số tính là 0).
 * @param rows         các dòng của bảng
 * @param columnIndex  thứ tự cột, bắt đầu từ 0
 * @returns            tổng, vd 9
 */
export function sumColumn(rows: readonly TableCell[][], columnIndex: number): number {
  return rows.reduce((total, row) => {
    const cell = row[columnIndex];
    return total + (typeof cell === 'number' && Number.isFinite(cell) ? cell : 0);
  }, 0);
}

/**
 * Dòng tổng dưới bảng, vd "3 môn · tổng 9 tín chỉ".
 * @param question  câu hỏi bảng nhiều dòng
 * @param rows      các dòng đang có
 * @returns         số dòng và tổng các cột có tính tổng
 */
export function tableTotalText(question: QuestionOf<'table'>, rows: readonly TableCell[][]): string {
  const parts = [`${rows.length} ${question.rowName}`];
  question.columns.forEach((column, columnIndex) => {
    if (!column.sum) return;
    parts.push(`tổng ${sumColumn(rows, columnIndex)} ${column.sumLabel || column.label.toLowerCase()}`);
  });
  return parts.join(' · ');
}

/**
 * Nội dung trên trang có khác bản đã lưu không: câu trả lời, minh chứng của các câu trong loại đơn.
 * @param sections  các phần của loại đơn
 * @param saved     bản đã lưu
 * @param content   nội dung trên trang
 * @returns         true nếu có ít nhất một câu khác
 */
export function contentChanged(sections: readonly FormSection[], saved: FormContent, content: FormContent): boolean {
  const isDifferent = (first: unknown, second: unknown) => JSON.stringify(first ?? null) !== JSON.stringify(second ?? null);
  return sections
    .flatMap((section) => section.questions.filter(isAnswerable))
    .some(
      (question) =>
        isDifferent(saved.answers[question.id], content.answers[question.id]) ||
        (needsEvidence(question) && isDifferent(saved.evidence[question.id] ?? [], content.evidence[question.id] ?? [])),
    );
}
