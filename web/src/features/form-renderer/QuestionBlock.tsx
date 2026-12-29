/* Một câu hỏi: nhãn (dấu * nếu bắt buộc), mô tả, ô trả lời theo loại câu hỏi, câu báo lỗi, khối Minh chứng (câu có bật minh chứng). */
import { useId } from 'react';
import { isBlankAnswer, needsEvidence, type AnswerValue, type Question, type QuestionOf } from '@ulaw/shared';
import { RichTextView } from '../../components/rich-text/RichTextView';
import { ChoiceAnswer } from './ChoiceAnswer';
import { EvidenceBlock, type EvidenceView } from './EvidenceBlock';
import { FileAnswer } from './FileAnswer';
import { SimpleAnswer } from './SimpleAnswer';
import { TableAnswer } from './TableAnswer';
import styles from './FormRenderer.module.css';

interface QuestionBlockProps {
  question: Question;
  /** Câu trả lời hiện tại */
  answerValue: AnswerValue | undefined;
  /** Đổi câu trả lời của câu hỏi này */
  onAnswerChange: (questionId: string, answerValue: AnswerValue, removedRowIndex?: number) => void;
  /** Minh chứng của các câu; nơi không cần hiện minh chứng: undefined */
  evidenceView: EvidenceView | undefined;
  /** true: chỉ xem */
  readOnly: boolean;
  /** Câu báo lỗi; trống = không lỗi */
  error: string | undefined;
}

/**
 * Vẽ một câu hỏi. Khối thông báo chỉ có nội dung (văn bản có định dạng), không có ô trả lời.
 * @returns  khối câu hỏi; mang data-question-id để tìm câu bị lỗi đầu tiên (focusFirstError)
 */
export function QuestionBlock({ question, answerValue, onAnswerChange, evidenceView, readOnly, error }: QuestionBlockProps) {
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const helpId = `${baseId}-help`;
  const errorId = `${baseId}-error`;

  // Khối thông báo
  if (question.type === 'info') {
    return (
      <div className={styles.question} data-question-id={question.id}>
        <div className={styles.infoBlock} data-color={question.color ?? 'gray'}>
          <RichTextView value={question.content} />
        </div>
      </div>
    );
  }

  // Thuộc tính chung truyền cho ô trả lời
  const describedBy = [question.help ? helpId : '', error ? errorId : ''].filter(Boolean).join(' ') || undefined;
  const common = {
    answerValue,
    onAnswerChange: (nextAnswer: AnswerValue, removedRowIndex?: number) => onAnswerChange(question.id, nextAnswer, removedRowIndex),
    readOnly,
    invalid: Boolean(error),
    labelId,
    describedBy,
  };

  return (
    <div className={styles.question} data-question-id={question.id}>
      <p id={labelId} className={styles.questionLabel}>
        {question.label || 'Câu hỏi chưa có tên'}
        {question.required && (
          <>
            <span className={styles.required} aria-hidden="true">
              {' '}*
            </span>
            <span className="sr-only"> (bắt buộc)</span>
          </>
        )}
      </p>
      {question.help && (
        <p id={helpId} className={styles.hint}>
          {question.help}
        </p>
      )}

      {/* Chọn một / chọn nhiều / danh sách dùng chung một schema (type là enum), nên phải ép kiểu sau khi đã xét type */}
      {question.type === 'radio' || question.type === 'check' ? (
        <ChoiceAnswer question={question as QuestionOf<'radio' | 'check'>} {...common} />
      ) : question.type === 'table' ? (
        <TableAnswer question={question} {...common} />
      ) : question.type === 'file' ? (
        <FileAnswer question={question} {...common} />
      ) : (
        <SimpleAnswer question={question as QuestionOf<'text' | 'para' | 'number' | 'date' | 'select'>} {...common} />
      )}

      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}

      {/* Chỉ xem mà câu để trống thì không có minh chứng để hiện */}
      {evidenceView && needsEvidence(question) && !(readOnly && isBlankAnswer(question, answerValue)) && (
        <EvidenceBlock
          question={question}
          answerValue={answerValue}
          files={evidenceView.evidence[question.id] ?? []}
          onFilesChange={readOnly ? undefined : (files, nextAnswer) => evidenceView.onEvidenceChange?.(question.id, files, nextAnswer)}
          applicant={evidenceView.applicant}
          error={evidenceView.evidenceErrors?.[question.id]}
        />
      )}
    </div>
  );
}
