/* Hai bản chữ của một đoạn trích lúc xem đơn: chữ người nộp ghi, chữ máy đọc. Dùng ở dưới ô tệp (CiteResults) và bảng trong trình xem (CitePanel). */
import type { CiteRead } from './citeTargets';
import styles from './CiteTexts.module.css';

/**
 * Dùng thẻ <span> vì có chỗ nằm trong nút bấm.
 * @param cite  đoạn trích
 * @returns     chữ người nộp (mục không cần ghi thì không có), chữ máy (không đọc được thì không có)
 */
export function CiteTexts({ cite }: { cite: Pick<CiteRead, 'typedText' | 'machineText'> }) {
  const versions = [
    { name: 'Người nộp ghi', text: cite.typedText },
    { name: 'Máy đọc', text: cite.machineText.trim() },
  ].filter((version) => version.text);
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
