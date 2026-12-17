/* Nhóm API tệp tạm (docs/business-rules.md, mục Gửi tệp): tải một tệp lên chỗ tạm ngay lúc bấm gửi, bỏ tệp tạm (Hoàn tác). Form gửi kèm mã tệp tạm, máy chủ gắn lúc lưu. */
import { Controller, Delete, HttpCode, Param, Post, UploadedFile as UploadedFormFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { TempUploadSchema, UPLOAD_ENDPOINTS, UPLOAD_FILE_MAX_MB, UPLOAD_FORM_PARTS, type TempUpload } from '@ulaw/shared';
import { CurrentUser, RequireLogin } from '../auth/require-permission.decorator';
import { uploadedNameOf, type MulterFile } from '../common/multer-file';
import { openApiSchemaOf } from '../common/swagger';
import type { User } from '../generated/prisma/client';
import { TempUploadsService } from './temp-uploads.service';

@ApiTags('uploads')
@Controller()
export class UploadsController {
  /** @param tempUploads  lưu, bỏ tệp tạm */
  constructor(private readonly tempUploads: TempUploadsService) {}

  /**
   * Tải một tệp lên chỗ tạm (multipart, trường UPLOAD_FORM_PARTS.file).
   * @returns  tệp tạm
   * @throws   413 quá UPLOAD_FILE_MAX_MB · 422 thiếu tệp
   */
  @Post(UPLOAD_ENDPOINTS.uploads)
  @HttpCode(200)
  @RequireLogin()
  @UseInterceptors(FileInterceptor(UPLOAD_FORM_PARTS.file, { limits: { fileSize: UPLOAD_FILE_MAX_MB * 1024 * 1024 } }))
  @ApiOkResponse({ schema: openApiSchemaOf(TempUploadSchema) })
  create(@CurrentUser() user: User, @UploadedFormFile() file: MulterFile | undefined): Promise<TempUpload> {
    return this.tempUploads.create(user.id, file ? { name: uploadedNameOf(file), content: file.buffer } : null);
  }

  /** Bỏ một tệp tạm của mình; không có, của người khác, đã gắn: vẫn 204. */
  @Delete(UPLOAD_ENDPOINTS.upload)
  @HttpCode(204)
  @RequireLogin()
  @ApiNoContentResponse()
  remove(@CurrentUser() user: User, @Param('uploadId') uploadId: string): Promise<void> {
    return this.tempUploads.remove(user.id, uploadId);
  }
}
