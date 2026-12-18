/* Xóa tài khoản (chỉ Admin, controller kiểm quyền; không xóa được tài khoản của mình).
   - Đơn người này nộp còn Đã nộp, chưa ai tiếp nhận: xóa luôn (kèm tệp). Đơn khác của người này giữ lại.
   - Đơn người này đang xử lí: bỏ người xử lí; Đang xét về Đã nộp để người khác tiếp nhận, Yêu cầu bổ sung / Đã bổ sung giữ trạng thái.
   - Tài khoản: giữ dòng (đơn, lịch sử đơn còn trỏ tới), tên thêm " (đã xóa)", email đổi để email cũ tạo lại được,
     vai trò về Người nộp đơn (không còn trong danh sách cán bộ); xóa phiên đăng nhập, MSSV, CCCD, SĐT, ngày sinh, tệp tạm. */
import { Injectable } from '@nestjs/common';
import { ACCOUNT_MESSAGES } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../common/prisma.service';
import { FileStorageService } from '../files/file-storage.service';
import { deleteFormRows } from '../form/delete-forms';

/** Tên người bị xóa thêm chữ này. */
const DELETED_NAME_SUFFIX = ' (đã xóa)';

/** Tên miền của email thay cho email cũ (không gửi thư được). */
export const DELETED_EMAIL_DOMAIN = 'deleted.invalid';

@Injectable()
export class AccountDeletionService {
  /**
   * @param prisma   kết nối database
   * @param storage  xóa nội dung tệp trên ổ đĩa
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorageService,
  ) {}

  /**
   * Xóa tài khoản.
   * @param userId    tài khoản bị xóa
   * @param editorId  Admin đang xóa
   * @throws          422 tài khoản của mình · 404 không có tài khoản, hoặc đã xóa
   */
  async deleteAccount(userId: string, editorId: string): Promise<void> {
    if (userId === editorId) throw new ApiException(422, ACCOUNT_MESSAGES.deleteSelf);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw new ApiException(404, ACCOUNT_MESSAGES[404]);

    const tempUploads = await this.prisma.tempUpload.findMany({ where: { userId }, select: { storagePath: true } });
    const removedPaths = await this.prisma.$transaction(async (transaction) => {
      // Đơn còn Đã nộp, chưa ai tiếp nhận: xóa luôn
      const formPaths = await deleteFormRows(transaction, { ownerId: userId, status: 'nop', receiverId: null });

      // Đơn đang xử lí: Đang xét về Đã nộp; mọi đơn chưa xong bỏ người xử lí
      await transaction.form.updateMany({ where: { handlerId: userId, status: 'xet' }, data: { status: 'nop' } });
      await transaction.form.updateMany({ where: { handlerId: userId, status: { in: ['nop', 'bs', 'bsg'] } }, data: { handlerId: null, handlerSince: null } });

      // Tài khoản: xóa dữ liệu cá nhân, giữ dòng
      await transaction.authSession.deleteMany({ where: { userId } });
      await transaction.studentInfo.deleteMany({ where: { userId } });
      await transaction.tempUpload.deleteMany({ where: { userId } });
      await transaction.user.update({
        where: { id: userId },
        data: {
          name: `${user.name}${DELETED_NAME_SUFFIX}`,
          email: `${userId}@${DELETED_EMAIL_DOMAIN}`,
          role: 'nguoiNopDon',
          cccd: null,
          phone: null,
          birthDate: null,
          mainStudentId: null,
          deletedAt: new Date(),
        },
      });
      return formPaths;
    });
    await this.storage.removeQuietly([...removedPaths, ...tempUploads.map((upload) => upload.storagePath)]);
  }
}
