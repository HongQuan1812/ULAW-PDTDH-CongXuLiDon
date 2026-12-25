/* Ô trả lời tải tệp. Tệp vừa chọn tải lên chỗ tạm ngay: dòng tệp ghi Đang chờ / Đang tải lên 45%, thanh % ở đáy dòng.
   Câu có thông tin cần xác minh: ảnh / PDF đo chất lượng chữ lúc chọn (đạt mới nhận); dưới danh sách tệp là các thông tin cần trích (CiteChecklist),
   trình xem tệp mở kèm bảng trích. Lúc xem đơn: dưới danh sách tệp là kết quả so các thông tin đó (CiteResults). */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { acceptedExtensions, acceptedExtensionsText, fileExtLabel, formatFileSize, needsOcr, OCR_MESSAGES, validateFile, type FileRef } from '@ulaw/shared';
import { ApiError } from '../../api/client';
import { FileDropZone } from '../../components/FileDropZone';
import { FilePreview } from '../file-preview/FilePreview';
import type { CiteEditing } from '../file-preview/useCiteEditor';
import type { AnswerProps } from './answerProps';
import { CiteChecklist } from './CiteChecklist';
import { CiteResults } from './CiteResults';
import { cancelCheck, checkFile } from './fileChecking';
import { keepLocalFile, readLocalFile } from './localFiles';
import { UploadState } from '../uploads/UploadState';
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
 * Một dòng tệp: đuôi tệp, tên, cỡ, tình trạng tải lên, nút Gỡ.
 * @param name           tên tệp
 * @param sizeBytes      cỡ tệp
 * @param localFile      tệp vừa chọn (có tình trạng tải lên); tệp đã ở máy chủ: undefined
 * @param uploadedLabel  chữ hiện khi tải xong mà còn việc phải đợi (đang đo)
 * @param onRemove       bấm Gỡ; không gỡ được (chỉ xem): undefined
 * @param children       tên tệp (nút Xem trước, hoặc chữ thường khi chưa xem được)
 * @returns              thẻ <li>
 */
function FileRow({
  name,
  sizeBytes,
  localFile,
  uploadedLabel,
  onRemove,
  children,
}: {
  name: string;
  sizeBytes: number;
  localFile: File | undefined;
  uploadedLabel?: string;
  onRemove?: () => void;
  children: ReactNode;
}) {
  return (
    <li>
      <span className={styles.fileType}>{fileExtLabel(name)}</span>
      {children}
      <span className={styles.fileSize}>{formatFileSize(sizeBytes)}</span>
      <UploadState file={localFile} uploadedLabel={uploadedLabel} />
      {onRemove && (
        <button type="button" className={styles.iconButton} aria-label={`Gỡ tệp ${name}`} title="Gỡ tệp" onClick={onRemove}>
          <CloseIcon size={18} strokeWidth={1.8} />
        </button>
      )}
    </li>
  );
}

