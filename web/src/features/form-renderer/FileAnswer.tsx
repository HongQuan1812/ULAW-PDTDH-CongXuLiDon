/* Ô trả lời tải tệp. Tệp vừa chọn đang tải lên chỗ tạm (bấm gửi rồi, trong 10 giây chờ) thì dòng tệp ghi Đang chờ / Đang tải lên 45%, thanh % ở đáy dòng. */
import { useCallback, useId, useState } from 'react';
import { UPLOAD_MESSAGES, acceptedExtensions, acceptedExtensionsText, fileExtLabel, formatFileSize, validateFile, type FileRef } from '@ulaw/shared';
import { FileDropZone } from '../../components/FileDropZone';
import { FilePreview } from '../file-preview/FilePreview';
import type { AnswerProps } from './answerProps';
import { keepLocalFile, readLocalFile } from './localFiles';
import { useUploadProgress } from '../uploads/tempUploads';
import { CloseIcon } from '../../components/CloseIcon';
import styles from './FormRenderer.module.css';

/** Kiểu tệp (MIME) theo đuôi tệp, để hộp chọn tệp của máy lọc đúng loại. */
const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/**
 * Đọc câu trả lời thành danh sách tệp.
 * @param answerValue  câu trả lời đã lưu
 * @returns            các tệp; câu trả lời không phải danh sách tệp thì []
 */
function readFiles(answerValue: unknown): FileRef[] {
  if (!Array.isArray(answerValue)) return [];
  return answerValue.filter(
    (file): file is FileRef => typeof file === 'object' && file !== null && 'id' in file && 'name' in file,
  );
}

/**
 * Tình trạng tải lên chỗ tạm của một tệp vừa chọn: chữ Đang chờ / Đang tải lên 45%, thanh % ở đáy dòng. Không đang tải (tệp đã ở máy chủ, chưa bấm gửi, tải xong): không hiện.
 * @param fileId  id tệp trong câu trả lời
 * @returns       chữ và thanh; không đang tải thì null
 */
function UploadState({ fileId }: { fileId: string }) {
  const progress = useUploadProgress(readLocalFile(fileId));
  if (!progress) return null;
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

/**
 * Tải tệp: bấm hoặc kéo thả vào khung để chọn; tệp sai định dạng hoặc quá dung lượng bị bỏ và báo ngay.
 * Chỉ xem: chỉ có danh sách tệp.
 * Câu trả lời lưu: các tệp (FileRef). Tệp vừa chọn giữ trong trình duyệt (localFiles.ts), bấm gửi đơn mới tải lên chỗ tạm.
 * @returns  khung chọn tệp, danh sách tệp, câu báo tệp bị bỏ
 */
export function FileAnswer({
  question,
  answerValue,
  onAnswerChange,
  readOnly,
  invalid,
  labelId,
  describedBy,
}: AnswerProps<'file'>) {
  const files = readFiles(answerValue);
  const rejectedId = useId();
  const [rejectedMessages, setRejectedMessages] = useState<string[]>([]);
  // Tệp đang xem: vị trí trong danh sách; đóng: null. Trình xem có dải tab để chuyển sang các tệp khác của câu trả lời
  const [previewedIndex, setPreviewedIndex] = useState<number | null>(null);
  const closePreview = useCallback(() => setPreviewedIndex(null), []);
  const previewedFile = previewedIndex === null ? null : (files[previewedIndex] ?? null);

  /**
   * Thêm các tệp vừa chọn: bỏ tệp sai định dạng / quá dung lượng (ghi lí do), bỏ tệp trùng tên đã có.
   * @param chosenFiles  tệp từ hộp chọn tệp hoặc kéo thả
   */
  const addFiles = (chosenFiles: FileList) => {
    const messages: string[] = [];
    const addedFiles: FileRef[] = [];
    Array.from(chosenFiles).forEach((file) => {
      const message = validateFile(question, file.name, file.size);
      if (message) messages.push(message);
      else if (![...files, ...addedFiles].some((existing) => existing.name === file.name)) addedFiles.push(keepLocalFile(file));
    });
    setRejectedMessages(messages);
    if (addedFiles.length) onAnswerChange([...files, ...addedFiles]);
  };

  /**
   * Gỡ một tệp khỏi câu trả lời.
   * @param fileId  id tệp cần gỡ
   */
  const removeFile = (fileId: string) => onAnswerChange(files.filter((file) => file.id !== fileId));

  const extensions = acceptedExtensions(question);
  const acceptAttribute = [
    ...extensions.map((extension) => `.${extension}`),
    ...extensions.map((extension) => MIME_BY_EXTENSION[extension]).filter(Boolean),
  ].join(',');

  return (
    <>
      {!readOnly && (
        <FileDropZone
          accept={acceptAttribute}
          hint={`${acceptedExtensionsText(question)} — tối đa ${question.maxMB} MB/tệp`}
          invalid={invalid}
          labelledBy={labelId}
          describedBy={[describedBy, rejectedMessages.length ? rejectedId : ''].filter(Boolean).join(' ') || undefined}
          onFiles={addFiles}
        />
      )}

      {files.length ? (
        <ul className={styles.fileList} aria-label="Các tệp đã chọn">
          {files.map((file, index) => (
            <li key={file.id}>
              <span className={styles.fileType}>{fileExtLabel(file.name)}</span>
              <button
                type="button"
                className={styles.fileName}
                title={`Xem trước ${file.name}`}
                aria-label={`Xem trước tệp ${file.name}`}
                onClick={() => setPreviewedIndex(index)}
              >
                {file.name}
              </button>
              <span className={styles.fileSize}>{formatFileSize(file.sizeBytes)}</span>
              <UploadState fileId={file.id} />
              {!readOnly && (
                <button
                  type="button"
                  className={styles.iconButton}
                  aria-label={`Gỡ tệp ${file.name}`}
                  title="Gỡ tệp"
                  onClick={() => removeFile(file.id)}
                >
                  <CloseIcon size={18} strokeWidth={1.8} />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.emptyValue}>Chưa có tệp nào.</p>
      )}

      <FilePreview
        file={previewedFile}
        tabs={previewedIndex === null ? undefined : { label: 'Các tệp đã chọn', files, index: previewedIndex, onSelect: setPreviewedIndex }}
        onClose={closePreview}
      />

      {!readOnly && rejectedMessages.length > 0 && (
        <p id={rejectedId} className={styles.error} role="alert">
          {rejectedMessages.map((message) => (
            <span key={message} className={styles.errorLine}>
              {message}
            </span>
          ))}
        </p>
      )}
    </>
  );
}
