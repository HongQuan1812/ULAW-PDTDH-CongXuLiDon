/* Định dạng cho phép và dung lượng tối đa của tệp: dùng chung cho câu Tải tệp và minh chứng của mọi loại câu. */
import { FORM_TYPE_ISSUE_TARGET, withoutWord } from '@ulaw/shared';
import { RequiredMark } from '../../components/Field';
import { useDraftIssues } from './draftIssues';
import { DEFAULT_MAX_MB, FILE_FORMAT_GROUPS, MAX_MB_LIMIT } from './formTypeDraft';
import styles from './FormTypeEditor.module.css';

interface FileRulesProps {
  questionId: string;
  /** Đuôi tệp đang cho phép, như đã lưu */
  accept: readonly string[];
  /** Dung lượng tối đa mỗi tệp (MB) */
  maxMB: number;
  /** Gọi với phần vừa sửa */
  onChange: (changes: { accept?: string[]; maxMB?: number }) => void;
}

/**
 * Hai ô của khối .fileSettings: các nhóm định dạng (ô đánh dấu), dung lượng tối đa mỗi tệp (1–50 MB).
 * @param props  xem FileRulesProps
 * @returns      hai cột: Định dạng cho phép | Tối đa mỗi tệp (MB)
 */
export function FileRules({ questionId, accept: savedAccept, maxMB, onChange }: FileRulesProps) {
  // Loại đơn soạn trước khi bỏ Word: Word coi như PDF
  const accept = withoutWord(savedAccept);
  const formatsInvalid = useDraftIssues().has(FORM_TYPE_ISSUE_TARGET.fileFormats(questionId));

  /** Đánh dấu / bỏ một nhóm định dạng; giữ thứ tự đuôi tệp theo thứ tự các nhóm. */
  const toggleFormats = (extensions: readonly string[], checked: boolean) => {
    const accepted = new Set(accept);
    extensions.forEach((extension) => (checked ? accepted.add(extension) : accepted.delete(extension)));
    onChange({ accept: FILE_FORMAT_GROUPS.flatMap(([groupExtensions]) => groupExtensions).filter((extension) => accepted.has(extension)) });
  };

  return (
    <>
      <div className={styles.fileColumn}>
        <span className={styles.subLabel}>
          Định dạng cho phép
          <RequiredMark />
        </span>
        <div className={`${styles.formats} ${formatsInvalid ? styles.formatsInvalid : ''}`}>
          {FILE_FORMAT_GROUPS.map(([extensions, label]) => (
            <label key={label} className={styles.check}>
              <input
                type="checkbox"
                checked={extensions.every((extension) => accept.includes(extension))}
                aria-invalid={formatsInvalid || undefined}
                onChange={(event) => toggleFormats(extensions, event.target.checked)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>
      <label className={`${styles.fileColumn} ${styles.subLabel}`}>
        Tối đa mỗi tệp (MB)
        <input
          type="number"
          min={1}
          max={MAX_MB_LIMIT}
          value={maxMB}
          onChange={(event) => onChange({ maxMB: Math.min(MAX_MB_LIMIT, Math.max(1, Number(event.target.value) || DEFAULT_MAX_MB)) })}
        />
      </label>
    </>
  );
}
