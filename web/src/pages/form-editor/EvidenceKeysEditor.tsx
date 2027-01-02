/* Danh sách key, dùng chung cho mọi loại câu. Câu có minh chứng: key của câu trả lời (câu Bảng: từng cột), Họ tên, MSSV, key tự đặt.
   Câu Tải tệp: không có key nào sẵn, người soạn tự thêm; mỗi key có tên, list nhãn.
   Mỗi ô viền là một khung người nộp phải kéo; gom key thì chung một ô viền: một khung phải chứa đủ các key đó. */
import { useLayoutEffect, useRef, useState } from 'react';
import { FORM_TYPE_ISSUE_TARGET, evidenceKeyFrames, evidenceKeySlots, mainKeyOf, type EvidenceKeySlot, type KeyedQuestion, type Question } from '@ulaw/shared';
import { Button } from '../../components/Button';
import { RequiredMark } from '../../components/Field';
import { IconButton } from '../../components/IconButton';
import { Modal } from '../../components/Modal';
import { GrowingTextarea } from '../../features/form-renderer/GrowingTextarea';
import { useDraftIssues } from './draftIssues';
import { EvidenceLabelsInput } from './EvidenceLabelsInput';
import { addEvidenceKey, chooseEvidenceKey, renameEvidenceKey, setEvidenceKey, setKeysTogether, setMainKey } from './formTypeDraft';
import styles from './FormTypeEditor.module.css';

/** Tên key để hiện; chưa đặt tên thì tên tạm, vd "Cột 2". */
function keyName({ label, columnIndex, extraKind }: EvidenceKeySlot): string {
  return label.trim() || (columnIndex !== null ? `Cột ${columnIndex + 1}` : extraKind ? 'Key chưa có tên' : 'Câu trả lời');
}

/** Tên các key của một khung, vd "Môn học + Điểm". */
const frameName = (frame: readonly EvidenceKeySlot[]) => frame.map(keyName).join(' + ');

/**
 * Người nộp phải kéo khung này mấy lần.
 * @param question  câu hỏi
 * @param frame     các key trong khung
 * @returns         khung có key của câu trả lời: mỗi dòng (câu Bảng), mỗi lựa chọn (câu Chọn nhiều) một lần; còn lại một lần
 */
function repeatText({ type }: KeyedQuestion, frame: readonly EvidenceKeySlot[]): string {
  if (frame.every(({ extraKind }) => extraKind)) return 'trích một lần';
  return type === 'table' ? 'mỗi dòng trích một lần' : type === 'check' ? 'mỗi lựa chọn trích một lần' : 'trích một lần';
}

/**
 * @param question  câu Tải tệp, hoặc câu đang bật minh chứng cần khớp
 * @param onChange  gọi với câu hỏi đã sửa
 * @returns         mỗi key một ô đánh dấu, ô tên; key đã chọn có list nhãn; nút "+ Thêm key"; từ hai khung trở lên thì có nút "+ Gom key"
 */
