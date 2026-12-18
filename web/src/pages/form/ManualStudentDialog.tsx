/* Hộp "MSSV của đơn": mở khi bấm Gửi đơn mà không đọc được database trường (không biết MSSV đang dùng).
   Người nộp nhập tay MSSV (13 chữ số) hoặc chọn không dùng thông tin sinh viên, rồi mới gửi đơn. */
import { useState } from 'react';
import { COMMON_PROFILE_LABEL, STUDENTS_MESSAGES, STUDENT_ID_PATTERN, VALIDATION_MESSAGES } from '@ulaw/shared';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import styles from './ManualStudentDialog.module.css';

/** Cách chọn MSSV trong hộp: nhập tay hay không dùng thông tin sinh viên. */
type StudentChoice = 'manual' | 'none';

interface ManualStudentDialogProps {
  open: boolean;
  onClose: () => void;
  /** Bấm Gửi đơn: MSSV đã nhập, hoặc null = không dùng thông tin sinh viên */
  onConfirm: (manualStudentId: string | null) => void;
}

/**
 * Hộp MSSV của đơn. Mở lại thì ô nhập trống.
 * @param props  xem ManualStudentDialogProps
 * @returns      hộp thoại
 */
export function ManualStudentDialog(props: ManualStudentDialogProps) {
  return (
    <Modal open={props.open} onClose={props.onClose} title="MSSV của đơn">
      {props.open && <ManualStudentForm {...props} />}
    </Modal>
  );
}

/**
 * Nội dung hộp: câu báo, hai lựa chọn (ô nhập MSSV nằm dưới lựa chọn nhập tay), nút Hủy / Gửi đơn.
 * Bấm Gửi đơn khi MSSV sai dạng thì báo dưới ô nhập, không gửi.
 * @param props  xem ManualStudentDialogProps
 * @returns      khối nội dung
 */
function ManualStudentForm({ onClose, onConfirm }: ManualStudentDialogProps) {
  const [choice, setChoice] = useState<StudentChoice>('manual');
  const [studentIdText, setStudentIdText] = useState('');
  const [showError, setShowError] = useState(false);
  const studentId = studentIdText.trim();
  const studentIdInvalid = !STUDENT_ID_PATTERN.test(studentId);

  /** Bấm Gửi đơn: nhập tay thì kiểm 13 chữ số trước. */
  const confirm = () => {
    if (choice === 'none') return onConfirm(null);
    if (studentIdInvalid) return setShowError(true);
    onConfirm(studentId);
  };

  return (
    <div className={styles.body}>
      <p className={styles.text}>{STUDENTS_MESSAGES[503]} Nhập MSSV cho đơn này, hoặc gửi đơn không kèm MSSV.</p>

      <div className={styles.choiceList} role="radiogroup" aria-label="MSSV của đơn">
        <div className={styles.choice}>
          <label className={styles.choiceHead}>
            <input type="radio" name="student-choice" checked={choice === 'manual'} onChange={() => setChoice('manual')} />
            <span>Nhập MSSV</span>
          </label>
          <input
            className={styles.indent}
            inputMode="numeric"
            maxLength={13}
            placeholder="13 chữ số"
            aria-label="MSSV"
            aria-invalid={choice === 'manual' && showError && studentIdInvalid}
            value={studentIdText}
            onFocus={() => setChoice('manual')}
            onChange={(event) => setStudentIdText(event.target.value)}
          />
          {choice === 'manual' && showError && studentIdInvalid && (
            <span className={`${styles.error} ${styles.indent}`} role="alert">
              {VALIDATION_MESSAGES.studentId}
            </span>
          )}
        </div>
        <label className={`${styles.choice} ${styles.choiceHead}`}>
          <input type="radio" name="student-choice" checked={choice === 'none'} onChange={() => setChoice('none')} />
          <span>{COMMON_PROFILE_LABEL}</span>
        </label>
      </div>

      <div className={styles.buttons}>
        <Button variant="ghost" onClick={onClose}>
          Hủy
        </Button>
        <Button variant="primary" onClick={confirm}>
          Gửi đơn
        </Button>
      </div>
    </div>
  );
}
