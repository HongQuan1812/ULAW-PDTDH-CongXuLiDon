/* Chỗ tải tệp và trích, dùng chung cho câu Tải tệp (FileAnswer) và khối Minh chứng dưới câu trả lời (EvidenceBlock).
   Tệp vừa chọn tải lên chỗ tạm ngay: dòng tệp ghi Đang chờ / Đang tải lên 45%, thanh % ở đáy dòng.
   Bấm khung chọn tệp mà đơn đã có tệp thì hiện hộp FilePicker: lấy lại tệp của câu khác, hoặc Tệp mới.
   Nơi phải trích: ảnh / PDF đo chất lượng chữ lúc chọn (đạt mới nhận); dưới danh sách tệp là các mục cần trích (CiteChecklist),
   trình xem tệp mở kèm bảng trích. Lúc xem đơn: dưới danh sách tệp là kết quả so các mục đó (CiteResults). */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { acceptedExtensions, acceptedExtensionsText, fileExtLabel, formatFileSize, needsOcr, OCR_MESSAGES, validateFile, type FileRules, type OcrNotice } from '@ulaw/shared';
import { ApiError } from '../../api/client';
import { CloseIcon } from '../../components/CloseIcon';
import { FileDropZone, type FileDropZoneHandle } from '../../components/FileDropZone';
import { FilePreview } from '../file-preview/FilePreview';
import type { CiteEditing } from '../file-preview/citeTargets';
import { cancelUploads } from '../uploads/tempUploads';
import { UploadState } from '../uploads/UploadState';
import type { AnswerProps } from './answerProps';
import { CiteChecklist } from './CiteChecklist';
import { CiteResults } from './CiteResults';
import { checkFile } from './fileChecking';
import { FileNotice } from './FileNotice';
import { FilePicker } from './FilePicker';
import { useFormFiles, type FormFile } from './formFiles';
import { fetchFileContent } from '../../api/files';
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

/** Khung báo của một tệp đã kiểm. */
interface CheckedNotice {
  fileName: string;
  notice: OcrNotice;
  /** Id tệp đã nhận kèm cảnh báo; tệp không được nhận: null */
  fileId: string | null;
}

/** Một tệp đang đo, chưa vào danh sách. */
interface PendingFile {
  /** id tệp trong đơn (lấy lại từ câu khác); tệp vừa chọn: id riêng của dòng */
  id: string;
  name: string;
  sizeBytes: number;
  /** tệp trong trình duyệt, để hiện tình trạng tải lên; tệp đã ở máy chủ: undefined */
  localFile: globalThis.File | undefined;
  /** gỡ tệp, rời trang: dừng đo */
  stop: AbortController;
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
 * Tải tệp: bấm vào khung để lấy tệp đã tải ở câu khác hoặc chọn tệp mới (đơn chưa có tệp nào thì chọn tệp mới luôn), hoặc kéo thả tệp mới vào; tệp sai định dạng hoặc quá dung lượng bị bỏ và báo ngay.
 * Ảnh / PDF ở nơi phải trích (needsOcr) được đo chất lượng chữ trước: mọi trang đạt ngưỡng mới nhận, không đạt thì yêu cầu tải lại; mờ, tối thì nhận kèm cảnh báo.
 * Tệp đang đo đã có dòng riêng (chưa xem trước, chưa trích được), gỡ thì dừng tải, dừng đo.
 * Nơi phải trích: dưới danh sách tệp là các mục, bấm Trích để mở trình xem ở chế độ trích. Chỉ xem: danh sách tệp, kết quả so các mục.
 * Lấy lại tệp của câu khác: chỉ lấy tệp, không lấy đoạn trích; tệp chưa đo mà câu này phải trích thì đo trước. Gỡ ở câu này thì câu khác vẫn còn.
 * Tệp vừa chọn giữ trong trình duyệt (localFiles.ts), trang chứa đơn tải lên chỗ tạm ngay (useFormUploads).
 * @returns  khung chọn tệp, danh sách tệp, các mục cần trích, câu báo tệp bị bỏ
 */
export function FileUploads<File extends UploadedFile>({ rules, needsCites, files, onFilesChange, citing, readOnly, invalid, labelId, describedBy }: FileUploadsProps<File>) {
  const rejectedId = useId();
  const [rejectedMessages, setRejectedMessages] = useState<string[]>([]);
  // Khung báo không nhận / cảnh báo; tệp bị cảnh báo mà đã gỡ thì khung của nó cũng ẩn
  const [notices, setNotices] = useState<CheckedNotice[]>([]);
  const shownNotices = notices.filter(({ fileId }) => fileId === null || files.some((file) => file.id === fileId));
  const dropZoneRef = useRef<FileDropZoneHandle>(null);
  // Tệp đang xem: vị trí trong danh sách; đóng: null. Trình xem có dải tab để chuyển sang các tệp khác của câu trả lời
  const [previewedIndex, setPreviewedIndex] = useState<number | null>(null);
  // Mở trình xem từ nút Trích / Xem: mục cần trích / cần tới
  const [startTargetId, setStartTargetId] = useState<string | undefined>(undefined);
  const closePreview = useCallback(() => setPreviewedIndex(null), []);
  const previewedFile = previewedIndex === null ? null : (files[previewedIndex] ?? null);

  // Đo tệp mất vài giây, trong lúc đó danh sách tệp có thể đổi: lúc nhận tệp lấy danh sách tệp, hàm ghi mới nhất
  const latestRef = useRef({ files, onFilesChange });
  latestRef.current = { files, onFilesChange };
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);

