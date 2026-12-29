/* Tùy chọn minh chứng của một câu hỏi, mọi loại câu dùng chung (trừ Tải tệp, Khối thông báo):
   Cần minh chứng → Bắt buộc nộp, định dạng và dung lượng tệp, Cần khớp với câu trả lời → nhãn câu hỏi, định danh trên giấy.
   Câu Bảng: chọn cột cần khớp, mỗi cột một list nhãn; các cột đi đôi (vd Môn học + Điểm) gom chung một khung. */
import { useState } from 'react';
import {
  CITE_EXTENSIONS,
  EVIDENCE_IDENTITY_KINDS,
  EVIDENCE_IDENTITY_LABEL,
  FORM_TYPE_ISSUE_TARGET,
  evidenceColumnGroups,
  type EvidenceQuestion,
  type EvidenceSettings,
  type Question,
  type QuestionOf,
  type TableColumn,
} from '@ulaw/shared';
import { Button } from '../../components/Button';
import { RequiredMark } from '../../components/Field';
import { Modal } from '../../components/Modal';
import { Switch } from '../../components/Switch';
import { useDraftIssues } from './draftIssues';
import { EvidenceLabelsInput } from './EvidenceLabelsInput';
import { FileRules } from './FileRules';
import { replaceAt, setColumnEvidence, setColumnsTogether, setEvidenceHasKeys, setEvidenceIdentity, setNeedsEvidence } from './formTypeDraft';
import styles from './FormTypeEditor.module.css';

/**
 * Khối tùy chọn minh chứng. Đang tắt thì chỉ có công tắc "Cần minh chứng".
 * @param question  câu hỏi bật được minh chứng
 * @param onChange  gọi với câu hỏi đã sửa
 * @returns         công tắc và các tùy chọn
 */
