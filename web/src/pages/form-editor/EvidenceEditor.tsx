/* Tùy chọn minh chứng của một câu hỏi, mọi loại câu dùng chung (trừ Tải tệp, Khối thông báo):
   Cần minh chứng → Bắt buộc nộp, định dạng và dung lượng tệp, Cần khớp với câu trả lời → các key cần khớp (EvidenceKeysEditor). */
import { type EvidenceQuestion, type EvidenceSettings, type Question } from '@ulaw/shared';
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

      {evidence?.hasKeys && <EvidenceKeysEditor question={question} onChange={onChange} />}
    </div>
  );
}
