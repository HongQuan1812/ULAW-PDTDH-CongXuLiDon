/* Nhóm API đọc chữ trong tệp cho đoạn trích minh chứng: ô tải tệp gọi lúc vừa chọn tệp (đo chất lượng) và lúc kéo khung (đọc chữ trong khung). */
import { Body, Controller, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  OCR_ENDPOINTS,
  OCR_MESSAGES,
  OCR_REGION_PART,
  OcrCheckResultSchema,
  OcrRegionRequestSchema,
  OcrRegionResultSchema,
  UPLOAD_FILE_MAX_MB,
  UPLOAD_FORM_PARTS,
  type OcrCheckResult,
  type OcrRegionResult,
} from '@ulaw/shared';
import { RequireLogin } from '../auth/require-permission.decorator';
import type { MulterFile } from '../common/multer-file';
import { openApiSchemaOf } from '../common/swagger';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { OcrService } from './ocr.service';

/** Nhận một tệp ở trường UPLOAD_FORM_PARTS.file, tối đa UPLOAD_FILE_MAX_MB. */
const OneUpload = () => UseInterceptors(FileInterceptor(UPLOAD_FORM_PARTS.file, { limits: { fileSize: UPLOAD_FILE_MAX_MB * 1024 * 1024 } }));

/** Kiểm vị trí khung (đã đọc JSON). */
const regionPipe = new ZodValidationPipe(OcrRegionRequestSchema, OCR_MESSAGES[422]);

/**
 * Đọc chuỗi JSON của một trường multipart.
 * @param fieldText  chữ của trường
 * @returns          giá trị đã đọc; không phải JSON: undefined (schema sẽ báo sai)
 */
function parseJsonField(fieldText: unknown): unknown {
  try {
    return typeof fieldText === 'string' ? JSON.parse(fieldText) : undefined;
  } catch {
    return undefined;
  }
}

@ApiTags('ocr')
@Controller()
export class OcrController {
  /** @param ocrService  đọc chữ bằng Tesseract, poppler */
  constructor(private readonly ocrService: OcrService) {}

  /**
   * Đo chất lượng một ảnh / PDF (multipart, trường UPLOAD_FORM_PARTS.file); không lưu tệp.
   * @returns  số đo từng trang
   * @throws   413 quá UPLOAD_FILE_MAX_MB · 422 không phải JPG / PNG / PDF, tệp hỏng · 503 chưa cài Tesseract / poppler, đọc quá lâu
   */
  @Post(OCR_ENDPOINTS.check)
  @HttpCode(200)
  @RequireLogin()
  @OneUpload()
  @ApiOkResponse({ schema: openApiSchemaOf(OcrCheckResultSchema) })
  check(@UploadedFile() file: MulterFile | undefined): Promise<OcrCheckResult> {
    return this.ocrService.check(file?.buffer);
  }

  /**
   * Đọc chữ trong khung trên ảnh / trang PDF (multipart: tệp ở trường UPLOAD_FORM_PARTS.file, vị trí dạng JSON ở trường OCR_REGION_PART); không lưu tệp.
   * @returns  chữ trong khung
   * @throws   413, 503 như check · 422 như check, vị trí khung sai, không có trang đó
   */
  @Post(OCR_ENDPOINTS.region)
  @HttpCode(200)
  @RequireLogin()
  @OneUpload()
  @ApiOkResponse({ schema: openApiSchemaOf(OcrRegionResultSchema) })
  async readRegion(@UploadedFile() file: MulterFile | undefined, @Body(OCR_REGION_PART) regionText: unknown): Promise<OcrRegionResult> {
    const region = regionPipe.transform(parseJsonField(regionText));
    return { text: await this.ocrService.readRegion(file?.buffer, region) };
  }
}
