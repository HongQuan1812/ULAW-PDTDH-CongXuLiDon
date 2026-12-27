/* Test nhóm API đọc chữ theo mã tệp: quyền dùng tệp, ảnh sạch chỉ làm một lần, xóa ảnh sạch theo tệp gốc, hạn tính từ lần dùng cuối.
   Cần database đã migrate và seed. Tesseract (chấm điểm) và ai-vietocr (tách ô, đọc khung) thay bằng bản giả; bước làm sạch ảnh (có test riêng) chỉ đếm số lần. */
import { access, mkdtemp, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import { FILE_MESSAGES, FormSummarySchema, OCR_ENDPOINTS, OCR_MESSAGES, TEMP_UPLOAD_TTL_MS, UPLOAD_MESSAGES, uploadPath, type RoleId } from '@ulaw/shared';
import { PrismaService } from '../src/common/prisma.service';
import { CLEAN_PAGES_FOLDER } from '../src/files/clean-pages.service';
import { TempUploadsService } from '../src/files/temp-uploads.service';
import { createTestApp } from './create-test-app';
import { removeTestTempUploads, uploadTempFiles } from './temp-uploads';

/** Tesseract giả: một từ phủ đúng mấy ô đen của ảnh mẫu, độ tự tin đặt được. ai-vietocr giả: cả trang một ô, đọc ra 'trường'; bật / tắt, lỗi đặt được. */
const fakeOcr = vi.hoisted(() => ({ confidence: 95, cleanings: 0, vietocrEnabled: true, vietocrFails: false }));
vi.mock('../src/ocr/frame/ai-vietocr-client.service', () => ({
  AiVietocrClientService: class {
    get enabled() {
      return fakeOcr.vietocrEnabled;
    }
    async split() {
      return { turned: false, size: [400, 200], cells: [{ row: 0, box: [0, 0, 400, 200] }] };
    }
    async read(_clean: Buffer, _turned: boolean, boxes: unknown[]) {
      if (fakeOcr.vietocrFails) throw new Error('ai-vietocr giả lỗi');
      return boxes.map((box) => ({ box, text: 'trường', prob: 0.9 }));
    }
  },
}));
vi.mock('../src/ocr/run-command', () => ({
  runCommand: async () => Buffer.from(`level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n5\t1\t1\t1\t1\t1\t55\t55\t150\t40\t${fakeOcr.confidence}\ttrường`),
}));
vi.mock('../src/ocr/clean/clean-page', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/ocr/clean/clean-page')>();
  return {
    ...actual,
    prepareImage: async (normalized: Buffer) => {
      fakeOcr.cleanings++;
      return { clean: normalized, grid: normalized };
    },
  };
});

const REGION = { page: 1, box: [10, 10, 50, 50], turn: 0 };

