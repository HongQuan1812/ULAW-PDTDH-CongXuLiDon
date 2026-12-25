/* Gọi API tệp tạm (docs/business-rules.md, mục Lưu tất cả hoặc không lưu gì): tải một tệp lên chỗ tạm có % (fetch không báo % tải lên nên dùng XMLHttpRequest), bỏ tệp tạm.
   Làm như Quản lí công việc. */
import { UPLOAD_ENDPOINTS, UPLOAD_FORM_PARTS, UPLOAD_MESSAGES, uploadPath, type TempUpload } from '@ulaw/shared';
import { ApiError, apiFetch } from './client';

/** Một lần tải đang chạy. */
export interface TempUploadRequest {
  /** xong: tệp tạm; lỗi: ApiError (mất mạng: mã 0); hủy: Error tên AbortError */
  done: Promise<TempUpload>;
  /** hủy lần tải */
  abort: () => void;
}

/**
 * Tải một tệp lên chỗ tạm.
 * @param file        tệp
 * @param onProgress  gọi mỗi khi tải thêm: phần trăm 0–100
 * @returns           lần tải
 */
export function uploadTempFile(file: File, onProgress: (percent: number) => void): TempUploadRequest {
  const request = new XMLHttpRequest();
  const done = new Promise<TempUpload>((resolve, reject) => {
    request.open('POST', `/api${UPLOAD_ENDPOINTS.uploads}`);
    request.withCredentials = true;
    request.responseType = 'json';
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(100, Math.floor((event.loaded / event.total) * 100)));
    };

    // Xong: 200 là tệp tạm; mã khác ném ApiError kèm câu của máy chủ (như apiFetch)
    request.onload = () => {
      const body = request.response as (TempUpload & { message?: string }) | null;
      if (request.status === 200 && body) resolve(body);
      else reject(new ApiError(request.status, body?.message ?? `Lỗi ${request.status}`, body));
    };
    request.onerror = () => reject(new ApiError(0, UPLOAD_MESSAGES.failed));
    request.onabort = () => reject(new DOMException('Đã hủy tải lên', 'AbortError'));

    const body = new FormData();
    body.append(UPLOAD_FORM_PARTS.file, file, file.name);
    request.send(body);
  });
  return { done, abort: () => request.abort() };
}

/**
 * Bỏ một tệp tạm (gỡ tệp, Bỏ thay đổi). Lỗi thì thôi: máy chủ tự xóa khi quá hạn.
 * @param uploadId  mã tệp tạm
 */
export function removeTempUpload(uploadId: string): void {
  apiFetch(uploadPath(uploadId), { method: 'DELETE' }).catch(() => undefined);
}
