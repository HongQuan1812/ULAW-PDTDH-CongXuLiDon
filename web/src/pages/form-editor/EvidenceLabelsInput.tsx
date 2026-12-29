/* Ô nhập list nhãn câu hỏi của một key (key tự đặt: các chữ phải có trên giấy): mỗi nhãn một thẻ có nút bỏ, ô gõ nằm tiếp sau.
   Enter hoặc rời ô thì thêm nhãn; dán nhiều dòng thì mỗi dòng một nhãn; Backspace ở ô trống bỏ nhãn cuối. */
import { useRef, useState } from 'react';
import { CloseIcon } from '../../components/CloseIcon';
import { addEvidenceLabels, removeAt } from './formTypeDraft';
import styles from './FormTypeEditor.module.css';

interface EvidenceLabelsInputProps {
  labels: readonly string[];
  /** Nhãn của key nào, cho trình đọc màn hình, vd "Điểm" */
  name: string;
  /** Chữ mờ trong ô gõ, vd "+ Thêm nhãn" */
  addText: string;
  invalid: boolean;
  onChange: (nextLabels: string[]) => void;
}

/**
 * Ô nhập list nhãn câu hỏi.
 * @param props  xem EvidenceLabelsInputProps
 * @returns      khung như ô nhập, trong có các thẻ nhãn và ô gõ
 */
export function EvidenceLabelsInput({ labels, name, addText, invalid, onChange }: EvidenceLabelsInputProps) {
  const [typed, setTyped] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  /** Thêm chữ đang gõ (hoặc vừa dán) vào list rồi xóa ô gõ. */
  const addLabels = (text: string) => {
    setTyped('');
    const next = addEvidenceLabels(labels, text);
    if (next.length > labels.length) onChange(next);
  };

  return (
    // Bấm vào khoảng trống của khung thì con trỏ vào ô gõ
    <div className={`${styles.labels} ${invalid ? styles.labelsInvalid : ''}`} onClick={(event) => event.target === event.currentTarget && inputRef.current?.focus()}>
      {labels.map((label, i) => (
        <span key={label} className={styles.label}>
          <span>{label}</span>
          <button type="button" aria-label={`Bỏ nhãn ${label}`} title="Bỏ nhãn" onClick={() => onChange(removeAt(labels, i))}>
            <CloseIcon size={12} />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        value={typed}
        placeholder={addText}
        aria-label={`${addText.replace('+ ', '')}, key ${name}`}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        onChange={(event) => setTyped(event.target.value)}
        onBlur={() => typed && addLabels(typed)}
        onKeyDown={(event) => {
          // Đang gõ dấu bằng bộ gõ (IME) thì để bộ gõ xử lí
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            addLabels(typed);
          } else if (event.key === 'Backspace' && !typed && labels.length) {
            onChange(removeAt(labels, labels.length - 1));
          }
        }}
        onPaste={(event) => {
          const pasted = event.clipboardData.getData('text');
          if (!/\n/.test(pasted.trim())) return;
          event.preventDefault();
          addLabels(`${typed}\n${pasted}`);
        }}
      />
    </div>
  );
}
