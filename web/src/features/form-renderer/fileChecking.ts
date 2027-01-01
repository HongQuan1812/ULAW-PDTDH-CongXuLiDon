/* Đo chất lượng chữ của tệp ở nơi phải trích (needsOcr): tải lên chỗ tạm, máy chủ đo, đạt mới nhận tệp (mờ, tối thì nhận kèm cảnh báo).
   Đếm các lần đo đang chạy ngoài React, để nút gửi đơn biết còn tệp chưa vào câu trả lời. */
import { ocrNotice, type OcrNotice } from '@ulaw/shared';
import { checkFileText } from '../../api/ocr';
import { cancelUploads, withUploads } from '../uploads/tempUploads';

/** Số lần đo đang chạy. */
let checkingCount = 0;

/**
 * Đo một tệp. Tệp vừa chọn mà không đạt, đo lỗi, hoặc bị dừng thì bỏ luôn tệp tạm; đạt thì giữ, kéo khung và gửi đơn dùng lại.
 * @param file          ảnh / PDF
 * @param signal        dừng đo (gỡ tệp, rời trang): báo AbortError ngay, không đợi máy chủ
 * @param usedInForm    câu khác của đơn đang dùng chính tệp này: không bao giờ bỏ tệp tạm
 * @returns             khung báo không nhận hoặc cảnh báo; tệp tốt: null
 * @throws              ApiError · bị dừng: AbortError
 */
export async function checkFile(file: File, signal: AbortSignal, usedInForm = false): Promise<OcrNotice | null> {
  const dropUpload = () => {
    if (!usedInForm) cancelUploads([file]);
  };
  const stopped = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('Đã gỡ tệp', 'AbortError')), { once: true }));
  checkingCount++;
  try {
    signal.throwIfAborted();
    const measured = withUploads([file], ([uploadId]) => checkFileText(uploadId!));
    const notice = ocrNotice(await Promise.race([measured, stopped]));
    if (notice?.tone === 'rejected') dropUpload();
    return notice;
  } catch (error) {
    dropUpload();
    throw error;
  } finally {
    checkingCount--;
  }
}

/** @returns  còn tệp nào đang đo không (chưa gửi đơn được) */
export const isCheckingFiles = () => checkingCount > 0;
