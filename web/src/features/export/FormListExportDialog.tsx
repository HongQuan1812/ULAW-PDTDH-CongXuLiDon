/* Hộp "Xuất danh sách đơn" của trình soạn loại đơn, mở từ menu ⋯ ở đầu trình soạn. Hộp để chọn điều kiện:
   - Phiên bản: một phiên bản (mặc định là phiên bản đang xem) hoặc Tất cả (mỗi phiên bản một sheet, đều là bản sao cấu trúc của mẫu)
   - Ngày nộp: từ ngày nào đến ngày nào (bỏ trống = không giới hạn)
   Dưới đó là mục Bảng để lọc (không cần mẫu: app tự dựng cột, có kết quả khớp từng câu), rồi các mẫu danh sách đơn ĐÃ LƯU, mỗi mẫu một dòng tự so mã trong mẫu với câu hỏi của phiên bản được chọn (đỏ khi có mã không khớp,
   xanh khi khớp hết), rồi bấm "Xuất" ở mẫu muốn dùng. Mã nào phiên bản đó không có thì ô để trống.
   File Excel nhận về mở trong trình xem, có nút "Tải file Excel" trên thanh xem. */
import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { FILTER_TABLE_NAME, type ExportFormListRequest, type FormTypeVersion } from '@ulaw/shared';
import { checkExportTemplate, exportFilterTable, exportFormList, useExportTemplates } from '../../api/exports';
import type { DownloadedFile } from '../../api/client';
import { Button } from '../../components/Button';
import { DateInput } from '../../components/DateInput';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/Toast';
import { isIsoDate } from '../../lib/format';
import { FilePreview, type PreviewFile } from '../file-preview/FilePreview';
import { checkFailureOf, checkResultOf, type TemplateResult } from './checkResult';
import styles from './ExportButton.module.css';

/** Ghi chú trên thanh xem: bản xem chỉ có chữ trong ô, file tải về mới đủ định dạng. */
export const XLSX_PREVIEW_NOTE = 'Xem trước gần đúng · chỉ hiện chữ trong ô';

/** Giá trị ô chọn phiên bản khi xuất mọi phiên bản. */
const ALL_VERSIONS = 'all';

/** Mục đang xuất khi bấm Xuất ở Bảng để lọc (mẫu thì dùng id mẫu). */
const FILTER_TABLE_ID = 'filter-table';

/**
 * Ngày người dùng gõ có dùng được làm điều kiện không.
 * @param typedDay  chữ trong ô ngày: rỗng, ngày đủ 'YYYY-MM-DD', hoặc ngày gõ dở
 * @returns         ngày đủ thì chính ngày đó; rỗng thì null; gõ dở thì undefined
 */
function dayOf(typedDay: string): string | null | undefined {
  if (!typedDay) return null;
  return isIsoDate(typedDay) ? typedDay : undefined;
}

/** Chữ trên mục mở hộp và tiêu đề hộp. */
export const FORM_LIST_EXPORT_TITLE = 'Xuất danh sách đơn';

/** Biểu tượng bảng tính của mục "Xuất danh sách đơn". */
export const FORM_LIST_EXPORT_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 9h18M3 15h18M9 3v18" />
  </svg>
);

/** Giải thích khi rê chuột vào mục mở hộp (lúc xuất được). */
export const FORM_LIST_EXPORT_HINT = 'Chọn phiên bản, ngày nộp và cách xuất để xem, tải file Excel danh sách đơn';

/**
 * Mẫu danh sách đơn đã lưu và các phiên bản xuất được của một loại đơn (hộp xuất và mục mở hộp cùng dùng).
 * @param formTypeId  mã loại đơn; loại đơn mới chưa lưu thì null (không tải mẫu)
 * @param versions    các phiên bản đã lưu của loại đơn
 * @returns           templates: mẫu danh sách đơn · exportableVersions: phiên bản không phải Nháp, cũ trước ·
 *                    unavailableReason: lí do chưa xuất được (chỉ có bản Nháp), xuất được thì undefined
 */
