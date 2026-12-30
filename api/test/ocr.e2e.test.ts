/* Test nhóm API đọc chữ theo mã tệp: quyền dùng tệp, đọc cả trang một lần lúc tải lên, kéo khung chỉ tra kết quả đã lưu, kết quả đi theo tệp gốc, hạn tính từ lần dùng cuối.
   Cần database đã migrate và seed. ai-vietocr (tách ô, đọc chữ) thay bằng bản giả, đếm số lần đọc; bước làm sạch ảnh có test riêng nên bỏ qua, coi như trang không có đường kẻ. */
import { access, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import { FILE_MESSAGES, FormSummarySchema, OCR_ENDPOINTS, OCR_MESSAGES, TEMP_UPLOAD_TTL_MS, UPLOAD_MESSAGES, uploadPath, type RoleId } from '@ulaw/shared';
import { PrismaService } from '../src/common/prisma.service';
import { PAGE_READS_FOLDER } from '../src/files/page-reads.service';
import { TempUploadsService } from '../src/files/temp-uploads.service';
import { createTestApp } from './create-test-app';
import { removeTestTempUploads, uploadTempFiles } from './temp-uploads';

/** ai-vietocr giả: trang có hai ô 'trường' (phủ đúng mấy ô đen của ảnh mẫu), 'luật'; độ tự tin, lỗi, việc chen vào lúc đang đọc đặt được. */
const fakeOcr = vi.hoisted(() => ({ confidence: 95, reads: 0, vietocrFails: false, duringRead: async () => {} }));
vi.mock('../src/ocr/frame/ai-vietocr-client.service', () => ({
  AiVietocrClientService: class {
    async split() {
      return { turned: false, size: [400, 200], letterSize: 30, cells: [{ row: 0, box: [40, 40, 220, 100] }, { row: 1, box: [40, 150, 220, 190] }] };
    }
    async read(_clean: Buffer, _turned: boolean, boxes: unknown[]) {
      if (fakeOcr.vietocrFails) throw new Error('ai-vietocr giả lỗi');
      fakeOcr.reads++;
      await fakeOcr.duringRead();
      return boxes.map((_box, index) => ({ text: ['trường', 'luật'][index], prob: fakeOcr.confidence / 100 }));
    }
  },
}));
vi.mock('../src/ocr/clean/clean-page', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/ocr/clean/clean-page')>();
  return {
    ...actual,
    prepareImage: async (normalized: Buffer) => ({ clean: normalized, grid: await sharp(normalized).linear(0).png().toBuffer() }),
  };
});

/**
 * Tệp PDF scan: mỗi trang chỉ có một ảnh, đổi ra 300 dpi thì đúng cỡ ảnh gốc.
 * @param pictures  ảnh từng trang, 400 × 200 px
 * @returns         nội dung tệp
 */
