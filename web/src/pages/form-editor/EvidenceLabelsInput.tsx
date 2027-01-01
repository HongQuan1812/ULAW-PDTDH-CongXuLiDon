/* Ô nhập list nhãn câu hỏi của một key: mỗi nhãn một thẻ có nút bỏ, ô gõ nằm tiếp sau.
   Enter hoặc rời ô thì thêm nhãn; dán nhiều dòng thì mỗi dòng một nhãn; Backspace ở ô trống bỏ nhãn cuối.
   Nhãn có sẵn '#tiêu đề' (so chính tiêu đề của giấy) bấm nút ở cuối để thêm. */
import { useRef, useState } from 'react';
import { TITLE_LABEL } from '@ulaw/shared';
import { CloseIcon } from '../../components/CloseIcon';
import { addEvidenceLabels, removeAt } from './formTypeDraft';
import styles from './FormTypeEditor.module.css';

interface EvidenceLabelsInputProps {
  labels: readonly string[];
  /** Nhãn của key nào, cho trình đọc màn hình, vd "Điểm" */
  name: string;
  invalid: boolean;
  onChange: (nextLabels: string[]) => void;
}

/**
 * Ô nhập list nhãn câu hỏi.
 * @param props  xem EvidenceLabelsInputProps
 * @returns      khung như ô nhập, trong có các thẻ nhãn, ô gõ, nút thêm nhãn có sẵn
 */
export function EvidenceLabelsInput({ labels, name, invalid, onChange }: EvidenceLabelsInputProps) {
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
        placeholder="+ Thêm nhãn"
        aria-label={`Thêm nhãn, key ${name}`}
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
      {!labels.includes(TITLE_LABEL) && (
        <button type="button" className={styles.readyLabel} title="So với tiêu đề của giấy, vd Bảng điểm" aria-label={`Thêm nhãn ${TITLE_LABEL}, key ${name}`} onClick={() => addLabels(TITLE_LABEL)}>
          + {TITLE_LABEL}
        </button>
      )}
    </div>
  );
}
