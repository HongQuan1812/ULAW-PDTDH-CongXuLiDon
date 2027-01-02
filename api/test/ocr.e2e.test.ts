/* Test nhóm API đọc chữ theo mã tệp: quyền dùng tệp, đọc cả trang một lần lúc tải lên, kéo khung chỉ tra kết quả đã lưu, kết quả đi theo tệp gốc, hạn tính từ lần dùng cuối.
   Cần database đã migrate và seed. ai-vietocr (đọc chữ) và bước tách ô thay bằng bản giả, đếm số lần đọc; bước làm sạch ảnh có test riêng nên bỏ qua, coi như trang không có đường kẻ. */
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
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
import { usePlainMainFormType } from './plain-main-form-type';
import { removeTestTempUploads, uploadTempFiles } from './temp-uploads';

/** Tách ô, ai-vietocr giả: trang có hai ô 'trường' (phủ đúng mấy ô đen của ảnh mẫu), 'luật'; độ tự tin, lỗi, việc chen vào lúc đang đọc đặt được. */
const fakeOcr = vi.hoisted(() => ({ confidence: 95, reads: 0, splits: 0, mergedLines: 0, flipped: false, vietocrFails: false, duringRead: async () => {}, unprobed: new WeakSet<Buffer>() }));
vi.mock('../src/ocr/split/split-page-in-worker', () => ({
  splitPageInWorker: async ({ clean }: { clean: Buffer }) => {
    fakeOcr.splits++;
    const boxes = [[40, 40, 220, 100], [40, 150, 220, 190]];
    // Trang ngược đầu: lượt tách đầu ra các ô nằm ngược, app xoay trang rồi tách lại mới ra ô xuôi, khỏi đọc thử nữa
    const isFirst = !fakeOcr.flipped || fakeOcr.splits === 1;
    if (isFirst) fakeOcr.unprobed.add(clean);
    const placed = fakeOcr.flipped && isFirst ? boxes.map(([x0, y0, x1, y1]) => [400 - x1!, 200 - y1!, 400 - x0!, 200 - y0!]) : boxes;
    return { page: { turned: false, size: [400, 200], letterSize: 30, cells: placed.map((box, row) => ({ row, box })) }, mergedLines: fakeOcr.mergedLines };
  },
}));
vi.mock('../src/ocr/frame/ai-vietocr-client.service', () => ({
  AiVietocrClientService: class {
    /** Các ảnh vừa tách, đã đọc thử chiều đang có */
    private readonly probed = new WeakSet<Buffer>();
    async read(image: Buffer, boxes: unknown[]) {
      if (fakeOcr.vietocrFails) throw new Error('ai-vietocr giả lỗi');
      // Ảnh vừa tách: lần đầu là đọc thử chiều đang có, lần sau mới đọc thật
      if (fakeOcr.unprobed.delete(image)) {
        this.probed.add(image);
        return boxes.map(() => ({ text: '', prob: fakeOcr.flipped ? 0.4 : 0.9 }));
      }
      // Ảnh lạ là bản xoay 180° để đọc thử chiều ngược; trang ngược đã xoay, tách lại thì cũng là ảnh lạ nhưng đã qua hai lượt tách
      if (!this.probed.has(image) && !(fakeOcr.flipped && fakeOcr.splits === 2)) return boxes.map(() => ({ text: '', prob: fakeOcr.flipped ? 0.9 : 0.4 }));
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

/**
 * Tệp PDF một trang chữ: dòng họ tên và bảng hai cột, chữ không dấu vì dùng font có sẵn của PDF.
 * Trang 600 × 400 điểm, có cờ xoay 90° và bị cắt lề: khung kéo phải tính trên đúng phần người xem thấy (400 × 300, chữ nằm dọc).
 * @returns  nội dung tệp
 */
function textPdf(): Buffer {
  const texts: [string, number, number][] = [['Ho ten: Nguyen Van An', 120, 330], ['Ten mon', 130, 285], ['Diem', 380, 285], ['Triet hoc', 130, 245], ['8.4', 380, 245], ['Tin hoc', 130, 205], ['7.0', 380, 205]];
  const draw = [...texts.map(([text, x, y]) => `BT /F1 14 Tf ${x} ${y} Td (${text}) Tj ET`), ...[310, 270, 230, 190].map((y) => `120 ${y} m 480 ${y} l S`), ...[120, 370, 480].map((x) => `${x} 190 m ${x} 310 l S`)].join('\n');
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Count 1/Kids[3 0 R]>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 400]/CropBox[100 70 500 370]/Rotate 90/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${draw.length}>>stream\n${draw}\nendstream`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  return Buffer.from(`%PDF-1.4\n${objects.map((object, index) => `${index + 1} 0 obj\n${object}\nendobj\n`).join('')}trailer<</Root 1 0 R>>\n%%EOF`);
}

const REGION = { page: 1, box: [10, 10, 50, 50], turn: 0 };

describe('ocr theo mã tệp', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreMainFormType: () => Promise<void>;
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
    restoreMainFormType = await usePlainMainFormType(prisma);
    applicantCookie = await loginAs('nguoiNopDon');
    staffCookie = await loginAs('nguoiXuLiDon');

    picture = await drawPicture(30);
  });

  beforeEach(() => {
    fakeOcr.confidence = 95;
    fakeOcr.mergedLines = 0;
    fakeOcr.reads = 0;
    fakeOcr.splits = 0;
    fakeOcr.flipped = false;
    fakeOcr.duringRead = async () => {};
    fakeOcr.vietocrFails = false;
  });

  afterAll(async () => {
    await removeTestTempUploads(prisma);
    await prisma.fileObject.deleteMany({ where: { formCode: { in: createdCodes } } });
    await prisma.form.deleteMany({ where: { code: { in: createdCodes } } });
    await prisma.formCodeCounter.deleteMany();
    await prisma.formCodeCounter.createMany({ data: counterBackup });
    await restoreMainFormType();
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

    // Dịch vụ tắt vẫn tra được: khung trên chỉ ra ô trên, khung cả trang ra đủ hai hàng; chữ ngoài bảng không phải giá trị nên không mang nhãn
    fakeOcr.vietocrFails = true;
    expect((await readRegion(applicantCookie, { uploadId }).expect(200)).body).toEqual({ text: 'trường', cells: [{ row: 0, value: 'trường', labels: [], inTable: false }] });
    const wholePage = await request(server()).post(`/api${OCR_ENDPOINTS.region}`).set('Cookie', applicantCookie).send({ source: { uploadId }, ...REGION, box: [0, 0, 100, 100] }).expect(200);
    expect(wholePage.body).toEqual({
      text: 'trường\nluật',
      cells: [
        { row: 0, value: 'trường', labels: [], inTable: false },
        { row: 1, value: 'luật', labels: [], inTable: false },
      ],
    });
    expect(fakeOcr.reads).toBe(1);
  });

  it('trang ngược đầu: xoay cả trang, tách lại, khung kéo trên ảnh gốc vẫn ra đúng ô', async () => {
    fakeOcr.flipped = true;
    const upsideDown = await sharp(picture).rotate(180).png().toBuffer();
    const uploadId = (await uploadTempFiles(app, applicantCookie, { 'local-1': ['anh.png', upsideDown] }))['local-1']!;
    expect((await check(applicantCookie, uploadId).expect(200)).body.pages[0].issues).toEqual([]);
    expect([fakeOcr.splits, fakeOcr.reads]).toEqual([2, 1]);
    // Ô 'trường' ở góc trên trái của trang đã xoay, tức góc dưới phải của ảnh gốc
    const region = (box: number[]) => request(server()).post(`/api${OCR_ENDPOINTS.region}`).set('Cookie', applicantCookie).send({ source: { uploadId }, ...REGION, box }).expect(200);
    expect([(await region([40, 40, 50, 50])).body.text, (await region([40, 0, 50, 30])).body.text]).toEqual(['trường', 'luật']);
  });

  it('trang không in header mượn tên cột của bảng ở tệp nộp cùng; tệp cùng không dùng được thì bỏ qua', async () => {
    const [first, second] = [await uploadPicture(), await uploadPicture()];
    /** Lưu sẵn kết quả đọc một trang: bảng ba cột, sáu hàng dữ liệu, STT từ firstRow; header null: trang không in header. */
    const saveTable = async (storagePath: string, header: string[] | null, firstRow: number) => {
      const [lefts, rowHeight] = [[40, 160, 280], 25];
      const data = Array.from({ length: 6 }, (_, row) => [String(firstRow + row), `Môn thứ ${firstRow + row}`, '7.5']);
      const rows = [...(header ? [header] : []), ...data];
      const cells = rows.flatMap((texts, row) => texts.map((text, column) => ({
        row, text, value: text, prob: 0.9, box: [lefts[column]! + 10, row * rowHeight + 3, lefts[column]! + 110, row * rowHeight + 22],
        labels: header && row ? [header[column]!] : [], inTable: true, kind: header && !row ? 'header' : 'value', table: 0, u: lefts[column]! + 60, v: (row + 0.5) * rowHeight,
      })));
      const table = {
        slope: 0, headSlope: 0, u0: 40, u1: 400, v0: 0, v1: rows.length * rowHeight,
        cells: rows.flatMap((_, row) => lefts.map((left) => ({ u0: left, u1: left + 120, v0: row * rowHeight, v1: (row + 1) * rowHeight }))),
      };
      await mkdir(join(uploadDir, PAGE_READS_FOLDER, storagePath), { recursive: true });
      await writeFile(join(uploadDir, PAGE_READS_FOLDER, storagePath, '1.json'), JSON.stringify({ turned: false, upsideDown: false, size: [400, 200], letterSize: 20, tables: [table], cells }));
    };
    await saveTable(first.storagePath, ['STT', 'Tên môn', 'Điểm'], 1);
    await saveTable(second.storagePath, null, 7);
    const labelsWith = async (beside: object[]) => {
      const response = await request(server()).post(`/api${OCR_ENDPOINTS.region}`).set('Cookie', applicantCookie).send({ source: { uploadId: second.uploadId }, ...REGION, box: [0, 0, 100, 12], beside }).expect(200);
      return response.body.cells.map((cell: { labels: string[] }) => cell.labels);
    };
    expect(await labelsWith([])).toEqual([[], [], []]);
    expect(await labelsWith([{ uploadId: 'khong-co' }, { uploadId: first.uploadId }])).toEqual([['STT'], ['Tên môn'], ['Điểm']]);
    expect(fakeOcr.reads).toBe(0);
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

  it('kết quả đọc kiểu cũ, chưa lưu các bảng của trang: đọc lại từ tệp gốc rồi lưu đè', async () => {
    const { uploadId, storagePath } = await uploadPicture();
    await check(applicantCookie, uploadId).expect(200);
    const path = join(uploadDir, PAGE_READS_FOLDER, storagePath, '1.json');
    const current = await readFile(path, 'utf8');
    await writeFile(path, current.replace(',"tables":[]', ''));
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

  it('các dòng chữ dính nhau: báo lí do, không đọc chữ', async () => {
    fakeOcr.mergedLines = 61;
    const uploadId = (await uploadTempFiles(app, applicantCookie, { 'local-1': ['anh.png', picture] }))['local-1']!;
    expect((await check(applicantCookie, uploadId).expect(200)).body).toEqual({ pages: [{ page: 1, kind: 'image', issues: ['mergedLines'], warnings: [] }] });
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

  it('PDF trang chữ: lấy chữ có sẵn, không gọi ai-vietocr; kéo khung ra chữ kèm nhãn; mất kết quả thì đọc lại cũng vậy', async () => {
    fakeOcr.vietocrFails = true;
    const uploadId = (await uploadTempFiles(app, applicantCookie, { 'local-1': ['bang-diem.pdf', textPdf()] }))['local-1']!;
    expect((await check(applicantCookie, uploadId).expect(200)).body.pages).toEqual([{ page: 1, kind: 'text', issues: [], warnings: [] }]);
    const { storagePath } = await prisma.tempUpload.findUniqueOrThrow({ where: { id: uploadId } });
    expect(await hasPageRead(storagePath)).toBe(true);

    /** Khung theo điểm của trang chưa xoay, chưa cắt [trái, dưới, phải, trên] đổi ra % của trang người xem thấy (xoay phải 90°). */
    const region = (left: number, bottom: number, right: number, top: number) =>
      request(server()).post(`/api${OCR_ENDPOINTS.region}`).set('Cookie', applicantCookie).send({ source: { uploadId }, ...REGION, box: [(bottom - 70) / 3, (left - 100) / 4, (top - bottom) / 3, (right - left) / 4] }).expect(200);
    const secondRow = { text: 'Tin hoc ___ 7.0', cells: [expect.objectContaining({ value: 'Tin hoc', labels: ['Ten mon'], inTable: true }), expect.objectContaining({ value: '7.0', labels: ['Diem'], inTable: true })] };
    expect((await region(122, 192, 478, 228)).body).toEqual(secondRow);
    expect((await region(118, 322, 300, 348)).body.cells).toEqual([expect.objectContaining({ value: 'Nguyen Van An', labels: ['Ho ten'], inTable: false })]);

    await rm(join(uploadDir, PAGE_READS_FOLDER, storagePath), { recursive: true });
    expect((await region(122, 192, 478, 228)).body).toEqual(secondRow);
    expect([fakeOcr.splits, fakeOcr.reads]).toEqual([0, 0]);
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