describe('ocr theo mã tệp', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let uploadDir: string;
  let picture: Buffer;
  let applicantCookie: string;
  let staffCookie: string;
  const createdCodes: string[] = [];
  let counterBackup: { prefix: string; year: number; version: number; last: number }[];
  const server = () => app.getHttpServer();

  /** Đăng nhập thử, trả cookie để gửi kèm các request sau. */
  async function loginAs(role: RoleId): Promise<string> {
    const response = await request(server()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((cookie) => cookie.split(';')[0]).join('; ');
  }

  /** Tải ảnh mẫu lên chỗ tạm của người nộp, trả mã và chỗ lưu. */
  async function uploadPicture() {
    const uploadId = (await uploadTempFiles(app, applicantCookie, { 'local-1': ['anh.png', picture] }))['local-1']!;
    return { uploadId, storagePath: (await prisma.tempUpload.findUniqueOrThrow({ where: { id: uploadId } })).storagePath };
  }

  /** Gọi đo chất lượng / đọc khung. */
  const check = (cookie: string, uploadId: string) => request(server()).post(`/api${OCR_ENDPOINTS.check}`).set('Cookie', cookie).send({ uploadId });
  const readRegion = (cookie: string, source: object) => request(server()).post(`/api${OCR_ENDPOINTS.region}`).set('Cookie', cookie).send({ source, ...REGION });

  /** Có tệp / thư mục trong thư mục tệp không. */
  const exists = (...path: string[]) => access(join(uploadDir, ...path)).then(() => true, () => false);
  const hasCleanPage = (storagePath: string) => exists(CLEAN_PAGES_FOLDER, storagePath, '1.png');

  beforeAll(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'ulaw-ocr-'));
    process.env['UPLOAD_DIR'] = uploadDir;
    app = await createTestApp();
    prisma = app.get(PrismaService);
    counterBackup = await prisma.formCodeCounter.findMany();
    applicantCookie = await loginAs('nguoiNopDon');
    staffCookie = await loginAs('nguoiXuLiDon');

    // Ảnh trắng có vài ô đen cỡ chữ
    const letter = await sharp({ create: { width: 20, height: 30, channels: 3, background: '#000' } }).png().toBuffer();
    picture = await sharp({ create: { width: 400, height: 200, channels: 3, background: '#fff' } })
      .composite([60, 100, 140, 180].map((left) => ({ input: letter, left, top: 60 })))
      .png()
      .toBuffer();
  });

  beforeEach(() => {
    fakeOcr.confidence = 95;
    fakeOcr.cleanings = 0;
    fakeOcr.vietocrEnabled = true;
    fakeOcr.vietocrFails = false;
  });

  afterAll(async () => {
    await removeTestTempUploads(prisma);
    await prisma.fileObject.deleteMany({ where: { formCode: { in: createdCodes } } });
    await prisma.form.deleteMany({ where: { code: { in: createdCodes } } });
    await prisma.formCodeCounter.deleteMany();
    await prisma.formCodeCounter.createMany({ data: counterBackup });
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
    delete process.env['UPLOAD_DIR'];
  });

  it('chưa đăng nhập: 401; tệp tạm của người khác, mã không có: 422 như đã hết hạn', async () => {
    const { uploadId } = await uploadPicture();
    await request(server()).post(`/api${OCR_ENDPOINTS.check}`).send({ uploadId }).expect(401);
    for (const call of [check(staffCookie, uploadId), readRegion(staffCookie, { uploadId }), check(applicantCookie, 'khong-co')]) {
      expect((await call.expect(422)).body.message).toBe(UPLOAD_MESSAGES.gone);
    }
  });

  it('đo rồi kéo nhiều khung: chỉ làm sạch ảnh một lần', async () => {
    const { uploadId, storagePath } = await uploadPicture();
    await check(applicantCookie, uploadId).expect(200);
    expect(await hasCleanPage(storagePath)).toBe(true);
    for (let i = 0; i < 2; i++) expect((await readRegion(applicantCookie, { uploadId }).expect(200)).body).toEqual({ text: 'trường' });
    expect(fakeOcr.cleanings).toBe(1);
  });

  it('chưa bật VietOCR, dịch vụ lỗi: kéo khung báo 503, không đọc bằng Tesseract', async () => {
    const { uploadId } = await uploadPicture();
    await check(applicantCookie, uploadId).expect(200);
    fakeOcr.vietocrFails = true;
    expect((await readRegion(applicantCookie, { uploadId }).expect(503)).body.message).toBe(OCR_MESSAGES[503]);
    fakeOcr.vietocrFails = false;
    fakeOcr.vietocrEnabled = false;
    expect((await readRegion(applicantCookie, { uploadId }).expect(503)).body.message).toBe(OCR_MESSAGES[503]);
  });

  it('mất ảnh sạch, hai khung đọc cùng lúc: làm lại từ tệp gốc đúng một lần', async () => {
    const { uploadId } = await uploadPicture();
    const responses = await Promise.all([readRegion(applicantCookie, { uploadId }), readRegion(applicantCookie, { uploadId })]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(fakeOcr.cleanings).toBe(1);
  });

  it('không đạt chất lượng: xóa luôn tệp tạm và ảnh sạch', async () => {
    fakeOcr.confidence = 10;
    const { uploadId, storagePath } = await uploadPicture();
    await check(applicantCookie, uploadId).expect(200);
    expect(await prisma.tempUpload.findUnique({ where: { id: uploadId } })).toBeNull();
    expect(await exists(storagePath)).toBe(false);
    expect(await hasCleanPage(storagePath)).toBe(false);
  });

  it('gỡ tệp: ảnh sạch mất theo tệp gốc', async () => {
    const { uploadId, storagePath } = await uploadPicture();
    await readRegion(applicantCookie, { uploadId }).expect(200);
    await request(server()).delete(`/api${uploadPath(uploadId)}`).set('Cookie', applicantCookie).expect(204);
    expect(await hasCleanPage(storagePath)).toBe(false);
  });

  it('hạn tính từ lần dùng cuối: vừa kéo khung thì giữ, bỏ quên thì xóa cả tệp gốc và ảnh sạch', async () => {
    const longAgo = new Date(Date.now() - TEMP_UPLOAD_TTL_MS - 1000);
    const [used, forgotten] = [await uploadPicture(), await uploadPicture()];
    for (const { uploadId, storagePath } of [used, forgotten]) {
      await readRegion(applicantCookie, { uploadId }).expect(200);
      await prisma.tempUpload.update({ where: { id: uploadId }, data: { lastUsedAt: longAgo } });
      await utimes(join(uploadDir, CLEAN_PAGES_FOLDER, storagePath), longAgo, longAgo);
    }
    await readRegion(applicantCookie, { uploadId: used.uploadId }).expect(200);
    await app.get(TempUploadsService).removeExpired();

    expect([await exists(used.storagePath), await hasCleanPage(used.storagePath)]).toEqual([true, true]);
    expect([await exists(forgotten.storagePath), await hasCleanPage(forgotten.storagePath)]).toEqual([false, false]);
    await readRegion(applicantCookie, { uploadId: forgotten.uploadId }).expect(422);
  });

  it('nộp đơn: tệp gốc thành tệp của đơn, ảnh sạch xóa; kéo lại khung lúc sửa đơn thì làm lại ảnh sạch, quá hạn chỉ xóa ảnh sạch', async () => {
    const { uploadId, storagePath } = await uploadPicture();
    await readRegion(applicantCookie, { uploadId }).expect(200);
    const answers = {
      'hoc-phan': [['Luật Hiến pháp', 3, 'Hiến pháp học', '3 TC', 8]],
      'co-so-dao-tao': 'ĐH Kinh tế – Luật',
      'hinh-thuc-dao-tao': 'Chính quy',
      'minh-chung': [{ id: 'local-1', name: 'anh.png', sizeBytes: 1 }],
    };
    const submitted = await request(server()).post('/api/forms').set('Cookie', applicantCookie).send({ formTypeId: 'xmr', answers, committed: true, uploadIds: { 'local-1': uploadId } });
    expect(submitted.status, JSON.stringify(submitted.body)).toBe(201);
    const { code } = FormSummarySchema.parse(submitted.body);
    createdCodes.push(code);
    expect([await exists(storagePath), await hasCleanPage(storagePath)]).toEqual([true, false]);

    // Tệp của đơn: người nộp sửa được đơn thì đọc được, cán bộ khác thì không
    const file = await prisma.fileObject.findFirstOrThrow({ where: { formCode: code } });
    await readRegion(applicantCookie, { fileId: file.id }).expect(200);
    expect(await hasCleanPage(storagePath)).toBe(true);
    expect((await readRegion(staffCookie, { fileId: file.id }).expect(404)).body.message).toBe(FILE_MESSAGES.notFound);

    // Quá hạn: chỉ ảnh sạch bị xóa. Đơn đã khóa: không đọc được nữa
    const longAgo = new Date(Date.now() - TEMP_UPLOAD_TTL_MS - 1000);
    await utimes(join(uploadDir, CLEAN_PAGES_FOLDER, storagePath), longAgo, longAgo);
    await app.get(TempUploadsService).removeExpired();
    expect([await exists(storagePath), await hasCleanPage(storagePath)]).toEqual([true, false]);
    await prisma.form.update({ where: { code }, data: { status: 'xet' } });
    await readRegion(applicantCookie, { fileId: file.id }).expect(404);
  });
});
