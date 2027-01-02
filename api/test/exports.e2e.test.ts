/* Test nhóm API exports: mẫu xuất file (danh sách, lưu, mẫu gốc, kiểm tra mã), xuất một lá đơn (PDF) và xuất danh sách đơn (Excel).
   Cần database đã migrate và seed (mẫu tpl-demo của loại đơn xmr). Test thêm mẫu tên bắt đầu bằng TEST_NAME rồi xóa sạch khi xong. */
import { spawnSync } from 'node:child_process';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request, { type Response } from 'supertest';
import {
  ApiErrorBodySchema,
  DOCX_CONTENT_TYPE,
  PDF_CONTENT_TYPE,
  EXPORT_MESSAGES,
  EXPORT_TEMPLATE_FIELDS,
  ExportTemplateCheckSchema,
  ExportTemplatesResponseSchema,
  FORM_MESSAGES,
  FormTypeSchema,
  SEED_EXPORT_TEMPLATE,
  UPLOAD_MESSAGES,
  XLSX_CONTENT_TYPE,
  exportTemplatePath,
  filterTableExportPath,
  exportTemplatesPath,
  formExportCheckPath,
  formExportPath,
  type ExportDraftRequest,
  type RoleId,
  type SaveExportTemplatesRequest,
} from '@ulaw/shared';
import { PrismaService } from '../src/common/prisma.service';
import { pdfPageTexts, withPdfFile } from '../src/ocr/pdf/pdf-pages';
import { createTestApp } from './create-test-app';
import { removeTestTempUploads, uploadTempFiles } from './temp-uploads';

/** Đơn của sv-1 (người nộp đơn khi đăng nhập thử) và đơn của sinh viên khác (sv-2), trong dữ liệu mẫu. */
const OWN_FORM_CODE = 'XMR-2026-001-01520';
const OTHER_FORM_CODE = 'XMR-2026-001-01500';

/** Tên các mẫu test thêm, để dọn sau. */
const TEST_NAME = 'Mẫu thử e2e';

/**
 * Đọc body nhị phân của response (supertest mặc định không gom body nhị phân).
 * @param response  response đang nhận (trong Node là luồng dữ liệu)
 * @param callback  báo xong, kèm nội dung
 */
function binaryParser(response: Response, callback: (error: Error | null, body: Buffer) => void): void {
  const stream = response as unknown as NodeJS.ReadableStream;
  const chunks: Buffer[] = [];
  stream.on('data', (chunk: Buffer) => chunks.push(chunk));
  stream.on('end', () => callback(null, Buffer.concat(chunks)));
}

/** Máy chạy test có LibreOffice (đổi Word sang PDF) không; máy không có thì bỏ qua test xuất đơn. */
const HAS_LIBREOFFICE = spawnSync('soffice', ['--version']).status === 0;

/**
 * Chữ của mọi trang một file PDF.
 * @param bytes  nội dung file PDF
 * @returns      chữ, mọi khoảng trắng, xuống dòng thành một dấu cách
 */
async function pdfText(bytes: Buffer): Promise<string> {
  return (await withPdfFile(bytes, pdfPageTexts)).join(' ').replace(/\s+/g, ' ');
}

/**
 * Câu báo lỗi trong body response, đúng dạng ApiErrorBody.
 * @param response  response lỗi
 * @returns         câu báo
 */
const messageOf = (response: Response) => ApiErrorBodySchema.parse(response.body).message;

