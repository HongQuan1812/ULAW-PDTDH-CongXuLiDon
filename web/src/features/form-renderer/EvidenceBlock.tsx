/* Khối Minh chứng ngay dưới câu trả lời của câu có bật minh chứng: chỗ tải tệp;
   minh chứng cần khớp với câu trả lời thì thêm các mục phải trích, mỗi mục kèm nhãn kết quả so. Chỉ xem: các tệp, kết quả từng mục và nút Xem. */
import { useId } from 'react';
import type { AnswerValue, EvidenceApplicant, EvidenceFile, EvidenceQuestion, EvidenceSettings, FormDetail, FormEvidence } from '@ulaw/shared';
import { evidenceCiting } from '../file-preview/citeTargets';
import { FileUploads } from './FileUploads';
import styles from './FormRenderer.module.css';

/** Minh chứng đi theo câu trả lời. Chỉ xem thì không có onEvidenceChange, evidenceErrors. */
export interface EvidenceView {
  /** Minh chứng theo id câu hỏi */
  evidence: FormEvidence;
  /** Đổi các tệp; sửa câu trả lời ngay trong trình xem thì kèm câu trả lời mới */
  onEvidenceChange?: (questionId: string, files: EvidenceFile[], answerValue?: AnswerValue) => void;
  /** Lỗi minh chứng theo id câu hỏi (lấy từ useFormAnswers) */
  evidenceErrors?: Record<string, string>;
  /** Hồ sơ của đơn, để so định danh trên giấy */
  applicant: EvidenceApplicant;
}

/**
 * Minh chứng đã lưu của một lá đơn, để chỉ xem.
 * @param form  lá đơn đủ nội dung
 * @returns     minh chứng và hồ sơ của đơn
 */
export function savedEvidenceOf(form: FormDetail): EvidenceView {
  return { evidence: form.evidence, applicant: { name: form.applicant.name, studentId: form.studentId } };
}

/** Không làm gì: dùng khi chỉ xem. */
const ignoreFilesChange = () => {};

interface EvidenceBlockProps {
  question: EvidenceQuestion & { evidence: EvidenceSettings };
  /** Câu trả lời hiện tại, để biết phải trích những gì */
  answerValue: AnswerValue | undefined;
  /** Các tệp minh chứng của câu này */
  files: readonly EvidenceFile[];
  /** Ghi lại các tệp, kèm câu trả lời nếu vừa sửa trong trình xem; chỉ xem: undefined */
  onFilesChange: ((files: EvidenceFile[], answerValue?: AnswerValue) => void) | undefined;
  /** Hồ sơ của đơn, để so định danh */
  applicant: EvidenceApplicant;
  /** Câu báo lỗi; trống = không lỗi */
  error: string | undefined;
}

/**
 * @returns  khung có tiêu đề Minh chứng (dấu *: luôn bắt buộc), chỗ tải tệp, các mục cần trích, câu báo lỗi
 */
export function EvidenceBlock({ question, answerValue, files, onFilesChange, applicant, error }: EvidenceBlockProps) {
  const labelId = useId();
  const errorId = `${labelId}-error`;
  const { evidence } = question;
  return (
    <section className={styles.evidence} aria-labelledby={labelId} data-evidence>
      <h3 id={labelId} className={styles.evidenceTitle}>
        Minh chứng
        <span className={styles.required} aria-hidden="true">
          {' '}*
        </span>
        <span className="sr-only"> (bắt buộc)</span>
      </h3>
      <FileUploads<EvidenceFile>
        rules={evidence}
        needsCites={evidence.hasKeys}
        files={files}
        onFilesChange={onFilesChange ?? ignoreFilesChange}
        citing={evidence.hasKeys ? evidenceCiting(question, answerValue, files, applicant, onFilesChange) : undefined}
        readOnly={!onFilesChange}
        invalid={Boolean(error)}
        labelId={labelId}
        describedBy={error ? errorId : undefined}
      />
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </section>
  );
}
