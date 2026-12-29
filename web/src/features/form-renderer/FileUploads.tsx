/* Chỗ tải tệp và trích, dùng chung cho câu Tải tệp (FileAnswer) và khối Minh chứng dưới câu trả lời (EvidenceBlock).
   Tệp vừa chọn tải lên chỗ tạm ngay: dòng tệp ghi Đang chờ / Đang tải lên 45%, thanh % ở đáy dòng.
   Nơi phải trích: ảnh / PDF đo chất lượng chữ lúc chọn (đạt mới nhận); dưới danh sách tệp là các mục cần trích (CiteChecklist),
   trình xem tệp mở kèm bảng trích. Lúc xem đơn: dưới danh sách tệp là kết quả so các mục đó (CiteResults). */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { acceptedExtensions, acceptedExtensionsText, fileExtLabel, formatFileSize, needsOcr, OCR_MESSAGES, validateFile, type FileRules } from '@ulaw/shared';
import { ApiError } from '../../api/client';
import { CloseIcon } from '../../components/CloseIcon';
import { FileDropZone } from '../../components/FileDropZone';
import { FilePreview } from '../file-preview/FilePreview';
import type { CiteEditing } from '../file-preview/citeTargets';
import { UploadState } from '../uploads/UploadState';
import type { AnswerProps } from './answerProps';
import { CiteChecklist } from './CiteChecklist';
import { CiteResults } from './CiteResults';
import { cancelCheck, checkFile } from './fileChecking';
import { keepLocalFile, readLocalFile, type UploadedFile } from './localFiles';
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

interface FileUploadsProps<File extends UploadedFile> extends Pick<AnswerProps<'file'>, 'readOnly' | 'invalid' | 'labelId' | 'describedBy'> {
  /** Đuôi tệp, dung lượng được nhận */
  rules: FileRules;
  /** Phải trích trên tệp: ảnh / PDF đo chất lượng chữ trước khi nhận */
  needsCites: boolean;
  files: readonly File[];
  /** Thêm, gỡ tệp */
  onFilesChange: (files: File[]) => void;
  /** Phần trích; không phải trích: undefined */
  citing: CiteEditing | undefined;
}

/**
 * Tải tệp: bấm hoặc kéo thả vào khung để chọn; tệp sai định dạng hoặc quá dung lượng bị bỏ và báo ngay.
 * Ảnh / PDF ở nơi phải trích (needsOcr) được đo chất lượng chữ trước: mọi trang đạt ngưỡng mới nhận, không đạt thì yêu cầu tải lại.
 * Tệp đang đo đã có dòng riêng (chưa xem trước, chưa trích được), gỡ thì dừng tải, dừng đo.
 * Nơi phải trích: dưới danh sách tệp là các mục, bấm Trích để mở trình xem ở chế độ trích. Chỉ xem: danh sách tệp, kết quả so các mục.
 * Tệp vừa chọn giữ trong trình duyệt (localFiles.ts), trang chứa đơn tải lên chỗ tạm ngay (useFormUploads).
 * @returns  khung chọn tệp, danh sách tệp, các mục cần trích, câu báo tệp bị bỏ
 */
export function FileUploads<File extends UploadedFile>({ rules, needsCites, files, onFilesChange, citing, readOnly, invalid, labelId, describedBy }: FileUploadsProps<File>) {
  const rejectedId = useId();
  const [rejectedMessages, setRejectedMessages] = useState<string[]>([]);
  // Tệp đang xem: vị trí trong danh sách; đóng: null. Trình xem có dải tab để chuyển sang các tệp khác của câu trả lời
  const [previewedIndex, setPreviewedIndex] = useState<number | null>(null);
  // Mở trình xem từ nút Trích / Xem: mục cần trích / cần tới
  const [startTargetId, setStartTargetId] = useState<string | undefined>(undefined);
  const closePreview = useCallback(() => setPreviewedIndex(null), []);
  const previewedFile = previewedIndex === null ? null : (files[previewedIndex] ?? null);

  // Đo tệp mất vài giây, trong lúc đó danh sách tệp có thể đổi: lúc nhận tệp lấy danh sách tệp, hàm ghi mới nhất
  const latestRef = useRef({ files, onFilesChange });
  latestRef.current = { files, onFilesChange };
  const [checkingFiles, setCheckingFiles] = useState<globalThis.File[]>([]);

  // Rời trang trong lúc đo: dừng, vì tệp chưa vào danh sách
  const checkingRef = useRef(new Set<globalThis.File>());
  useEffect(() => {
    const checkingNow = checkingRef.current;
    return () => checkingNow.forEach(cancelCheck);
  }, []);

  /**
   * Thêm một tệp vào danh sách; trùng tên tệp đã có thì bỏ qua.
   * @param file  tệp đã kiểm tra
   */
  const addFile = (file: globalThis.File) => {
    const latest = latestRef.current;
    if (latest.files.some((existing) => existing.name === file.name)) return;
    latest.files = [...latest.files, keepLocalFile(file) as File];
    latest.onFilesChange([...latest.files]);
  };

  /**
   * Đo chất lượng chữ của một ảnh / PDF rồi nhận hoặc trả lại. Bị gỡ, rời trang trong lúc đo thì thôi, không báo gì.
   * @param file  tệp vừa chọn
   */
  const checkAndAdd = async (file: globalThis.File) => {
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
      const message = validateFile(rules, file.name, file.size);
      const isDuplicate = [...checkingRef.current].some((checked) => checked.name === file.name) || latestRef.current.files.some((existing) => existing.name === file.name);
      if (message) messages.push(message);
      else if (isDuplicate) return;
      else if (needsOcr(needsCites, file.name)) void checkAndAdd(file);
      else addFile(file);
    });
    setRejectedMessages(messages);
  };

  /**
   * Gỡ một tệp, kèm các đoạn trích trên tệp đó.
   * @param fileId  id tệp cần gỡ
   */
  const removeFile = (fileId: string) => onFilesChange(files.filter((file) => file.id !== fileId));

  /**
   * Mở trình xem một tệp; từ nút Trích / Xem thì kèm mục đó.
   * @param index     vị trí tệp
   * @param targetId  mục cần trích / cần tới; bấm tên tệp: undefined
   */
  const openPreview = (index: number, targetId?: string) => {
    setStartTargetId(targetId);
    setPreviewedIndex(index);
  };

  const extensions = acceptedExtensions(rules);
  const acceptAttribute = [
    ...extensions.map((extension) => `.${extension}`),
    ...extensions.map((extension) => MIME_BY_EXTENSION[extension]).filter(Boolean),
  ].join(',');

  return (
    <>
      {!readOnly && (
        <FileDropZone
          accept={acceptAttribute}
          hint={`${acceptedExtensionsText(rules)} — tối đa ${rules.maxMB} MB/tệp`}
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

      {citing && !readOnly && citing.targets.length > 0 && <CiteChecklist citing={citing} rules={rules} onOpen={openPreview} />}
      {citing && readOnly && files.length > 0 && <CiteResults citing={citing} onOpen={openPreview} />}

      <FilePreview
        file={previewedFile}
        tabs={previewedIndex === null ? undefined : { label: 'Các tệp đã chọn', files, index: previewedIndex, onSelect: setPreviewedIndex }}
        onClose={closePreview}
        citing={citing}
        startTargetId={startTargetId}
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
