/* Ô trả lời chọn một (radio) và chọn nhiều (check). */
import { useId } from 'react';
import type { AnswerProps } from './answerProps';
import { optionText, useOptionFull } from './optionLimits';
import styles from './FormRenderer.module.css';

/**
 * Danh sách lựa chọn, mỗi lựa chọn một khung bấm được; khung đang chọn tô xanh nhạt.
 * Chỉ xem thì vẫn hiện đủ lựa chọn (để thấy đã chọn gì trong số nào) nhưng không bấm được.
 * Lựa chọn đã đủ số lượng tối đa (mà lá đơn này chưa chọn) hiện mờ, ghi "(đã đủ)", không bấm được.
 * Câu trả lời lưu: chọn một → chuỗi ("" = chưa chọn) · chọn nhiều → mảng các lựa chọn.
 * @returns  nhóm ô radio / checkbox
 */
export function ChoiceAnswer({
  question,
  answerValue,
  onAnswerChange,
  readOnly,
  invalid,
  labelId,
  describedBy,
}: AnswerProps<'radio' | 'check'>) {
  const groupName = useId();
  const isFull = useOptionFull(question.id, null, question.optionLimits);
  const multiple = question.type === 'check';
  const chosen = multiple
    ? Array.isArray(answerValue)
      ? (answerValue as unknown[]).filter((choice): choice is string => typeof choice === 'string')
      : []
    : typeof answerValue === 'string'
      ? [answerValue]
      : [];

  /**
   * Bấm vào một lựa chọn.
   * @param option   lựa chọn được bấm
   * @param checked  ô đó đang được đánh dấu chưa (sau khi bấm)
   */
  const toggle = (option: string, checked: boolean) => {
    if (!multiple) {
      onAnswerChange(option);
      return;
    }
    // Chọn nhiều: giữ thứ tự như trong danh sách lựa chọn
    const nextChosen = checked ? [...chosen, option] : chosen.filter((choice) => choice !== option);
    onAnswerChange(question.options.filter((candidate) => nextChosen.includes(candidate)));
  };

  return (
    <div
      role={multiple ? 'group' : 'radiogroup'}
      aria-labelledby={labelId}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      aria-required={question.required || undefined}
      className={`${styles.choices} ${invalid ? styles.invalid : ''} ${readOnly ? styles.choicesReadOnly : ''}`}
    >
      {question.options.map((option) => {
        const full = !readOnly && !chosen.includes(option) && isFull(option);
        return (
          <label key={option} className={`${styles.choice} ${full ? styles.choiceFull : ''}`}>
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={groupName}
              value={option}
              checked={chosen.includes(option)}
              disabled={readOnly || full}
              onChange={(event) => toggle(option, event.target.checked)}
            />
            <span>{optionText(option, full)}</span>
          </label>
        );
      })}
    </div>
  );
}
