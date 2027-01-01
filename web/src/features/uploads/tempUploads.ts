/* Tệp đang tải lên chỗ tạm (docs/business-rules.md, mục Lưu tất cả hoặc không lưu gì), dùng chung cho mọi form gửi tệp. Làm như Quản lí công việc.
   Chọn tệp là tải ngay (useFormUploads). Bấm gửi, hết 10 giây Hoàn tác thì sendWithUploads đợi tải xong rồi gửi nội dung kèm mã tệp tạm; Hoàn tác giữ nguyên tệp tạm.
   Giữ theo từng tệp (đối tượng File) ngoài React: rời trang rồi vẫn tải tiếp, gửi lỗi rồi gửi lại thì tệp đã tải không tải lại.
   Mỗi lần tải tối đa 2 tệp, tệp sau ghi Đang chờ.
   Người dùng bỏ tệp (gỡ tệp, Bỏ thay đổi, rời trang) thì hủy lần tải đang chạy, máy chủ xóa tệp tạm ngay, không đợi tới lúc dọn quá hạn.
   Tệp tạm hết hạn (10 phút không dùng tới) mà form còn mở: withUploads tự tải lại rồi làm tiếp. */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { UPLOAD_MESSAGES } from '@ulaw/shared';
import { ApiError } from '../../api/client';
import { removeTempUpload, uploadTempFile } from '../../api/uploads';

/** Tình trạng một tệp để hiện trên dòng tệp: chưa tới lượt, đang tải (phần trăm). Tải xong, lỗi: không hiện. */
export type UploadProgress = { status: 'waiting' } | { status: 'uploading'; percent: number };

/** Một tệp đang giữ. */
interface UploadEntry {
  file: File;
  /** hiện trên dòng tệp; xong, lỗi: null */
  progress: UploadProgress | null;
  /** xong: mã tệp tạm */
  uploadId: string | null;
  /** tải lỗi (gửi lại thì tải lại) */
  failed: boolean;
  /** đợi mã tệp tạm */
  ready: Promise<string>;
  resolve: (uploadId: string) => void;
  reject: (error: unknown) => void;
  /** hủy lần tải đang chạy */
  abort: (() => void) | null;
}

/** Số tệp tải cùng lúc. */
const PARALLEL_UPLOADS = 2;

const entries = new Map<File, UploadEntry>();
const listeners = new Set<() => void>();

/** Báo các dòng tệp đang nghe. */
const notify = () => listeners.forEach((listener) => listener());

/**
 * Nghe thay đổi (useSyncExternalStore).
 * @param listener  gọi khi đổi
 * @returns         thôi nghe
 */
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Đổi tình trạng một tệp rồi báo.
 * @param entry     tệp
 * @param progress  tình trạng mới
 */
function setProgress(entry: UploadEntry, progress: UploadProgress | null) {
  entry.progress = progress;
  notify();
}

/** Bắt đầu tải các tệp đang chờ, theo thứ tự chọn, tới khi đủ số tệp tải cùng lúc. */
function startWaiting() {
  const all = [...entries.values()];
  let running = all.filter((entry) => entry.progress?.status === 'uploading').length;
  for (const entry of all) {
    if (running >= PARALLEL_UPLOADS) return;
    if (entry.progress?.status !== 'waiting') continue;
    running++;
    start(entry);
  }
}

/**
 * Tải một tệp: xong thì giữ mã, lỗi thì ghi lỗi (gửi lại thì tải lại); rồi tải tệp chờ tiếp theo.
 * @param entry  tệp
 */
function start(entry: UploadEntry) {
  const request = uploadTempFile(entry.file, (percent) => {
    if (entries.get(entry.file) === entry) setProgress(entry, { status: 'uploading', percent });
  });
  entry.abort = request.abort;
  setProgress(entry, { status: 'uploading', percent: 0 });
  request.done
    .then(
      (upload) => {
        entry.uploadId = upload.id;
        entry.resolve(upload.id);
      },
      (error: unknown) => {
        entry.failed = true;
        entry.reject(error);
      },
    )
    .finally(() => {
      entry.abort = null;
      if (entries.get(entry.file) === entry) setProgress(entry, null);
      startWaiting();
    });
}

