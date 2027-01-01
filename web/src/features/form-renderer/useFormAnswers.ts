/* Giữ câu trả lời, minh chứng của lá đơn đang soạn và lỗi của từng câu hỏi. */
import { useCallback, useMemo, useState } from 'react';
import {
  isAnswerable,
  validateAnswer,
  validateAnswers,
  validateEvidence,
  type AnswerableQuestion,
  type AnswersValidation,
  type AnswerValue,
  type EvidenceApplicant,
  type EvidenceFile,
  type FormSection,
} from '@ulaw/shared';
import { contentWithAnswer, initialAnswers, type FormContent } from './formAnswers';

/** Lỗi theo id câu hỏi (chỉ câu có lỗi). */
type QuestionErrors = Record<string, string>;

/**
 * Cập nhật lỗi của một câu vừa sửa; câu đó chưa báo lỗi thì thôi (chỉ báo sau khi bấm Gửi đơn).
 * @param errors      lỗi đang hiện
 * @param questionId  câu vừa sửa
 * @param check       kiểm tra lại câu đó, trả câu báo lỗi hoặc ""
 * @returns           lỗi mới
 */
function recheck(errors: QuestionErrors, questionId: string, check: () => string): QuestionErrors {
  if (!(questionId in errors)) return errors;
  const { [questionId]: _oldMessage, ...otherErrors } = errors;
  const message = check();
  return message ? { ...otherErrors, [questionId]: message } : otherErrors;
}

/**
 * Câu trả lời, minh chứng và lỗi của lá đơn đang soạn.
 * Lỗi chỉ hiện sau khi bấm Gửi đơn (validate); sau đó sửa câu nào thì lỗi của câu đó cập nhật ngay, hết lỗi thì ẩn.
 * @param sections   các phần của loại đơn
 * @param applicant  hồ sơ của đơn, để so khớp minh chứng: còn chỗ phải làm lại (REDO_MATCHES) thì báo lỗi
 * @param saved      nội dung có sẵn (sửa đơn, hoặc nháp đơn mới đang soạn); bỏ trống = đơn trống
 * @returns         content (câu trả lời, minh chứng) · setAnswer(id, giá trị, dòng vừa xóa) · setEvidence(id, các tệp, câu trả lời vừa sửa)
 *                  · questionErrors, evidenceErrors (lỗi theo id câu hỏi) · validate()
 */
export function useFormAnswers(sections: readonly FormSection[], { name, studentId }: EvidenceApplicant, saved?: FormContent) {
  const [state, setState] = useState(() => ({
    content: saved ? { answers: saved.answers, evidence: saved.evidence } : { answers: initialAnswers(sections), evidence: {} },
    questionErrors: {} as QuestionErrors,
    evidenceErrors: {} as QuestionErrors,
  }));
  const { content, questionErrors, evidenceErrors } = state;

  // Tra câu hỏi theo id, để kiểm tra lại đúng câu vừa sửa
  const questionsById = useMemo(() => {
    const questions = new Map<string, AnswerableQuestion>();
    sections.forEach((section) => section.questions.filter(isAnswerable).forEach((question) => questions.set(question.id, question)));
    return questions;
  }, [sections]);

  /**
   * Ghi nội dung mới; câu vừa sửa đang báo lỗi thì kiểm tra lại ngay.
   * @param questionId  câu vừa sửa
   * @param change      nội dung cũ → nội dung mới
   */
  const changeContent = useCallback(
    (questionId: string, change: (content: FormContent, question: AnswerableQuestion | undefined) => FormContent) =>
      setState((previous) => {
        const question = questionsById.get(questionId);
        const nextContent = change(previous.content, question);
        const answerValue = nextContent.answers[questionId];
        return {
          content: nextContent,
          questionErrors: recheck(previous.questionErrors, questionId, () => (question ? validateAnswer(question, answerValue) : '')),
          evidenceErrors: recheck(previous.evidenceErrors, questionId, () => (question ? validateEvidence(question, answerValue, nextContent.evidence[questionId] ?? [], { name, studentId }) : '')),
        };
      }),
    [questionsById, name, studentId],
  );

  /**
   * Đổi câu trả lời của một câu hỏi.
   * @param questionId       id câu hỏi
   * @param answerValue      câu trả lời mới
   * @param removedRowIndex  bảng vừa xóa dòng này
   */
  const setAnswer = useCallback(
    (questionId: string, answerValue: AnswerValue, removedRowIndex?: number) =>
      changeContent(questionId, (previous, question) => contentWithAnswer(previous, question, questionId, answerValue, removedRowIndex)),
    [changeContent],
  );

  /**
   * Đổi các tệp minh chứng (kèm đoạn trích) của một câu hỏi.
   * @param questionId   id câu hỏi
   * @param files        các tệp mới, đoạn trích đã đúng với câu trả lời mới
   * @param answerValue  câu trả lời vừa sửa trong trình xem; không sửa: undefined
   */
  const setEvidence = useCallback(
    (questionId: string, files: EvidenceFile[], answerValue?: AnswerValue) =>
      changeContent(questionId, ({ answers, evidence }) => ({
        answers: answerValue === undefined ? answers : { ...answers, [questionId]: answerValue },
        evidence: { ...evidence, [questionId]: files },
      })),
    [changeContent],
  );

  /**
   * Kiểm tra cả lá đơn và hiện lỗi dưới từng câu, từng khối Minh chứng.
   * @returns  lỗi từng câu và câu báo chung từng phần (hiện dưới nút Gửi đơn)
   */
  const validate = useCallback((): AnswersValidation => {
    const validation = validateAnswers(sections, content.answers, content.evidence, { name, studentId });
    setState((previous) => ({ ...previous, questionErrors: validation.questionErrors, evidenceErrors: validation.evidenceErrors }));
    return validation;
  }, [sections, content, name, studentId]);

  return { content, setAnswer, setEvidence, questionErrors, evidenceErrors, validate };
}
