/* Nội dung một mục trích: từng giá trị phải có (nhập tay), máy đọc được gì, nhãn kết quả so; còn giá trị máy chưa tìm ra thì chữ dư trong khung gom một dòng cuối.
   Dùng chung cho danh sách dưới ô tệp (nộp đơn, xem đơn) và bảng trong trình xem. */
import type { ReactNode } from 'react';
import type { EvidenceReading } from '@ulaw/shared';
import { EvidenceMatchPill } from '../../components/StatusPill';
import type { CitePart, CiteTarget } from './citeTargets';
import styles from './CiteParts.module.css';

/** Một dòng: nhãn dòng bên trái, chữ (và nhãn kết quả) bên phải. */
function Line({ name, text = '', children }: { name: string; text?: string; children?: ReactNode }) {
  return (
    <span className={styles.line}>
      <span className={styles.lineName}>{name}</span>
      <span className={styles.lineText}>
        {text && <span className={styles.text}>{text}</span>}
        {children}
      </span>
    </span>
  );
}

/**
 * Dùng thẻ <span> vì có chỗ nằm trong nút bấm.
 * @param target    mục trích
 * @param reading   kết quả so, chữ máy đọc; chưa trích, đang đọc: null
 * @param parts     các giá trị để hiện; bỏ trống: theo đoạn đã lưu
 * @param inputOf   ô điền của dòng Nhập tay, lúc người nộp đang mở mục này trong trình xem; bỏ trống: chỉ hiện chữ
 * @returns         mỗi giá trị một nhóm dòng (tên trùng dòng đầu của mục thì không ghi lại), rồi dòng Chưa xác định; key nào cũng nhập lúc trích mà chưa trích: không có gì
 */
export function CiteParts({ target, reading, parts = target.parts, inputOf }: { target: CiteTarget; reading: EvidenceReading | null; parts?: CitePart[]; inputOf?: (part: CitePart) => ReactNode }) {
  if (!reading && !inputOf && parts.every(({ isTyped }) => isTyped)) return null;
  return (
    <span className={styles.parts}>
      {parts.map((part, index) => {
        const { name, source, text, isTyped, input } = part;
        const read = reading?.parts[index];
        return (
          <span key={index} className={styles.part}>
            {name !== target.heading && <span className={styles.name}>{name}</span>}
            {inputOf && input ? (
              <Line name={source}>
                <span className={styles.input}>{inputOf(part)}</span>
              </Line>
            ) : (
              !(isTyped && !reading) && <Line name={source} text={text || '(chưa điền)'} />
            )}
            {read && (
              <Line name="Máy đọc" text={read.machineText}>
                <EvidenceMatchPill match={read.match} />
              </Line>
            )}
          </span>
        );
      })}
      {reading && reading.unassigned.length > 0 && <Line name="Chưa xác định" text={reading.unassigned.join(' · ')} />}
    </span>
  );
}
