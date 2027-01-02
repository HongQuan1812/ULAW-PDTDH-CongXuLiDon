/* Test minh chứng đi theo câu trả lời: nộp, sửa đơn nhận và kiểm minh chứng, máy chủ tự đọc lại chữ và nhãn, tệp minh chứng lưu / gỡ / xem / xóa như mọi tệp của đơn.
   Cần database đã migrate và seed. ai-vietocr thay bằng bản giả, bước làm sạch ảnh bỏ qua. Đơn thử thuộc loại đơn mẫu có bật minh chứng (xmt). */
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import {
  ANSWER_MESSAGES,
  FormDetailSchema,
  FormSummarySchema,
  fileContentPath,
  formDetailPath,
  questionEvidenceResult,
  type EvidenceCite,
  type EvidenceFile,
  type FormDetail,
  type RoleId,
  type TableCell,
} from '@ulaw/shared';
import { PrismaService } from '../src/common/prisma.service';
import { createTestApp } from './create-test-app';
import { removeTestTempUploads, uploadTempFiles } from './temp-uploads';

/** Giấy giả 400 × 200: dòng họ tên ở trên, dòng học phần ở dưới. */
const fakeOcr = vi.hoisted(() => ({ reads: 0, texts: ['', '', ''], probed: new WeakSet<Buffer>() }));
vi.mock('../src/ocr/split/split-page-in-worker', () => ({
  splitPageInWorker: async () => {
    const cells = [{ row: 0, box: [20, 20, 380, 60] }, { row: 1, box: [20, 120, 190, 160] }, { row: 1, box: [210, 120, 380, 160] }];
    return { page: { turned: false, size: [400, 200], letterSize: 30, cells }, mergedLines: 0 };
  },
}));
vi.mock('../src/ocr/frame/ai-vietocr-client.service', () => ({
  AiVietocrClientService: class {
    async read(image: Buffer) {
      // Lần đầu gặp một ảnh là lượt đọc thử xem trang có ngược đầu không: hai chiều như nhau, coi như trang xuôi
      if (!fakeOcr.probed.has(image)) {
        fakeOcr.probed.add(image);
        return [];
      }
      fakeOcr.reads++;
      return fakeOcr.texts.map((text) => ({ text, prob: 0.95 }));
    }
  },
}));
vi.mock('../src/ocr/clean/clean-page', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/ocr/clean/clean-page')>()),
  prepareImage: async (normalized: Buffer) => ({ clean: normalized, grid: await sharp(normalized).linear(0).png().toBuffer() }),
}));

const NAME_BOX: [number, number, number, number] = [0, 0, 100, 40];
const ROW_BOX: [number, number, number, number] = [0, 50, 100, 45];

/** Đoạn trích như trình duyệt gửi, chữ máy bịa. */
const cite = (keys: string[], box: typeof NAME_BOX): EvidenceCite => ({ kind: 'box', keys, page: 1, box, turn: 0, machineText: 'BỊA', cells: [{ row: 0, value: 'BỊA', labels: ['BỊA'], inTable: false }] });

