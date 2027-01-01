/* Đo chất lượng, đọc cả trang, tra chữ trong khung theo mã tệp: kiểm quyền dùng tệp, tính lại hạn của tệp tạm, rồi giao cho OcrService. */
import { Injectable } from '@nestjs/common';
import { FILE_MESSAGES, ocrFileIssue, type OcrCheckResult, type OcrFileSource, type OcrRegionRequest, type OcrRegionResult } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { FilesService } from '../files/files.service';
import { TempUploadsService } from '../files/temp-uploads.service';
import type { User } from '../generated/prisma/client';
import { OcrService } from './ocr.service';

@Injectable()
export class OcrFilesService {
  /**
   * @param ocr          đo, đọc chữ
   * @param tempUploads  tệp tạm của người gọi
   * @param files        tệp của đơn, để kiểm quyền sửa
   */
  constructor(
    private readonly ocr: OcrService,
    private readonly tempUploads: TempUploadsService,
    private readonly files: FilesService,
  ) {}

  /**
   * Đo chất lượng rồi đọc cả trang một tệp tạm; có trang không đạt thì xóa luôn tệp tạm và kết quả đọc.
   * @param user      người đang đăng nhập
   * @param uploadId  mã tệp tạm
   * @returns         lí do không nhận, cảnh báo của các trang đã đo
   * @throws          422 tệp tạm không có, hết hạn, của người khác · như OcrService.check
   */
  async check(user: User, uploadId: string): Promise<OcrCheckResult> {
    const storagePath = await this.tempUploadPath(user, uploadId);
    const checkResult = await this.ocr.check(storagePath, () => this.tempUploads.use(user.id, [uploadId]));
    if (ocrFileIssue(checkResult)) await this.tempUploads.remove(user.id, uploadId);
    return checkResult;
  }

  /**
   * Đọc chữ trong khung của một tệp tạm, hoặc tệp của đơn đang sửa.
   * @param user     người đang đăng nhập
   * @param request  tệp chứa khung, các tệp nộp cùng chỗ, trang, khung
   * @returns        chữ, các ô trong khung; không đọc được chữ nào: '', []
   * @throws         422 tệp tạm không có, hết hạn, của người khác · 404 tệp của đơn không có, không sửa được đơn · như OcrService.readRegion
   */
  async readRegion(user: User, { source, beside = [], ...region }: OcrRegionRequest): Promise<OcrRegionResult> {
    const storagePath = await this.pathOf(user, source);
    if (!storagePath) throw new ApiException(404, FILE_MESSAGES.notFound);
    // Tệp nộp cùng chỗ chỉ để nối bảng: tệp nào không dùng được thì bỏ qua
    const besidePaths = await Promise.all(beside.map((other) => this.pathOf(user, other).catch(() => null)));
    return this.ocr.readRegion(storagePath, region, besidePaths.filter((path) => path !== null));
  }

  /**
   * Chỗ lưu của một tệp mà người gọi dùng được.
   * @param user    người đang đăng nhập
   * @param source  tệp tạm, hoặc tệp của đơn
   * @returns       đường dẫn lưu; tệp của đơn không có, không sửa được đơn: null
   * @throws        422 tệp tạm không có, hết hạn, của người khác
   */
  private pathOf(user: User, source: OcrFileSource): Promise<string | null> {
    return 'uploadId' in source ? this.tempUploadPath(user, source.uploadId) : this.files.findEditablePath(source.fileId, user);
  }

  /**
   * Chỗ lưu một tệp tạm của mình, tính lại hạn.
   * @param user      người đang đăng nhập
   * @param uploadId  mã tệp tạm
   * @returns         đường dẫn lưu
   * @throws          422 tệp tạm không có, hết hạn, của người khác
   */
  private async tempUploadPath(user: User, uploadId: string): Promise<string> {
    return (await this.tempUploads.use(user.id, [uploadId])).get(uploadId)!.storagePath;
  }
}
