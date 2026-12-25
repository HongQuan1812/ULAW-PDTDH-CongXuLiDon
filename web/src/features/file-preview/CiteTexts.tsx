/* Hai bản chữ của một đoạn trích lúc xem đơn: chữ người nộp ghi, chữ máy đọc. Dùng ở dưới ô tệp (CiteResults) và bảng trong trình xem (CitePanel). */
import { matchCite, type CheckKind, type FileCite } from '@ulaw/shared';
import styles from './CiteTexts.module.css';

/**
 * Dùng thẻ <span> vì có chỗ nằm trong nút bấm.
 * @param kind  kiểu thông tin (Chữ / Số / Ngày)
 * @param cite  đoạn trích
 * @returns     chữ người nộp, chữ máy; máy không đọc được thì chỉ có chữ người nộp
 */
export function CiteTexts({ kind, cite }: { kind: CheckKind; cite: FileCite }) {
  const versions = [{ name: 'Người nộp ghi', text: cite.typedText }];
  if (matchCite(kind, cite.machineText, cite.typedText) !== 'unread') versions.push({ name: 'Máy đọc', text: cite.machineText.trim() });
  return (
    <span className={styles.texts}>
      {versions.map((version) => (
        <span key={version.name} className={styles.version}>
          <span className={styles.name}>{version.name}</span>
          <span className={styles.text}>{version.text}</span>
        </span>
      ))}
    </span>
  );
}
