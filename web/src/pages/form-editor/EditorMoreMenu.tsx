/* Menu ⋯ ở đầu trình soạn loại đơn (loại đơn đã lưu), gom các việc phụ cho đầu trang gọn:
   - Phiên bản N: hiện khung Phiên bản (chỉ có khi khung đang ẩn, hoặc màn hình hẹp)
   - Xuất danh sách đơn: mở hộp xuất; khóa khi chưa có mẫu danh sách đơn hoặc chưa có phiên bản nào được mở
   - Link nộp đơn: mở hộp có link nộp đơn và nút Sao chép */
import { useState } from 'react';
import type { ManagedFormType } from '@ulaw/shared';
import { MoreMenu, type MoreMenuItem } from '../../components/MoreMenu';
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

/** Hộp đang mở từ menu. */
type OpenDialog = 'export' | 'submitLink' | null;

/**
 * Nút ⋯ của trình soạn và các hộp mở từ đó.
 * @param managed          loại đơn đã lưu kèm mọi phiên bản
 * @param versionPanel     trạng thái khung Phiên bản (useFormInfoPanel)
 * @param selectedVersion  phiên bản đang xem
 * @returns                nút ⋯, hộp Xuất danh sách đơn, hộp Link nộp đơn
 */
export function EditorMoreMenu({
  managed,
  versionPanel,
  selectedVersion,
}: {
  managed: ManagedFormType;
  versionPanel: FormInfoPanelState;
  selectedVersion: number;
}) {
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const { unavailableReason } = useFormListExport(managed.id, managed.versions);
  const closeDialog = () => setOpenDialog(null);

  // Các mục theo thứ tự: Phiên bản (khi khung đang ẩn) · Xuất danh sách đơn · Link nộp đơn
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
