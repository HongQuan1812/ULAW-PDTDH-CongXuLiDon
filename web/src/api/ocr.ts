/* Gọi API đọc chữ trong ảnh. */
import { OCR_ENDPOINTS, UPLOAD_FORM_PARTS, type OcrResult } from '@ulaw/shared';
import { apiFetch } from './client';

/**
 * Đọc chữ trong một ảnh (máy chủ không lưu ảnh).
 * @param file  ảnh JPG / PNG
 * @returns     chữ và độ tự tin; lỗi thì ném ApiError
 */
export function fetchImageText(file: File): Promise<OcrResult> {
  const body = new FormData();
  body.append(UPLOAD_FORM_PARTS.file, file, file.name);
  return apiFetch<OcrResult>(OCR_ENDPOINTS.read, { method: 'POST', body });
}
