/* Gọi API đọc chữ trong tệp (đoạn trích minh chứng): đo chất lượng lúc chọn tệp, đọc chữ trong khung người nộp kéo. Chỉ gửi mã tệp, tệp đã ở máy chủ. */
import { OCR_ENDPOINTS, type OcrCheckRequest, type OcrCheckResult, type OcrRegionRequest, type OcrRegionResult } from '@ulaw/shared';
import { apiFetch } from './client';

/**
 * Đo chất lượng chữ của một ảnh / PDF đã tải lên chỗ tạm.
 * @param uploadId  mã tệp tạm
 * @returns         số đo các trang đã đo; lỗi thì ném ApiError
 */
export function checkFileText(uploadId: string): Promise<OcrCheckResult> {
  const body: OcrCheckRequest = { uploadId };
  return apiFetch<OcrCheckResult>(OCR_ENDPOINTS.check, { method: 'POST', body: JSON.stringify(body) });
}

/**
 * Đọc chữ trong một khung trên ảnh / trang scan của PDF.
 * @param regionRequest  tệp (tệp tạm, hoặc tệp của đơn đang sửa), trang, khung, góc xoay
 * @returns              chữ trong khung (không đọc được chữ nào: '') và các box kèm nhãn minh chứng; lỗi thì ném ApiError
 */
export function readRegion(regionRequest: OcrRegionRequest): Promise<OcrRegionResult> {
  return apiFetch<OcrRegionResult>(OCR_ENDPOINTS.region, { method: 'POST', body: JSON.stringify(regionRequest) });
}
