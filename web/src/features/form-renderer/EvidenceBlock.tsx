/* Khối Minh chứng ngay dưới câu trả lời của câu có bật minh chứng (nộp đơn, sửa đơn): chỗ tải tệp;
   minh chứng cần khớp với câu trả lời thì thêm các mục phải trích, mỗi mục kèm nhãn kết quả so như cán bộ thấy. */
import { useId } from 'react';
import type { AnswerValue, EvidenceApplicant, EvidenceFile, EvidenceQuestion, EvidenceSettings, FormEvidence } from '@ulaw/shared';
import { evidenceCiting } from '../file-preview/citeTargets';
import { FileUploads } from './FileUploads';
import styles from './FormRenderer.module.css';

/** Minh chứng đi theo câu trả lời, lúc nộp hoặc sửa đơn. */
export interface EvidenceEditing {
  /** Minh chứng theo id câu hỏi */
  evidence: FormEvidence;
  onEvidenceChange: (questionId: string, files: EvidenceFile[]) => void;
  /** Lỗi minh chứng theo id câu hỏi (lấy từ useFormAnswers) */
  evidenceErrors: Record<string, string>;
  /** Hồ sơ của đơn, để so định danh trên giấy */
  applicant: EvidenceApplicant;
}

interface EvidenceBlockProps {
  question: EvidenceQuestion & { evidence: EvidenceSettings };
  /** Câu trả lời hiện tại, để biết phải trích những gì */
  answerValue: AnswerValue | undefined;
  /** Các tệp minh chứng của câu này */
  files: readonly EvidenceFile[];
  onFilesChange: (files: EvidenceFile[]) => void;
  /** Hồ sơ của đơn, để so định danh */
  applicant: EvidenceApplicant;
  /** Câu báo lỗi; trống = không lỗi */
  error: string | undefined;
}

/**
 * @returns  khung có tiêu đề Minh chứng (dấu * nếu bắt buộc), chỗ tải tệp, các mục cần trích, câu báo lỗi
 */
export function EvidenceBlock({ question, answerValue, files, onFilesChange, applicant, error }: EvidenceBlockProps) {
  const labelId = useId();
  const errorId = `${labelId}-error`;
  const { evidence } = question;
  return (
    <section className={styles.evidence} aria-labelledby={labelId} data-evidence>
      <h3 id={labelId} className={styles.evidenceTitle}>
        Minh chứng
        {evidence.required && (
          <>
            <span className={styles.required} aria-hidden="true">
              {' '}*
            </span>
            <span className="sr-only"> (bắt buộc)</span>
          </>
        )}
      </h3>
      <FileUploads<EvidenceFile>
        rules={evidence}
        needsCites={evidence.hasKeys}
        files={files}
        onFilesChange={onFilesChange}
        citing={evidence.hasKeys ? evidenceCiting(question, answerValue, files, applicant, onFilesChange) : undefined}
        readOnly={false}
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
