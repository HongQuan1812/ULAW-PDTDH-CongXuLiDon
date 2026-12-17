/* Một phần trong trình soạn: số thứ tự, tiêu đề, nút đưa lên / xuống / xóa phần,
   công tắc Nội dung chính, ô tiêu đề và mô tả phần, các câu hỏi, nút "+ Thêm câu hỏi". */
import { useRef } from 'react';
import { FORM_TYPE_ISSUE_TARGET, type FormSection, type Question } from '@ulaw/shared';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { Switch } from '../../components/Switch';
import { GrowingTextarea } from '../../features/form-renderer/GrowingTextarea';
import { useDraftIssues } from './draftIssues';
import { IconButton } from '../../components/IconButton';
import { FLASH_CLASS, flash, useFlashing } from '../../lib/flash';
import { duplicateQuestion, newQuestion, questionFlashKey, removeAt, replaceAt, sectionFlashKey } from './formTypeDraft';
import { QuestionEditor, type QuestionAction } from './QuestionEditor';
import styles from './FormTypeEditor.module.css';

/** Việc làm với cả phần, do trình soạn thực hiện. */
export type SectionAction = 'moveUp' | 'moveDown' | 'delete';

interface SectionEditorProps {
  section: FormSection;
  /** Vị trí phần, đếm từ 0 */
  index: number;
  sectionCount: number;
  /** Id câu hỏi vừa thêm (để đưa con trỏ vào); null = không có */
  focusQuestionId: string | null;
  /** Đưa con trỏ vào ô tiêu đề phần ngay khi hiện (phần vừa thêm) */
  autoFocus: boolean;
  onChange: (nextSection: FormSection) => void;
  onAction: (action: SectionAction) => void;
  /** Đưa câu hỏi lên (-1) / xuống (1); câu đầu, câu cuối phần thì sang phần trên, phần dưới (trình soạn thực hiện) */
  onMoveQuestion: (questionIndex: number, step: -1 | 1) => void;
  /** Báo câu hỏi vừa thêm, để đưa con trỏ vào */
  onQuestionAdded: (questionId: string) => void;
}

/**
 * Thẻ soạn một phần. Còn một phần thì không xóa được.
 * @param props  xem SectionEditorProps
 * @returns      thẻ <section>
 */
export function SectionEditor({ section, index, sectionCount, focusQuestionId, autoFocus, onChange, onAction, onMoveQuestion, onQuestionAdded }: SectionEditorProps) {
  const setQuestions = (questions: Question[]) => onChange({ ...section, questions });
  const invalidTargets = useDraftIssues();

  // Vừa đưa lên / xuống thì nháy cả phần và cuộn tới đầu phần (phần thường cao hơn màn hình)
  const headRef = useRef<HTMLDivElement>(null);
  const flashing = useFlashing(sectionFlashKey(section.id), headRef);

  /**
   * Làm một việc với câu hỏi ở vị trí questionIndex.
   * @param questionIndex  vị trí câu hỏi
   * @param action         đưa lên, đưa xuống (có thể sang phần khác), nhân bản (bản sao nháy lên), xóa
   */
  const actOnQuestion = (questionIndex: number, action: QuestionAction) => {
    const { questions } = section;
    if (action === 'moveUp' || action === 'moveDown') {
      // Đưa lên / xuống (có thể sang phần khác) rồi nháy câu đó để không mất dấu
      onMoveQuestion(questionIndex, action === 'moveUp' ? -1 : 1);
      flash([questionFlashKey(questions[questionIndex]!.id)], true);
    }
    else if (action === 'duplicate') {
      // Nhân bản: bản sao đứng ngay sau câu gốc, nháy bản sao
      const nextQuestions = duplicateQuestion(questions, questionIndex);
      setQuestions(nextQuestions);
      flash([questionFlashKey(nextQuestions[questionIndex + 1]!.id)], true);
    }
    else setQuestions(removeAt(questions, questionIndex));
  };

  /** Thêm câu hỏi trống ở cuối phần, đưa con trỏ vào ô nội dung. */
  const addQuestion = () => {
    const question = newQuestion();
    setQuestions([...section.questions, question]);
    onQuestionAdded(question.id);
  };

  return (
    <section className={`${styles.card} ${flashing ? FLASH_CLASS : ''}`} aria-label={`Phần ${index + 1}`}>
      <div ref={headRef} className={`${styles.cardHead} ${styles.flashScrollTarget}`}>
        <span className={styles.sectionNumber}>{index + 1}</span>
        <h2 className={section.title ? '' : styles.untitled}>{section.title || 'Phần chưa có tên'}</h2>
        <div className={styles.iconActions}>
          <IconButton icon="up" label="Đưa phần lên" disabled={index === 0} onClick={() => onAction('moveUp')} />
          <IconButton icon="down" label="Đưa phần xuống" disabled={index === sectionCount - 1} onClick={() => onAction('moveDown')} />
          <IconButton icon="delete" label="Xóa phần" disabled={sectionCount < 2} onClick={() => onAction('delete')} />
        </div>
      </div>

      <Switch
        checked={section.main}
        onChange={(isMain) => onChange({ ...section, main: isMain })}
        label="Nội dung chính — hiện trong xem nhanh (›) ở các bảng đơn"
      />

      <div className={styles.grid2}>
        <Field label="Tiêu đề phần" required>
          <GrowingTextarea
            className={styles.growing}
            value={section.title}
            placeholder="VD: Lí do bảo lưu"
            aria-invalid={invalidTargets.has(FORM_TYPE_ISSUE_TARGET.sectionTitle(section.id)) || undefined}
            autoFocus={autoFocus}
            onValueChange={(title) => onChange({ ...section, title })}
          />
        </Field>
        <Field label="Mô tả ngắn">
          <GrowingTextarea
            className={styles.growing}
            value={section.hint ?? ''}
            placeholder="Làm rõ nội dung phần"
            onValueChange={(hint) => onChange({ ...section, hint })} />
        </Field>
      </div>

      <div className={styles.questionList}>
        {section.questions.length ? (
          section.questions.map((question, questionIndex) => (
            <QuestionEditor
              key={question.id}
              question={question}
              index={questionIndex}
              canMoveUp={questionIndex > 0 || index > 0}
              canMoveDown={questionIndex < section.questions.length - 1 || index < sectionCount - 1}
              autoFocus={question.id === focusQuestionId}
              onChange={(nextQuestion) => setQuestions(replaceAt(section.questions, questionIndex, nextQuestion))}
              onAction={(action) => actOnQuestion(questionIndex, action)}
            />
          ))
        ) : (
          <p className={styles.hint}>Phần này chưa có câu hỏi.</p>
        )}
      </div>
      <Button onClick={addQuestion} className={styles.addButton}>
        + Thêm câu hỏi
      </Button>
    </section>
  );
}
