/* Kết quả so các thông tin cần xác minh dưới danh sách tệp, lúc xem / xử lí đơn: mỗi thông tin gồm nhãn Khớp / Lệch / Không đọc được,
   chữ người nộp ghi, chữ máy đọc, nút Xem mở trình xem đúng tệp, đúng chỗ đã trích. */
import { CHECK_KIND_LABEL, findCite, type FileCheck, type FileRef } from '@ulaw/shared';
import { CiteMatchPill } from '../../components/StatusPill';
import { CiteTexts } from '../file-preview/CiteTexts';
import styles from './FormRenderer.module.css';

/**
 * @param checks  thông tin cần xác minh của câu hỏi
 * @param files   các tệp của câu trả lời
 * @param onOpen  mở trình xem tệp thứ index ở đoạn trích của thông tin checkId
 * @returns       danh sách thông tin
 */
export function CiteResults({ checks, files, onOpen }: { checks: readonly FileCheck[]; files: readonly FileRef[]; onOpen: (index: number, checkId: string) => void }) {
  return (
    <ul className={styles.citeList} aria-label="Thông tin cần xác minh">
      <li className={styles.citeListTitle}>Thông tin cần xác minh</li>
      {checks.map((check) => {
        const found = findCite(files, check.id);
        return (
          <li key={check.id} className={styles.citeResult}>
            <span className={styles.citeResultHead}>
              <span className={styles.citeResultName}>
                <span className={styles.citeLabel}>
                  {check.label} <span className={styles.citeText}>({CHECK_KIND_LABEL[check.kind]})</span>
                </span>
                {found ? <CiteMatchPill kind={check.kind} cite={found.cite} /> : <span className={styles.citeText}>Chưa trích</span>}
              </span>
              {found && (
                <button type="button" className={styles.citeButton} aria-label={`Xem ${check.label} trên tệp ${found.file.name}`} onClick={() => onOpen(found.fileIndex, check.id)}>
                  Xem
                </button>
              )}
            </span>
            {found && <CiteTexts kind={check.kind} cite={found.cite} />}
          </li>
        );
      })}
    </ul>
  );
}