  // Rời trang trong lúc đo: dừng, vì tệp chưa vào danh sách
  const pendingRef = useRef(new Set<PendingFile>());
  useEffect(() => {
    const pendingNow = pendingRef.current;
    return () => pendingNow.forEach(({ stop }) => stop.abort());
  }, []);

  // Hộp chọn tệp: các tệp đang có trong đơn
  const formFiles = useFormFiles();
  const [picking, setPicking] = useState(false);

  /**
   * Thêm một tệp vào danh sách; trùng tên tệp đã có thì bỏ qua.
   * @param name      tên tệp
   * @param takeFile  lấy tệp để thêm, chỉ gọi khi không trùng tên
   * @returns         id tệp trong danh sách; trùng tên: null
   */
  const addFile = (name: string, takeFile: () => UploadedFile) => {
    const latest = latestRef.current;
    if (latest.files.some((existing) => existing.name === name)) return null;
    const added = takeFile() as File;
    latest.files = [...latest.files, added];
    latest.onFilesChange([...latest.files]);
    return added.id;
  };

  /**
   * Đo chất lượng chữ của một ảnh / PDF rồi nhận hoặc trả lại. Bị gỡ, rời trang trong lúc đo thì thôi, không báo gì.
   * @param file      tệp, hiện thành một dòng trong lúc đo
   * @param measure   đo tệp, dừng được bằng signal
   * @param takeFile  lấy tệp để thêm vào danh sách khi đạt
   */
  const checkAndAdd = async (file: Omit<PendingFile, 'stop'>, measure: (signal: AbortSignal) => Promise<OcrNotice | null>, takeFile: () => UploadedFile) => {
    const pending = { ...file, stop: new AbortController() };
    pendingRef.current.add(pending);
    setPendingFiles([...pendingRef.current]);
    try {
      const notice = await measure(pending.stop.signal);
      const fileId = notice?.tone === 'rejected' ? null : addFile(file.name, takeFile);
      if (notice) setNotices((current) => [...current, { fileName: file.name, notice, fileId }]);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const reason = error instanceof ApiError ? error.message : OCR_MESSAGES[503];
      setRejectedMessages((messages) => [...messages, OCR_MESSAGES.failed(file.name, reason)]);
    } finally {
      pendingRef.current.delete(pending);
      setPendingFiles([...pendingRef.current]);
    }
  };

  /** Tên tệp này đã có ở câu (kể cả đang đo) chưa. */
  const hasName = (name: string) => [...pendingRef.current, ...latestRef.current.files].some((existing) => existing.name === name);

  /** Bỏ các khung báo tệp không được nhận của lần chọn trước, giữ cảnh báo của tệp đang có. */
  const clearRejections = (messages: string[] = []) => {
    setRejectedMessages(messages);
    setNotices((current) => current.filter(({ fileId }) => fileId !== null));
  };

