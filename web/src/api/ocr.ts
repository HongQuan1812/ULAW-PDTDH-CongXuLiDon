/* Gọi API đọc chữ trong tệp (đoạn trích minh chứng): đo chất lượng lúc chọn tệp, đọc chữ trong khung người nộp kéo. Máy chủ không lưu tệp. */
import { OCR_ENDPOINTS, OCR_REGION_PART, UPLOAD_FORM_PARTS, type OcrCheckResult, type OcrRegionRequest, type OcrRegionResult } from '@ulaw/shared';
import { apiFetch } from './client';

/**
 * Đo chất lượng chữ của một ảnh / PDF.
 * @param content   nội dung tệp
 * @param fileName  tên tệp
 * @returns         số đo các trang đã đo; lỗi thì ném ApiError
 */
export function checkFileText(content: Blob, fileName: string): Promise<OcrCheckResult> {
  const body = new FormData();
  body.append(UPLOAD_FORM_PARTS.file, content, fileName);
  return apiFetch<OcrCheckResult>(OCR_ENDPOINTS.check, { method: 'POST', body });
}

/**
 * Đọc chữ trong một khung trên ảnh / trang scan của PDF.
 * @param content   nội dung tệp
 * @param fileName  tên tệp
 * @param region    trang, khung, góc xoay
 * @returns         chữ trong khung; không đọc được chữ nào: ''; lỗi thì ném ApiError
 */
export async function readRegionText(content: Blob, fileName: string, region: OcrRegionRequest): Promise<string> {
  const body = new FormData();
  body.append(UPLOAD_FORM_PARTS.file, content, fileName);
  body.append(OCR_REGION_PART, JSON.stringify(region));
  return (await apiFetch<OcrRegionResult>(OCR_ENDPOINTS.region, { method: 'POST', body })).text;
}
