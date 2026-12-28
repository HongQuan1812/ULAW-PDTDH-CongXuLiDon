/* Nút "Xóa đơn", hiện khi canDeleteForm (đơn chưa được tiếp nhận, mình là người nộp hoặc Admin; hoặc đơn Đã duyệt / Từ chối, mình là người xử lí hoặc Admin); dùng ở đầu trang chi tiết đơn (điện thoại chỉ còn icon)
   và ở hàng của bảng Đơn đã nộp, Quản lí đơn, Đơn phụ trách (chỉ icon, useDeleteFormRowAction). Bấm thì chờ 10 giây (Hoàn tác được) rồi xóa đơn kèm tệp, ghi chú, lịch sử;
   xong thì trang chi tiết rời trang như nút Quay lại, còn bảng tự cập nhật (useDeleteForm). */
import type { ReactNode } from 'react';
import { FORM_MESSAGES, canDeleteForm, type FormStatus } from '@ulaw/shared';
import { useDeleteForm } from '../../api/form';
import { Button, ButtonLabel, DeleteIcon } from '../../components/Button';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../features/auth/useAuth';
import { useUndoable } from '../../features/undo/UndoProvider';
import { useMountedRef } from '../../lib/useMountedRef';
import { useLeavePage } from './useLeavePage';
import styles from './DeleteFormButton.module.css';

/**
 * Icon xóa ở hàng của bảng đơn (renderRowActions của FormTable), cho đơn mình được xóa (canDeleteForm).
 * @returns  hàm nhận đơn của hàng (mã, trạng thái, người xử lí, người nộp), trả nút; không được xóa: null
 */
export function useDeleteFormRowAction(): (form: { code: string; status: FormStatus; handler?: { email: string } | null; applicant?: { id: string } }) => ReactNode {
  const { user, role } = useAuth();
  return (form) => (canDeleteForm({ id: user.id, email: user.email, role }, form) ? <DeleteFormButton code={form.code} className={styles.rowButton} inRow /> : null);
}

/**
 * Nút Xóa đơn.
 * @param code       mã đơn được xóa
 * @param className  class đặt cỡ nút theo chỗ đặt
 * @param inRow      true: nút chỉ có icon, nằm trong một dòng bảng bấm được; bấm nút không mở trang chi tiết của dòng, xóa xong không rời trang
 * @returns          nút bấm; đang chờ hoặc đang xóa thì khóa nút
 */
export function DeleteFormButton({ code, className, inRow = false }: { code: string; className?: string; inRow?: boolean }) {
  const toast = useToast();
  const deleteForm = useDeleteForm(code);
  const undoable = useUndoable();
  const { goBack } = useLeavePage();
  const mountedRef = useMountedRef();

  /** Chờ 10 giây rồi xóa; xong thì báo, và ở trang chi tiết thì rời trang (nếu còn đứng ở trang này). */
  const removeForm = () =>
    undoable.run({
      key: code,
      message: `Xóa đơn ${code}`,
      perform: async () => {
        await deleteForm.mutateAsync();
        toast(FORM_MESSAGES.deleted(code), 'success');
        if (!inRow && mountedRef.current) goBack();
      },
    });

  return (
    <Button
      variant="danger"
      className={className}
      aria-label={inRow ? `Xóa đơn ${code}` : 'Xóa đơn'}
      title={inRow ? 'Xóa đơn' : undefined}
      disabled={deleteForm.isPending || undoable.isPending(code)}
      onClick={(event) => {
        if (inRow) event.stopPropagation();
        removeForm();
      }}
      onKeyDown={inRow ? (event) => event.stopPropagation() : undefined}
    >
      <DeleteIcon />
      {!inRow && <ButtonLabel narrowHidden>{deleteForm.isPending ? 'Đang xóa…' : 'Xóa đơn'}</ButtonLabel>}
    </Button>
  );
}