export function useFormListExport(formTypeId: string | null, versions: readonly FormTypeVersion[]) {
  const templatesQuery = useExportTemplates(formTypeId ?? '', formTypeId !== null);
  const templates = (templatesQuery.data ?? []).filter((template) => template.purpose === 'list');

  // Bản nháp chưa có đơn nào nên không xuất được; các phiên bản còn lại, cũ trước
  const exportableVersions = versions.filter((version) => version.status !== 'draft').sort((first, second) => first.version - second.version);

  const unavailableReason = exportableVersions.length ? undefined : 'Chưa có phiên bản nào được mở nên chưa có đơn để xuất.';
  return { templates, exportableVersions, unavailableReason };
}

/**
 * Hộp Xuất danh sách đơn của một loại đơn. Mở hộp thì ô phiên bản đặt lại theo phiên bản đang xem.
 * @param open           đang mở hay không
 * @param onClose        gọi khi đóng hộp
 * @param formTypeId     mã loại đơn (đã lưu)
 * @param prefix         tiền tố mã đơn (để gửi kèm lúc kiểm tra mã)
 * @param versions       các phiên bản đã lưu của loại đơn
 * @param viewedVersion  phiên bản đang xem ở trình soạn: mặc định của ô chọn phiên bản
 * @returns              hộp chọn điều kiện và mẫu, trình xem file đã điền
 */
