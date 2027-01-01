/* Hộp chọn tệp cho một câu: ô Tệp mới (mở hộp chọn tệp của máy) và các tệp đã tải lên trong lá đơn này, dạng lưới ảnh (PDF: trang đầu; Word: đuôi tệp).
   Tệp câu đang làm dùng rồi, hoặc câu đó không nhận (đuôi tệp, dung lượng) thì mờ, ghi lí do. */
import { useEffect, useState } from 'react';
import { fileExtLabel, formatFileSize, previewKindOf, type FileRules } from '@ulaw/shared';
import { useFileContent } from '../../api/files';
import { AddIcon, Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { pdfThumb } from '../file-preview/pdfFile';
import { useObjectUrl } from '../file-preview/useObjectUrl';
import { whyNotReusable, type FormFile } from './formFiles';
import { LOCAL_FILE_ID_PREFIX, readLocalFile, type UploadedFile } from './localFiles';
import styles from './FilePicker.module.css';

/** Hình trang đầu của các PDF vừa chọn, để mở lại hộp không phải vẽ lại. */
const pdfThumbs = new WeakMap<Blob, Promise<Blob | null>>();

/**
 * Hình trang đầu của một PDF.
 * @param content  nội dung PDF; chưa có, hoặc tệp không phải PDF: undefined
 * @returns        ảnh; đang vẽ, không vẽ được: undefined
 */
function usePdfThumb(content: Blob | undefined): Blob | undefined {
  const [thumb, setThumb] = useState<Blob>();
  useEffect(() => {
    if (!content) return;
    let closed = false;
    const drawing = pdfThumbs.get(content) ?? pdfThumb(content);
    pdfThumbs.set(content, drawing);
    void drawing.then((drawn) => !closed && setThumb(drawn ?? undefined));
    return () => {
      closed = true;
    };
  }, [content]);
  return thumb;
}

/**
 * Hình thu nhỏ của một ảnh, hoặc trang đầu của một PDF; chưa có hình, tệp hỏng, PDF có mật khẩu thì hiện đuôi tệp.
 * @param file   tệp trong đơn: vừa chọn (lấy từ trình duyệt) hoặc đã lưu (tải từ máy chủ)
 * @param isPdf  tệp là PDF
 * @returns      thẻ <img> hoặc đuôi tệp
 */
function FileThumb({ file, isPdf }: { file: UploadedFile; isPdf: boolean }) {
  const isLocal = file.id.startsWith(LOCAL_FILE_ID_PREFIX);
  const saved = useFileContent(file.id, !isLocal);
  const content = isLocal ? readLocalFile(file.id) : saved.data;
  const pdfPicture = usePdfThumb(isPdf ? content : undefined);
  const url = useObjectUrl(isPdf ? pdfPicture : content);
  const [broken, setBroken] = useState(false);
  return url && !broken ? <img src={url} alt="" draggable={false} onError={() => setBroken(true)} /> : fileExtLabel(file.name);
}

interface FilePickerProps {
  open: boolean;
  onClose: () => void;
  /** Mọi tệp đang có trong đơn */
  formFiles: readonly FormFile[];
  /** Các tệp câu này đang dùng, đang đo */
  ownFiles: readonly Pick<UploadedFile, 'id' | 'name'>[];
  /** Luật nhận tệp của câu này */
  rules: FileRules;
  /** Bấm Tệp mới */
  onNewFile: () => void;
  /** Bấm Dùng … tệp */
  onUse: (files: FormFile[]) => void;
}

/**
 * @param props  xem FilePickerProps
 * @returns      hộp thoại; mỗi lần mở là một lần mới (chưa chọn tệp nào)
 */
export function FilePicker({ open, onClose, ...gridProps }: FilePickerProps) {
  return (
    <Modal open={open} onClose={onClose} title="Chọn tệp" className={styles.modal}>
      <FileGrid onClose={onClose} {...gridProps} />
    </Modal>
  );
}

/**
 * Lưới tệp và hai nút Bỏ, Dùng.
 * @param props  xem FilePickerProps
 * @returns      nội dung hộp chọn tệp
 */
function FileGrid({ onClose, formFiles, ownFiles, rules, onNewFile, onUse }: Omit<FilePickerProps, 'open'>) {
  const [pickedIds, setPickedIds] = useState<readonly string[]>([]);
  const tiles = formFiles.map((file) => ({ file, kind: previewKindOf(file.name), reason: whyNotReusable(file, rules, ownFiles) }));
  // Đang mở hộp mà tệp bị gỡ, hoặc vừa đo xong nên đang dùng rồi: không tính
  const pickedFiles = tiles.filter(({ file, reason }) => !reason && pickedIds.includes(file.id)).map(({ file }) => file);
  const toggle = (fileId: string) => setPickedIds((ids) => (ids.includes(fileId) ? ids.filter((id) => id !== fileId) : [...ids, fileId]));

  return (
    <>
      <ul className={styles.grid} aria-label="Tệp mới và các tệp đã tải lên trong đơn này">
        <li>
          <button type="button" className={`${styles.tile} ${styles.newTile}`} onClick={onNewFile}>
            <span className={styles.thumb}>
              <AddIcon />
            </span>
            <span className={styles.name}>Tệp mới</span>
            <span className={styles.note}>Chọn từ máy</span>
          </button>
        </li>
        {tiles.map(({ file, kind, reason }) => (
          <li key={file.id}>
            <button type="button" className={styles.tile} aria-pressed={pickedFiles.includes(file)} disabled={Boolean(reason)} title={file.name} onClick={() => toggle(file.id)}>
              <span className={styles.thumb}>{kind === 'image' || kind === 'pdf' ? <FileThumb file={file} isPdf={kind === 'pdf'} /> : fileExtLabel(file.name)}</span>
              <span className={styles.name}>{file.name}</span>
              <span className={styles.note}>{reason || `${fileExtLabel(file.name)} · ${formatFileSize(file.sizeBytes)}`}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.buttons}>
        <Button onClick={onClose}>Bỏ</Button>
        <Button variant="primary" disabled={!pickedFiles.length} onClick={() => onUse(pickedFiles)}>
          {pickedFiles.length ? `Dùng ${pickedFiles.length} tệp` : 'Dùng tệp'}
        </Button>
      </div>
    </>
  );
}
