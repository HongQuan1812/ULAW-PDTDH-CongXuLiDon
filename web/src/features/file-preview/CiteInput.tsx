/* Ô điền của dòng Nhập tay trong trình xem tệp: cùng loại với ô của câu trả lời bên ngoài; key người soạn thêm, câu Tải tệp là ô chữ. */
import { useId } from 'react';
import type { AnswerValue } from '@ulaw/shared';
import { GrowingTextarea } from '../form-renderer/GrowingTextarea';
import { useOptionUsage } from '../form-renderer/optionLimits';
import { SimpleAnswer } from '../form-renderer/SimpleAnswer';
import formStyles from '../form-renderer/FormRenderer.module.css';
import type { CiteInputField } from './citeTargets';

interface CiteInputProps {
  field: CiteInputField;
  /** Tên key, để gắn tên cho ô */
  name: string;
  /** Chữ đang có, dùng cho ô chữ của key người soạn thêm */
  text: string;
  /** Máy đang đọc chữ trong khung */
  reading: boolean;
  onTypedText: (index: number, typedText: string) => void;
  onAnswer: (answer: AnswerValue) => void;
}

/**
 * @returns  ô nhập của một giá trị
 */
export function CiteInput({ field, name, text, reading, onTypedText, onAnswer }: CiteInputProps) {
  const labelId = useId();
  const optionUsage = useOptionUsage();
  if (field.kind === 'typed') {
    return (
      <GrowingTextarea
        multiline
        className={formStyles.growing}
        aria-label={name}
        value={text}
        placeholder={reading ? 'Đợi máy đọc xong, hoặc gõ luôn' : `Ghi ${name.toLowerCase()} đúng như trên tệp`}
        onValueChange={(typedText) => onTypedText(field.index, typedText)}
      />
    );
  }
  const { question, value, answerWith, isFull } = field;
  return (
    <>
      <span id={labelId} className="sr-only">
        {name}
      </span>
      <SimpleAnswer
        question={question}
        answerValue={value}
        onAnswerChange={(nextValue) => onAnswer(answerWith(nextValue))}
        readOnly={false}
        invalid={false}
        labelId={labelId}
        describedBy={undefined}
        isFull={isFull && ((option) => isFull(option, optionUsage))}
      />
    </>
  );
}
