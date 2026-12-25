/* Test nhóm API tệp tạm. Cần database đã migrate và seed. Tệp ghi vào thư mục tạm riêng của test, xóa sạch khi xong. */
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { TEMP_UPLOAD_TTL_MS, TempUploadSchema, UPLOAD_FORM_PARTS, UPLOAD_MESSAGES, uploadPath, type RoleId } from '@ulaw/shared';
import { PrismaService } from '../src/common/prisma.service';
import { TempUploadsService } from '../src/files/temp-uploads.service';
import { createTestApp } from './create-test-app';

describe('uploads', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let uploadDir: string;
  let applicantCookie: string;
  let staffCookie: string;
  const server = () => app.getHttpServer();
  const createdIds: string[] = [];

  /** Đăng nhập thử, trả cookie để gửi kèm các request sau (đăng nhập thử luôn vào tài khoản mẫu đầu tiên của vai trò). */
  async function loginAs(role: RoleId): Promise<string> {
    const response = await request(server()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((cookie) => cookie.split(';')[0]).join('; ');
  }

  /** Tải một tệp tạm, trả mã tệp tạm (nhớ để dọn khi xong). */
  async function upload(cookie: string, fileName = 'Bảng điểm.pdf', content = 'NOI DUNG'): Promise<string> {
    const response = await request(server())
      .post('/api/uploads')
      .set('Cookie', cookie)
      .attach(UPLOAD_FORM_PARTS.file, Buffer.from(content), fileName)
      .expect(200);
    const temp = TempUploadSchema.parse(response.body);
    createdIds.push(temp.id);
    return temp.id;
  }

  /** Tệp còn trên ổ đĩa không. */
  const existsOnDisk = (storagePath: string) =>
    access(join(uploadDir, storagePath)).then(
      () => true,
      () => false,
    );

  beforeAll(async () => {
    // Thư mục tệp riêng của test, đặt trước khi dựng ứng dụng (AppConfig đọc lúc khởi tạo)
    uploadDir = await mkdtemp(join(tmpdir(), 'ulaw-uploads-'));
    process.env['UPLOAD_DIR'] = uploadDir;
    app = await createTestApp();
    prisma = app.get(PrismaService);
    applicantCookie = await loginAs('nguoiNopDon');
    staffCookie = await loginAs('nguoiXuLiDon');
  });

  afterAll(async () => {
    await prisma.tempUpload.deleteMany({ where: { id: { in: createdIds } } });
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  });

  it('chưa đăng nhập: 401', async () => {
    await request(server()).post('/api/uploads').attach(UPLOAD_FORM_PARTS.file, Buffer.from('x'), 'a.pdf').expect(401);
    await request(server())
      .delete(`/api${uploadPath('khong-co')}`)
      .expect(401);
  });

  it('tải lên: trả tên (giữ chữ có dấu), cỡ; ghi dòng tạm và tệp trên ổ đĩa', async () => {
    const response = await request(server())
      .post('/api/uploads')
      .set('Cookie', applicantCookie)
      .attach(UPLOAD_FORM_PARTS.file, Buffer.from('NOI DUNG'), 'Bảng điểm.pdf')
      .expect(200);
    const temp = TempUploadSchema.parse(response.body);
    createdIds.push(temp.id);
    expect(temp).toMatchObject({ name: 'Bảng điểm.pdf', size: 8 });

    const row = await prisma.tempUpload.findUniqueOrThrow({ where: { id: temp.id } });
    expect(await existsOnDisk(row.storagePath)).toBe(true);
  });

  it('không gửi tệp: 422', async () => {
    const response = await request(server()).post('/api/uploads').set('Cookie', applicantCookie).field('khac', 'x').expect(422);
    expect(response.body.message).toBe(UPLOAD_MESSAGES.fileRequired);
  });

  it('xóa tệp tạm của người khác: vẫn 204, tệp còn nguyên', async () => {
    const uploadId = await upload(applicantCookie);
    await request(server())
      .delete(`/api${uploadPath(uploadId)}`)
      .set('Cookie', staffCookie)
      .expect(204);
    const row = await prisma.tempUpload.findUniqueOrThrow({ where: { id: uploadId } });
    expect(await existsOnDisk(row.storagePath)).toBe(true);
  });

  it('xóa tệp tạm của mình: mất dòng và tệp; xóa lần nữa, mã không có: vẫn 204', async () => {
    const uploadId = await upload(applicantCookie);
    const row = await prisma.tempUpload.findUniqueOrThrow({ where: { id: uploadId } });
    await request(server())
      .delete(`/api${uploadPath(uploadId)}`)
      .set('Cookie', applicantCookie)
      .expect(204);
    expect(await prisma.tempUpload.findUnique({ where: { id: uploadId } })).toBeNull();
    expect(await existsOnDisk(row.storagePath)).toBe(false);

    await request(server())
      .delete(`/api${uploadPath(uploadId)}`)
      .set('Cookie', applicantCookie)
      .expect(204);
    await request(server())
      .delete(`/api${uploadPath('khong-co')}`)
      .set('Cookie', applicantCookie)
      .expect(204);
  });

  it('dọn quá hạn: xóa tệp tạm quá 10 phút không dùng tới, giữ tệp mới', async () => {
    const oldId = await upload(applicantCookie, 'cu.pdf');
    const newId = await upload(applicantCookie, 'moi.pdf');
    const oldRow = await prisma.tempUpload.update({ where: { id: oldId }, data: { lastUsedAt: new Date(Date.now() - TEMP_UPLOAD_TTL_MS - 1000) } });

    await app.get(TempUploadsService).removeExpired();
    expect(await prisma.tempUpload.findUnique({ where: { id: oldId } })).toBeNull();
    expect(await existsOnDisk(oldRow.storagePath)).toBe(false);
    expect(await prisma.tempUpload.findUnique({ where: { id: newId } })).not.toBeNull();
  });
});
