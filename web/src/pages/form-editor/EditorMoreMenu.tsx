/* Menu ⋯ ở đầu trình soạn loại đơn, gom các việc phụ cho đầu trang gọn:
   - Phiên bản N: hiện khung Phiên bản (chỉ có khi khung đang ẩn, hoặc màn hình hẹp)
   - Xuất danh sách đơn: mở hộp xuất; khóa khi chưa có mẫu danh sách đơn hoặc chưa có phiên bản nào được mở
   - Link nộp đơn: mở hộp có link nộp đơn và nút Sao chép
   - Tạo bản sao: tạo loại đơn mới từ nội dung phiên bản đang xem (mở trình soạn loại đơn mới, chưa lưu)
   - Chuyển sang <trạng thái>: chọn trạng thái của phiên bản đang xem (Nháp → Đang mở, Đang mở ↔ Đã đóng), bấm Lưu mới áp dụng;
     thẻ Thông tin loại đơn chỉ hiện trạng thái, không chọn được. Loại đơn mới chưa lưu chỉ có mục này.
   - Xóa bản nháp N (chữ đỏ): chỉ khi đang xem phiên bản Nháp đã lưu và loại đơn còn phiên bản khác; xóa phiên bản đó
   - Xóa loại đơn (dưới cùng, chữ đỏ): xóa loại đơn, mọi phiên bản và mọi đơn đã nộp theo; khóa khi còn đơn chưa Duyệt / Từ chối (canDeleteFormType). */
import { useState } from 'react';
import { FORM_TYPE_STATUS_LABEL, canDeleteFormType, type FormTypeStatus, type ManagedFormType } from '@ulaw/shared';
import { DeleteIcon } from '../../components/Button';
import { Icon } from '../../components/IconButton';
import { MoreMenu, type MoreMenuItem } from '../../components/MoreMenu';
import { useAuth } from '../../features/auth/useAuth';
import {
  FORM_LIST_EXPORT_HINT,
  FORM_LIST_EXPORT_ICON,
  FORM_LIST_EXPORT_TITLE,
  FormListExportDialog,
  useFormListExport,
} from '../../features/export/FormListExportDialog';
import { SUBMIT_LINK_ICON, SUBMIT_LINK_TITLE, SubmitLinkDialog } from '../../features/submit-link/SubmitLinkDialog';
import { PANEL_TOGGLE_ICON, canOpenPanel, type FormInfoPanelState } from '../form/FormInfoPanel';
import { VERSION_PANEL_TITLE } from './FormTypeVersionPanel';

/** Biểu tượng mục đổi trạng thái: hai mũi tên ngược chiều. */
const STATUS_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />
  </svg>
);

/** Hộp đang mở từ menu. */
type OpenDialog = 'export' | 'submitLink' | null;

/**
 * Nút ⋯ của trình soạn và các hộp mở từ đó.
 * @param managed          loại đơn đã lưu kèm mọi phiên bản; loại đơn mới chưa lưu thì null
 * @param versionPanel     trạng thái khung Phiên bản (useFormInfoPanel)
 * @param selectedVersion  phiên bản đang xem
 * @param status           trạng thái đang chọn của phiên bản đang xem
 * @param statusChoices    các trạng thái chọn được (Nháp: Nháp / Đang mở; đã khóa: Đang mở / Đã đóng)
 * @param onStatusChange   gọi khi chọn trạng thái khác (như bấm nút trạng thái trước đây)
 * @param onCopy           gọi khi chọn Tạo bản sao
 * @param onDeleteDraft    gọi khi chọn Xóa bản nháp; null thì không có mục này (không xem bản Nháp, hoặc loại đơn chỉ có một phiên bản)
 * @param onDelete         gọi khi chọn Xóa loại đơn (loại đơn đã lưu, mọi đơn đã Duyệt / Từ chối)
 * @returns                nút ⋯, hộp Xuất danh sách đơn, hộp Link nộp đơn
 */