async function scannedPdf(pictures: Buffer[]): Promise<Buffer> {
  const [width, height] = [(400 * 72) / 300, (200 * 72) / 300];
  const objects: Buffer[] = [
    Buffer.from('<</Type/Catalog/Pages 2 0 R>>'),
    Buffer.from(`<</Type/Pages/Count ${pictures.length}/Kids[${pictures.map((_, index) => `${3 + index * 3} 0 R`).join(' ')}]>>`),
  ];
  const draw = `${width} 0 0 ${height} 0 0 cm /Im Do`;
  for (const [index, picture] of pictures.entries()) {
    const jpeg = await sharp(picture).jpeg({ quality: 100 }).toBuffer();
    const first = 3 + index * 3;
    objects.push(
      Buffer.from(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${width} ${height}]/Contents ${first + 1} 0 R/Resources<</XObject<</Im ${first + 2} 0 R>>>>>>`),
      Buffer.from(`<</Length ${draw.length}>>stream\n${draw}\nendstream`),
      Buffer.concat([Buffer.from(`<</Type/XObject/Subtype/Image/Width 400/Height 200/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>stream\n`), jpeg, Buffer.from('\nendstream')]),
    );
  }
  // Không ghi bảng vị trí (xref): poppler tự dò lại
  return Buffer.concat([Buffer.from('%PDF-1.4\n'), ...objects.flatMap((object, index) => [Buffer.from(`${index + 1} 0 obj\n`), object, Buffer.from('\nendobj\n')]), Buffer.from('trailer<</Root 1 0 R>>\n%%EOF')]);
}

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

  /** Ảnh trắng có vài ô đen cỡ chữ, cao letterHeight px. */
  async function drawPicture(letterHeight: number): Promise<Buffer> {
    const letter = await sharp({ create: { width: 20, height: letterHeight, channels: 3, background: '#000' } }).png().toBuffer();
    return sharp({ create: { width: 400, height: 200, channels: 3, background: '#fff' } })
      .composite([60, 100, 140, 180].map((left) => ({ input: letter, left, top: 60 })))
      .png()
      .toBuffer();
  }

  /** Gọi đo chất lượng / đọc khung. */
  const check = (cookie: string, uploadId: string) => request(server()).post(`/api${OCR_ENDPOINTS.check}`).set('Cookie', cookie).send({ uploadId });
  const readRegion = (cookie: string, source: object) => request(server()).post(`/api${OCR_ENDPOINTS.region}`).set('Cookie', cookie).send({ source, ...REGION });

  /** Có tệp / thư mục trong thư mục tệp không. */
  const exists = (...path: string[]) => access(join(uploadDir, ...path)).then(() => true, () => false);
  const hasPageRead = (storagePath: string) => exists(PAGE_READS_FOLDER, storagePath, '1.json');

  beforeAll(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'ulaw-ocr-'));
    process.env['UPLOAD_DIR'] = uploadDir;
    app = await createTestApp();
    prisma = app.get(PrismaService);
    counterBackup = await prisma.formCodeCounter.findMany();
    applicantCookie = await loginAs('nguoiNopDon');
    staffCookie = await loginAs('nguoiXuLiDon');

    picture = await drawPicture(30);
  });

  beforeEach(() => {
    fakeOcr.confidence = 95;
    fakeOcr.reads = 0;
    fakeOcr.duringRead = async () => {};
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

  it('tải lên đọc cả trang một lần, chỉ lưu kết quả, không lưu ảnh sạch; kéo nhiều khung không đọc lại', async () => {
    const { uploadId, storagePath } = await uploadPicture();
    await check(applicantCookie, uploadId).expect(200);
    expect(await readdir(join(uploadDir, PAGE_READS_FOLDER, storagePath))).toEqual(['1.json']);

    // Dịch vụ tắt vẫn tra được: khung trên chỉ ra ô trên, khung cả trang ra đủ hai hàng, ô dưới mang nhãn là ô ngay trên
    fakeOcr.vietocrFails = true;
    expect((await readRegion(applicantCookie, { uploadId }).expect(200)).body).toEqual({ text: 'trường', cells: [{ row: 0, value: 'trường', labels: [], inTable: false }] });
    const wholePage = await request(server()).post(`/api${OCR_ENDPOINTS.region}`).set('Cookie', applicantCookie).send({ source: { uploadId }, ...REGION, box: [0, 0, 100, 100] }).expect(200);
    expect(wholePage.body).toEqual({
      text: 'trường\nluật',
      cells: [
        { row: 0, value: 'trường', labels: [], inTable: false },
        { row: 1, value: 'luật', labels: ['trường'], inTable: false },
      ],
    });
    expect(fakeOcr.reads).toBe(1);
  });

  it('dịch vụ lỗi lúc tải lên: 503, không nhận tệp', async () => {
    fakeOcr.vietocrFails = true;
    const { uploadId, storagePath } = await uploadPicture();
    expect((await check(applicantCookie, uploadId).expect(503)).body.message).toBe(OCR_MESSAGES[503]);
    expect(await hasPageRead(storagePath)).toBe(false);
  });

  it('chưa có kết quả đọc, hai khung cùng lúc: đọc từ tệp gốc đúng một lần', async () => {
    const { uploadId } = await uploadPicture();
    const responses = await Promise.all([readRegion(applicantCookie, { uploadId }), readRegion(applicantCookie, { uploadId })]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(fakeOcr.reads).toBe(1);
  });

  it('kết quả đọc kiểu cũ, chưa ghi ô trong hay ngoài bảng: đọc lại từ tệp gốc rồi lưu đè', async () => {
    const { uploadId, storagePath } = await uploadPicture();
    await check(applicantCookie, uploadId).expect(200);
    const path = join(uploadDir, PAGE_READS_FOLDER, storagePath, '1.json');
    const current = await readFile(path, 'utf8');
    await writeFile(path, current.replaceAll(/,"inTable":(true|false)/g, ''));
    await readRegion(applicantCookie, { uploadId }).expect(200);
    expect([fakeOcr.reads, await readFile(path, 'utf8')]).toEqual([2, current]);
  });

  it('không đạt chất lượng: không lưu kết quả đọc, xóa luôn tệp tạm', async () => {
    fakeOcr.confidence = 10;
    const { uploadId, storagePath } = await uploadPicture();
    expect((await check(applicantCookie, uploadId).expect(200)).body.pages[0].issues).toEqual(['unclear']);
    expect(await prisma.tempUpload.findUnique({ where: { id: uploadId } })).toBeNull();
    expect([await exists(storagePath), await hasPageRead(storagePath)]).toEqual([false, false]);
  });

  it('chữ quá nhỏ: báo lí do, không đọc chữ', async () => {
    const uploadId = (await uploadTempFiles(app, applicantCookie, { 'local-1': ['anh.png', await drawPicture(8)] }))['local-1']!;
    expect((await check(applicantCookie, uploadId).expect(200)).body).toEqual({ pages: [{ page: 1, kind: 'image', issues: ['tinyText'], warnings: [] }] });
    expect(fakeOcr.reads).toBe(0);
  });

  it('PDF scan: dừng ở trang lỗi đầu tiên, báo đúng số trang', async () => {
    const tiny = await drawPicture(8);
    const uploadId = (await uploadTempFiles(app, applicantCookie, { 'local-1': ['scan.pdf', await scannedPdf([picture, tiny, picture])] }))['local-1']!;
    expect((await check(applicantCookie, uploadId).expect(200)).body.pages).toEqual([
      { page: 1, kind: 'scan', issues: [], warnings: [] },
      { page: 2, kind: 'scan', issues: ['tinyText'], warnings: [] },
    ]);
    expect(fakeOcr.reads).toBe(1);
    expect(await prisma.tempUpload.findUnique({ where: { id: uploadId } })).toBeNull();
  });

  it('gỡ tệp: kết quả đọc mất theo tệp gốc, kể cả gỡ trong lúc đang đọc', async () => {
    const removeUpload = (uploadId: string) => request(server()).delete(`/api${uploadPath(uploadId)}`).set('Cookie', applicantCookie).expect(204);
    const done = await uploadPicture();
    await check(applicantCookie, done.uploadId).expect(200);
    await removeUpload(done.uploadId);
    expect(await hasPageRead(done.storagePath)).toBe(false);

    const reading = await uploadPicture();
    fakeOcr.duringRead = async () => void (await removeUpload(reading.uploadId));
    await check(applicantCookie, reading.uploadId);
    expect([fakeOcr.reads, await exists(PAGE_READS_FOLDER, reading.storagePath)]).toEqual([2, false]);
  });

  it('hạn tính từ lần dùng cuối: vừa kéo khung thì giữ, bỏ quên thì xóa cả tệp gốc và kết quả đọc', async () => {
    const longAgo = new Date(Date.now() - TEMP_UPLOAD_TTL_MS - 1000);
    const [used, forgotten] = [await uploadPicture(), await uploadPicture()];
    for (const { uploadId } of [used, forgotten]) {
      await check(applicantCookie, uploadId).expect(200);
      await prisma.tempUpload.update({ where: { id: uploadId }, data: { lastUsedAt: longAgo } });
    }
    await readRegion(applicantCookie, { uploadId: used.uploadId }).expect(200);
    await app.get(TempUploadsService).removeExpired();

    expect([await exists(used.storagePath), await hasPageRead(used.storagePath)]).toEqual([true, true]);
    expect([await exists(forgotten.storagePath), await hasPageRead(forgotten.storagePath)]).toEqual([false, false]);
    await readRegion(applicantCookie, { uploadId: forgotten.uploadId }).expect(422);
  });

  it('nộp đơn: kết quả đọc giữ cùng tệp của đơn, kéo lại khung lúc sửa đơn không đọc lại', async () => {
    const { uploadId, storagePath } = await uploadPicture();
    await check(applicantCookie, uploadId).expect(200);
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
    await app.get(TempUploadsService).removeExpired();
    expect([await exists(storagePath), await hasPageRead(storagePath)]).toEqual([true, true]);

    // Tệp của đơn: người nộp sửa được đơn thì đọc được, cán bộ khác thì không
    const file = await prisma.fileObject.findFirstOrThrow({ where: { formCode: code } });
    await readRegion(applicantCookie, { fileId: file.id }).expect(200);
    expect(fakeOcr.reads).toBe(1);
    expect((await readRegion(staffCookie, { fileId: file.id }).expect(404)).body.message).toBe(FILE_MESSAGES.notFound);

    // Đơn đã khóa: không đọc được nữa
    await prisma.form.update({ where: { code }, data: { status: 'xet' } });
    await readRegion(applicantCookie, { fileId: file.id }).expect(404);
  });
});
