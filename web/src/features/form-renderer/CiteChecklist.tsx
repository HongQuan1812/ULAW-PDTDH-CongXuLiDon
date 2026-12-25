/* Các thông tin cần xác minh dưới danh sách tệp của câu tải tệp (nộp đơn, sửa đơn): mỗi thông tin ✔ đã trích (kèm chữ đã ghi, tệp) / ✗ chưa trích,
   nút Trích / Sửa mở trình xem đúng tệp, ở chế độ trích thông tin đó. Thiếu thông tin nào thì lúc gửi đơn báo lỗi dưới câu hỏi (validators/forms--answers.ts). */
import { CHECK_KIND_LABEL, findCite, type FileCheck, type FileRef } from '@ulaw/shared';
import { canCiteFile } from '../file-preview/useCiteEditor';
import styles from './FormRenderer.module.css';

/**
 * @param checks  thông tin cần xác minh của câu hỏi
 * @param files   các tệp của câu trả lời
 * @param onOpen  mở trình xem tệp thứ index để trích thông tin checkId
 * @returns       danh sách thông tin
 */
export function CiteChecklist({ checks, files, onOpen }: { checks: readonly FileCheck[]; files: readonly FileRef[]; onOpen: (index: number, checkId: string) => void }) {
  // Chưa trích thì mở ở tệp đầu tiên trích được
  const firstCitable = files.findIndex((file) => canCiteFile(file.name));
  return (
    <ul className={styles.citeList} aria-label="Thông tin cần xác minh">
      <li className={styles.citeListTitle}>Thông tin cần xác minh: chỉ chỗ có từng thông tin trên tệp</li>
      {checks.map((check) => {
        const found = findCite(files, check.id);
        const openIndex = found ? found.fileIndex : firstCitable;
        return (
          <li key={check.id} className={styles.citeRow}>
            <span className={`${styles.citeMark} ${found ? styles.citeDone : styles.citeMissing}`} aria-hidden="true">
              {found ? '✔' : '✗'}
            </span>
            <span className={styles.citeMain}>
              <span className={styles.citeLabel}>
                {check.label} <span className={styles.citeText}>({CHECK_KIND_LABEL[check.kind]})</span>
              </span>
              <span className={styles.citeText}>
                {found ? `${found.cite.typedText} · ${found.file.name}` : openIndex >= 0 ? 'Chưa trích' : 'Tải lên ảnh JPG, PNG, tệp PDF hoặc Word .docx để trích'}
              </span>
            </span>
            <button
              type="button"
              className={styles.citeButton}
              disabled={openIndex < 0}
              aria-label={`${found ? 'Sửa đoạn trích' : 'Trích'} ${check.label}`}
              onClick={() => onOpen(openIndex, check.id)}
            >
              {found ? 'Sửa' : 'Trích'}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
