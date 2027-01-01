/* Vẽ nội dung đơn từ cấu trúc loại đơn: mỗi PHẦN là một khung, trong khung là các CÂU HỎI. Cùng một giao diện dùng cho:
     - trang nộp đơn mới (sửa được)
     - trang chi tiết đơn (sửa được hoặc chỉ xem, tùy trạng thái và quyền)
     - xem nhanh (nút ›) trong các bảng đơn (chỉ xem, chỉ các phần nội dung chính)
     - tab "Xem trước" của trình soạn loại đơn
   Thêm loại câu hỏi mới: khai báo ở shared/src/aux-schema/form-types--question-types.ts, rồi thêm ô trả lời trong QuestionBlock. */
import type { AnswersValidation, AnswerValue, FormAnswers, FormSection, OptionUsage } from '@ulaw/shared';
import type { EvidenceView } from './EvidenceBlock';
import { FormFilesProvider } from './formFiles';
import { OptionUsageProvider } from './optionLimits';
import { QuestionBlock } from './QuestionBlock';
import styles from './FormRenderer.module.css';

interface FormSectionsProps {
  /** Các phần của loại đơn, theo thứ tự */
  sections: readonly FormSection[];
  /** Câu trả lời theo id câu hỏi */
  answers: FormAnswers;
  /** Đổi câu trả lời của một câu hỏi (bảng vừa xóa dòng thì kèm vị trí dòng); không truyền khi chỉ xem */
  onAnswerChange?: (questionId: string, answerValue: AnswerValue, removedRowIndex?: number) => void;
  /** Minh chứng của các câu; chỉ xem thì không có hàm sửa */
  evidenceView?: EvidenceView;
  /** Lỗi theo id câu hỏi (lấy từ useFormAnswers); chỉ xem thì không hiện */
  questionErrors?: Record<string, string>;
  /** true: chỉ xem, không sửa */
  readOnly?: boolean;
  /** true: chỉ vẽ các phần nội dung chính (main), cho xem nhanh */
  onlyMain?: boolean;
  /** Số chỗ các đơn khác đã dùng của lựa chọn có giới hạn (máy chủ gửi), để khóa lựa chọn đã đủ; không truyền thì không khóa */
  optionUsage?: OptionUsage;
}

/** Không làm gì: dùng khi chỉ xem. */
const ignoreAnswerChange = () => {};

/** Chưa có minh chứng nào. */
const NO_EVIDENCE = {};

/**
 * Vẽ các phần của lá đơn. Số thứ tự phần giữ theo cả loại đơn, kể cả khi chỉ vẽ phần nội dung chính.
 * @returns  danh sách khung, mỗi phần một khung
 */
export function FormSections({
  sections,
  answers,
  onAnswerChange = ignoreAnswerChange,
  evidenceView,
  questionErrors = {},
  readOnly = false,
  onlyMain = false,
  optionUsage,
}: FormSectionsProps) {
  const shownSections = sections
    .map((section, index) => ({ section, number: index + 1 }))
    .filter(({ section }) => !onlyMain || section.main);

  return (
    <OptionUsageProvider value={readOnly ? undefined : optionUsage}>
      <FormFilesProvider sections={sections} content={{ answers, evidence: evidenceView?.evidence ?? NO_EVIDENCE }}>
        <div className={styles.sections}>
          {shownSections.map(({ section, number }) => (
            <section key={section.id} className={styles.section} aria-labelledby={`section-${section.id}`}>
              <div className={styles.sectionHead}>
                <span className={styles.sectionNumber} aria-hidden="true">
                  {number}
                </span>
                <h2 id={`section-${section.id}`}>{section.title || 'Phần chưa có tên'}</h2>
              </div>
              {section.hint && <p className={`${styles.hint} ${styles.sectionHint}`}>{section.hint}</p>}
              {section.questions.map((question) => (
                <QuestionBlock
                  key={question.id}
                  question={question}
                  answerValue={answers[question.id]}
                  onAnswerChange={onAnswerChange}
                  evidenceView={evidenceView}
                  readOnly={readOnly}
                  error={readOnly ? undefined : questionErrors[question.id]}
                />
              ))}
            </section>
          ))}
        </div>
      </FormFilesProvider>
    </OptionUsageProvider>
  );
}

/**
 * Cuộn tới câu hỏi bị lỗi đầu tiên (theo thứ tự trên trang) và đưa con trỏ vào ô trả lời của câu đó; câu chỉ thiếu minh chứng thì tới khối Minh chứng.
 * @param validation  kết quả kiểm tra cả lá đơn
 */
export function focusFirstError({ questionErrors, evidenceErrors }: Pick<AnswersValidation, 'questionErrors' | 'evidenceErrors'>): void {
  const firstQuestion = Array.from(document.querySelectorAll<HTMLElement>('[data-question-id]')).find(
    (element) => element.dataset.questionId! in questionErrors || element.dataset.questionId! in evidenceErrors,
  );
  if (!firstQuestion) return;
  const errorBlock = firstQuestion.dataset.questionId! in questionErrors ? firstQuestion : (firstQuestion.querySelector<HTMLElement>('[data-evidence]') ?? firstQuestion);
  errorBlock.scrollIntoView({ block: 'center', behavior: 'smooth' });
  errorBlock
    // ô trả lời đầu tiên; bảng chưa có dòng nào thì không có ô nhập, con trỏ vào nút "+ Thêm …"
    .querySelector<HTMLElement>('[aria-invalid="true"], input:not([type=hidden]):not([hidden]), textarea, select, [tabindex="0"], button')
    ?.focus({ preventScroll: true });
}
