/* Đo chất lượng chữ của tệp vừa chọn ở câu tải tệp có thông tin cần xác minh (needsOcr): tải lên chỗ tạm, máy chủ đo, đạt mới nhận tệp (mờ, tối thì nhận kèm cảnh báo).
   Nhớ các tệp đang đo ngoài React, để nút gửi đơn biết còn tệp chưa vào câu trả lời. */
import { ocrNotice, type OcrNotice } from '@ulaw/shared';
import { checkFileText } from '../../api/ocr';
import { cancelUploads, withUploads } from '../uploads/tempUploads';

/** Tệp đang tải lên / đang đo → hàm dừng đo tệp đó. */
const checking = new Map<File, () => void>();

/**
 * Đo một tệp. Không đạt, đo lỗi, hoặc bị dừng (cancelCheck) thì bỏ luôn tệp tạm; đạt thì giữ, kéo khung và gửi đơn dùng lại.
 * @param file  ảnh / PDF vừa chọn
 * @returns     khung báo không nhận hoặc cảnh báo; tệp tốt: null
 * @throws      ApiError · bị dừng: AbortError
 */
export async function checkFile(file: File): Promise<OcrNotice | null> {
  const cancelled = new Promise<never>((_, reject) => checking.set(file, () => reject(new DOMException('Đã gỡ tệp', 'AbortError'))));
  try {
    const measured = withUploads([file], ([uploadId]) => checkFileText(uploadId!));
    const notice = ocrNotice(await Promise.race([measured, cancelled]));
    if (notice?.tone === 'rejected') cancelUploads([file]);
    return notice;
  } catch (error) {
    cancelUploads([file]);
    throw error;
  } finally {
    checking.delete(file);
  }
}

/**
 * Dừng đo một tệp (gỡ tệp, rời trang): checkFile báo AbortError ngay, không đợi máy chủ. Tệp không đang đo thì bỏ qua.
 * @param file  tệp
 */
export const cancelCheck = (file: File) => checking.get(file)?.();

/** @returns  còn tệp nào đang đo không (chưa gửi đơn được) */
export const isCheckingFiles = () => checking.size > 0;