export function EvidenceKeysEditor({ question, onChange }: { question: KeyedQuestion; onChange: (nextQuestion: Question) => void }) {
  const invalidTargets = useDraftIssues();
  const isFile = question.type === 'file';
  const noKey = invalidTargets.has(FORM_TYPE_ISSUE_TARGET.evidenceKeys(question.id));
  const [isPicking, setIsPicking] = useState(false);
  const slots = evidenceKeySlots(question);
  const frames = evidenceKeyFrames(slots);

  // Vừa thêm key: đưa con trỏ vào ô tên của nó
  const listRef = useRef<HTMLDivElement>(null);
  const focusIdRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!focusIdRef.current) return;
    listRef.current?.querySelector<HTMLTextAreaElement>(`[data-key-id="${focusIdRef.current}"] textarea`)?.focus();
    focusIdRef.current = null;
  }, [question]);

  /** Thêm một key ở cuối. */
  const addKey = () => {
    const added = addEvidenceKey(question);
    focusIdRef.current = added.keyId;
    onChange(added.question);
  };

  /** Một key: ô đánh dấu, ô tên (tên có sẵn thì khóa), nút chọn Key chính nếu khung gom từ hai cột, nút xóa nếu là key người soạn thêm; đang chọn thì dưới là list nhãn. */
  const renderKey = (slot: EvidenceKeySlot, frame: readonly EvidenceKeySlot[] = []) => {
    const { id, label, key, extraKind, columnIndex } = slot;
    const isAdded = extraKind === 'custom';
    const mainKey = mainKeyOf(frame);
    return (
      <div key={id} className={styles.evidenceRow} data-key-id={id}>
        <div className={styles.keyHead}>
          <input
            type="checkbox"
            checked={Boolean(key)}
            aria-label={keyName(slot)}
            aria-invalid={noKey || undefined}
            onChange={(event) => onChange(chooseEvidenceKey(question, slot, event.target.checked))}
          />
          {/* Tên có sẵn: ô xám có khóa. Tên người soạn đặt: ô trắng, sửa được */}
          <GrowingTextarea
            className={styles.growing}
            value={isAdded ? label : keyName(slot)}
            readOnly={!isAdded}
            placeholder="Tên key, VD: Số CCCD"
            aria-label={`Tên key ${isAdded ? '' : keyName(slot)}`.trim()}
            aria-invalid={invalidTargets.has(FORM_TYPE_ISSUE_TARGET.evidenceKeyName(question.id, id)) || undefined}
            onValueChange={(nextLabel) => onChange(renameEvidenceKey(question, slot, nextLabel))}
          />
          {mainKey && columnIndex !== null && (
            <label className={styles.check}>
              <input type="radio" name={`main-key:${question.id}:${frame[0]!.id}`} checked={slot === mainKey} aria-label={`Key chính: ${keyName(slot)}`} onChange={() => onChange(setMainKey(question, frame, slot))} />
              Key chính
            </label>
          )}
          {isAdded && <IconButton icon="remove" label={`Xóa key ${label.trim()}`.trim()} onClick={() => onChange(setEvidenceKey(question, slot, null))} />}
        </div>
        {key && (
          <EvidenceLabelsInput
            labels={key.labels}
            name={keyName(slot)}
            invalid={invalidTargets.has(FORM_TYPE_ISSUE_TARGET.evidenceKeyLabels(question.id, id))}
            onChange={(labels) => onChange(setEvidenceKey(question, slot, { ...key, labels }))}
          />
        )}
      </div>
    );
  };

  return (
    <div ref={listRef} className={`${styles.evidenceBlock} ${noKey ? styles.formatsInvalid : ''}`}>
      <span className={styles.subLabel}>
        Key cần khớp
        {!isFile && <RequiredMark />}
      </span>
      <small className={styles.checksHint}>
        Người nộp đơn kéo khung chỗ có từng key trên tệp, máy đọc rồi so. Nhãn là chữ in trên giấy, vd “Điểm”, “Điểm thi”; giấy ghi một trong các nhãn là được. Cần so chính tiêu đề của giấy, vd “Bảng điểm”, thì chọn #tiêu đề.{' '}
        {isFile
          ? 'Key bạn thêm: lúc trích máy điền sẵn chữ đọc được, người nộp sửa nếu sai. Không thêm key nào thì tải tệp như thường.'
          : 'Key bạn thêm: lúc trích máy điền sẵn chữ đọc được, người nộp sửa nếu sai. Họ tên, MSSV so với hồ sơ của người nộp đơn; giấy của trường khác thì đừng chọn MSSV.'}
      </small>

      {/* Mỗi khung người nộp phải kéo là một ô viền, nhóm key đã gom đứng ở chỗ key đầu của nhóm; key chưa chọn thì không viền */}
      {slots.map((slot) => {
        const frame = frames.find((frameSlots) => frameSlots.includes(slot));
        if (!frame) return renderKey(slot);
        if (frame[0] !== slot) return null;
        const isShared = frame.length > 1;
        const frameTitle = `${isShared ? 'Chung một khung' : 'Khung riêng'}, ${repeatText(question, frame)}`;
        return (
          <div key={slot.id} className={styles.frame} role="group" aria-label={`${frameTitle}: ${frameName(frame)}`}>
            <div className={styles.frameHead}>
              <span>{frameTitle}</span>
              {isShared && (
                <button type="button" className={styles.linkButton} aria-label={`Tách ra: ${frameName(frame)}`} onClick={() => onChange(setKeysTogether(question, frame, false))}>
                  Tách ra
                </button>
              )}
            </div>
            {mainKeyOf(frame) && <small className={styles.checksHint}>Key chính cho biết dòng nào trên giấy, vd tên môn. Key chính chưa khớp thì các cột khác trong khung này đều Cần xem lại.</small>}
            {frame.map((frameSlot) => renderKey(frameSlot, frame))}
          </div>
        );
      })}

      <div className={styles.optionsFoot}>
        <button type="button" className={styles.linkButton} onClick={addKey}>
          + Thêm key
        </button>
        {frames.length > 1 && (
          <button type="button" className={styles.linkButton} onClick={() => setIsPicking(true)}>
            + Gom key
          </button>
        )}
      </div>
      {isPicking && (
        <MergeKeysDialog
          frames={frames}
          onMerge={(merged) => {
            onChange(setKeysTogether(question, merged, true));
            setIsPicking(false);
          }}
          onClose={() => setIsPicking(false)}
        />
      )}
    </div>
  );
}

/**
 * Hộp thoại chọn các key để gom chung một khung.
 * @param frames   các khung đang có; khung đã gom thì đánh dấu cả khung
 * @param onMerge  gọi với các key cần gom
 * @param onClose  gọi khi đóng hộp, không gom
 * @returns        mỗi khung một ô đánh dấu, nút Gom (cần từ hai ô), nút Hủy
 */
function MergeKeysDialog({ frames, onMerge, onClose }: { frames: readonly EvidenceKeySlot[][]; onMerge: (merged: EvidenceKeySlot[]) => void; onClose: () => void }) {
  // Id key đầu của các khung đang đánh dấu
  const [picked, setPicked] = useState<readonly string[]>([]);
  const pickedFrames = frames.filter(([first]) => picked.includes(first!.id));

  return (
    <Modal open onClose={onClose} title="Gom key">
      <p className={styles.hint}>Chọn các key đi chung một khung. Người nộp đơn phải kéo một khung chứa đủ các key đó.</p>
      <div className={styles.mergeKeys}>
        {frames.map((frame) => {
          const { id } = frame[0]!;
          return (
            <label key={id} className={styles.check}>
              <input type="checkbox" checked={picked.includes(id)} onChange={(event) => setPicked(event.target.checked ? [...picked, id] : picked.filter((pickedId) => pickedId !== id))} />
              {frameName(frame)}
            </label>
          );
        })}
      </div>
      <div className={styles.dialogButtons}>
        <Button onClick={onClose}>Hủy</Button>
        <Button variant="primary" disabled={pickedFrames.length < 2} onClick={() => onMerge(pickedFrames.flat())}>
          Gom
        </Button>
      </div>
    </Modal>
  );
}
