/* Nút menu nổi ở góc phải dưới của trình soạn loại đơn (FloatingMenu, như nút menu bảng tin của Quản lý công việc). Thanh menu, trên xuống dưới:
   "Cấu hình thời gian" (đồng hồ), "Mẫu xuất đơn" (Word) và "Mẫu xuất danh sách đơn" (Excel).
   Bấm một ô thì mở khung nổi của ô đó (TimeSettingsPanel, ExportTemplatesPanel), bấm lại ô đó hoặc bấm nút đóng thì đóng; mỗi lúc chỉ mở một khung.
   Số ở góc ô mẫu là số mẫu đang có (kể cả mẫu chưa lưu); có thay đổi chưa lưu thì số đổi màu cam. Ô đồng hồ có thay đổi chưa lưu thì có chấm cam;
   thanh đang đóng mà có ô chưa lưu thì nút menu có chấm cam. */
import type { ExportTemplate, ExportTemplatePurpose } from '@ulaw/shared';
import { useExportTemplates } from '../../api/exports';
import { FloatingMenu, type FloatingMenuItem } from '../../components/FloatingMenu';
import { PANEL_TEXT, ExportTemplatesPanel, type ExportTemplatesPanelProps } from './ExportTemplatesPanel';
import { templateRows, type ExportTemplateChanges } from './exportTemplateChanges';
import { TIME_SETTINGS_TITLE, TimeSettingsPanel, type TimeSettingsPanelProps } from './TimeSettingsPanel';

/** Khung nổi của trình soạn: cấu hình thời gian, hoặc mẫu xuất file theo mục đích. */
export type EditorDockPanel = 'time' | ExportTemplatePurpose;

/** Thứ tự các nút, trên xuống dưới. */
const PURPOSES: readonly ExportTemplatePurpose[] = ['form', 'list'];

/**
 * Biểu tượng của nút theo mục đích: tờ giấy có chữ (mẫu đơn), bảng tính (mẫu danh sách đơn).
 * @param purpose  mục đích của mẫu
 * @returns        hình SVG
 */
function PurposeIcon({ purpose }: { purpose: ExportTemplatePurpose }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {purpose === 'form' ? (
        <>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </>
      ) : (
        <>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 9h18M3 15h18M9 3v18" />
        </>
      )}
    </svg>
  );
}

/** Biểu tượng đồng hồ của nút Cấu hình thời gian. */
function ClockIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

/**
 * Có thay đổi chưa lưu về mẫu của một mục đích không (thêm, đổi tên, xóa).
 * @param changes         các thay đổi chưa lưu (mọi mục đích)
 * @param savedTemplates  mẫu ở máy chủ
 * @param purpose         mục đích cần xét
 * @returns               true nếu có
 */
function hasChangesFor(changes: ExportTemplateChanges, savedTemplates: readonly ExportTemplate[], purpose: ExportTemplatePurpose): boolean {
  const savedIds = new Set(savedTemplates.filter((template) => template.purpose === purpose).map((template) => template.id));
  return (
    changes.added.some((staged) => staged.purpose === purpose) ||
    changes.removed.some((templateId) => savedIds.has(templateId)) ||
    Object.keys(changes.renamed).some((templateId) => savedIds.has(templateId))
  );
}

interface EditorDockProps {
  /** Như ExportTemplatesPanelProps, trừ purpose (mỗi nút mẫu một mục đích) */
  templates: Omit<ExportTemplatesPanelProps, 'purpose'>;
  /** Như TimeSettingsPanelProps; unsaved: có thay đổi chưa lưu */
  timeSettings: TimeSettingsPanelProps & { unsaved: boolean };
  /** Khung đang mở; null = không mở khung nào */
  openPanel: EditorDockPanel | null;
  /** Gọi khi mở khung khác hoặc đóng khung */
  onOpenPanelChange: (panel: EditorDockPanel | null) => void;
}

/** Màu nền mỗi ô: đồng hồ xám, mẫu đơn (Word) xanh dương, mẫu danh sách đơn (Excel) xanh lá. */
const TILE_COLORS: Record<EditorDockPanel, string> = { time: 'var(--muted)', form: 'var(--accent)', list: 'var(--ok)' };

/** Chữ ngắn dưới biểu tượng ở mỗi ô của thanh menu. */
const SHORT_LABELS: Record<EditorDockPanel, string> = { time: 'Thời gian', form: 'Mẫu đơn', list: 'Danh sách' };

/**
 * Nút menu nổi (ba ô: cấu hình thời gian, mẫu xuất đơn, mẫu xuất danh sách đơn) và khung nổi đang mở.
 * @param props  xem EditorDockProps
 * @returns      nút menu, thanh menu, và khung của ô đang mở
 */
export function EditorDock({ templates, timeSettings, openPanel, onOpenPanelChange }: EditorDockProps) {
  const { formTypeId, changes } = templates;
  const { unsaved: timeUnsaved, ...timePanelProps } = timeSettings;
  const savedTemplates = useExportTemplates(formTypeId ?? '', formTypeId !== null).data ?? [];

  // Bấm ô: mở khung của ô; khung đó đang mở thì đóng
  const togglePanel = (panel: EditorDockPanel) => onOpenPanelChange(openPanel === panel ? null : panel);

  // Ô Cấu hình thời gian (chấm cam khi chưa lưu), rồi mỗi mục đích mẫu một ô (số mẫu, cam khi chưa lưu)
  const items: FloatingMenuItem[] = [
    { key: 'time', label: TIME_SETTINGS_TITLE, shortLabel: SHORT_LABELS.time, icon: <ClockIcon />, color: TILE_COLORS.time, unsaved: timeUnsaved, active: openPanel === 'time', onSelect: () => togglePanel('time') },
    ...PURPOSES.map((purpose) => ({
      key: purpose,
      label: PANEL_TEXT[purpose].title,
      shortLabel: SHORT_LABELS[purpose],
      icon: <PurposeIcon purpose={purpose} />,
      color: TILE_COLORS[purpose],
      count: templateRows(savedTemplates, changes, purpose).length,
      unsaved: hasChangesFor(changes, savedTemplates, purpose),
      active: openPanel === purpose,
      onSelect: () => togglePanel(purpose),
    })),
  ];

  return (
    <FloatingMenu items={items} label="Menu trình soạn">
      {/* Khung của ô đang mở; đổi ô thì dựng lại khung mới */}
      {openPanel === 'time' && <TimeSettingsPanel {...timePanelProps} onClose={() => onOpenPanelChange(null)} />}
      {openPanel && openPanel !== 'time' && (
        <ExportTemplatesPanel key={openPanel} purpose={openPanel} {...templates} onClose={() => onOpenPanelChange(null)} />
      )}
    </FloatingMenu>
  );
}
