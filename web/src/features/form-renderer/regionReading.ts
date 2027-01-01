/* Đọc chữ trong khung trích: tệp vừa chọn thì dùng tệp tạm (chưa lên, hoặc đã hết hạn thì tải lên lại), tệp của đơn đang sửa thì dùng luôn tệp ở máy chủ. */
import { ANSWER_MESSAGES, OCR_MAX_BESIDE, type OcrFileSource, type OcrRegion, type OcrRegionResult } from '@ulaw/shared';
import { readRegion } from '../../api/ocr';
import { uploadedIdOf, withUploads } from '../uploads/tempUploads';
import { LOCAL_FILE_ID_PREFIX, readLocalFile } from './localFiles';

/** Tệp trong câu trả lời, minh chứng. */
type AnswerFile = { id: string; name: string };

/**
 * Tệp để máy chủ tra, chỉ khi đã có ở máy chủ (không đợi tải lên).
 * @param file  tệp trong câu trả lời
 * @returns     mã tệp; chưa tải lên xong, không còn trong trình duyệt: []
 */
function readySource(file: AnswerFile): OcrFileSource[] {
  if (!file.id.startsWith(LOCAL_FILE_ID_PREFIX)) return [{ fileId: file.id }];
  const uploadId = uploadedIdOf(readLocalFile(file.id));
  return uploadId ? [{ uploadId }] : [];
}

/**
 * Nhờ máy chủ đọc chữ trong một khung.
 * @param file    tệp trong câu trả lời
 * @param region  trang, khung, góc xoay
 * @param files   mọi tệp nộp cùng câu, để nối bảng chụp nhiều ảnh
 * @returns       chữ trong khung (không đọc được chữ nào: '') và các box kèm nhãn minh chứng
 * @throws        tệp vừa chọn không còn trong trình duyệt · ApiError
 */
export async function readFileRegion(file: AnswerFile, region: OcrRegion, files: readonly AnswerFile[]): Promise<OcrRegionResult> {
  const beside = files.filter((other) => other.id !== file.id).flatMap(readySource).slice(0, OCR_MAX_BESIDE);
  if (!file.id.startsWith(LOCAL_FILE_ID_PREFIX)) return readRegion({ ...region, source: { fileId: file.id }, beside });
  const localFile = readLocalFile(file.id);
  if (!localFile) throw new Error(ANSWER_MESSAGES.fileMissing(file.name));
  return withUploads([localFile], ([uploadId]) => readRegion({ ...region, source: { uploadId: uploadId! }, beside }));
}