describe('minh chứng đi theo câu trả lời', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let uploadDir: string;
  let picture: Buffer;
  let cookie: string;
  /** Key của dòng học phần thứ nhất, thứ hai */
  let rowKeys: string[][];
  let counterBackup: { prefix: string; year: number; version: number; last: number }[];
  const createdCodes: string[] = [];
  const server = () => app.getHttpServer();

  async function loginAs(role: RoleId): Promise<string> {
    const response = await request(server()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((part) => part.split(';')[0]).join('; ');
  }

  /** Tệp minh chứng mới (id tạm), trích đủ họ tên và các dòng. */
  const newFile = (cites: EvidenceCite[] = [cite(['ho_ten'], NAME_BOX), cite(rowKeys[0]!, ROW_BOX)], id = 'local-1', name = 'bang-diem.png'): EvidenceFile => ({ id, name, sizeBytes: 1, cites });

  /** Nộp đơn / sửa đơn (có mã đơn), tải trước các tệp mới. */
  async function send(rows: TableCell[][], files: EvidenceFile[], options: { code?: string; extraUploads?: string[] } = {}) {
    const newFiles = files.filter((file) => file.id.startsWith('local-'));
    const uploads = Object.fromEntries([...newFiles.map((file) => [file.id, file.name] as const), ...(options.extraUploads ?? []).map((id) => [id, `${id}.png`] as const)].map(([id, name]) => [id, [name, picture] as const]));
    const uploadIds = await uploadTempFiles(app, cookie, uploads);
    const body = { answers: { 'hoc-phan': rows }, evidence: { 'hoc-phan': files }, committed: true, uploadIds };
    return options.code
      ? request(server()).put(`/api${formDetailPath(options.code)}`).set('Cookie', cookie).send(body)
      : request(server()).post('/api/forms').set('Cookie', cookie).send({ formTypeId: 'xmt', ...body });
  }

  const detailOf = async (code: string): Promise<FormDetail> =>
    FormDetailSchema.parse((await request(server()).get(`/api${formDetailPath(code)}`).set('Cookie', cookie).expect(200)).body);

  /** Nộp đơn hợp lệ một dòng Triết học, 8. */
  async function submitOk(): Promise<FormDetail> {
    const response = await send([['Triết học', 3, 8]], [newFile()]);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    const { code } = FormSummarySchema.parse(response.body);
    createdCodes.push(code);
    return detailOf(code);
  }

  /** Kết quả so khớp từng key của câu học phần. */
  function matchesOf(form: FormDetail) {
    const question = form.sections.flatMap((section) => section.questions).find(({ id }) => id === 'hoc-phan')!;
    const applicant = { name: form.applicant.name, studentId: form.studentId };
    return questionEvidenceResult(question, form.answers['hoc-phan'], form.evidence['hoc-phan'] ?? [], applicant)!.keys.map(({ match }) => match);
  }

  beforeAll(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'ulaw-evidence-'));
    process.env['UPLOAD_DIR'] = uploadDir;
    app = await createTestApp();
    prisma = app.get(PrismaService);
    counterBackup = await prisma.formCodeCounter.findMany();
    cookie = await loginAs('nguoiNopDon');
    picture = await sharp({ create: { width: 400, height: 200, channels: 3, background: '#fff' } }).png().toBuffer();
    // Key theo đơn mẫu của cùng loại đơn: dòng 1; dòng 2 chỉ khác số cuối
    const seeded = await prisma.form.findFirstOrThrow({ where: { formTypeId: 'xmt', code: { notIn: createdCodes } } });
    const seededCites = Object.values(seeded.evidence as unknown as FormDetail['evidence'])[0]![0]!.cites!;
    const firstRow = seededCites.find(({ keys }) => keys.length === 2)!.keys;
    rowKeys = [firstRow, firstRow.map((key) => key.replace(/1$/, '2'))];
  });

  beforeEach(async () => {
    fakeOcr.reads = 0;
    const me = (await request(server()).get('/api/auth/me').set('Cookie', cookie).expect(200)).body.user as { name: string };
    fakeOcr.texts = [`Họ tên: ${me.name}`, 'Môn học: Triết học', 'Điểm: 8.0'];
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

  it('nộp đơn: lưu minh chứng riêng câu trả lời, chữ và nhãn do máy chủ đọc, không tin bản trình duyệt gửi; so ra Khớp', async () => {
    const form = await submitOk();
    expect(form.answers['hoc-phan']).toEqual([['Triết học', 3, 8]]);
    const [file] = form.evidence['hoc-phan']!;
    expect(file).toMatchObject({ name: 'bang-diem.png', sizeBytes: picture.byteLength });
    expect(file!.id).toMatch(/^file-/);
    expect(file!.cites![1]).toMatchObject({
      keys: rowKeys[0],
      machineText: 'Môn học: Triết học ___ Điểm: 8.0',
      cells: [
        { row: 0, value: 'Triết học', labels: ['Môn học'], inTable: false },
        { row: 0, value: '8.0', labels: ['Điểm'], inTable: false },
      ],
    });
    expect(matchesOf(form)).toEqual(['match', 'match', 'match']);
  });

  it('kết quả cả đơn: có ở chi tiết và danh sách của người nộp, cán bộ; sửa đơn thì tính lại', async () => {
    const form = await submitOk();
    const matchIn = async (path: string, viewer: string) => {
      const { body } = await request(server()).get(`/api${path}?search=${form.code}`).set('Cookie', viewer).expect(200);
      return (body.forms as { code: string; match: string | null }[]).find(({ code }) => code === form.code)!.match;
    };
    expect(form.match).toBe('match');
    expect(await matchIn('/forms/mine', cookie)).toBe('match');
    // Tệp mới không có nhãn Điểm trên giấy: không chắc nên Cần xem lại, vẫn gửi được
    fakeOcr.texts[2] = 'Tín chỉ: 8.0';
    const edited = await send([['Triết học', 3, 8]], [newFile(undefined, 'local-3')], { code: form.code });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    expect((await detailOf(form.code)).match).toBe('review');
    expect(await matchIn('/forms', await loginAs('nguoiXuLiDon'))).toBe('review');
  });

  it('còn chỗ Lệch: nộp, sửa đều 422, không lưu gì; tính theo chữ máy chủ tự đọc, trình duyệt khai khớp cũng không qua', async () => {
    const form = await submitOk();
    const before = [await prisma.form.count(), await prisma.fileObject.count()];
    const claimed = cite(rowKeys[0]!, ROW_BOX);
    claimed.machineText = 'Triết học ___ 9';
    claimed.cells = [{ row: 0, value: 'Triết học', labels: ['Môn học'], inTable: false }, { row: 0, value: '9', labels: ['Điểm'], inTable: false }];
    const wrongRow = [['Triết học', 3, 9]];
    for (const response of [
      await send(wrongRow, [newFile([cite(['ho_ten'], NAME_BOX), claimed])]),
      await send(wrongRow, form.evidence['hoc-phan']!, { code: form.code }),
    ]) {
      expect(response.status, JSON.stringify(response.body)).toBe(422);
      expect(response.body.message).toContain('Lệch: Học phần 1 · Điểm học phần.');
    }
    expect([await prisma.form.count(), await prisma.fileObject.count()]).toEqual(before);
    expect((await detailOf(form.code)).answers).toEqual(form.answers);
  });

  it('thiếu tệp, thiếu đoạn trích, sai đuôi, tệp thừa: 422, không lưu gì', async () => {
    const before = [await prisma.form.count(), await prisma.fileObject.count()];
    const rows = [['Triết học', 3, 8]];
    const messageOf = async (response: PromiseLike<request.Response>) => {
      const { status, body } = await response;
      expect(status, JSON.stringify(body)).toBe(422);
      return body.message as string;
    };
    expect(await messageOf(send(rows, []))).toContain('Học phần xin miễn');
    expect(await messageOf(send(rows, [newFile([cite(['ho_ten'], NAME_BOX)])]))).toContain('Học phần xin miễn');
    expect(await messageOf(send(rows, [newFile(undefined, 'local-1', 'bang-diem.jpeg'), newFile([cite(['ho_ten'], NAME_BOX)], 'local-2', 'la.docx')]))).toContain('Học phần xin miễn');
    expect(await messageOf(send(rows, [newFile()], { extraUploads: ['local-9'] }))).toBe(ANSWER_MESSAGES.unexpectedFiles);
    expect([await prisma.form.count(), await prisma.fileObject.count()]).toEqual(before);
  });

  it('khoanh thiếu một cột, không đọc ra chữ nào: 422', async () => {
    const messageOf = async (texts: string[]) => {
      fakeOcr.texts = [fakeOcr.texts[0]!, ...texts];
      const { status, body } = await send([['Triết học', 3, 8]], [newFile()]);
      expect(status, JSON.stringify(body)).toBe(422);
      return body.message as string;
    };
    expect(await messageOf(['Môn học: Triết học', ''])).toContain('Chưa thấy trong khung: Học phần 1 · Điểm học phần.');
    expect(await messageOf(['', ''])).toMatch(/Không đọc được: Học phần 1 · .+, Học phần 1 · Điểm học phần\./);
  });

  it('sửa câu trả lời: đoạn trích giữ nguyên thì không đọc lại, chỉ so lại', async () => {
    const form = await submitOk();
    fakeOcr.reads = 0;
    const response = await send([['Triết học', 4, 8]], form.evidence['hoc-phan']!, { code: form.code });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    const edited = FormDetailSchema.parse(response.body);
    expect(edited.evidence).toEqual(form.evidence);
    expect(fakeOcr.reads).toBe(0);
    expect(matchesOf(edited)).toEqual(['match', 'match', 'match']);
  });

  it('sửa đơn: gỡ tệp minh chứng thì xóa hẳn; tệp mới, dòng mới được nhận', async () => {
    const form = await submitOk();
    const oldId = form.evidence['hoc-phan']![0]!.id;
    const rows = [['Triết học', 3, 8], ['Triết học', 2, 8]];
    const files = [newFile([cite(['ho_ten'], NAME_BOX), cite(rowKeys[0]!, ROW_BOX), cite(rowKeys[1]!, ROW_BOX)], 'local-5')];
    const response = await send(rows, files, { code: form.code });
    expect(response.status, JSON.stringify(response.body)).toBe(200);

    const edited = FormDetailSchema.parse(response.body);
    const stored = await prisma.fileObject.findMany({ where: { formCode: form.code } });
    expect(stored.map(({ id }) => id)).toEqual([edited.evidence['hoc-phan']![0]!.id]);
    expect(await readdir(uploadDir)).toContain(stored[0]!.storagePath);
    await request(server()).get(`/api${fileContentPath(oldId)}`).set('Cookie', cookie).expect(404);
    expect(matchesOf(edited)).toEqual(['match', 'match', 'match', 'match', 'match']);
  });

  it('một tệp dùng ở hai câu: lưu một tệp; gỡ ở một câu thì còn, gỡ ở cả hai mới xóa', async () => {
    // Thêm câu Tải tệp vào loại đơn mẫu trong lúc thử
    const version = await prisma.formTypeVersion.findFirstOrThrow({ where: { formTypeId: 'xmt', status: 'open' } });
    const giay = { id: 'giay', type: 'file', label: 'Giấy tờ khác', required: false, accept: ['png'], maxMB: 5 };
    const sections = [...(version.sections as unknown as object[]), { id: 'phan-giay', title: 'Giấy tờ', main: false, questions: [giay] }];
    await prisma.formTypeVersion.update({ where: { formTypeId_version: { formTypeId: version.formTypeId, version: version.version } }, data: { sections: sections as never } });
    try {
      // Nộp: cùng id tạm ở hai câu, chỉ tải lên một lần
      const { cites: _cites, ...bare } = newFile();
      const uploadIds = await uploadTempFiles(app, cookie, { 'local-1': ['bang-diem.png', picture] });
      const rows = [['Triết học', 3, 8]];
      const body = { formTypeId: 'xmt', answers: { 'hoc-phan': rows, giay: [bare] }, evidence: { 'hoc-phan': [newFile()] }, committed: true, uploadIds };
      const response = await request(server()).post('/api/forms').set('Cookie', cookie).send(body);
      expect(response.status, JSON.stringify(response.body)).toBe(201);
      const { code } = FormSummarySchema.parse(response.body);
      createdCodes.push(code);
      const form = await detailOf(code);
      const [saved] = form.evidence['hoc-phan']!;
      const storedIds = async () => (await prisma.fileObject.findMany({ where: { formCode: code } })).map(({ id }) => id);
      expect(await storedIds()).toEqual([saved!.id]);
      expect(form.answers['giay']).toEqual([{ id: saved!.id, name: saved!.name, sizeBytes: saved!.sizeBytes }]);

      // Sửa: gỡ ở câu Giấy tờ, tệp vẫn còn cho câu học phần; rồi thay tệp ở câu học phần, tệp cũ mới bị xóa
      const edit = (answers: object, evidence: object, ids: Record<string, string> = {}) =>
        request(server()).put(`/api${formDetailPath(code)}`).set('Cookie', cookie).send({ answers, evidence, committed: true, uploadIds: ids });
      expect((await edit({ 'hoc-phan': rows, giay: [] }, form.evidence)).status).toBe(200);
      expect(await storedIds()).toEqual([saved!.id]);
      const newIds = await uploadTempFiles(app, cookie, { 'local-2': ['moi.png', picture] });
      expect((await edit({ 'hoc-phan': rows, giay: [] }, { 'hoc-phan': [newFile(undefined, 'local-2', 'moi.png')] }, newIds)).status).toBe(200);
      expect(await storedIds()).not.toContain(saved!.id);
    } finally {
      await prisma.formTypeVersion.update({ where: { formTypeId_version: { formTypeId: version.formTypeId, version: version.version } }, data: { sections: version.sections as never } });
    }
  });

  it('tải tệp minh chứng: người nộp, cán bộ xem được; xóa đơn thì tệp mất theo, cả trên ổ đĩa', async () => {
    const form = await submitOk();
    const { id } = form.evidence['hoc-phan']![0]!;
    const { storagePath } = await prisma.fileObject.findUniqueOrThrow({ where: { id } });
    for (const viewer of [cookie, await loginAs('nguoiXuLiDon')]) await request(server()).get(`/api${fileContentPath(id)}`).set('Cookie', viewer).expect(200);

    await request(server()).delete(`/api${formDetailPath(form.code)}`).set('Cookie', cookie).expect(204);
    expect(await prisma.fileObject.findUnique({ where: { id } })).toBeNull();
    expect(await readdir(uploadDir)).not.toContain(storagePath);
  });
});
