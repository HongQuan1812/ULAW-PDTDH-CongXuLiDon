/* Tình trạng tải lên chỗ tạm của một tệp trên dòng tệp (ô tệp của đơn, mẫu xuất file): chữ Đang chờ / Đang tải lên 45%, thanh % ở đáy dòng.
   Dòng chứa cần position:relative để thanh nằm sát đáy dòng. */
import { UPLOAD_MESSAGES } from '@ulaw/shared';
import { useUploadProgress } from './tempUploads';
import styles from './UploadState.module.css';

/**
 * Tình trạng tải lên chỗ tạm của một tệp vừa chọn. Không đang tải (tệp đã ở máy chủ, tải xong): chỉ hiện uploadedLabel, không có thì không hiện gì.
 * @param file           tệp vừa chọn; không có (tệp đã ở máy chủ) thì undefined
 * @param uploadedLabel  chữ hiện khi đã tải xong mà còn việc phải đợi (vd đang kiểm tra chữ)
 * @returns              chữ và thanh; không có gì để hiện thì null
 */
export function UploadState({ file, uploadedLabel }: { file: File | undefined; uploadedLabel?: string }) {
  const progress = useUploadProgress(file);
  if (!progress) return uploadedLabel ? <span className={styles.uploadLabel}>{uploadedLabel}</span> : null;
  const percent = progress.status === 'uploading' ? progress.percent : 0;
  return (
    <>
      <span className={styles.uploadLabel}>{progress.status === 'uploading' ? UPLOAD_MESSAGES.progress(percent) : UPLOAD_MESSAGES.waiting}</span>
      <span className={styles.uploadBar} role="progressbar" aria-label={`Tải lên ${percent}%`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${percent}%` }} />
      </span>
    </>
  );
}
