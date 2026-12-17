/* Nút "Tiếp nhận" một lá đơn đang chờ (Đã nộp / Đã bổ sung), dùng ở đầu trang chi tiết đơn và trong bảng Quản lí đơn.
   Bấm thì chờ 10 giây (Hoàn tác được) rồi đơn mới chuyển sang Đang xét, mình thành người tiếp nhận và người xử lí; trang / bảng tự cập nhật (useReceiveForm), toast ghi giờ tiếp nhận. */
import { FORM_MESSAGES } from '@ulaw/shared';
import { useReceiveForm } from '../../api/form';
import { Button } from '../../components/Button';
import { useToast } from '../../components/Toast';
import { formatDateTime } from '../../lib/format';
import { useUndoable } from '../undo/UndoProvider';

/**
 * Nút Tiếp nhận.
 * @param code       mã đơn đang chờ tiếp nhận
 * @param className  class đặt cỡ nút theo chỗ đặt
 * @param inRow      true: nút nằm trong một dòng bảng bấm được, bấm nút (chuột hay bàn phím) không mở trang chi tiết của dòng
 * @returns          nút bấm; đang chờ hoặc đang gửi thì khóa nút
 */
export function ReceiveFormButton({ code, className, inRow = false }: { code: string; className?: string; inRow?: boolean }) {
  const toast = useToast();
  const receive = useReceiveForm(code);
  const undoable = useUndoable();

  /** Chờ 10 giây rồi gửi lên máy chủ; xong thì báo giờ tiếp nhận. */
  const receiveForm = () =>
    undoable.run({
      key: code,
      message: `Tiếp nhận đơn ${code}`,
      perform: async () => {
        const receivedForm = await receive.mutateAsync();
        toast(FORM_MESSAGES.received(receivedForm.code, formatDateTime(receivedForm.receivedAt ?? receivedForm.updatedAt)), 'success');
      },
    });

  return (
    <Button
      variant="primary"
      className={className}
      disabled={receive.isPending || undoable.isPending(code)}
      onClick={(event) => {
        if (inRow) event.stopPropagation();
        receiveForm();
      }}
      onKeyDown={inRow ? (event) => event.stopPropagation() : undefined}
    >
      {receive.isPending ? 'Đang tiếp nhận…' : 'Tiếp nhận'}
    </Button>
  );
}
