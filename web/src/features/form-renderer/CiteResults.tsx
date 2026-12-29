/* Kết quả so các mục đã trích dưới danh sách tệp, lúc xem / xử lí đơn: mỗi mục gồm từng giá trị (nhập tay,
   máy đọc, nhãn kết quả so) và chữ chưa xác định, nút Xem mở trình xem đúng tệp, đúng chỗ đã trích. */
import { CiteParts } from '../file-preview/CiteParts';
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
        const { id, label, heading, found } = target;
        return (
          <li key={id} className={styles.citeItem}>
            <span className={styles.citeHead}>
              <span className={styles.citeLabel}>{heading}</span>
              {found && (
                <button type="button" className={styles.citeButton} aria-label={`Xem ${label} trên tệp ${files[found.fileIndex]!.name}`} onClick={() => onOpen(found.fileIndex, id)}>
                  Xem
                </button>
              )}
            </span>
            <CiteParts target={target} reading={found && target.readingOf(found)} />
            {!found && <span className={styles.citeText}>Chưa trích</span>}
          </li>
        );
      })}
    </ul>
  );
}
