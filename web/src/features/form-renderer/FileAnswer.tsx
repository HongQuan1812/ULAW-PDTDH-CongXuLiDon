/* Ô trả lời tải tệp. Tệp vừa chọn đang tải lên chỗ tạm (bấm gửi rồi, trong 10 giây chờ) thì dòng tệp ghi Đang chờ / Đang tải lên 45%, thanh % ở đáy dòng. */
import { useCallback, useId, useRef, useState } from 'react';
import { acceptedExtensions, acceptedExtensionsText, fileExtLabel, formatFileSize, needsOcr, OCR_MESSAGES, OCR_MIN, ocrIssue, validateFile, type FileRef, type OcrResult } from '@ulaw/shared';
import { ApiError } from '../../api/client';
import { FileDropZone } from '../../components/FileDropZone';
import { FilePreview } from '../file-preview/FilePreview';
import type { AnswerProps } from './answerProps';
import { imageTextOf, readImageText } from './imageReading';
import { keepLocalFile, readLocalFile } from './localFiles';
import { UploadState } from '../uploads/UploadState';
import { useMountedRef } from '../../lib/useMountedRef';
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
 * Chữ đọc được trong một ảnh, kèm các số đo, trường dữ liệu tách được.
 * @param fileName  tên ảnh
 * @param result    kết quả đọc
 * @returns         khối chữ
 */
function ImageText({ fileName, result }: { fileName: string; result: OcrResult }) {
  const { fields, tables } = result.data;
  return (
    <div className={styles.imageText}>
      <strong>{OCR_MESSAGES.resultTitle(fileName)}</strong>
      <span>{OCR_MESSAGES.scores(result)}</span>
      <pre>{result.text || OCR_MESSAGES.noText}</pre>
      {fields.length > 0 && (
        <>
          <strong>{OCR_MESSAGES.fieldsTitle}</strong>
          <dl>
            {fields.map(({ key, value, confidence }, index) => (
              <div key={index}>
                <dt>{key}</dt>
                <dd>
                  {value || OCR_MESSAGES.emptyValue}
                  {confidence < OCR_MIN.confidence && <em> ({OCR_MESSAGES.checkAgain})</em>}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {tables.length > 0 && <span>{OCR_MESSAGES.tables(tables)}</span>}
    </div>
  );
}

/**
 * Tải tệp: bấm hoặc kéo thả vào khung để chọn; tệp sai định dạng hoặc quá dung lượng bị bỏ và báo ngay.
 * Ảnh giấy tờ (needsOcr) được đọc chữ trước: đạt các ngưỡng (ocrIssue) mới nhận, không đạt thì yêu cầu tải lại; chữ đọc được hiện dưới danh sách tệp.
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

  // Đọc ảnh mất vài giây, trong lúc đó câu trả lời có thể đổi: lúc nhận ảnh lấy danh sách tệp, hàm ghi mới nhất
  const latestRef = useRef({ files, onAnswerChange });
  latestRef.current = { files, onAnswerChange };
  const mountedRef = useMountedRef();
  const [readingNames, setReadingNames] = useState<string[]>([]);
  // Ảnh bị trả lại ở lần chọn gần nhất, kèm chữ đọc được
  const [unclearImages, setUnclearImages] = useState<{ fileName: string; result: OcrResult }[]>([]);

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
   * Đọc chữ trong một ảnh rồi nhận hoặc trả lại. Rời trang trong lúc đọc thì bỏ ảnh.
   * @param file  ảnh vừa chọn
   */
  const checkImage = async (file: File) => {
    setReadingNames((names) => [...names, file.name]);
    try {
      const result = await readImageText(file);
      if (!mountedRef.current) return;
      const issue = ocrIssue(result);
      if (!issue) addFile(file);
      else {
        setRejectedMessages((messages) => [...messages, OCR_MESSAGES.rejected(file.name, issue)]);
        setUnclearImages((images) => [...images, { fileName: file.name, result }]);
      }
    } catch (error) {
      const reason = error instanceof ApiError ? error.message : OCR_MESSAGES[503];
      setRejectedMessages((messages) => [...messages, OCR_MESSAGES.failed(file.name, reason)]);
    } finally {
      setReadingNames((names) => names.filter((name) => name !== file.name));
    }
  };

  /**
   * Thêm các tệp vừa chọn: bỏ tệp sai định dạng / quá dung lượng (ghi lí do), bỏ tệp trùng tên đã có; ảnh giấy tờ thì đọc chữ trước.
   * @param chosenFiles  tệp từ hộp chọn tệp hoặc kéo thả
   */
  const addFiles = (chosenFiles: FileList) => {
    const messages: string[] = [];
    setUnclearImages([]);
    Array.from(chosenFiles).forEach((file) => {
      const message = validateFile(question, file.name, file.size);
      const isDuplicate = readingNames.includes(file.name) || latestRef.current.files.some((existing) => existing.name === file.name);
      if (message) messages.push(message);
      else if (isDuplicate) return;
      else if (needsOcr(question, file.name)) void checkImage(file);
      else addFile(file);
    });
    setRejectedMessages(messages);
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
              <UploadState file={readLocalFile(file.id)} />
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

      {readingNames.length > 0 && (
        <p className={styles.emptyValue} role="status">
          {readingNames.map((name) => (
            <span key={name} className={styles.errorLine}>
              {OCR_MESSAGES.reading(name)}
            </span>
          ))}
        </p>
      )}
      {files.map((file) => {
        const result = imageTextOf(readLocalFile(file.id));
        return result && <ImageText key={file.id} fileName={file.name} result={result} />;
      })}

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
      {unclearImages.map(({ fileName, result }) => (
        <ImageText key={fileName} fileName={fileName} result={result} />
      ))}
    </>
  );
}
