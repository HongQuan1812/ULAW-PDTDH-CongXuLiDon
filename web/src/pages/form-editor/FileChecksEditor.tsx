/* Khối "Thông tin cần xác minh" của câu Tải tệp trong trình soạn (đoạn trích minh chứng):
   mỗi thông tin một hàng gồm tên, kiểu Chữ / Số / Ngày, nút đưa lên / xuống, nút xóa; nút "+ Thêm thông tin".
   Người nộp đơn trích trên tệp đúng một đoạn cho mỗi thông tin. Xóa hết thì câu như cũ: tải tệp tự do, không đo chất lượng, không trích. */
import { useLayoutEffect, useRef } from 'react';
import { CHECK_KINDS, CHECK_KIND_LABEL, CITE_EXTENSIONS, FORM_TYPE_ISSUE_TARGET, type CheckKind, type FileCheck, type QuestionOf } from '@ulaw/shared';
import { IconButton } from '../../components/IconButton';
import { GrowingTextarea } from '../../features/form-renderer/GrowingTextarea';
import { useDraftIssues } from './draftIssues';
import { moveItem, newFileCheck, removeAt, replaceAt } from './formTypeDraft';
import styles from './FormTypeEditor.module.css';

interface FileChecksEditorProps {
  question: QuestionOf<'file'>;
  /** gọi với câu hỏi đã sửa (không còn thông tin nào thì bỏ hẳn checks) */
  onChange: (nextQuestion: QuestionOf<'file'>) => void;
}

/**
 * Khối soạn thông tin cần xác minh của một câu Tải tệp.
 * @param props  xem FileChecksEditorProps
 * @returns      tiêu đề, chú thích, các hàng thông tin, nút thêm
 */
export function FileChecksEditor({ question, onChange }: FileChecksEditorProps) {
  const checks = question.checks ?? [];
  const invalidTargets = useDraftIssues();
  const labelRefs = useRef(new Map<string, HTMLTextAreaElement>());
  const focusIdRef = useRef<string | null>(null);
  // Định dạng đã chọn nhưng không trích được (vd Word .doc cũ): báo người soạn
  const uncitable = question.accept.filter((extension) => !(CITE_EXTENSIONS as readonly string[]).includes(extension));

  // Vừa thêm thông tin: đưa con trỏ vào ô tên của nó
  useLayoutEffect(() => {
    const focusId = focusIdRef.current;
    if (!focusId) return;
    focusIdRef.current = null;
    labelRefs.current.get(focusId)?.focus();
  }, [checks]);

  /**
   * Báo danh sách mới ra ngoài.
   * @param nextChecks  các thông tin mới; rỗng thì bỏ checks khỏi câu hỏi
   */
  const setChecks = (nextChecks: FileCheck[]) => {
    const nextQuestion: QuestionOf<'file'> = { ...question, checks: nextChecks };
    if (!nextChecks.length) delete nextQuestion.checks;
    onChange(nextQuestion);
  };

  /**
   * Sửa một thông tin.
   * @param index    thứ tự thông tin
   * @param changes  phần cần sửa: tên hoặc kiểu
   */
  const changeCheck = (index: number, changes: Partial<Pick<FileCheck, 'label' | 'kind'>>) =>
    setChecks(replaceAt(checks, index, { ...checks[index]!, ...changes }));

  /** Thêm một thông tin trống ở cuối, con trỏ vào ô tên. */
  const addCheck = () => {
    const check = newFileCheck();
    focusIdRef.current = check.id;
    setChecks([...checks, check]);
  };

  return (
    <div className={styles.checks}>
      <span className={styles.subLabel}>Thông tin cần xác minh</span>
      <small className={styles.checksHint}>
        Người nộp đơn chỉ chỗ có thông tin trên tệp: kéo khung trên ảnh, PDF scan; bôi đen trên PDF có chữ, Word .docx. Không thêm thông tin nào thì tải tệp như thường.
        {checks.length > 0 && uncitable.length > 0 && ` Tệp .${uncitable.join(', .')} vẫn tải lên được nhưng không trích được.`}
      </small>

      {checks.map((check, i) => (
        <div key={check.id} className={styles.checkRow}>
          <GrowingTextarea
            ref={(input: HTMLTextAreaElement | null) => {
              if (input) labelRefs.current.set(check.id, input);
              else labelRefs.current.delete(check.id);
            }}
            className={styles.growing}
            value={check.label}
            placeholder="VD: Số CCCD"
            aria-label={`Tên thông tin ${i + 1}`}
            aria-invalid={invalidTargets.has(FORM_TYPE_ISSUE_TARGET.checkLabel(question.id, check.id)) || undefined}
            onValueChange={(label) => changeCheck(i, { label })}
          />
          <select value={check.kind} aria-label={`Kiểu thông tin ${i + 1}`} onChange={(event) => changeCheck(i, { kind: event.target.value as CheckKind })}>
            {CHECK_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {CHECK_KIND_LABEL[kind]}
              </option>
            ))}
          </select>
          <span className={styles.checkButtons}>
            <IconButton icon="up" label="Đưa lên" disabled={i === 0} onClick={() => setChecks(moveItem(checks, i, i - 1))} />
            <IconButton icon="down" label="Đưa xuống" disabled={i === checks.length - 1} onClick={() => setChecks(moveItem(checks, i, i + 1))} />
            <IconButton icon="remove" label="Xóa thông tin" onClick={() => setChecks(removeAt(checks, i))} />
          </span>
        </div>
      ))}

      <button type="button" className={`${styles.linkButton} ${styles.addButton}`} onClick={addCheck}>
        + Thêm thông tin
      </button>
    </div>
  );
}