  /**
   * Thêm các tệp vừa chọn: bỏ tệp sai định dạng / quá dung lượng (ghi lí do), bỏ tệp trùng tên đã có; ảnh / PDF cần đo thì đo trước.
   * @param chosenFiles  tệp từ hộp chọn tệp hoặc kéo thả
   */
  const addFiles = (chosenFiles: FileList) => {
    const messages: string[] = [];
    Array.from(chosenFiles).forEach((file) => {
      const message = validateFile(rules, file.name, file.size);
      const takeFile = () => keepLocalFile(file);
      if (message) messages.push(message);
      else if (hasName(file.name)) return;
      else if (needsOcr(needsCites, file.name)) {
        void checkAndAdd({ id: crypto.randomUUID(), name: file.name, sizeBytes: file.size, localFile: file }, (signal) => checkFile(file, signal), takeFile);
      } else addFile(file.name, takeFile);
    });
    clearRejections(messages);
  };

  /**
   * Lấy lại các tệp đã tải ở câu khác. Câu này phải trích mà tệp chưa đo thì đo trước.
   * @param chosenFiles  tệp chọn trong hộp chọn tệp
   */
  const reuseFiles = (chosenFiles: readonly FormFile[]) => {
    setPicking(false);
    clearRejections();
    chosenFiles.forEach(({ measured, ...file }) => {
      if (hasName(file.name)) return;
      const takeFile = () => file;
      if (measured || !needsOcr(needsCites, file.name)) {
        addFile(file.name, takeFile);
        return;
      }

      // Tệp vừa chọn: đo luôn tệp tạm của nó. Tệp đã lưu ở máy chủ: đo trên một bản chép ở chỗ tạm, đo xong bỏ
      const localFile = readLocalFile(file.id);
      const measureSaved = async (signal: AbortSignal) => {
        const copy = new globalThis.File([await fetchFileContent(file.id)], file.name);
        const notice = await checkFile(copy, signal);
        cancelUploads([copy]);
        return notice;
      };
      void checkAndAdd({ ...file, localFile }, localFile ? (signal) => checkFile(localFile, signal, true) : measureSaved, takeFile);
    });
  };

  /**
   * Chụp lại: mở hộp chọn tệp. Chọn được tệp hợp lệ mới bỏ tệp cũ, nên đóng hộp thì tệp cũ còn nguyên.
   * @param fileId  tệp cũ đã nhận kèm cảnh báo; tệp cũ không được nhận: null
   */
  const retakeFile = (fileId: string | null) =>
    dropZoneRef.current?.openPicker((chosenFiles) => {
      const latest = latestRef.current;
      const hasValidFile = Array.from(chosenFiles).some((file) => !validateFile(rules, file.name, file.size));
      if (fileId && hasValidFile) {
        latest.files = latest.files.filter((file) => file.id !== fileId);
        latest.onFilesChange([...latest.files]);
      }
      addFiles(chosenFiles);
    });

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
          ref={dropZoneRef}
          accept={acceptAttribute}
          hint={`${acceptedExtensionsText(rules)} — tối đa ${rules.maxMB} MB/tệp`}
          invalid={invalid}
          labelledBy={labelId}
          describedBy={[describedBy, rejectedMessages.length ? rejectedId : ''].filter(Boolean).join(' ') || undefined}
          onFiles={addFiles}
          onPress={formFiles.length ? () => setPicking(true) : undefined}
        />
      )}

      {!readOnly && (
        <FilePicker
          open={picking}
          onClose={() => setPicking(false)}
          formFiles={formFiles}
          ownFiles={[...files, ...pendingFiles]}
          rules={rules}
          onNewFile={() =>
            dropZoneRef.current?.openPicker((chosenFiles) => {
              setPicking(false);
              addFiles(chosenFiles);
            })
          }
          onUse={reuseFiles}
        />
      )}

      {files.length + pendingFiles.length ? (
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
          {pendingFiles.map((file) => (
            <FileRow
              key={file.id}
              name={file.name}
              sizeBytes={file.sizeBytes}
              localFile={file.localFile}
              uploadedLabel={OCR_MESSAGES.reading}
              onRemove={() => file.stop.abort()}
            >
              <span className={styles.checkingName}>{file.name}</span>
            </FileRow>
          ))}
        </ul>
      ) : (
        <p className={styles.emptyValue}>Chưa có tệp nào.</p>
      )}

      {!readOnly &&
        shownNotices.map((checked) => (
          <FileNotice
            key={`${checked.fileId}-${checked.fileName}`}
            fileName={checked.fileName}
            notice={checked.notice}
            onKeep={checked.fileId ? () => setNotices((current) => current.filter((other) => other !== checked)) : undefined}
            onRetake={() => retakeFile(checked.fileId)}
          />
        ))}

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