/**
 * Tải tệp: bấm hoặc kéo thả vào khung để chọn; tệp sai định dạng hoặc quá dung lượng bị bỏ và báo ngay.
 * Ảnh / PDF ở câu có thông tin cần xác minh (needsOcr) được đo chất lượng chữ trước: mọi trang đạt ngưỡng mới nhận, không đạt thì yêu cầu tải lại.
 * Tệp đang đo đã có dòng riêng (chưa xem trước, chưa trích được), gỡ thì dừng tải, dừng đo.
 * Câu có thông tin cần xác minh: dưới danh sách tệp là các thông tin, bấm Trích để mở trình xem ở chế độ trích; đoạn trích lưu trong FileRef.cites.
 * Chỉ xem: danh sách tệp, kết quả so các thông tin cần xác minh.
 * Câu trả lời lưu: các tệp (FileRef). Tệp vừa chọn giữ trong trình duyệt (localFiles.ts), trang chứa đơn tải lên chỗ tạm ngay (useFormUploads).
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
  // Mở trình xem từ nút Trích / Xem: thông tin cần trích / cần tới
  const [startCheckId, setStartCheckId] = useState<string | undefined>(undefined);
  const closePreview = useCallback(() => setPreviewedIndex(null), []);
  const previewedFile = previewedIndex === null ? null : (files[previewedIndex] ?? null);

  // Đo tệp mất vài giây, trong lúc đó câu trả lời có thể đổi: lúc nhận tệp lấy danh sách tệp, hàm ghi mới nhất
  const latestRef = useRef({ files, onAnswerChange });
  latestRef.current = { files, onAnswerChange };
  const [checkingFiles, setCheckingFiles] = useState<File[]>([]);

  // Rời trang trong lúc đo: dừng, vì tệp chưa vào câu trả lời
  const checkingRef = useRef(new Set<File>());
  useEffect(() => {
    const checkingNow = checkingRef.current;
    return () => checkingNow.forEach(cancelCheck);
  }, []);

  /**
   * Thêm một tệp vào câu trả lời; trùng tên tệp đã có thì bỏ qua.
   * @param file  tệp đã kiểm tra
   */
  const addFile = (file: File) => {
    const latest = latestRef.current;
    if (latest.files.some((existing) => existing.name === file.name)) return;
    latest.files = [...latest.files, keepLocalFile(file)];
    latest.onAnswerChange(latest.files);
  };

  /**
   * Đo chất lượng chữ của một ảnh / PDF rồi nhận hoặc trả lại. Bị gỡ, rời trang trong lúc đo thì thôi, không báo gì.
   * @param file  tệp vừa chọn
   */
  const checkAndAdd = async (file: File) => {
    checkingRef.current.add(file);
    setCheckingFiles([...checkingRef.current]);
    try {
      const issue = await checkFile(file);
      if (!issue) addFile(file);
      else setRejectedMessages((messages) => [...messages, OCR_MESSAGES.rejected(file.name, issue)]);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const reason = error instanceof ApiError ? error.message : OCR_MESSAGES[503];
      setRejectedMessages((messages) => [...messages, OCR_MESSAGES.failed(file.name, reason)]);
    } finally {
      checkingRef.current.delete(file);
      setCheckingFiles([...checkingRef.current]);
    }
  };

  /**
   * Thêm các tệp vừa chọn: bỏ tệp sai định dạng / quá dung lượng (ghi lí do), bỏ tệp trùng tên đã có; ảnh / PDF cần đo thì đo trước.
   * @param chosenFiles  tệp từ hộp chọn tệp hoặc kéo thả
   */
  const addFiles = (chosenFiles: FileList) => {
    const messages: string[] = [];
    Array.from(chosenFiles).forEach((file) => {
      const message = validateFile(question, file.name, file.size);
      const isDuplicate = [...checkingRef.current].some((checked) => checked.name === file.name) || latestRef.current.files.some((existing) => existing.name === file.name);
      if (message) messages.push(message);
      else if (isDuplicate) return;
      else if (needsOcr(question, file.name)) void checkAndAdd(file);
      else addFile(file);
    });
    setRejectedMessages(messages);
  };

  /**
   * Gỡ một tệp khỏi câu trả lời.
   * @param fileId  id tệp cần gỡ
   */
  const removeFile = (fileId: string) => onAnswerChange(files.filter((file) => file.id !== fileId));

  /**
   * Mở trình xem một tệp; từ nút Trích / Xem thì kèm thông tin đó.
   * @param index    vị trí tệp
   * @param checkId  thông tin cần trích / cần tới; bấm tên tệp: undefined
   */
  const openPreview = (index: number, checkId?: string) => {
    setStartCheckId(checkId);
    setPreviewedIndex(index);
  };

  // Đoạn trích minh chứng trong trình xem: chỉ câu có thông tin cần xác minh; nộp / sửa đơn thì trích được, xem đơn thì chỉ xem
  const checks = question.checks ?? [];
  const citing: CiteEditing | undefined =
    checks.length ? { checks, files, onFilesChange: readOnly ? undefined : (nextFiles) => onAnswerChange(nextFiles), startCheckId } : undefined;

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

      {files.length + checkingFiles.length ? (
        <ul className={styles.fileList} aria-label="Các tệp đã chọn">
          {files.map((file, index) => (
            <FileRow
              key={file.id}
              name={file.name}
              sizeBytes={file.sizeBytes}
              localFile={readLocalFile(file.id)}
              onRemove={readOnly ? undefined : () => removeFile(file.id)}
            >
              <button
                type="button"
                className={styles.fileName}
                title={`Xem trước ${file.name}`}
                aria-label={`Xem trước tệp ${file.name}`}
                onClick={() => openPreview(index)}
              >
                {file.name}
              </button>
            </FileRow>
          ))}
          {checkingFiles.map((file) => (
            <FileRow
              key={`${file.name}-${file.lastModified}`}
              name={file.name}
              sizeBytes={file.size}
              localFile={file}
              uploadedLabel={OCR_MESSAGES.reading}
              onRemove={() => cancelCheck(file)}
            >
              <span className={styles.checkingName}>{file.name}</span>
            </FileRow>
          ))}
        </ul>
      ) : (
        <p className={styles.emptyValue}>Chưa có tệp nào.</p>
      )}

      {citing && !readOnly && <CiteChecklist checks={checks} files={files} onOpen={openPreview} />}
      {citing && readOnly && files.length > 0 && <CiteResults checks={checks} files={files} onOpen={openPreview} />}

      <FilePreview
        file={previewedFile}
        tabs={previewedIndex === null ? undefined : { label: 'Các tệp đã chọn', files, index: previewedIndex, onSelect: setPreviewedIndex }}
        onClose={closePreview}
        citing={citing}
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
