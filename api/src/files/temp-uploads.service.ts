/* Tệp tạm (docs/business-rules.md, mục Gửi tệp; làm như Quản lí công việc): bấm gửi là tải từng tệp lên ngay, song song với 10 giây Hoàn tác; form gửi kèm mã tệp tạm.
   Tệp tạm nằm cùng thư mục với tệp thật. Chỉ người tải gắn, xóa được tệp tạm của mình. Quá 1 giờ chưa gắn thì xóa (kiểm lúc bật backend rồi mỗi 10 phút). */
import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { TEMP_UPLOAD_TTL_MS, UPLOAD_MESSAGES, type TempUpload } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../common/prisma.service';
import type { TempUpload as TempUploadRow } from '../generated/prisma/client';
import { FileStorageService } from './file-storage.service';

/** Một tệp vừa nhận: tên người dùng đặt và nội dung. */
export interface UploadedFile {
  name: string;
  content: Buffer;
}

/** Kiểm tệp tạm quá hạn mỗi 10 phút. */
const EXPIRY_CHECK_MS = 10 * 60_000;

@Injectable()
export class TempUploadsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TempUploadsService.name);
  /** Bộ hẹn giờ dọn tệp tạm quá hạn. */
  private checkTimer: NodeJS.Timeout | null = null;

  /**
   * @param prisma   đọc, ghi bảng tệp tạm
   * @param storage  ghi, xóa tệp trên ổ đĩa
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorageService,
  ) {}

  /** Bật backend: dọn ngay (tệp quá hạn lúc máy chủ tắt) rồi mỗi 10 phút. */
  onModuleInit(): void {
    void this.removeExpired();
    this.checkTimer = setInterval(() => void this.removeExpired(), EXPIRY_CHECK_MS);
  }

  /** Tắt backend: dừng dọn. */
  onModuleDestroy(): void {
    if (this.checkTimer) clearInterval(this.checkTimer);
  }

  /**
   * Lưu một tệp tạm: ghi lên ổ đĩa, ghi dòng tạm. Đuôi tệp, cỡ theo câu hỏi, file mẫu đúng loại thì kiểm lúc gắn.
   * @param userId  người tải
   * @param upload  tên, nội dung; không gửi tệp: null
   * @returns       tệp tạm
   * @throws        ApiException 422 thiếu tệp
   */
  async create(userId: string, upload: UploadedFile | null): Promise<TempUpload> {
    if (!upload) throw new ApiException(422, UPLOAD_MESSAGES.fileRequired);

    const storagePath = await this.storage.save(upload.content, upload.name);
    try {
      const row = await this.prisma.tempUpload.create({
        data: { id: randomUUID(), userId, name: upload.name, sizeBytes: upload.content.byteLength, storagePath },
      });
      return { id: row.id, name: row.name, size: row.sizeBytes };
    } catch (error) {
      await this.storage.remove(storagePath);
      throw error;
    }
  }

  /**
   * Bỏ một tệp tạm của mình (Hoàn tác, gỡ tệp). Không có, của người khác, đã gắn: bỏ qua.
   * @param userId    người tải
   * @param uploadId  mã tệp tạm
   */
  async remove(userId: string, uploadId: string): Promise<void> {
    const row = await this.prisma.tempUpload.findFirst({ where: { id: uploadId, userId } });
    if (row) await this.removeRow(row, { id: row.id });
  }

  /** Xóa tệp tạm quá 1 giờ chưa gắn (dòng và tệp trên ổ đĩa). Lỗi thì ghi nhật kí, lần sau dọn tiếp. */
  async removeExpired(): Promise<void> {
    try {
      const uploadedAt = { lt: new Date(Date.now() - TEMP_UPLOAD_TTL_MS) };
      const expired = await this.prisma.tempUpload.findMany({ where: { uploadedAt } });
      for (const row of expired) await this.removeRow(row, { id: row.id, uploadedAt });
    } catch (error) {
      this.logger.error(`Dọn tệp tạm lỗi: ${String(error)}`);
    }
  }

  /**
   * Xóa một dòng tạm rồi xóa tệp; dòng vừa được gắn (giao dịch khác xóa trước) thì giữ tệp.
   * @param row    dòng tạm
   * @param where  điều kiện xóa (kèm hạn khi dọn quá hạn)
   */
  private async removeRow(row: TempUploadRow, where: { id: string; uploadedAt?: { lt: Date } }): Promise<void> {
    const { count } = await this.prisma.tempUpload.deleteMany({ where });
    if (count) await this.storage.remove(row.storagePath);
  }
}
