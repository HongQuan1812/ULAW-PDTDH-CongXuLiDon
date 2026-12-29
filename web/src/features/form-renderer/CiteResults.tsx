/* Kết quả so các mục đã trích dưới danh sách tệp, lúc xem / xử lí đơn: mỗi mục gồm nhãn kết quả so,
   chữ người nộp ghi, chữ máy đọc, nút Xem mở trình xem đúng tệp, đúng chỗ đã trích. */
import { CiteParts } from '../file-preview/CiteParts';
import { CiteTexts } from '../file-preview/CiteTexts';
import type { CiteEditing } from '../file-preview/citeTargets';
import styles from './FormRenderer.module.css';

/**
 * @param citing  các mục, các tệp
 * @param onOpen  mở trình xem tệp thứ index ở đoạn trích của mục targetId
 * @returns       danh sách mục
 */
export function CiteResults({ citing: { title, targets, files }, onOpen }: { citing: CiteEditing; onOpen: (index: number, targetId: string) => void }) {
  return (
    <ul className={styles.citeList} aria-label={title}>
      <li className={styles.citeListTitle}>{title}</li>
      {targets.map((target) => {
        const { id, label, kindLabel, found } = target;
        return (
          <li key={id} className={styles.citeResult}>
            <span className={styles.citeResultHead}>
              <span className={styles.citeResultName}>
                <span className={styles.citeLabel}>
                  {label} {kindLabel && <span className={styles.citeText}>({kindLabel})</span>}
                </span>
                {found ? <CiteParts target={target} matches={target.matchesOf(found)} /> : <span className={styles.citeText}>Chưa trích</span>}
              </span>
              {found && (
                <button type="button" className={styles.citeButton} aria-label={`Xem ${label} trên tệp ${files[found.fileIndex]!.name}`} onClick={() => onOpen(found.fileIndex, id)}>
                  Xem
                </button>
              )}
            </span>
            {found && <CiteTexts cite={found} />}
          </li>
        );
      })}
    </ul>
  );
}
