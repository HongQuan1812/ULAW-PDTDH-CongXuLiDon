/* Đọc chữ trong ảnh vừa chọn ở ô tải tệp. Kết quả giữ theo tệp ngoài React: rời trang rồi quay lại nháp vẫn còn chữ đã đọc. */
import type { OcrResult } from '@ulaw/shared';
import { fetchImageText } from '../../api/ocr';

const results = new WeakMap<File, OcrResult>();
let readingCount = 0;

/**
 * Đọc chữ trong một ảnh và giữ kết quả.
 * @param file  ảnh
 * @returns     chữ và độ tự tin; lỗi thì ném ApiError
 */
export async function readImageText(file: File): Promise<OcrResult> {
  readingCount++;
  try {
    const result = await fetchImageText(file);
    results.set(file, result);
    return result;
  } finally {
    readingCount--;
  }
}

/** @returns  còn ảnh nào đang đọc không (chưa gửi đơn được) */
export const isReadingImages = () => readingCount > 0;

/**
 * Chữ đã đọc của một ảnh.
 * @param file  tệp vừa chọn; tệp đã ở máy chủ: undefined
 * @returns     kết quả; chưa đọc, không phải ảnh: undefined
 */
export const imageTextOf = (file: File | undefined) => (file ? results.get(file) : undefined);
