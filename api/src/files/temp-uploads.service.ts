/* Tệp tạm (docs/business-rules.md, mục Gửi tệp; làm như Quản lí công việc): bấm gửi là tải từng tệp lên ngay, song song với 10 giây Hoàn tác; form gửi kèm mã tệp tạm.
   Tệp tạm nằm cùng thư mục với tệp thật. Chỉ người tải dùng, gắn, xóa được tệp tạm của mình.
   Quá TEMP_UPLOAD_TTL_MS không dùng tới thì xóa, cả ảnh sạch của tệp (kiểm lúc bật backend rồi mỗi phút). */
import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { TEMP_UPLOAD_TTL_MS, UPLOAD_MESSAGES, type TempUpload } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../common/prisma.service';
import type { Prisma, TempUpload as TempUploadRow } from '../generated/prisma/client';
import { CleanPagesService } from './clean-pages.service';
import { FileStorageService } from './file-storage.service';

/** Một tệp vừa nhận: tên người dùng đặt và nội dung. */
export interface UploadedFile {
  name: string;
  content: Buffer;
}

/**
 * Nhận một tệp tạm vào chỗ chứa (đơn): xóa dòng tạm trong giao dịch ghi chỗ chứa; tệp trên ổ đĩa giữ nguyên chỗ, tệp thật dùng lại đường dẫn.
 * Giao dịch không thành thì dòng tạm còn, gửi lại được.
 * @param transaction  giao dịch đang ghi
 * @param temp         dòng tạm (TempUploadsService.take)
 * @throws             ApiException 422 tệp tạm vừa bị gắn, bị xóa (giao dịch khác, dọn quá hạn)
 */
export async function claimTempUpload(transaction: Prisma.TransactionClient, temp: TempUploadRow): Promise<void> {
  const { count } = await transaction.tempUpload.deleteMany({ where: { id: temp.id, userId: temp.userId } });
  if (!count) throw new ApiException(422, UPLOAD_MESSAGES.gone);
}

/** Kiểm tệp tạm quá hạn mỗi phút. */
const EXPIRY_CHECK_MS = 60_000;

@Injectable()
export class TempUploadsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TempUploadsService.name);
  /** Bộ hẹn giờ dọn tệp tạm quá hạn. */
  private checkTimer: NodeJS.Timeout | null = null;

  /**
   * @param prisma      đọc, ghi bảng tệp tạm
   * @param storage     ghi, xóa tệp trên ổ đĩa
   * @param cleanPages  ảnh sạch của tệp, cùng hạn với tệp
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorageService,
    private readonly cleanPages: CleanPagesService,
  ) {}

  /** Bật backend: dọn ngay (tệp quá hạn lúc máy chủ tắt) rồi mỗi phút. */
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

  /**
   * Ghi nhận vừa dùng tới các tệp tạm (tính lại hạn cho tệp và ảnh sạch), rồi lấy ra.
   * @param userId     người tải
   * @param uploadIds  mã tệp tạm
   * @returns          dòng tạm theo mã
   * @throws           ApiException 422 có mã trùng, không có, của người khác, đã gắn hoặc đã xóa
   */
  async use(userId: string, uploadIds: readonly string[]): Promise<Map<string, TempUploadRow>> {
    // Tính lại hạn trước rồi mới lấy: bộ dọn không xóa mất tệp giữa hai bước
    const ownUploads = { id: { in: [...uploadIds] }, userId };
    await this.prisma.tempUpload.updateMany({ where: ownUploads, data: { lastUsedAt: new Date() } });
    const rows = await this.prisma.tempUpload.findMany({ where: ownUploads });
    if (rows.length !== uploadIds.length) throw new ApiException(422, UPLOAD_MESSAGES.gone);
    await Promise.all(rows.map((row) => this.cleanPages.touch(row.storagePath)));
    return new Map(rows.map((row) => [row.id, row]));
  }

  /**
   * Các tệp tạm của một người để gắn vào chỗ chứa (claimTempUpload xóa dòng tạm trong giao dịch ghi chỗ chứa).
   * @param userId     người gửi form
   * @param uploadIds  mã tệp tạm theo id tạm của tệp trong câu trả lời
   * @returns          dòng tạm theo id tạm
   * @throws           ApiException 422 có mã trùng, không có, của người khác, đã gắn hoặc đã xóa
   */
  async take(userId: string, uploadIds: Readonly<Record<string, string>>): Promise<Map<string, TempUploadRow>> {
    const ids = Object.values(uploadIds);
    if (!ids.length) return new Map();
    const byId = await this.use(userId, ids);
    return new Map(Object.entries(uploadIds).map(([tempId, uploadId]) => [tempId, byId.get(uploadId)!]));
  }

  /** Xóa tệp tạm quá hạn (dòng, tệp trên ổ đĩa, ảnh sạch) và ảnh sạch quá hạn của tệp đã lưu (sửa đơn). Lỗi thì ghi nhật kí, lần sau dọn tiếp. */
  async removeExpired(): Promise<void> {
    try {
      const expiredBefore = new Date(Date.now() - TEMP_UPLOAD_TTL_MS);
      const lastUsedAt = { lt: expiredBefore };
      const expired = await this.prisma.tempUpload.findMany({ where: { lastUsedAt } });
      for (const row of expired) await this.removeRow(row, { id: row.id, lastUsedAt });
      await this.cleanPages.removeUnusedSince(expiredBefore);
    } catch (error) {
      this.logger.error(`Dọn tệp tạm lỗi: ${String(error)}`);
    }
  }

  /**
   * Xóa một dòng tạm rồi xóa tệp; dòng vừa được gắn (giao dịch khác xóa trước) thì giữ tệp.
   * @param row    dòng tạm
   * @param where  điều kiện xóa (kèm hạn khi dọn quá hạn)
   */
  private async removeRow(row: TempUploadRow, where: { id: string; lastUsedAt?: { lt: Date } }): Promise<void> {
    const { count } = await this.prisma.tempUpload.deleteMany({ where });
    if (count) await this.storage.remove(row.storagePath);
  }
}