export function EditorMoreMenu({
  managed,
  versionPanel,
  selectedVersion,
  status,
  statusChoices,
  onStatusChange,
  onCopy,
  onDeleteDraft,
  onDelete,
}: {
  managed: ManagedFormType | null;
  versionPanel: FormInfoPanelState;
  selectedVersion: number;
  status: FormTypeStatus;
  statusChoices: readonly FormTypeStatus[];
  onStatusChange: (status: FormTypeStatus) => void;
  onCopy: () => void;
  onDeleteDraft: (() => void) | null;
  onDelete: () => void;
}) {
  const { role } = useAuth();
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const { unavailableReason } = useFormListExport(managed?.id ?? null, managed?.versions ?? []);
  const closeDialog = () => setOpenDialog(null);

  // Đổi trạng thái: các trạng thái chọn được, trừ trạng thái đang chọn
  const statusItems: MoreMenuItem[] = statusChoices
    .filter((choice) => choice !== status)
    .map((choice) => ({
      key: `status-${choice}`,
      label: `Chuyển sang ${FORM_TYPE_STATUS_LABEL[choice]}`,
      icon: STATUS_ICON,
      hint: 'Chọn xong bấm Lưu để áp dụng',
      onSelect: () => onStatusChange(choice),
    }));

  // Loại đơn mới chưa lưu: chỉ có mục đổi trạng thái
  if (!managed) return <MoreMenu items={statusItems} label="Thêm việc với loại đơn" />;

  // Các mục theo thứ tự: Phiên bản (khi khung đang ẩn) · Xuất danh sách đơn · Link nộp đơn · Tạo bản sao · đổi trạng thái · Xóa bản nháp · Xóa loại đơn (dưới cùng)
  const items: MoreMenuItem[] = [
    ...(canOpenPanel(versionPanel)
      ? [
          {
            key: 'versions',
            label: `${VERSION_PANEL_TITLE} ${selectedVersion}`,
            icon: PANEL_TOGGLE_ICON,
            hint: 'Hiện khung Phiên bản để xem, chọn phiên bản',
            opensDialog: versionPanel.isNarrow,
            onSelect: versionPanel.openPanel,
          },
        ]
      : []),
    {
      key: 'export',
      label: FORM_LIST_EXPORT_TITLE,
      icon: FORM_LIST_EXPORT_ICON,
      hint: FORM_LIST_EXPORT_HINT,
      disabledReason: unavailableReason,
      opensDialog: true,
      onSelect: () => setOpenDialog('export'),
    },
    {
      key: 'submitLink',
      label: SUBMIT_LINK_TITLE,
      icon: SUBMIT_LINK_ICON,
      hint: 'Lấy link để người nộp đơn bấm vào là soạn đơn ngay',
      opensDialog: true,
      onSelect: () => setOpenDialog('submitLink'),
    },
    {
      key: 'copy',
      label: 'Tạo bản sao',
      icon: <Icon icon="copy" />,
      hint: `Tạo loại đơn mới từ nội dung phiên bản ${selectedVersion}`,
      onSelect: onCopy,
    },
    ...statusItems,
    ...(onDeleteDraft
      ? [
          {
            key: 'deleteDraft',
            label: `Xóa bản nháp ${selectedVersion}`,
            icon: <DeleteIcon />,
            danger: true,
            hint: 'Xóa phiên bản Nháp đang xem, giữ các phiên bản khác',
            onSelect: onDeleteDraft,
          },
        ]
      : []),
    {
      key: 'delete',
      label: 'Xóa loại đơn',
      icon: <DeleteIcon />,
      danger: true,
      hint: managed.formCount > 0 ? `Xóa loại đơn, mọi phiên bản và ${managed.formCount} đơn đã nộp` : 'Xóa loại đơn và mọi phiên bản',
      disabledReason: canDeleteFormType(role, managed) ? undefined : `Còn ${managed.unfinishedFormCount} đơn chưa duyệt hoặc từ chối`,
      onSelect: onDelete,
    },
  ];

  return (
    <>
      <MoreMenu items={items} label="Thêm việc với loại đơn" />
      <FormListExportDialog
        open={openDialog === 'export'}
        onClose={closeDialog}
        formTypeId={managed.id}
        prefix={managed.prefix}
        versions={managed.versions}
        viewedVersion={selectedVersion}
      />
      <SubmitLinkDialog open={openDialog === 'submitLink'} onClose={closeDialog} formTypeId={managed.id} versions={managed.versions} />
    </>
  );
}
