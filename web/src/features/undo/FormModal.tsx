/* Hộp thoại chứa form của thao tác chờ 10 giây (docs/business-rules.md), dùng thay Modal ở mọi hộp bấm lưu là đóng rồi mới gửi.
   Form bấm lưu qua useSendForm. Hộp vẽ ở FormModalHost (keptForms.ts) nên gửi lỗi thì hiện lại đúng như lúc bấm, kể cả khi đã sang trang khác. */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Modal } from '../../components/Modal';
import { closeForm, detachForm, dropAllForms, nextFormId, showForm, submitForm, useKeptForms } from './keptForms';
import styles from './FormModal.module.css';

/** Id của hộp đang chứa form. */
const FormIdContext = createContext<number | null>(null);

interface FormModalProps {
  open: boolean;
  /** nơi mở hộp đóng hộp */
  onClose: () => void;
  title: string;
  className?: string;
  /** true: không có nút × (hộp bắt buộc điền) */
  hideCloseButton?: boolean;
  /** nội dung khi đang mở; close: đóng hộp (nút Hủy) */
  children: (close: () => void) => ReactNode;
}

/**
 * Hộp thoại chứa form.
 * @param props  xem FormModalProps
 * @returns      không vẽ gì ở đây (FormModalHost vẽ)
 */
export function FormModal({ open, onClose, title, className, hideCloseButton = false, children }: FormModalProps) {
  const idRef = useRef<number | null>(null);

  // Mở, vẽ lại: đưa nội dung mới nhất cho nơi vẽ; đóng: bỏ (đang gửi thì nơi vẽ giữ)
  useLayoutEffect(() => {
    if (open) {
      const id = (idRef.current ??= nextFormId());
      showForm(id, { title, className, hideCloseButton, children: children(() => closeForm(id)), onClose });
    } else if (idRef.current !== null) {
      detachForm(idRef.current);
      idRef.current = null;
    }
  });

  // Rời trang khi hộp còn mở
  useLayoutEffect(
    () => () => {
      if (idRef.current !== null) detachForm(idRef.current);
      idRef.current = null;
    },
    [],
  );
  return null;
}

/**
 * Cách gửi của form trong FormModal, thay cho tự đóng hộp rồi gọi nơi hẹn giờ.
 * @returns  send(submit): submit hẹn giờ thao tác (undoable.run, chạy đồng bộ); hộp tự đóng
 */
export function useSendForm(): (submit: () => void) => void {
  const id = useContext(FormIdContext);
  if (id === null) throw new Error('useSendForm phải dùng bên trong FormModal');
  return useCallback((submit) => submitForm(id, submit), [id]);
}

/**
 * Nơi vẽ các hộp form. Đặt một lần ở khung ứng dụng.
 * @returns  các hộp
 */
export function FormModalHost() {
  const forms = useKeptForms();
  useEffect(() => dropAllForms, []);
  return forms.map(({ id, title, className, hideCloseButton, children, state, problem }) => (
    <FormIdContext key={id} value={id}>
      <Modal open={state !== 'sending'} keep onClose={() => closeForm(id)} title={title} className={className} hideCloseButton={hideCloseButton}>
        {problem && (
          <p className={styles.problem} role="alert">
            Chưa lưu được: {problem} Nội dung đã soạn vẫn còn, bấm lưu để gửi lại.
          </p>
        )}
        {children}
      </Modal>
    </FormIdContext>
  ));
}
