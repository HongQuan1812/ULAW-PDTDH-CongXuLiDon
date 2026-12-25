/* Đo chất lượng chữ của tệp vừa chọn ở câu tải tệp có thông tin cần xác minh (needsOcr): tải lên chỗ tạm, máy chủ đo, đạt mới nhận tệp.
   Đếm số tệp đang đo ngoài React, để nút gửi đơn biết còn tệp chưa vào câu trả lời. */
import { ocrFileIssue, type OcrFileIssue } from '@ulaw/shared';
import { checkFileText } from '../../api/ocr';
import { cancelUploads, withUploads } from '../uploads/tempUploads';

let checkingCount = 0;

/**
 * Đo một tệp. Không đạt, hoặc đo lỗi thì bỏ luôn tệp tạm; đạt thì giữ, kéo khung và gửi đơn dùng lại.
 * @param file  ảnh / PDF vừa chọn
 * @returns     trang đầu tiên không đạt; mọi trang đạt: null. Lỗi thì ném ApiError
 */
export async function checkFile(file: File): Promise<OcrFileIssue | null> {
  checkingCount++;
  try {
    const issue = ocrFileIssue(await withUploads([file], ([uploadId]) => checkFileText(uploadId!)));
    if (issue) cancelUploads([file]);
    return issue;
  } catch (error) {
    cancelUploads([file]);
    throw error;
  } finally {
    checkingCount--;
  }
}

/** @returns  còn tệp nào đang đo không (chưa gửi đơn được) */
export const isCheckingFiles = () => checkingCount > 0;
