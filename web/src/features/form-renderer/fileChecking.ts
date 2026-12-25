/* Đo chất lượng chữ của tệp vừa chọn ở câu tải tệp có thông tin cần xác minh (needsOcr): đạt mới nhận tệp.
   Đếm số tệp đang đo ngoài React, để nút gửi đơn biết còn tệp chưa vào câu trả lời. */
import { ocrFileIssue, type OcrFileIssue } from '@ulaw/shared';
import { checkFileText } from '../../api/ocr';

let checkingCount = 0;

/**
 * Đo một tệp.
 * @param file  ảnh / PDF vừa chọn
 * @returns     trang đầu tiên không đạt; mọi trang đạt: null. Lỗi thì ném ApiError
 */
export async function checkFile(file: File): Promise<OcrFileIssue | null> {
  checkingCount++;
  try {
    return ocrFileIssue(await checkFileText(file, file.name));
  } finally {
    checkingCount--;
  }
}

/** @returns  còn tệp nào đang đo không (chưa gửi đơn được) */
export const isCheckingFiles = () => checkingCount > 0;
