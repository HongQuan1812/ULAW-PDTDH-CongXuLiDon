/* Ô nhập list nhãn câu hỏi của một key: mỗi nhãn một thẻ có nút bỏ, ô gõ nằm tiếp sau.
   Enter hoặc rời ô thì thêm nhãn; dán nhiều dòng thì mỗi dòng một nhãn; Backspace ở ô trống bỏ nhãn cuối.
   Con trỏ ở ô gõ thì dưới khung hiện các nhãn gợi ý để tick (LabelSuggestionList).
   Nhãn có sẵn '#tiêu đề' (so chính tiêu đề của giấy) bấm nút ở cuối để thêm. */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { TITLE_LABEL, type LabelSuggestionsRequest } from '@ulaw/shared';
import { useLabelSuggestions } from '../../api/label-suggestions';
import { CloseIcon } from '../../components/CloseIcon';
import { addEvidenceLabels, removeAt } from './formTypeDraft';
import { LabelSuggestionList, labelsAfterRow, suggestionRows, suggestionRowId, type SuggestionRow } from './LabelSuggestionList';
import styles from './FormTypeEditor.module.css';

/** Ngừng gõ bao lâu (ms) thì mới tìm gợi ý. */
const SUGGEST_DEBOUNCE_MS = 200;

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
 * @returns      khung như ô nhập, trong có các thẻ nhãn, ô gõ, nút thêm nhãn có sẵn; danh sách nhãn gợi ý nổi ngay dưới
 */
export function EvidenceLabelsInput({ labels, name, invalid, onChange }: EvidenceLabelsInputProps) {
  const [typed, setTyped] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  // Nội dung đang tìm gợi ý; null = danh sách đóng. Tick nhãn thì giữ nguyên, để các dòng đứng yên cho tick tiếp
  const [search, setSearch] = useState<LabelSuggestionsRequest | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(searchTimerRef.current), []);
  const { data: groups = [] } = useLabelSuggestions(search ?? { typed: '', labels: [] }, search !== null);
  const rows = search ? suggestionRows(groups) : [];

  // Dòng đang chọn bằng phím lên / xuống; null = chưa chọn, Enter thêm chữ đang gõ
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeRow = activeIndex === null ? undefined : rows[activeIndex];

  /** Tìm gợi ý theo chữ đang gõ và các nhãn đang có; đang gõ thì chờ ngừng gõ một lúc. */
  const suggest = (nextTyped: string, nextLabels: readonly string[]) => {
    clearTimeout(searchTimerRef.current);
    setActiveIndex(null);
    searchTimerRef.current = setTimeout(() => setSearch({ typed: nextTyped, labels: [...nextLabels] }), nextTyped ? SUGGEST_DEBOUNCE_MS : 0);
  };

  /** Đóng danh sách gợi ý. */
  const closeSuggestions = () => {
    clearTimeout(searchTimerRef.current);
    setActiveIndex(null);
    setSearch(null);
  };

  /** Thêm chữ đang gõ (hoặc vừa dán) vào list rồi xóa ô gõ. */
  const addLabels = (text: string): readonly string[] => {
    setTyped('');
    const next = addEvidenceLabels(labels, text);
    if (next.length > labels.length) onChange(next);
    return next;
  };

  /** Bấm một chỗ trong danh sách gợi ý (ô tick của một nhãn, Chọn cả nhóm, Bỏ chọn); chữ gõ dở chỉ để tìm nên xóa đi. */
  const pickRow = (row: SuggestionRow) => {
    clearTimeout(searchTimerRef.current);
    setTyped('');
    onChange(labelsAfterRow(labels, row));
  };

  /** Phím lên / xuống: đi qua các dòng gợi ý, hết thì quay vòng. */
  const moveActive = (step: 1 | -1) => {
    const start = activeIndex ?? (step === 1 ? -1 : rows.length);
    setActiveIndex((start + step + rows.length) % rows.length);
  };

  // Vừa thêm nhãn: cuộn tới nhãn cuối để thấy nhãn mới
  const listRef = useRef<HTMLDivElement>(null);
  const labelCountRef = useRef(labels.length);
  useLayoutEffect(() => {
    if (labels.length > labelCountRef.current) listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
    labelCountRef.current = labels.length;
  }, [labels.length]);

  return (
    <div className={styles.labelsField}>
      {/* Bấm vào khoảng trống của khung thì con trỏ vào ô gõ */}
      <div className={`${styles.labels} ${invalid ? styles.labelsInvalid : ''}`} onClick={(event) => (event.target === event.currentTarget || event.target === listRef.current) && inputRef.current?.focus()}>
        {labels.length > 0 && (
          <div ref={listRef} className={styles.labelList}>
            {labels.map((label, i) => (
              <span key={label} className={styles.label}>
                <span>{label}</span>
                <button type="button" aria-label={`Bỏ nhãn ${label}`} title="Bỏ nhãn" onClick={() => onChange(removeAt(labels, i))}>
                  <CloseIcon size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
        <input
          ref={inputRef}
          value={typed}
          placeholder="+ Thêm nhãn"
          aria-label={`Thêm nhãn, key ${name}`}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={rows.length > 0}
          aria-controls={listId}
          aria-activedescendant={activeRow ? suggestionRowId(listId, activeIndex!) : undefined}
          onFocus={() => suggest(typed, labels)}
          // Đã ở trong ô mà danh sách đang đóng (vd vừa bấm Esc) thì bấm vào ô là mở lại
          onClick={() => !search && suggest(typed, labels)}
          onChange={(event) => {
            setTyped(event.target.value);
            suggest(event.target.value.trim(), labels);
          }}
          onBlur={() => {
            closeSuggestions();
            if (typed) addLabels(typed);
          }}
          onKeyDown={(event) => {
            // Đang gõ dấu bằng bộ gõ (IME) thì để bộ gõ xử lí
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Enter') {
              event.preventDefault();
              if (activeRow) pickRow(activeRow);
              else suggest('', addLabels(typed));
            } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && rows.length) {
              event.preventDefault();
              moveActive(event.key === 'ArrowDown' ? 1 : -1);
            } else if (event.key === 'Escape' && rows.length) {
              // Chỉ đóng danh sách gợi ý, không đóng khung đang chứa ô này
              event.stopPropagation();
              closeSuggestions();
            } else if (event.key === 'Backspace' && !typed && labels.length) {
              onChange(removeAt(labels, labels.length - 1));
            }
          }}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData('text');
            if (!/\n/.test(pasted.trim())) return;
            event.preventDefault();
            suggest('', addLabels(`${typed}\n${pasted}`));
          }}
        />
        {!labels.includes(TITLE_LABEL) && (
          <button type="button" className={styles.readyLabel} title="So với tiêu đề của giấy, vd Bảng điểm" aria-label={`Thêm nhãn ${TITLE_LABEL}, key ${name}`} onClick={() => addLabels(TITLE_LABEL)}>
            + {TITLE_LABEL}
          </button>
        )}
      </div>
      {rows.length > 0 && <LabelSuggestionList id={listId} name={name} rows={rows} labels={labels} activeIndex={activeIndex} onPick={pickRow} />}
    </div>
  );
}
