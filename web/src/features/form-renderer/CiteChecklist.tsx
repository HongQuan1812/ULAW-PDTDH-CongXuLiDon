/* Các mục phải trích dưới danh sách tệp (nộp đơn, sửa đơn): mỗi mục ✔ đã trích (kèm giá trị, chữ máy đọc, nhãn kết quả so) / ✗ chưa trích,
   nút Trích / Sửa mở trình xem đúng tệp, ở chế độ trích mục đó. Thiếu mục nào thì lúc gửi đơn báo lỗi (validators/forms--answers.ts). */
import { acceptedExtensionsText, type FileRules } from '@ulaw/shared';
import { CiteParts } from '../file-preview/CiteParts';
import type { CiteEditing, CiteTarget } from '../file-preview/citeTargets';
import { canCiteFile } from '../file-preview/useCiteEditor';
import styles from './FormRenderer.module.css';

/**
 * @param citing  các mục, các tệp
 * @param rules   luật nhận tệp, để nhắc đúng định dạng khi chưa có tệp trích được
 * @param onOpen  mở trình xem tệp thứ index để trích mục targetId
 * @returns       danh sách mục
 */
export function CiteChecklist({ citing: { title, targets, files }, rules, onOpen }: { citing: CiteEditing; rules: FileRules; onOpen: (index: number, targetId: string) => void }) {
  /** Tệp mở ra khi bấm nút: đã trích thì đúng tệp đó, chưa thì tệp đầu tiên trích được; không có: -1 */
  const openIndexOf = ({ found }: CiteTarget) => found?.fileIndex ?? files.findIndex((file) => canCiteFile(file.name));
  const uploadHint = `Tải lên tệp ${acceptedExtensionsText({ accept: rules.accept.filter((extension) => canCiteFile(`tep.${extension}`)) })} để trích`;

  return (
    <ul className={styles.citeList} aria-label={title}>
      <li className={styles.citeListTitle}>{title}: chỉ chỗ có từng mục trên tệp</li>
      {targets.map((target) => {
        const { id, label, heading, found } = target;
        const openIndex = openIndexOf(target);
        return (
          <li key={id} className={styles.citeItem}>
            <span className={styles.citeHead}>
              <span className={`${styles.citeMark} ${found ? styles.citeDone : styles.citeMissing}`} aria-hidden="true">
                {found ? '✔' : '✗'}
              </span>
              <span className={styles.citeLabel}>{heading}</span>
              <button type="button" className={styles.citeButton} disabled={openIndex < 0} aria-label={`${found ? 'Sửa đoạn trích' : 'Trích'} ${label}`} onClick={() => onOpen(openIndex, id)}>
                {found ? 'Sửa' : 'Trích'}
              </button>
            </span>
            <CiteParts target={target} reading={found && target.readingOf(found)} />
            {!found && <span className={styles.citeText}>{openIndex >= 0 ? 'Chưa trích' : uploadHint}</span>}
          </li>
        );
      })}
    </ul>
  );
}
