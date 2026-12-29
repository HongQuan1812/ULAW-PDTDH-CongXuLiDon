/* Tùy chọn minh chứng của một câu hỏi, mọi loại câu dùng chung (trừ Tải tệp, Khối thông báo):
   Cần minh chứng → Bắt buộc nộp, định dạng và dung lượng tệp, Cần khớp với câu trả lời → các key cần khớp (EvidenceKeysEditor). */
import { CITE_EXTENSIONS, type EvidenceQuestion, type EvidenceSettings, type Question } from '@ulaw/shared';
import { Switch } from '../../components/Switch';
import { EvidenceKeysEditor } from './EvidenceKeysEditor';
import { FileRules } from './FileRules';
import { setEvidenceHasKeys, setNeedsEvidence } from './formTypeDraft';
import styles from './FormTypeEditor.module.css';

/**
 * Khối tùy chọn minh chứng. Đang tắt thì chỉ có công tắc "Cần minh chứng".
 * @param question  câu hỏi bật được minh chứng
 * @param onChange  gọi với câu hỏi đã sửa
 * @returns         công tắc và các tùy chọn
 */
export function EvidenceEditor({ question, onChange }: { question: EvidenceQuestion; onChange: (nextQuestion: Question) => void }) {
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
            Người nộp đơn kéo khung chỗ có từng key trên tệp, máy đọc rồi so. Nhãn câu hỏi là chữ in cạnh thông tin đó trên giấy, vd “Điểm”, “Điểm thi”; giấy ghi một trong các nhãn là được.
            {uncitable.length > 0 && ` Tệp .${uncitable.join(', .')} vẫn tải lên được nhưng không trích được.`}
          </small>
          <EvidenceKeysEditor question={question} onChange={onChange} />
        </>
      )}
    </div>
  );
}
