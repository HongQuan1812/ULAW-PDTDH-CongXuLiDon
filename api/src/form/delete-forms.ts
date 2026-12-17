/* Xóa lá đơn khỏi database: dùng chung cho xóa một đơn (FormService) và xóa loại đơn (FormTypesService). */
import type { Prisma } from '../generated/prisma/client';

/**
 * Xóa các lá đơn khớp điều kiện, kèm dòng tệp của chúng; ghi chú nội bộ và lịch sử tự xóa theo (onDelete: Cascade).
 * Nội dung tệp trên ổ đĩa không xóa ở đây: gọi FileStorageService.removeQuietly với kết quả trả về, sau khi transaction xong.
 * @param transaction  client của transaction đang chạy
 * @param where        điều kiện chọn đơn, vd { code } hoặc { formTypeId }
 * @returns            đường dẫn lưu trên ổ đĩa của các tệp đã xóa khỏi database
 */
export async function deleteFormRows(transaction: Prisma.TransactionClient, where: Prisma.FormWhereInput): Promise<string[]> {
  const files = await transaction.fileObject.findMany({ where: { form: where }, select: { id: true, storagePath: true } });
  await transaction.fileObject.deleteMany({ where: { id: { in: files.map((file) => file.id) } } });
  await transaction.form.deleteMany({ where });
  return files.flatMap((file) => (file.storagePath ? [file.storagePath] : []));
}
