/* Tải tệp lên chỗ tạm trong test, như trình duyệt lúc bấm gửi (docs/business-rules.md, mục Lưu tất cả hoặc không lưu gì): mỗi tệp một request, form gửi kèm mã tệp tạm. */
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { TempUploadSchema, UPLOAD_ENDPOINTS, UPLOAD_FORM_PARTS } from '@ulaw/shared';
import type { PrismaService } from '../src/common/prisma.service';

/** Mã các tệp tạm test đã tải, để dọn khi xong (tệp tạm chưa gắn vào đơn còn lại trong database). */
const uploadedIds: string[] = [];

/**
 * Xóa các dòng tệp tạm test đã tải mà chưa gắn (gọi ở afterAll; tệp trên ổ đĩa nằm trong thư mục tạm của test).
 * @param prisma  database
 */
export async function removeTestTempUploads(prisma: PrismaService): Promise<void> {
  await prisma.tempUpload.deleteMany({ where: { id: { in: uploadedIds.splice(0) } } });
}

/**
 * Tải các tệp lên chỗ tạm (mỗi tệp phải được nhận).
 * @param app     app thử
 * @param cookie  phiên của người tải
 * @param files   [tên tệp, nội dung] theo id tạm của tệp trong câu trả lời
 * @returns       mã tệp tạm theo id tạm (uploadIds của body nộp / sửa đơn)
 */
export async function uploadTempFiles(
  app: INestApplication,
  cookie: string,
  files: Readonly<Record<string, readonly [string, string | Buffer]>>,
): Promise<Record<string, string>> {
  const uploadIds: Record<string, string> = {};
  for (const [tempId, [name, content]] of Object.entries(files)) {
    const response = await request(app.getHttpServer())
      .post(`/api${UPLOAD_ENDPOINTS.uploads}`)
      .set('Cookie', cookie)
      .attach(UPLOAD_FORM_PARTS.file, Buffer.from(content), name)
      .expect(200);
    const uploadId = TempUploadSchema.parse(response.body).id;
    uploadIds[tempId] = uploadId;
    uploadedIds.push(uploadId);
  }
  return uploadIds;
}