describe('exports', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let sampleDocx: Buffer;
  let xmrDraft: ExportDraftRequest;
  const server = () => app.getHttpServer();

  /** Đăng nhập thử, trả cookie để gửi kèm các request sau. */
  async function loginAs(role: RoleId): Promise<string> {
    const response = await request(server()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((cookie) => cookie.split(';')[0]).join('; ');
  }

  /**
   * Lưu các thay đổi về mẫu như trình duyệt: tải các file mới lên chỗ tạm rồi gửi thay đổi kèm mã tệp tạm.
   * @param cookie      phiên của người lưu
   * @param changes     xóa, đổi tên, thêm
   * @param files       file mới: id tạm → [tên file, nội dung]
   * @param formTypeId  mã loại đơn
   * @returns           expect(mã trạng thái): gửi rồi kiểm mã trạng thái, trả response
   */
  function saveTemplates(cookie: string, changes: Omit<SaveExportTemplatesRequest, 'uploadIds'>, files: Record<string, [string, Buffer]> = {}, formTypeId = 'xmr') {
    return {
      expect: async (status: number) => {
        const uploadIds = await uploadTempFiles(app, cookie, files);
        return request(server()).put(`/api${exportTemplatesPath(formTypeId)}`).set('Cookie', cookie).send({ ...changes, uploadIds }).expect(status);
      },
    };
  }

  /** Xóa các mẫu test đã thêm. */
  const cleanUp = () => prisma.exportTemplate.deleteMany({ where: { name: { startsWith: TEST_NAME } } });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await cleanUp();

    // Nội dung mẫu có sẵn và cấu trúc loại đơn xmr, dùng làm file tải lên và bản soạn
    sampleDocx = Buffer.from((await prisma.exportTemplate.findUniqueOrThrow({ where: { id: SEED_EXPORT_TEMPLATE.id } })).content);
    const studentCookie = await loginAs('nguoiNopDon');
    const xmr = FormTypeSchema.parse((await request(server()).get('/api/form-types/xmr').set('Cookie', studentCookie).expect(200)).body);
    xmrDraft = { name: xmr.name, prefix: 'XMR', sections: xmr.sections };
  });

  afterAll(async () => {
    await cleanUp();
    await removeTestTempUploads(prisma);
    await app.close();
  });

  it('chưa đăng nhập: 401', async () => {
    const response = await request(server()).get(`/api${exportTemplatesPath('xmr')}`).expect(401);
    expect(messageOf(response)).toBe(EXPORT_MESSAGES[401]);
    await request(server()).post(`/api${formExportPath(OWN_FORM_CODE)}`).send({ templateId: SEED_EXPORT_TEMPLATE.id }).expect(401);
  });

  it('danh sách mẫu: ai đăng nhập cũng xem được', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const response = await request(server()).get(`/api${exportTemplatesPath('xmr')}`).set('Cookie', cookie).expect(200);
    const { templates } = ExportTemplatesResponseSchema.parse(response.body);
    expect(templates.find((template) => template.id === SEED_EXPORT_TEMPLATE.id)).toMatchObject({
      name: SEED_EXPORT_TEMPLATE.name,
      fileName: SEED_EXPORT_TEMPLATE.fileName,
      uploadedAt: SEED_EXPORT_TEMPLATE.uploadedAt,
    });
  });

  it('quản lí mẫu khi không có quyền manageFormTypes: 403', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const calls = [
      saveTemplates(cookie, { removed: [], renamed: [], added: [] }),
      request(server()).get(`/api${exportTemplatePath('xmr', SEED_EXPORT_TEMPLATE.id, 'file')}`).set('Cookie', cookie),
      request(server()).post(`/api${exportTemplatePath('xmr', SEED_EXPORT_TEMPLATE.id, 'check')}`).set('Cookie', cookie).send(xmrDraft),
      request(server()).post('/api/export-templates/check').set('Cookie', cookie),
      request(server()).post(`/api${exportTemplatePath('xmr', SEED_EXPORT_TEMPLATE.id, 'export')}`).set('Cookie', cookie),
    ];
    for (const call of calls) expect(messageOf(await call.expect(403))).toBe(EXPORT_MESSAGES[403]);
  });

  it('mẫu gốc: trả file .docx còn nguyên, tên file lúc tải lên', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const response = await request(server())
      .get(`/api${exportTemplatePath('xmr', SEED_EXPORT_TEMPLATE.id, 'file')}`)
      .set('Cookie', cookie)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(response.headers['content-type']).toContain(DOCX_CONTENT_TYPE);
    expect(response.headers['content-disposition']).toContain(encodeURIComponent(SEED_EXPORT_TEMPLATE.fileName));
    expect(Buffer.compare(response.body as Buffer, sampleDocx)).toBe(0);

    // Loại đơn, mẫu không có: 404
    const noFormType = await request(server()).get(`/api${exportTemplatePath('khong-co', SEED_EXPORT_TEMPLATE.id, 'file')}`).set('Cookie', cookie).expect(404);
    expect(messageOf(noFormType)).toBe(EXPORT_MESSAGES.formTypeNotFound);
    const noTemplate = await request(server()).get(`/api${exportTemplatePath('xmr', 'khong-co', 'file')}`).set('Cookie', cookie).expect(404);
    expect(messageOf(noTemplate)).toBe(EXPORT_MESSAGES.templateNotFound);
  });

  it('kiểm tra mã mẫu đã lưu: mọi mã đều có trong loại đơn; bản soạn sai dạng thì 422', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const path = `/api${exportTemplatePath('xmr', SEED_EXPORT_TEMPLATE.id, 'check')}`;
    const check = ExportTemplateCheckSchema.parse((await request(server()).post(path).set('Cookie', cookie).send(xmrDraft).expect(200)).body);
    expect(check).toMatchObject({ unknown: [], error: '' });
    expect(check.found).toContain('ho_ten');

    const invalid = await request(server()).post(path).set('Cookie', cookie).send({ sections: 'sai' }).expect(422);
    expect(messageOf(invalid)).toBe(EXPORT_MESSAGES.invalidRequest);
  });

  it('kiểm tra mã file chưa lưu: đọc được file gửi kèm; không phải .docx thì 422', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const checkFile = (fileName: string, content: Buffer) =>
      request(server())
        .post('/api/export-templates/check')
        .set('Cookie', cookie)
        .field(EXPORT_TEMPLATE_FIELDS.draft, JSON.stringify(xmrDraft))
        .attach(EXPORT_TEMPLATE_FIELDS.file, content, fileName);

    const check = ExportTemplateCheckSchema.parse((await checkFile('mẫu mới.docx', sampleDocx).expect(200)).body);
    expect(check).toMatchObject({ unknown: [], error: '' });

    expect(messageOf(await checkFile('mau.doc', sampleDocx).expect(422))).toBe(EXPORT_MESSAGES.notTemplateFile);
    expect(messageOf(await checkFile('hong.docx', Buffer.from('không phải docx')).expect(422))).toBe(EXPORT_MESSAGES.unreadable);
  });

  it('lưu các mẫu: thêm, đổi tên, xóa trong một lần', async () => {
    const cookie = await loginAs('nguoiXuLiDon');

    // Thêm hai mẫu; tên file có dấu vẫn giữ đúng chữ
    const added = ExportTemplatesResponseSchema.parse(
      (
        await saveTemplates(
          cookie,
          { removed: [], renamed: [], added: [{ tempId: 'local-1', name: `${TEST_NAME} 1`, purpose: 'form' }, { tempId: 'local-2', name: `  ${TEST_NAME} 2 `, purpose: 'form' }] },
          { 'local-1': ['mẫu một.docx', sampleDocx], 'local-2': ['mau-hai.docx', sampleDocx] },
        ).expect(200)
      ).body,
    ).templates;
    const [first, second] = added.filter((template) => template.name.startsWith(TEST_NAME));
    expect(first).toMatchObject({ name: `${TEST_NAME} 1`, fileName: 'mẫu một.docx', sizeBytes: sampleDocx.byteLength });
    expect(second).toMatchObject({ name: `${TEST_NAME} 2`, fileName: 'mau-hai.docx' });

    // Xóa mẫu thứ nhất, đổi tên mẫu thứ hai
    const saved = ExportTemplatesResponseSchema.parse(
      (await saveTemplates(cookie, { removed: [first!.id], renamed: [{ templateId: second!.id, name: `${TEST_NAME} đổi tên` }], added: [] }).expect(200)).body,
    ).templates;
    expect(saved.map((template) => template.id)).not.toContain(first!.id);
    expect(saved.find((template) => template.id === second!.id)?.name).toBe(`${TEST_NAME} đổi tên`);
  });

  it('lưu các mẫu: sai một chỗ thì không lưu gì', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const countTestTemplates = () => prisma.exportTemplate.count({ where: { name: { startsWith: TEST_NAME } } });
    const before = await countTestTemplates();
    const goodFile: Record<string, [string, Buffer]> = { 'local-1': ['tot.docx', sampleDocx] };

    // Thiếu file của mẫu mới
    const missing = await saveTemplates(cookie, {
      removed: [],
      renamed: [],
      added: [{ tempId: 'local-1', name: `${TEST_NAME} có file`, purpose: 'form' }, { tempId: 'local-2', name: `${TEST_NAME} thiếu file`, purpose: 'form' }],
    }, goodFile).expect(422);
    expect(messageOf(missing)).toBe(EXPORT_MESSAGES.fileMissing(`${TEST_NAME} thiếu file`));

    // Mẫu cần xóa không còn
    const gone = await saveTemplates(cookie, { removed: ['khong-co'], renamed: [], added: [{ tempId: 'local-1', name: `${TEST_NAME} x`, purpose: 'form' }] }, goodFile).expect(404);
    expect(messageOf(gone)).toBe(EXPORT_MESSAGES.templateNotFound);

    // Phần chữ sai dạng, loại đơn không có
    const invalid = await saveTemplates(cookie, { removed: [], renamed: [], added: [{ tempId: 'local-1', name: '   ', purpose: 'form' }] }, goodFile).expect(422);
    expect(messageOf(invalid)).toBe(EXPORT_MESSAGES.invalidRequest);
    const noFormType = await saveTemplates(cookie, { removed: [], renamed: [], added: [] }, {}, 'khong-co').expect(404);
    expect(messageOf(noFormType)).toBe(EXPORT_MESSAGES.formTypeNotFound);

    expect(await countTestTemplates()).toBe(before);
  });

  it('lưu các mẫu: nhận tệp tạm rồi xóa; tệp tạm của người khác thì không lưu gì', async () => {
    const staffCookie = await loginAs('nguoiXuLiDon');
    const adminCookie = await loginAs('admin');
    const added = [{ tempId: 'local-1', name: `${TEST_NAME} tệp tạm`, purpose: 'form' as const }];
    const tempRows = (uploadIds: Record<string, string>) => prisma.tempUpload.count({ where: { id: { in: Object.values(uploadIds) } } });

    // Tệp tạm do người khác tải: không lưu, tệp tạm còn nguyên
    const othersUploadIds = await uploadTempFiles(app, adminCookie, { 'local-1': ['cua-admin.docx', sampleDocx] });
    const foreign = await request(server())
      .put(`/api${exportTemplatesPath('xmr')}`)
      .set('Cookie', staffCookie)
      .send({ removed: [], renamed: [], added, uploadIds: othersUploadIds })
      .expect(422);
    expect(messageOf(foreign)).toBe(UPLOAD_MESSAGES.gone);
    expect(await tempRows(othersUploadIds)).toBe(1);

    // Tệp tạm của mình: lưu thành mẫu, dòng tạm bị xóa, gửi lại cùng mã thì báo hết hạn
    const uploadIds = await uploadTempFiles(app, staffCookie, { 'local-1': ['cua-minh.docx', sampleDocx] });
    const body = { removed: [], renamed: [], added, uploadIds };
    const saved = ExportTemplatesResponseSchema.parse((await request(server()).put(`/api${exportTemplatesPath('xmr')}`).set('Cookie', staffCookie).send(body).expect(200)).body);
    expect(saved.templates.find((template) => template.name === `${TEST_NAME} tệp tạm`)).toMatchObject({ fileName: 'cua-minh.docx', sizeBytes: sampleDocx.byteLength });
    expect(await tempRows(uploadIds)).toBe(0);
    const again = await request(server()).put(`/api${exportTemplatesPath('xmr')}`).set('Cookie', staffCookie).send(body).expect(422);
    expect(messageOf(again)).toBe(UPLOAD_MESSAGES.gone);
  });

  it.skipIf(!HAS_LIBREOFFICE)('xuất đơn của mình: điền họ tên, mã đơn, không còn mã trong ngoặc', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const response = await request(server())
      .post(`/api${formExportPath(OWN_FORM_CODE)}`)
      .set('Cookie', cookie)
      .send({ templateId: SEED_EXPORT_TEMPLATE.id })
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(response.headers['content-type']).toContain(PDF_CONTENT_TYPE);
    expect(response.headers['content-disposition']).toMatch(new RegExp(`${OWN_FORM_CODE}_.*\\.pdf`));

    const owner = await prisma.user.findUniqueOrThrow({ where: { id: 'sv-1' } });
    const text = await pdfText(response.body as Buffer);
    expect(text).toContain(owner.name);
    expect(text).toContain(OWN_FORM_CODE);
    expect(text).not.toMatch(/\{[#/]?[a-z_]+\}/);
  });

  it.skipIf(!HAS_LIBREOFFICE)('xuất đơn: điền MSSV ghi trong lá đơn lúc nộp, đổi MSSV đang dùng sau đó không đổi', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const exportOwnForm = async () =>
      pdfText(
        (await request(server()).post(`/api${formExportPath(OWN_FORM_CODE)}`).set('Cookie', cookie).send({ templateId: SEED_EXPORT_TEMPLATE.id }).buffer(true).parse(binaryParser).expect(200))
          .body as Buffer,
      );
    const { studentId } = await prisma.form.findUniqueOrThrow({ where: { code: OWN_FORM_CODE } });
    const otherStudentId = (await prisma.studentInfo.findFirstOrThrow({ where: { userId: 'sv-1', studentId: { not: studentId! } } })).studentId;
    expect(await exportOwnForm()).toContain(studentId);

    await prisma.user.update({ where: { id: 'sv-1' }, data: { mainStudentId: otherStudentId } });
    const text = await exportOwnForm();
    await prisma.user.update({ where: { id: 'sv-1' }, data: { mainStudentId: null } });
    expect(text).toContain(studentId);
    expect(text).not.toContain(otherStudentId);
  });

  it.skipIf(!HAS_LIBREOFFICE)('xuất đơn: đơn người khác 404 với người nộp đơn, cán bộ xem mọi đơn thì xuất được', async () => {
    const exportOther = (cookie: string, templateId: string = SEED_EXPORT_TEMPLATE.id) =>
      request(server()).post(`/api${formExportPath(OTHER_FORM_CODE)}`).set('Cookie', cookie).send({ templateId });

    const student = await loginAs('nguoiNopDon');
    expect(messageOf(await exportOther(student).expect(404))).toBe(FORM_MESSAGES.notFound);
    expect(FORM_MESSAGES.notFound).toBe(EXPORT_MESSAGES.formNotFound);

    const staff = await loginAs('nguoiXuLiDon');
    await exportOther(staff).expect(200);
    expect(messageOf(await exportOther(staff, 'khong-co').expect(404))).toBe(EXPORT_MESSAGES.templateNotFound);

    const invalid = await request(server()).post(`/api${formExportPath(OTHER_FORM_CODE)}`).set('Cookie', staff).send({}).expect(422);
    expect(messageOf(invalid)).toBe(EXPORT_MESSAGES.invalidRequest);
  });

  it('kiểm tra mã của mẫu theo đơn: người xem đơn được kiểm, đơn người khác 404, mẫu không có 404', async () => {
    const checkOther = (cookie: string, templateId: string = SEED_EXPORT_TEMPLATE.id) =>
      request(server()).post(`/api${formExportCheckPath(OTHER_FORM_CODE)}`).set('Cookie', cookie).send({ templateId });
    const student = await loginAs('nguoiNopDon');

    // Đơn của mình: kiểm tra được kể cả khi không có quyền quản lí loại đơn; kết quả đúng dạng ExportTemplateCheck
    const own = await request(server())
      .post(`/api${formExportCheckPath(OWN_FORM_CODE)}`)
      .set('Cookie', student)
      .send({ templateId: SEED_EXPORT_TEMPLATE.id })
      .expect(200);
    const check = ExportTemplateCheckSchema.parse(own.body);
    expect(check.found.length).toBeGreaterThan(0);

    // Đơn người khác thì 404 với người nộp đơn, cán bộ thì kiểm được; mẫu không có thì 404; body sai thì 422
    expect(messageOf(await checkOther(student).expect(404))).toBe(EXPORT_MESSAGES.formNotFound);
    const staff = await loginAs('nguoiXuLiDon');
    await checkOther(staff).expect(200);
    expect(messageOf(await checkOther(staff, 'khong-co').expect(404))).toBe(EXPORT_MESSAGES.templateNotFound);
    await request(server()).post(`/api${formExportCheckPath(OTHER_FORM_CODE)}`).set('Cookie', staff).send({}).expect(422);
    await request(server()).post(`/api${formExportCheckPath(OWN_FORM_CODE)}`).send({ templateId: SEED_EXPORT_TEMPLATE.id }).expect(401);
  });

  it('mẫu danh sách đơn: lưu file .xlsx, kiểm tra mã, xuất mọi đơn của loại đơn mỗi đơn một hàng', async () => {
    const cookie = await loginAs('nguoiXuLiDon');

    // Mẫu: hàng 1 tiêu đề (mã chung), hàng 2 hàng mẫu của đơn
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Danh sách đơn');
    sheet.addRow(['{loai_don}: {so_don} đơn']);
    sheet.addRow(['{stt}', '{ma_don}', '{ho_ten}', '{trang_thai}']);
    const sampleXlsx = Buffer.from(await workbook.xlsx.writeBuffer());

    // Mẫu danh sách đơn phải là .xlsx
    const wrongType = await saveTemplates(cookie, { removed: [], renamed: [], added: [{ tempId: 'local-1', name: `${TEST_NAME} sai`, purpose: 'list' }] }, { 'local-1': ['sai.docx', sampleDocx] }).expect(422);
    expect(messageOf(wrongType)).toBe(EXPORT_MESSAGES.notXlsx);

    // Lưu mẫu danh sách đơn
    const saved = ExportTemplatesResponseSchema.parse(
      (await saveTemplates(cookie, { removed: [], renamed: [], added: [{ tempId: 'local-1', name: `${TEST_NAME} danh sách đơn`, purpose: 'list' }] }, { 'local-1': ['danh-sach-don.xlsx', sampleXlsx] }).expect(200)).body,
    ).templates;
    const formListTemplate = saved.find((template) => template.name === `${TEST_NAME} danh sách đơn`)!;
    expect(formListTemplate.purpose).toBe('list');

    // Kiểm tra mã: mọi mã đều dùng được
    const check = ExportTemplateCheckSchema.parse(
      (await request(server()).post(`/api${exportTemplatePath('xmr', formListTemplate.id, 'check')}`).set('Cookie', cookie).send(xmrDraft).expect(200)).body,
    );
    expect(check).toMatchObject({ unknown: [], error: '' });

    // Xuất mọi phiên bản: mỗi phiên bản một sheet, mỗi đơn một hàng theo thứ tự nộp
    const exportFormList = (body: unknown) =>
      request(server()).post(`/api${exportTemplatePath('xmr', formListTemplate.id, 'export')}`).set('Cookie', cookie).send(body as object).buffer(true).parse(binaryParser);
    const openWorkbook = async (response: Response) => {
      const opened = new ExcelJS.Workbook();
      await opened.xlsx.load(new Uint8Array(response.body as Buffer).buffer);
      return opened;
    };
    const everything = await exportFormList({ version: 'all', submittedFrom: null, submittedTo: null }).expect(200);
    expect(everything.headers['content-type']).toContain(XLSX_CONTENT_TYPE);
    const forms = await prisma.form.findMany({ where: { formTypeId: 'xmr' }, orderBy: [{ submittedAt: 'asc' }, { code: 'asc' }], select: { code: true, formTypeVersion: true, submittedAt: true } });
    const versions = (await prisma.formTypeVersion.findMany({ where: { formTypeId: 'xmr', status: { not: 'draft' } }, orderBy: { version: 'asc' } })).map((version) => version.version);
    const everythingBook = await openWorkbook(everything);
    expect(everythingBook.worksheets.map((worksheet) => worksheet.name)).toEqual(versions.map((version) => `Phiên bản ${version}`));
    const firstVersionForms = forms.filter((form) => form.formTypeVersion === versions[0]);
    const firstSheet = everythingBook.worksheets[0]!;
    expect(String(firstSheet.getCell('A1').value)).toContain(`${firstVersionForms.length} đơn`);
    expect(firstSheet.getCell('A2').value).toBe(1);
    expect(firstSheet.getCell('B2').value).toBe(firstVersionForms[0]!.code);
    expect(firstSheet.getCell(`B${firstVersionForms.length + 1}`).value).toBe(firstVersionForms.at(-1)!.code);

    // Chọn một phiên bản: một sheet; lọc theo ngày nộp
    const single = await openWorkbook(await exportFormList({ version: versions[0], submittedFrom: null, submittedTo: null }).expect(200));
    expect(single.worksheets.map((worksheet) => worksheet.name)).toEqual([`Phiên bản ${versions[0]}`]);
    const ranged = await openWorkbook(await exportFormList({ version: 'all', submittedFrom: '2999-01-01', submittedTo: null }).expect(200));
    expect(String(ranged.worksheets[0]!.getCell('A1').value)).toContain('0 đơn');

    // Sai điều kiện: phiên bản không có 404; body thiếu hoặc sai 422
    const exportFormListJson = (body: object) => request(server()).post(`/api${exportTemplatePath('xmr', formListTemplate.id, 'export')}`).set('Cookie', cookie).send(body);
    expect(messageOf(await exportFormListJson({ version: 999, submittedFrom: null, submittedTo: null }).expect(404))).toBe(EXPORT_MESSAGES.versionNotFound);
    await exportFormListJson({}).expect(422);
    await exportFormListJson({ version: 'all', submittedFrom: '2026-03-01', submittedTo: '2026-02-01' }).expect(422);

    // Mẫu danh sách đơn không dùng để xuất một lá đơn, và ngược lại
    await request(server()).post(`/api${formExportPath(OTHER_FORM_CODE)}`).set('Cookie', cookie).send({ templateId: formListTemplate.id }).expect(404);
    await request(server()).post(`/api${exportTemplatePath('xmr', SEED_EXPORT_TEMPLATE.id, 'export')}`).set('Cookie', cookie).send({ version: 'all', submittedFrom: null, submittedTo: null }).expect(404);
  });

  it('Bảng để lọc: không cần mẫu, mỗi phiên bản một sheet, đơn nào cũng có; sai điều kiện, thiếu quyền thì báo lỗi', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const exportTable = (body: object, formTypeId = 'xmr') => request(server()).post(`/api${filterTableExportPath(formTypeId)}`).set('Cookie', cookie).send(body);
    const everyForm = { version: 'all', submittedFrom: null, submittedTo: null };

    // Mọi phiên bản: tên sheet, mã các đơn (một đơn có thể nhiều hàng) theo thứ tự nộp
    const response = await exportTable(everyForm).buffer(true).parse(binaryParser).expect(200);
    expect(response.headers['content-type']).toContain(XLSX_CONTENT_TYPE);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(new Uint8Array(response.body as Buffer).buffer);
    const versions = await prisma.formTypeVersion.findMany({ where: { formTypeId: 'xmr', status: { not: 'draft' } }, orderBy: { version: 'asc' } });
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(versions.map(({ version }) => `Phiên bản ${version}`));
    for (const [index, { version }] of versions.entries()) {
      const sheet = workbook.worksheets[index]!;
      const forms = await prisma.form.findMany({ where: { formTypeId: 'xmr', formTypeVersion: version }, orderBy: [{ submittedAt: 'asc' }, { code: 'asc' }], select: { code: true } });
      // Đầu cột có thể hai hoặc ba tầng: lấy từ dưới ô Mã đơn
      const codeColumn = sheet.getColumn(2).values as unknown[];
      expect(codeColumn).toContain('Mã đơn');
      const codes = codeColumn.slice(codeColumn.lastIndexOf('Mã đơn') + 1);
      expect([...new Set(codes)]).toEqual(forms.map(({ code }) => code));
    }

    // Sai điều kiện, không có loại đơn, chưa đăng nhập, không có quyền
    expect(messageOf(await exportTable({ ...everyForm, version: 999 }).expect(404))).toBe(EXPORT_MESSAGES.versionNotFound);
    await exportTable({}).expect(422);
    await exportTable(everyForm, 'khong-co').expect(404);
    await request(server()).post(`/api${filterTableExportPath('xmr')}`).send(everyForm).expect(401);
    await request(server()).post(`/api${filterTableExportPath('xmr')}`).set('Cookie', await loginAs('nguoiNopDon')).send(everyForm).expect(403);
  });
});
