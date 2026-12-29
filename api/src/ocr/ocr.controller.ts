/* Nhóm API đọc chữ trong tệp cho đoạn trích minh chứng: ô tải tệp gọi lúc vừa chọn tệp (đo chất lượng, đọc cả trang) và lúc kéo khung (tra chữ trong khung).
   Chỉ nhận mã tệp, không nhận lại nội dung tệp. */
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  OCR_ENDPOINTS,
  OCR_MESSAGES,
  OcrCheckRequestSchema,
  OcrCheckResultSchema,
  OcrRegionRequestSchema,
  OcrRegionResultSchema,
  type OcrCheckRequest,
  type OcrCheckResult,
  type OcrRegionRequest,
  type OcrRegionResult,
} from '@ulaw/shared';
import { CurrentUser, RequireLogin } from '../auth/require-permission.decorator';
import { openApiSchemaOf } from '../common/swagger';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { User } from '../generated/prisma/client';
import { OcrFilesService } from './ocr-files.service';

@ApiTags('ocr')
@Controller()
export class OcrController {
  /** @param ocrFiles  đo, đọc khung theo mã tệp */
  constructor(private readonly ocrFiles: OcrFilesService) {}

  /**
   * Đo chất lượng một tệp tạm (ảnh / PDF); dưới ngưỡng thì máy chủ xóa luôn tệp tạm.
   * @returns  số đo từng trang
   * @throws   422 tệp tạm hết hạn, không phải JPG / PNG / PDF, tệp hỏng · 503 chưa cài Tesseract / poppler, ai-vietocr tắt hoặc lỗi, đọc quá lâu
   */
  @Post(OCR_ENDPOINTS.check)
  @HttpCode(200)
  @RequireLogin()
  @ApiBody({ schema: openApiSchemaOf(OcrCheckRequestSchema) })
  @ApiOkResponse({ schema: openApiSchemaOf(OcrCheckResultSchema) })
  check(@CurrentUser() user: User, @Body(new ZodValidationPipe(OcrCheckRequestSchema, OCR_MESSAGES[422])) { uploadId }: OcrCheckRequest): Promise<OcrCheckResult> {
    return this.ocrFiles.check(user, uploadId);
  }

  /**
   * Đọc chữ trong khung trên ảnh / trang PDF của tệp tạm, hoặc tệp của đơn đang sửa.
   * @returns  chữ trong khung
   * @throws   422 tệp tạm hết hạn, tệp hỏng, vị trí khung sai, không có trang đó · 404 tệp của đơn không có, không sửa được · 503 như check
   */
  @Post(OCR_ENDPOINTS.region)
  @HttpCode(200)
  @RequireLogin()
  @ApiBody({ schema: openApiSchemaOf(OcrRegionRequestSchema) })
  @ApiOkResponse({ schema: openApiSchemaOf(OcrRegionResultSchema) })
  async readRegion(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(OcrRegionRequestSchema, OCR_MESSAGES[422])) { source, ...region }: OcrRegionRequest,
  ): Promise<OcrRegionResult> {
    return { text: await this.ocrFiles.readRegion(user, source, region) };
  }
}
