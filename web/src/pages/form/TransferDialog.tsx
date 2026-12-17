/* Hộp thoại Chuyển giao đơn cho cán bộ khác.
   Bấm Chuyển giao thì hộp đóng, chờ 10 giây (Hoàn tác được) rồi mới gửi; gửi lỗi thì hộp hiện lại, ghi lí do.
   Ô "Chuyển cho" là combobox: bấm vào để mở danh sách cán bộ, gõ để lọc theo tên / email, ↑ ↓ Enter để chọn. */
import { useId, useState } from 'react';
import { FORM_MESSAGES, type FormDetail, type StaffRef } from '@ulaw/shared';
import { useTransferForm, useTransferTargets } from '../../api/form';
import { Button } from '../../components/Button';
import { useToast } from '../../components/Toast';
import { FormModal, useSendForm } from '../../features/undo/FormModal';
import { useUndoable } from '../../features/undo/UndoProvider';
import { normalizeText } from '../../lib/search';
import styles from './TransferDialog.module.css';

/**
 * Lọc danh sách cán bộ theo từ khóa, không phân biệt hoa thường và dấu.
 * @param staffList  danh sách cán bộ
 * @param keyword    từ khóa gõ trong ô; rỗng = lấy hết
 * @returns          cán bộ có tên hoặc email chứa từ khóa
 */
function filterStaff(staffList: readonly StaffRef[], keyword: string): StaffRef[] {
  const normalizedKeyword = normalizeText(keyword.trim());
  if (!normalizedKeyword) return [...staffList];
  return staffList.filter(
    (staff) => normalizeText(staff.name).includes(normalizedKeyword) || normalizeText(staff.email).includes(normalizedKeyword),
  );
}

/**
 * Hộp thoại chọn cán bộ nhận đơn. Chuyển giao xong thì trang vẽ lại theo lá đơn mới và toast báo kết quả.
 * @param form     lá đơn cần chuyển giao (đã có người xử lí)
 * @param open     đang mở hay không
 * @param onClose  gọi khi đóng hộp thoại
 * @returns        hộp thoại
 */
export function TransferDialog({ form, open, onClose }: { form: FormDetail; open: boolean; onClose: () => void }) {
  return (
    <FormModal open={open} onClose={onClose} title={`Chuyển giao đơn ${form.code}`}>
      {(close) => open && <TransferForm form={form} onClose={close} />}
    </FormModal>
  );
}

/**
 * Nội dung hộp Chuyển giao: mỗi lần mở là một form mới (chưa chọn ai, danh sách mở sẵn).
 * @param form     lá đơn cần chuyển giao
 * @param onClose  đóng hộp (nút Hủy)
 * @returns        ô chọn cán bộ và hàng nút
 */
function TransferForm({ form, onClose }: { form: FormDetail; onClose: () => void }) {
  const toast = useToast();
  const send = useSendForm();
  const undoable = useUndoable();
  const listId = useId();
  const targets = useTransferTargets(form.code, true);
  const transferForm = useTransferForm(form.code);
  // Chữ trong ô tìm, cán bộ đã chọn (null = chưa chọn), danh sách đang mở, dòng đang tô sáng
  const [searchText, setSearchText] = useState('');
  const [pickedStaff, setPickedStaff] = useState<StaffRef | null>(null);
  const [listOpen, setListOpen] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const matches = filterStaff(targets.data ?? [], searchText);
  const activeStaff = matches[Math.min(activeIndex, matches.length - 1)];

  /** Chọn một cán bộ: điền tên vào ô, đóng danh sách. */
  const pickStaff = (staff: StaffRef) => {
    setPickedStaff(staff);
    setSearchText(staff.name);
    setListOpen(false);
  };

  /** Gõ chữ: bỏ lựa chọn cũ, mở danh sách đã lọc. */
  const changeSearch = (text: string) => {
    setSearchText(text);
    setPickedStaff(null);
    setListOpen(true);
    setActiveIndex(0);
  };

  /** ↑ ↓ đổi dòng tô sáng, Enter chọn dòng đó, Esc lần đầu chỉ đóng danh sách (không đóng hộp thoại). */
  const handleKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!listOpen) return setListOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((current) => (current + step + matches.length) % Math.max(1, matches.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (listOpen && activeStaff) pickStaff(activeStaff);
    } else if (event.key === 'Escape' && listOpen) {
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      setListOpen(false);
    }
  };

  /** Chuyển giao: hộp đóng, chờ 10 giây rồi gửi; xong thì báo kết quả. */
  const confirmTransfer = () => {
    if (!pickedStaff) return;
    const staff = pickedStaff;
    send(() =>
      undoable.run({
        key: form.code,
        message: `Chuyển giao đơn ${form.code} cho ${staff.name}`,
        perform: async () => {
          const transferredForm = await transferForm.mutateAsync({ toStaffId: staff.id });
          toast(FORM_MESSAGES.transferred(transferredForm.code, staff.name), 'success');
        },
      }),
    );
  };

  const emptyText = targets.isPending
    ? 'Đang tải danh sách cán bộ…'
    : targets.isError
      ? 'Chưa tải được danh sách cán bộ.'
      : (targets.data?.length ?? 0) === 0
        ? 'Không có cán bộ khác để chuyển giao.'
        : 'Không tìm thấy cán bộ phù hợp.';

  return (
    <>
      <p className={styles.subtitle}>
        Người xử lí hiện tại: <b>{form.handler?.name}</b>
      </p>
      <div className={styles.comboField}>
        <label htmlFor={`${listId}-input`}>Chuyển cho</label>
        <div className={styles.combo}>
          <input
            id={`${listId}-input`}
            role="combobox"
            aria-expanded={listOpen}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={listOpen && activeStaff ? `${listId}-${activeStaff.id}` : undefined}
            autoComplete="off"
            placeholder="Chọn hoặc tìm theo tên, email"
            value={searchText}
            onChange={(event) => changeSearch(event.target.value)}
            onClick={() => setListOpen(true)}
            onKeyDown={handleKey}
          />
          <svg className={styles.caret} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
          {listOpen && (
            <ul
              id={listId}
              role="listbox"
              className={styles.list}
              // giữ con trỏ trong ô tìm để cú bấm chọn không làm ô mất focus
              onMouseDown={(event) => event.preventDefault()}
            >
              {matches.length === 0 && <li className={styles.none}>{emptyText}</li>}
              {matches.map((staff) => (
                <li
                  key={staff.id}
                  id={`${listId}-${staff.id}`}
                  role="option"
                  aria-selected={pickedStaff?.id === staff.id}
                  className={staff.id === activeStaff?.id ? styles.active : undefined}
                  onClick={() => pickStaff(staff)}
                >
                  <span className={styles.staffName}>{staff.name}</span>
                  <span className={styles.staffEmail}>{staff.email}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className={styles.buttons}>
        <Button variant="ghost" onClick={onClose}>
          Hủy
        </Button>
        <Button variant="primary" onClick={confirmTransfer} disabled={!pickedStaff}>
          Chuyển giao
        </Button>
      </div>
    </>
  );
}
