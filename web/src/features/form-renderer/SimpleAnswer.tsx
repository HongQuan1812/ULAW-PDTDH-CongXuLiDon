/* Ô trả lời một giá trị: trả lời ngắn, đoạn văn (soạn như Notion), số, ngày, danh sách thả xuống. */
import { EMPTY_RICH_TEXT_DOC, RichTextDocSchema, isRichTextEmpty, plainTextToRichText, type RichTextDoc } from '@ulaw/shared';
import { DateInput } from '../../components/DateInput';
import { RichTextEditor } from '../../components/rich-text/RichTextEditor';
import { RichTextView } from '../../components/rich-text/RichTextView';
import { formatDate } from '../../lib/format';
import type { AnswerProps } from './answerProps';
import { GrowingTextarea } from './GrowingTextarea';
import { SelectOptions, useOptionFull } from './optionLimits';
import styles from './FormRenderer.module.css';

export type SimpleType = 'text' | 'para' | 'number' | 'date' | 'select';

/**
 * Câu trả lời của đoạn văn thành văn bản có định dạng (đơn cũ còn lưu dạng chuỗi).
 * @param answerValue  câu trả lời lưu
 * @returns            văn bản có định dạng; chưa trả lời thì văn bản trống
 */
function paragraphDoc(answerValue: unknown): RichTextDoc {
  if (typeof answerValue === 'string') return plainTextToRichText(answerValue);
  const parsed = RichTextDocSchema.safeParse(answerValue);
  return parsed.success ? parsed.data : EMPTY_RICH_TEXT_DOC;
}

/**
 * Câu trả lời để hiện ở chế độ chỉ xem.
 * @param type         loại câu hỏi
 * @param answerValue  câu trả lời
 * @returns            chữ để hiện; chưa trả lời thì null
 */
function readOnlyText(type: SimpleType, answerValue: unknown): string | null {
  if (type === 'number') return typeof answerValue === 'number' ? answerValue.toLocaleString('vi-VN') : null;
  if (typeof answerValue !== 'string' || !answerValue.trim()) return null;
  return type === 'date' ? formatDate(answerValue) : answerValue;
}

interface SimpleAnswerProps extends AnswerProps<SimpleType> {
  /** Ô chọn: cách riêng để biết một lựa chọn đã đủ số lượng tối đa chưa (vd cột Chọn của bảng); bỏ trống: xét theo câu hỏi */
  isFull?: (option: string) => boolean;
}

/**
 * Ô trả lời một giá trị. Chỉ xem thì hiện câu trả lời dạng chữ ("—" khi chưa trả lời).
 * Câu trả lời lưu: chữ (ngày dạng 'YYYY-MM-DD'), số thì số hoặc null khi để trống.
 * @returns  ô nhập (input / textarea / select), hoặc đoạn chữ khi chỉ xem
 */
export function SimpleAnswer({
  question,
  answerValue,
  onAnswerChange,
  readOnly,
  invalid,
  labelId,
  describedBy,
  isFull,
}: SimpleAnswerProps) {
  // Danh sách thả xuống: lựa chọn đã đủ số lượng tối đa thì khóa (hook gọi trước mọi nhánh return)
  const isOptionFull = useOptionFull(question.id, 'optionLimits' in question ? question.optionLimits : undefined);

  // Đoạn văn: soạn như Notion; chỉ xem thì hiện văn bản đã định dạng
  if (question.type === 'para') {
    const doc = paragraphDoc(answerValue);
    if (!readOnly) {
      return (
        <RichTextEditor value={doc} onChange={onAnswerChange} label={question.label || 'Câu trả lời'} placeholder={question.placeholder} invalid={invalid} />
      );
    }
    return isRichTextEmpty(doc) ? (
      <p className={`${styles.readBox} ${styles.emptyValue}`}>—</p>
    ) : (
      <div className={styles.readBox}>
        <RichTextView value={doc} />
      </div>
    );
  }

  // Chỉ xem: câu trả lời nằm trong khung giống ô nhập
  if (readOnly) {
    const text = readOnlyText(question.type, answerValue);
    return text === null ? (
      <p className={`${styles.readBox} ${styles.emptyValue}`}>—</p>
    ) : (
      <p className={`${styles.readBox} ${styles.readValue}`}>{text}</p>
    );
  }

  // Thuộc tính chung của các ô nhập; chữ gợi ý chỉ câu Trả lời ngắn, Số có (ô ngày, ô chọn bỏ qua)
  const inputProps = {
    placeholder: 'placeholder' in question ? question.placeholder : undefined,
    'aria-labelledby': labelId,
    'aria-describedby': describedBy,
    'aria-invalid': invalid || undefined,
    'aria-required': question.required || undefined,
    className: invalid ? styles.invalid : undefined,
  };
  // Ô chữ tự cao lên theo nội dung để luôn thấy hết chữ đã gõ
  const growingClassName = `${styles.growing} ${invalid ? styles.invalid : ''}`;
  const textValue = typeof answerValue === 'string' ? answerValue : '';

  switch (question.type) {
    case 'number':
      return (
        <input
          type="number"
          inputMode="decimal"
          value={typeof answerValue === 'number' ? answerValue : ''}
          onChange={(event) => onAnswerChange(event.target.value === '' ? null : Number(event.target.value))}
          {...inputProps}
        />
      );
    case 'date':
      // Ngày gõ dở cũng lưu lại, để khi kiểm tra báo "Ngày không hợp lệ."
      return <DateInput value={textValue} onValueChange={onAnswerChange} {...inputProps} />;
    case 'select':
      return (
        <select value={textValue} onChange={(event) => onAnswerChange(event.target.value)} {...inputProps}>
          <SelectOptions options={question.options} selected={textValue} isFull={isFull ?? isOptionFull} />
        </select>
      );
    default:
      return <GrowingTextarea value={textValue} onValueChange={onAnswerChange} {...inputProps} className={growingClassName} />;
  }
}
