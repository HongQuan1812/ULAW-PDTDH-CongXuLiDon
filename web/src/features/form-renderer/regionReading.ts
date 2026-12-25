/* Đọc chữ trong khung trích: tệp vừa chọn thì dùng tệp tạm (chưa lên, hoặc đã hết hạn thì tải lên lại), tệp của đơn đang sửa thì dùng luôn tệp ở máy chủ. */
import { ANSWER_MESSAGES, type FileRef, type OcrRegion } from '@ulaw/shared';
import { readRegionText } from '../../api/ocr';
import { withUploads } from '../uploads/tempUploads';
import { LOCAL_FILE_ID_PREFIX, readLocalFile } from './localFiles';

/**
 * Nhờ máy chủ đọc chữ trong một khung.
 * @param file    tệp trong câu trả lời
 * @param region  trang, khung, góc xoay
 * @returns       chữ trong khung; không đọc được chữ nào: ''
 * @throws        tệp vừa chọn không còn trong trình duyệt · ApiError
 */
export async function readFileRegion(file: FileRef, region: OcrRegion): Promise<string> {
  if (!file.id.startsWith(LOCAL_FILE_ID_PREFIX)) return readRegionText({ ...region, source: { fileId: file.id } });
  const localFile = readLocalFile(file.id);
  if (!localFile) throw new Error(ANSWER_MESSAGES.fileMissing(file.name));
  return withUploads([localFile], ([uploadId]) => readRegionText({ ...region, source: { uploadId: uploadId! } }));
}
