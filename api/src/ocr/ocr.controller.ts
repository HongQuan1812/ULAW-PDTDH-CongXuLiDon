/* Nhóm API đọc chữ trong ảnh: ô tải tệp của đơn gọi lúc vừa chọn ảnh. */
import { Controller, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { OCR_ENDPOINTS, OcrResultSchema, UPLOAD_FILE_MAX_MB, UPLOAD_FORM_PARTS, type OcrResult } from '@ulaw/shared';
import { RequireLogin } from '../auth/require-permission.decorator';
import type { MulterFile } from '../common/multer-file';
import { openApiSchemaOf } from '../common/swagger';
import { OcrService } from './ocr.service';

@ApiTags('ocr')
@Controller()
export class OcrController {
  /** @param ocrService  đọc chữ bằng Tesseract */
  constructor(private readonly ocrService: OcrService) {}

  /**
   * Đọc chữ trong một ảnh (multipart, trường UPLOAD_FORM_PARTS.file); không lưu ảnh.
   * @returns  chữ, độ tự tin
   * @throws   413 quá UPLOAD_FILE_MAX_MB · 422 không phải ảnh JPG / PNG, ảnh hỏng · 503 chưa cài Tesseract, đọc quá lâu
   */
  @Post(OCR_ENDPOINTS.read)
  @HttpCode(200)
  @RequireLogin()
  @UseInterceptors(FileInterceptor(UPLOAD_FORM_PARTS.file, { limits: { fileSize: UPLOAD_FILE_MAX_MB * 1024 * 1024 } }))
  @ApiOkResponse({ schema: openApiSchemaOf(OcrResultSchema) })
  read(@UploadedFile() file: MulterFile | undefined): Promise<OcrResult> {
    return this.ocrService.read(file?.buffer);
  }
}
