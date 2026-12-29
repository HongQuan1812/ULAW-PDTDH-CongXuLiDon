/* Các giá trị phải có trong khung của một mục trích, mỗi giá trị kèm nhãn kết quả so. Dùng ở danh sách dưới ô tệp và bảng trong trình xem. */
import type { EvidenceMatch } from '@ulaw/shared';
import { EvidenceMatchPill } from '../../components/StatusPill';
import type { CiteTarget } from './citeTargets';
import styles from './CiteTexts.module.css';

/**
 * Dùng thẻ <span> vì có chỗ nằm trong nút bấm.
 * @param target   mục trích
 * @param matches  kết quả so; chưa trích: null
 * @param typedTexts  chữ người nộp đang ghi; không truyền: chữ của đoạn đã lưu
 * @returns        mỗi giá trị một dòng, vd "Điểm: 8.4  Khớp" (mục một giá trị thì không ghi lại tên); câu Tải tệp: khung nhiều key thì chữ người nộp ghi cho từng key, một key thì chỉ nhãn kết quả
 */
export function CiteParts({ target, matches, typedTexts = target.found?.typedTexts }: { target: CiteTarget; matches: readonly EvidenceMatch[] | null; typedTexts?: readonly string[] }) {
  const { label, typing } = target;
  const parts = typing ? target.parts.map(({ name }, index) => ({ name, text: typedTexts?.[index] ?? '' })) : target.parts;
  // Khung nhiều key chưa trích: tên các key đã nằm ở tên mục
  if (typing && parts.length && !matches) return null;
  if (!parts.length) return matches ? <EvidenceMatchPill match={matches[0]!} /> : null;
  return (
    <span className={styles.parts}>
      {parts.map(({ name, text }, index) => {
        // Câu Chọn nhiều: giá trị chính là tên mục, không ghi lại
        const shownText = parts.length > 1 ? `${name}: ${text || '(chưa điền)'}` : text === label ? '' : text;
        return (
          (shownText || matches) && (
            <span key={index} className={styles.part}>
              {shownText && <span className={styles.text}>{shownText}</span>}
              {matches && <EvidenceMatchPill match={matches[index]!} />}
            </span>
          )
        );
      })}
    </span>
  );
}