export function EvidenceEditor({ question, onChange }: { question: EvidenceQuestion; onChange: (nextQuestion: Question) => void }) {
  const invalidTargets = useDraftIssues();
  const { evidence } = question;
  const changeEvidence = (changes: Partial<EvidenceSettings>) => evidence && onChange({ ...question, evidence: { ...evidence, ...changes } });
  // Định dạng đã chọn nhưng không trích được (vd Word .doc cũ): báo người soạn
  const uncitable = evidence?.hasKeys ? evidence.accept.filter((extension) => !(CITE_EXTENSIONS as readonly string[]).includes(extension)) : [];

  return (
    <div className={`${styles.evidence} ${evidence ? styles.settings : ''}`}>
      <Switch checked={Boolean(evidence)} onChange={(isOn) => onChange(setNeedsEvidence(question, isOn))} label="Cần minh chứng" />
      {evidence && (
        <>
          <Switch checked={evidence.required} onChange={(required) => changeEvidence({ required })} label="Bắt buộc nộp minh chứng" />
          <div className={styles.fileSettings}>
            <FileRules questionId={question.id} accept={evidence.accept} maxMB={evidence.maxMB} onChange={changeEvidence} />
          </div>
          <Switch checked={evidence.hasKeys} onChange={(hasKeys) => onChange(setEvidenceHasKeys({ ...question, evidence }, hasKeys))} label="Cần khớp với câu trả lời" />
        </>
      )}

      {evidence?.hasKeys && (
        <>
          <small className={styles.checksHint}>
            Người nộp đơn kéo khung chỗ có câu trả lời trên tệp, máy đọc rồi so. Nhãn câu hỏi là chữ in cạnh thông tin đó trên giấy, vd “Điểm”, “Điểm thi”; giấy ghi một trong các nhãn là được.
            {uncitable.length > 0 && ` Tệp .${uncitable.join(', .')} vẫn tải lên được nhưng không trích được.`}
          </small>
          {question.type === 'table' ? (
            <EvidenceColumns question={question} onChange={onChange} />
          ) : (
            <div className={styles.evidenceBlock}>
              <span className={styles.subLabel}>
                Nhãn câu hỏi
                <RequiredMark />
              </span>
              <EvidenceLabelsInput
                labels={evidence.labels ?? []}
                name={question.label.trim() || 'câu hỏi'}
                invalid={invalidTargets.has(FORM_TYPE_ISSUE_TARGET.evidenceLabels(question.id))}
                onChange={(labels) => changeEvidence({ labels })}
              />
            </div>
          )}

          {/* Định danh: người nộp trích thêm trên mỗi tệp, máy so với hồ sơ của đơn */}
          <div className={styles.evidenceBlock}>
            <span className={styles.subLabel}>Định danh trên giấy</span>
            <small className={styles.checksHint}>Người nộp đơn trích thêm trên mỗi tệp, máy so với hồ sơ của họ. Giấy của trường khác thì đừng chọn MSSV.</small>
            {EVIDENCE_IDENTITY_KINDS.map((kind) => {
              const identity = evidence.identities?.find((item) => item.kind === kind);
              return (
                <div key={kind} className={styles.evidenceRow}>
                  <label className={styles.check}>
                    <input type="checkbox" checked={Boolean(identity)} onChange={(event) => changeEvidence({ identities: setEvidenceIdentity(evidence.identities, kind, event.target.checked) })} />
                    {EVIDENCE_IDENTITY_LABEL[kind]}
                  </label>
                  {identity && (
                    <EvidenceLabelsInput
                      labels={identity.labels}
                      name={EVIDENCE_IDENTITY_LABEL[kind]}
                      invalid={invalidTargets.has(FORM_TYPE_ISSUE_TARGET.evidenceIdentityLabels(question.id, kind))}
                      onChange={(labels) => changeEvidence({ identities: evidence.identities?.map((item) => (item.kind === kind ? { kind, labels } : item)) })}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/** Tên cột để hiện; cột chưa có tên: "Cột 2". */
const columnName = (columns: readonly TableColumn[], index: number) => columns[index]!.label.trim() || `Cột ${index + 1}`;

/**
 * Chọn các cột của bảng cần khớp với minh chứng. Mỗi ô viền là một khung người nộp phải kéo;
 * cột đi đôi (vd Môn học + Điểm) gom lại thì chung một ô viền: một khung phải chứa đủ các cột đó. Mỗi cột vẫn có list nhãn riêng, để máy không lấy nhầm số của cột khác.
 * @param question  câu Bảng nhiều dòng
 * @param onChange  gọi với câu hỏi đã sửa
 * @returns         mỗi cột một ô đánh dấu, cột đã chọn có list nhãn; từ hai khung trở lên thì có nút "+ Gom cột"
 */
function EvidenceColumns({ question, onChange }: { question: QuestionOf<'table'>; onChange: (nextQuestion: Question) => void }) {
  const { columns } = question;
  const invalidTargets = useDraftIssues();
  const noColumn = invalidTargets.has(FORM_TYPE_ISSUE_TARGET.evidenceColumns(question.id));
  const [isPicking, setIsPicking] = useState(false);
  const frames = evidenceColumnGroups(columns);
  const canMerge = frames.length > 1;
  const setColumns = (nextColumns: TableColumn[]) => onChange({ ...question, columns: nextColumns });
  const setColumn = (index: number, column: TableColumn) => setColumns(replaceAt(columns, index, column));

  /** Ô đánh dấu và list nhãn của một cột. */
  const renderColumn = (index: number) => {
    const column = columns[index]!;
    const { evidence } = column;
    const name = columnName(columns, index);
    return (
      <div key={index} className={styles.evidenceRow}>
        <label className={styles.check}>
          <input type="checkbox" checked={Boolean(evidence)} aria-invalid={noColumn || undefined} onChange={(event) => setColumn(index, setColumnEvidence(column, event.target.checked))} />
          {name}
        </label>
        {evidence && (
          <EvidenceLabelsInput
            labels={evidence.labels}
            name={name}
            invalid={invalidTargets.has(FORM_TYPE_ISSUE_TARGET.evidenceColumnLabels(question.id, index))}
            onChange={(labels) => setColumn(index, { ...column, evidence: { ...evidence, labels } })}
          />
        )}
      </div>
    );
  };

  return (
    <div className={`${styles.evidenceBlock} ${noColumn ? styles.formatsInvalid : ''}`}>
      <span className={styles.subLabel}>
        Cột cần khớp
        <RequiredMark />
      </span>
      {/* Các cột theo thứ tự trong bảng, mỗi khung người nộp phải kéo là một ô viền; nhóm cột đã gom đứng ở chỗ cột đầu của nhóm */}
      {columns.map((_, i) => {
        const frame = frames.find((indexes) => indexes.includes(i));
        if (frame && frame[0] !== i) return null;
        const isShared = frame !== undefined && frame.length > 1;
        const frameName = frame?.map((index) => columnName(columns, index)).join(' + ');
        const frameTitle = isShared ? 'Chung một khung' : 'Khung riêng';
        return (
          <div key={i} className={frame && styles.frame} role={frame && 'group'} aria-label={frame && `${frameTitle}: ${frameName}`}>
            {frame && (
              <div className={styles.frameHead}>
                <span>{frameTitle}</span>
                {isShared && (
                  <button type="button" className={styles.linkButton} aria-label={`Tách ra: ${frameName}`} onClick={() => setColumns(setColumnsTogether(columns, frame, false))}>
                    Tách ra
                  </button>
                )}
              </div>
            )}
            {(frame ?? [i]).map(renderColumn)}
          </div>
        );
      })}
      {canMerge && (
        <div className={styles.optionsFoot}>
          <button type="button" className={styles.linkButton} onClick={() => setIsPicking(true)}>
            + Gom cột
          </button>
          <small className={styles.optionsKeys}>Cột đi đôi, vd Môn học và Điểm: người nộp đơn phải kéo một khung chứa đủ các cột đó</small>
        </div>
      )}
      {isPicking && (
        <MergeColumnsDialog
          columns={columns}
          frames={frames}
          onMerge={(indexes) => {
            setColumns(setColumnsTogether(columns, indexes, true));
            setIsPicking(false);
          }}
          onClose={() => setIsPicking(false)}
        />
      )}
    </div>
  );
}

/**
 * Hộp thoại chọn các cột để gom chung một khung.
 * @param columns   các cột của bảng
 * @param frames    các khung đang có (vị trí các cột trong khung); khung đã gom thì đánh dấu cả khung
 * @param onMerge   gọi với vị trí các cột cần gom
 * @param onClose   gọi khi đóng hộp, không gom
 * @returns         mỗi khung một ô đánh dấu, nút Gom (cần từ hai ô), nút Hủy
 */
function MergeColumnsDialog({
  columns,
  frames,
  onMerge,
  onClose,
}: {
  columns: readonly TableColumn[];
  frames: readonly (readonly number[])[];
  onMerge: (indexes: number[]) => void;
  onClose: () => void;
}) {
  // Vị trí cột đầu của các khung đang đánh dấu
  const [picked, setPicked] = useState<readonly number[]>([]);
  const pickedFrames = frames.filter((indexes) => picked.includes(indexes[0]!));

  return (
    <Modal open onClose={onClose} title="Gom cột">
      <p className={styles.hint}>Chọn các cột đi chung một khung. Người nộp đơn phải kéo một khung chứa đủ các cột đó.</p>
      <div className={styles.mergeColumns}>
        {frames.map((indexes) => {
          const first = indexes[0]!;
          return (
            <label key={first} className={styles.check}>
              <input type="checkbox" checked={picked.includes(first)} onChange={(event) => setPicked(event.target.checked ? [...picked, first] : picked.filter((index) => index !== first))} />
              {indexes.map((index) => columnName(columns, index)).join(' + ')}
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