/**
 * Giữ một tệp mới (Đang chờ).
 * @param file  tệp
 * @returns     tệp đang giữ
 */
function createEntry(file: File): UploadEntry {
  let resolve!: (uploadId: string) => void;
  let reject!: (error: unknown) => void;
  const ready = new Promise<string>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  ready.catch(() => undefined);
  return { file, progress: { status: 'waiting' }, uploadId: null, failed: false, ready, resolve, reject, abort: null };
}

/**
 * Tải các tệp lên chỗ tạm ngay (gọi lúc chọn tệp, và lúc bấm gửi để tải lại tệp đã lỗi). Tệp đang tải, đã tải thì dùng lại; tệp tải lỗi thì tải lại.
 * @param files  tệp theo thứ tự gửi
 */
export function startUploads(files: readonly File[]): void {
  for (const file of files) {
    const entry = entries.get(file);
    if (!entry || entry.failed) entries.set(file, createEntry(file));
  }
  notify();
  startWaiting();
}

/** @returns  lỗi báo tệp đã bị bỏ, cho việc đang đợi tệp đó */
const cancelledError = () => new DOMException('Đã hủy tải lên', 'AbortError');

/**
 * Bỏ các tệp: hủy lần tải đang chạy, máy chủ xóa tệp tạm đã tải. Việc đang đợi tệp (kể cả tệp chưa tới lượt tải) thì dừng với lỗi AbortError.
 * @param files  tệp
 */
export function cancelUploads(files: readonly File[]): void {
  for (const file of files) {
    const entry = entries.get(file);
    if (!entry) continue;
    entries.delete(file);
    entry.abort?.();
    entry.reject(cancelledError());
    if (entry.uploadId) removeTempUpload(entry.uploadId);
  }
  notify();
  startWaiting();
}

/**
 * Thôi giữ các tệp (đã gắn vào đơn, hoặc tệp tạm đã hết hạn): lần gửi sau tải lại.
 * @param files  tệp
 */
function forgetUploads(files: readonly File[]) {
  for (const file of files) entries.delete(file);
  notify();
}

/**
 * Làm một việc cần tệp đã ở máy chủ: đợi các tệp tải xong rồi làm. Máy chủ báo tệp tạm đã hết hạn thì tải lại rồi làm lại một lần.
 * @param files  tệp (chưa tải thì tải luôn)
 * @param task   việc cần làm, nhận mã tệp tạm theo thứ tự files
 * @returns      giá trị task trả về
 * @throws       lỗi tải lên (ApiError, câu của máy chủ) · lỗi của task · tệp bị bỏ giữa chừng: AbortError
 */
export async function withUploads<Result>(files: readonly File[], task: (uploadIds: string[]) => Promise<Result>): Promise<Result> {
  const uploadIds = await uploadedIdsOf(files);
  try {
    return await task(uploadIds);
  } catch (error) {
    if (!(error instanceof ApiError && error.message === UPLOAD_MESSAGES.gone)) throw error;
    // Người dùng đã bỏ tệp trong lúc làm: không tải lại
    if (files.some((file) => !entries.has(file))) throw cancelledError();
    // Chỉ bỏ mã đã hết hạn: việc khác cùng tệp có thể vừa tải lại xong
    forgetUploads(files.filter((file, index) => entries.get(file)?.uploadId === uploadIds[index]));
    return task(await uploadedIdsOf(files));
  }
}

/**
 * Mã tệp tạm của một tệp đã tải lên xong, không đợi, không tải.
 * @param file  tệp
 * @returns     mã; chưa tải xong, không giữ tệp này: null
 */
