/* Khung báo kết quả kiểm một ảnh / PDF vừa chọn: không nhận (đỏ, một nút chụp lại), hoặc đã nhận nhưng mờ, tối (vàng, hai nút). */
import type { OcrNotice } from '@ulaw/shared';
import { Button } from '../../components/Button';
import styles from './FormRenderer.module.css';

interface FileNoticeProps {
  /** Tên tệp, để biết khung nói về tệp nào khi chọn nhiều tệp */
  fileName: string;
  notice: OcrNotice;
  /** Bấm Vẫn dùng ảnh này; tệp không được nhận thì không có nút này */
  onKeep?: () => void;
  /** Bấm Chụp lại / Tải tệp khác */
  onRetake: () => void;
}

/**
 * @returns  khung màu gồm tên tệp, câu báo, các trang chưa rõ (PDF), nút
 */
export function FileNotice({ fileName, notice, onKeep, onRetake }: FileNoticeProps) {
  const { tone, title, pageLines, detail, keepLabel, retakeLabel } = notice;
  return (
    <div className={`${styles.infoBlock} ${styles.fileNotice}`} data-color={tone === 'rejected' ? 'red' : 'yellow'} role={tone === 'rejected' ? 'alert' : 'status'}>
      <p className={styles.fileNoticeName}>{fileName}</p>
      {tone === 'rejected' ? (
        <p>
          <strong>{title}</strong> {detail}
        </p>
      ) : (
        <>
          <p>
            <strong>{title}</strong>
          </p>
          {pageLines.length > 0 && (
            <ul>
              {pageLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          <p>{detail}</p>
        </>
      )}
      <div className={styles.fileNoticeActions}>
        {onKeep && <Button onClick={onKeep}>{keepLabel}</Button>}
        <Button onClick={onRetake}>{retakeLabel}</Button>
      </div>
    </div>
  );
}