export function FormListExportDialog({
  open,
  onClose,
  formTypeId,
  prefix,
  versions,
  viewedVersion,
}: {
  open: boolean;
  onClose: () => void;
  formTypeId: string;
  prefix: string;
  versions: readonly FormTypeVersion[];
  viewedVersion: number;
}) {
  const toast = useToast();
  const { templates, exportableVersions } = useFormListExport(formTypeId, versions);
  const defaultChoice = exportableVersions.some((version) => version.version === viewedVersion) ? String(viewedVersion) : ALL_VERSIONS;

  const [versionChoice, setVersionChoice] = useState(defaultChoice);

  // Vừa mở hộp: đặt lại ô phiên bản theo phiên bản đang xem lúc bấm
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setVersionChoice(defaultChoice);
  }
  const [typedFrom, setTypedFrom] = useState('');
  const [typedTo, setTypedTo] = useState('');
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportedFile, setExportedFile] = useState<PreviewFile | null>(null);

  // Điều kiện hợp lệ: ngày gõ dở hoặc ngày bắt đầu sau ngày kết thúc thì chưa xuất được
  const submittedFrom = dayOf(typedFrom);
  const submittedTo = dayOf(typedTo);
  const dayProblem =
    submittedFrom === undefined || submittedTo === undefined
      ? 'Nhập ngày đủ dạng ngày/tháng/năm, hoặc xóa trống.'
      : submittedFrom && submittedTo && submittedFrom > submittedTo
        ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.'
        : '';

  // Các phiên bản được chọn, để đối chiếu mã theo câu hỏi của từng phiên bản
  const chosenVersions = versionChoice === ALL_VERSIONS ? exportableVersions : exportableVersions.filter((version) => String(version.version) === versionChoice);
  const checkPairs = templates.flatMap((template) => chosenVersions.map((version) => ({ template, version })));
  const checks = useQueries({
    queries: checkPairs.map(({ template, version }) => ({
      queryKey: ['export-check-form-list', formTypeId, template.id, template.uploadedAt, version.version, version.updatedAt],
      queryFn: async (): Promise<TemplateResult> => {
        try {
          const check = await checkExportTemplate(formTypeId, template.id, { name: version.name, prefix, sections: version.sections });
          return checkResultOf(check, 'phiên bản');
        } catch (error) {
          return checkFailureOf(error);
        }
      },
      enabled: open,
      staleTime: 0,
    })),
  });

  /**
   * Xuất theo cách đã chọn: xong thì đóng hộp, mở trình xem file Excel; lỗi thì báo câu máy chủ gửi.
   * @param exportId    mục đang xuất: id mẫu hoặc FILTER_TABLE_ID
   * @param exportName  tên mẫu / tên mục, hiện ở đầu trình xem
   * @param requestFile gọi máy chủ với điều kiện đã chọn
   */
  const exportWith = async (exportId: string, exportName: string, requestFile: (request: ExportFormListRequest) => Promise<DownloadedFile>) => {
    if (submittedFrom === undefined || submittedTo === undefined) return;
    setExportingId(exportId);
    try {
      const exported = await requestFile({
        version: versionChoice === ALL_VERSIONS ? ALL_VERSIONS : Number(versionChoice),
        submittedFrom,
        submittedTo,
      });
      onClose();
      setExportedFile({
        id: `export-form-list-${formTypeId}-${exportId}-${Date.now()}`,
        name: exported.fileName,
        sizeBytes: exported.content.size,
        content: exported.content,
        title: `Danh sách đơn · ${exportName}`,
        note: XLSX_PREVIEW_NOTE,
        downloadLabel: 'Tải file Excel',
      });
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), 'error');
    } finally {
      setExportingId(null);
    }
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title={FORM_LIST_EXPORT_TITLE} className={styles.dialog}>
        <div className={styles.filters}>
          <label className={styles.filterField}>
            <span>Phiên bản</span>
            <select value={versionChoice} onChange={(event) => setVersionChoice(event.target.value)}>
              <option value={ALL_VERSIONS}>Tất cả (mỗi phiên bản một sheet)</option>
              {exportableVersions.map((version) => (
                <option key={version.version} value={version.version}>
                  Phiên bản {version.version}
                </option>
              ))}
            </select>
          </label>
          <div className={styles.filterField}>
            <span>Ngày nộp</span>
            <div className={styles.dayRange}>
              <DateInput value={typedFrom} onValueChange={setTypedFrom} aria-label="Từ ngày nộp" placeholder="Từ ngày" />
              <span aria-hidden="true">–</span>
              <DateInput value={typedTo} onValueChange={setTypedTo} aria-label="Đến ngày nộp" placeholder="Đến ngày" />
            </div>
          </div>
        </div>
        {dayProblem && (
          <p className={`${styles.result} ${styles.bad}`} role="alert">
            {dayProblem}
          </p>
        )}

        <div className={styles.templateRow}>
          <div className={styles.templateInfo}>
            <b>{FILTER_TABLE_NAME}</b>
            <span>Để lọc trong Excel: mỗi câu có Nhập tay, Máy đọc, Kết quả; đơn có bảng nhiều dòng thì lặp lại mã đơn ở mỗi dòng. Không cần mẫu.</span>
          </div>
          <Button disabled={exportingId !== null || Boolean(dayProblem)} onClick={() => void exportWith(FILTER_TABLE_ID, FILTER_TABLE_NAME, (request) => exportFilterTable(formTypeId, request))}>
            {exportingId === FILTER_TABLE_ID ? 'Đang tạo…' : 'Xuất'}
          </Button>
        </div>

        <h3 className={styles.listTitle}>Theo mẫu</h3>
        <p className={styles.dialogHint}>
          {templates.length ? `Hệ thống đối chiếu mã trong mỗi mẫu với câu hỏi của ${versionChoice === ALL_VERSIONS ? 'từng phiên bản' : `phiên bản ${versionChoice}`}. Mã nào phiên bản đó không có sẽ để trống.`
            : 'Chưa có mẫu danh sách đơn. Mở nút menu ở góc phải dưới, chọn ô Danh sách, thêm file Excel rồi bấm Lưu.'}
        </p>
        <ul className={styles.templateList}>
          {templates.map((template) => (
            <li key={template.id} className={styles.templateRow}>
              <div className={styles.templateInfo}>
                <b>{template.name}</b>
                <span>{template.fileName}</span>
                {/* kết quả đối chiếu theo từng phiên bản được chọn: đỏ khi có mã không khớp, xanh khi khớp hết */}
                {checkPairs.map((pair, index) => {
                  if (pair.template.id !== template.id) return null;
                  const result = checks[index]?.data;
                  const prefixText = chosenVersions.length > 1 ? `Phiên bản ${pair.version.version}: ` : '';
                  return (
                    <p key={pair.version.version} className={`${styles.result} ${result ? (result.tone === 'bad' ? styles.bad : styles.good) : ''}`} role="status">
                      {result ? `${prefixText}${result.text}` : 'Đang đối chiếu mã…'}
                    </p>
                  );
                })}
              </div>
              <Button disabled={exportingId !== null || Boolean(dayProblem)} onClick={() => void exportWith(template.id, template.name, (request) => exportFormList(formTypeId, template.id, request))}>
                {exportingId === template.id ? 'Đang tạo…' : 'Xuất'}
              </Button>
            </li>
          ))}
        </ul>
      </Modal>

      <FilePreview file={exportedFile} onClose={() => setExportedFile(null)} />
    </>
  );
}