export function uploadedIdOf(file: File | undefined): string | null {
  return (file && entries.get(file)?.uploadId) ?? null;
}

/**
 * Tải các tệp (đang tải, đã tải thì dùng lại) và đợi xong.
 * @param files  tệp
 * @returns      mã tệp tạm theo thứ tự files
 * @throws       lỗi tải lên
 */
function uploadedIdsOf(files: readonly File[]): Promise<string[]> {
  startUploads(files);
  return Promise.all(files.map((file) => entries.get(file)!.ready));
}

/**
 * Đợi các tệp tải xong rồi gửi nội dung kèm mã tệp tạm (hết 10 giây, hoặc Ngay và luôn). Gửi xong thì thôi giữ tệp.
 * @param files  tệp theo thứ tự gửi (đã startUploads; chưa thì tải luôn)
 * @param send   gửi nội dung, nhận mã tệp tạm theo thứ tự files
 * @returns      giá trị send trả về
 * @throws       lỗi tải lên (ApiError, câu của máy chủ), lỗi của send
 */
export async function sendWithUploads<Result>(files: readonly File[], send: (uploadIds: string[]) => Promise<Result>): Promise<Result> {
  const result = await withUploads(files, send);
  forgetUploads(files);
  return result;
}

/**
 * Tình trạng tải của một tệp, để hiện trên dòng tệp.
 * @param file  tệp; không có (tệp đã ở máy chủ): null
 * @returns     Đang chờ / Đang tải (phần trăm); không tải, xong, lỗi: null
 */
export function useUploadProgress(file: File | undefined): UploadProgress | null {
  return useSyncExternalStore(subscribe, () => (file ? (entries.get(file)?.progress ?? null) : null));
}

/**
 * Giữ chỗ tạm khớp với các tệp trên một form: tệp vừa thêm vào thì tải lên ngay, tệp đã bỏ khỏi form (gỡ tệp, Bỏ thay đổi, rời trang) thì hủy tải, máy chủ xóa.
 * Đang chờ 10 giây hoặc đang gửi thì không bỏ tệp nào (lần gửi đó vẫn dùng tệp); xong lượt đó, hoặc Hoàn tác, thì bỏ các tệp đã gỡ trong lúc chờ.
 * @param files           tệp vừa chọn đang có trên form (giữ cùng mảng khi không đổi, vd useMemo)
 * @param busy            đang chờ 10 giây hoặc đang gửi
 * @param releaseOnLeave  rời form (unmount) thì bỏ luôn các tệp đang có: true khi rời là mất phần đang soạn (sửa đơn); false khi nháp còn giữ tệp (đơn mới)
 */
export function useFormUploads(files: readonly File[], busy: boolean, releaseOnLeave: boolean): void {
  const seenRef = useRef(new Set<File>());
  const busyRef = useRef(busy);

  // Tệp chưa thấy lần nào thì tải lên. Tệp đã thấy thì không tải lại ở đây: gửi xong form có thể vẽ lại với đúng các tệp vừa gắn vào đơn
  useEffect(() => {
    const added = files.filter((file) => !seenRef.current.has(file));
    added.forEach((file) => seenRef.current.add(file));
    if (added.length) startUploads(added);
  }, [files]);

  // Không bận thì bỏ các tệp đã gỡ khỏi form
  useEffect(() => {
    busyRef.current = busy;
    if (busy) return;
    const dropped = [...seenRef.current].filter((file) => !files.includes(file));
    dropped.forEach((file) => seenRef.current.delete(file));
    if (dropped.length) cancelUploads(dropped);
  }, [files, busy]);

  // Rời form lúc không bận: bỏ hết
  useEffect(() => {
    const seen = seenRef.current;
    return () => {
      if (releaseOnLeave && !busyRef.current && seen.size) cancelUploads([...seen]);
    };
  }, [releaseOnLeave]);
}
