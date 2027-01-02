/* Test nhóm API form: nộp đơn, chi tiết, sửa (kèm tệp). Cần database đã migrate và seed.
   Test nộp đơn thật vào database và tệp thật vào thư mục tạm, rồi xóa sạch đơn đã tạo và trả bộ đếm mã đơn về như cũ khi xong. */
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  ANSWER_MESSAGES,
  ApiErrorBodySchema,
  FORM_MESSAGES,
  FormDetailSchema,
  FormSummarySchema,
  UPLOAD_MESSAGES,
  fileContentPath,
  formDeadline,
  holidayDatesOf,
  STUDENTS_MESSAGES,
  StudentsResponseSchema,
  type RoleId,
} from '@ulaw/shared';
import { ApiException } from '../src/common/api-exception';
import { PrismaService } from '../src/common/prisma.service';
import { StudentDirectoryService } from '../src/student-directory/student-directory.service';
import { fromDbDate } from '../src/common/db-dates';
import { createTestApp } from './create-test-app';
import { usePlainMainFormType } from './plain-main-form-type';
import { removeTestTempUploads, uploadTempFiles } from './temp-uploads';

const SUBJECT_ROW = ['Luật Hiến pháp', 3, 'Hiến pháp học', '3 TC', 8];

describe('form (nộp, chi tiết, sửa)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreMainFormType: () => Promise<void>;
  let uploadDir: string;
  let counterBackup: { prefix: string; year: number; version: number; last: number }[];
  const createdCodes: string[] = [];
  const server = () => app.getHttpServer();

  /** Đăng nhập thử, trả cookie để gửi kèm các request sau. */
  async function loginAs(role: RoleId): Promise<string> {
    const response = await request(server()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((cookie) => cookie.split(';')[0]).join('; ');
  }

  /** Câu trả lời hợp lệ của loại đơn xmr: một dòng học phần, cơ sở đào tạo và các tệp minh chứng (tên là id tạm). */
  const answersOf = (tempFileIds: string[]) => ({
    'hoc-phan': [SUBJECT_ROW],
    'co-so-dao-tao': 'ĐH Kinh tế – Luật',
    'hinh-thuc-dao-tao': 'Chính quy',
    'minh-chung': tempFileIds.map((id) => ({ id, name: `${id}.pdf`, sizeBytes: 1 })),
  });

  /**
   * Gọi API rồi kiểm mã trả về.
   * @param call    request Supertest, hoặc phản hồi đang chờ
   * @param status  mã mong đợi
   * @returns       phản hồi
   */
  async function expectStatus(call: PromiseLike<request.Response>, status: number): Promise<request.Response> {
    const response = await call;
    expect(response.status, JSON.stringify(response.body)).toBe(status);
    return response;
  }

  /**
   * Gửi nộp đơn xmr như trình duyệt: tải các tệp lên chỗ tạm, rồi gửi body kèm mã tệp tạm.
   * @param cookie   phiên người gửi
   * @param options  files: nội dung tệp theo id tạm · body: body tự đặt (không có uploadIds thì thêm) · fileNames: tên tệp theo id tạm
   * @returns        phản hồi của POST /forms
   */
  async function submitXmr(cookie: string, options: { files?: Record<string, string>; body?: object; fileNames?: Record<string, string> } = {}) {
    const files = options.files ?? { 'local-1': 'NOI DUNG 1' };
    const uploads = Object.fromEntries(Object.entries(files).map(([tempId, content]) => [tempId, [options.fileNames?.[tempId] ?? `${tempId}.pdf`, content] as const]));
    const uploadIds = await uploadTempFiles(app, cookie, uploads);
    const body = options.body ?? { formTypeId: 'xmr', answers: answersOf(Object.keys(files)), committed: true };
    return request(server()).post('/api/forms').set('Cookie', cookie).send({ uploadIds, ...body });
  }

  /** Nộp đơn hợp lệ và nhớ mã để dọn sau. */
  async function submitOk(cookie: string, files?: Record<string, string>) {
    const summary = FormSummarySchema.parse((await expectStatus(submitXmr(cookie, { files }), 201)).body);
    createdCodes.push(summary.code);
    return summary;
  }

  const filesLeftOnDisk = async () => (await readdir(uploadDir)).length;

  beforeAll(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'ulaw-form-'));
    process.env['UPLOAD_DIR'] = uploadDir;
    app = await createTestApp();
    prisma = app.get(PrismaService);
    counterBackup = await prisma.formCodeCounter.findMany();
    restoreMainFormType = await usePlainMainFormType(prisma);
  });

  afterAll(async () => {
    await removeTestTempUploads(prisma);
    await prisma.form.deleteMany({ where: { code: { in: createdCodes } } });
    await prisma.formCodeCounter.deleteMany();
    await prisma.formCodeCounter.createMany({ data: counterBackup });
    await restoreMainFormType();
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
    delete process.env['UPLOAD_DIR'];
  });

  it('chưa đăng nhập: 401', async () => {
    for (const call of [
      request(server()).post('/api/forms'),
      request(server()).get('/api/forms/XMR-2026-001-00001'),
      request(server()).put('/api/forms/XMR-2026-001-00001'),
    ]) {
      expect(ApiErrorBodySchema.parse((await call.expect(401)).body).message).toBe(FORM_MESSAGES[401]);
    }
  });

  it('nộp đơn: sinh mã tăng dần, lưu bản chụp, tệp (tên có dấu); chi tiết và bảng thấy đơn mới', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const before = await prisma.form.count({ where: { code: { startsWith: 'XMR-' } } });
    // Số thứ tự đếm lại từ 1 mỗi năm
    const year = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();
    const highest = (await prisma.formCodeCounter.aggregate({ where: { prefix: 'XMR', year }, _max: { last: true } }))._max.last ?? 0;

    const summary = FormSummarySchema.parse((await expectStatus(submitXmr(cookie, { fileNames: { 'local-1': 'Bảng điểm.pdf' } }), 201)).body);
    createdCodes.push(summary.code);
    expect(summary).toMatchObject({ formTypeId: 'xmr', formTypeName: 'Xét miễn học phần, chuyển đổi tín chỉ (đã học ở cơ sở đào tạo khác)', status: 'nop' });
    expect(summary.code).toBe(`XMR-${year}-001-${String(highest + 1).padStart(5, '0')}`);
    expect(await prisma.form.count({ where: { code: { startsWith: 'XMR-' } } })).toBe(before + 1);

    // Đơn ghi MSSV đang dùng của người nộp lúc nộp
    const students = StudentsResponseSchema.parse((await request(server()).get('/api/profile/me/students').set('Cookie', cookie).expect(200)).body);
    expect((await prisma.form.findUniqueOrThrow({ where: { code: summary.code } })).studentId).toBe(students.mainStudentId);

    // Đang dùng hồ sơ chung thì đơn mới không kèm MSSV
    await request(server()).put('/api/profile/me/main-student').set('Cookie', cookie).send({ studentId: null }).expect(200);
    const commonSummary = FormSummarySchema.parse((await expectStatus(submitXmr(cookie, { fileNames: { 'local-1': 'Bảng điểm.pdf' } }), 201)).body);
    createdCodes.push(commonSummary.code);
    await request(server()).put('/api/profile/me/main-student').set('Cookie', cookie).send({ studentId: students.mainStudentId }).expect(200);
    expect((await prisma.form.findUniqueOrThrow({ where: { code: commonSummary.code } })).studentId).toBeNull();

    // Chi tiết: tệp có id mới ở máy chủ, tên có dấu giữ nguyên, nội dung xem được qua API files
    const detail = FormDetailSchema.parse((await request(server()).get(`/api/forms/${summary.code}`).set('Cookie', cookie).expect(200)).body);
    const savedFile = (detail.answers['minh-chung'] as { id: string; name: string; sizeBytes: number }[])[0]!;
    expect(savedFile).toMatchObject({ name: 'Bảng điểm.pdf', sizeBytes: 'NOI DUNG 1'.length });
    expect(savedFile.id).toMatch(/^file-/);
    expect(detail).toMatchObject({ status: 'nop', receiver: null, handler: null, note: '' });
    expect(detail.sections.length).toBeGreaterThan(0);
    const content = await request(server()).get(`/api${fileContentPath(savedFile.id)}`).set('Cookie', cookie).buffer(true).expect(200);
    expect(content.body.toString()).toBe('NOI DUNG 1');

    // Đơn hiện trong bảng "Đơn đã nộp"
    const mine = await request(server()).get('/api/forms/mine').query({ search: summary.code }).set('Cookie', cookie).expect(200);
    expect(mine.body.forms.map((form: { code: string }) => form.code)).toEqual([summary.code]);
  });

  it('database trường lỗi: không kèm MSSV thì 503; MSSV nhập tay hoặc không dùng thông tin sinh viên thì nộp được; đọc được thì bỏ qua MSSV nhập tay', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const body = (manualStudentId?: string | null) => ({ formTypeId: 'xmr', answers: answersOf(['local-1']), committed: true, manualStudentId });
    const studentOf = async (response: request.Response) => {
      const summary = FormSummarySchema.parse(response.body);
      createdCodes.push(summary.code);
      return (await prisma.form.findUniqueOrThrow({ where: { code: summary.code } })).studentId;
    };

    // Database trường lỗi
    const schoolDown = vi.spyOn(app.get(StudentDirectoryService), 'findStudents').mockRejectedValue(new ApiException(503, STUDENTS_MESSAGES[503]));
    try {
      expect((await expectStatus(submitXmr(cookie, { body: body() }), 503)).body.message).toBe(STUDENTS_MESSAGES[503]);
      expect((await expectStatus(submitXmr(cookie, { body: body('12345') }), 422)).body.message).toBe(FORM_MESSAGES.invalidBody);
      expect(await studentOf(await expectStatus(submitXmr(cookie, { body: body(' 2253801019999 ') }), 201))).toBe('2253801019999');
      expect(await studentOf(await expectStatus(submitXmr(cookie, { body: body(null) }), 201))).toBeNull();
    } finally {
      schoolDown.mockRestore();
    }

    // Đọc được database trường: ghi MSSV đang dùng, không theo MSSV nhập tay
    const students = StudentsResponseSchema.parse((await request(server()).get('/api/profile/me/students').set('Cookie', cookie).expect(200)).body);
    expect(await studentOf(await expectStatus(submitXmr(cookie, { body: body('2253801019999') }), 201))).toBe(students.mainStudentId);
  });

  it('hạn xử lí: tính theo bản chụp loại đơn và ngày nghỉ; bản chụp không có hạn thì null', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const summary = await submitOk(cookie);
    const getDetail = async () => FormDetailSchema.parse((await request(server()).get(`/api/forms/${summary.code}`).set('Cookie', cookie).expect(200)).body);

    // Loại đơn xmr ở dữ liệu mẫu có hạn 10 ngày làm việc: vừa nộp thì Còn hạn, hạn tính có trừ ngày nghỉ trong database
    const detail = await getDetail();
    const holidayRows = await prisma.holiday.findMany();
    const holidayDates = holidayDatesOf(holidayRows.map((row) => ({ startDate: fromDbDate(row.startDate), endDate: fromDbDate(row.endDate) })));
    expect(detail.deadline).toMatchObject({ state: 'onTrack', maxDays: 10 });
    expect(detail.deadline.dueAt).toBe(formDeadline(10, detail.history, detail.submittedAt, holidayDates).dueAt);

    // Đơn nộp trước khi có hạn xử lí (bản chụp không có maxProcessingDays): Không có hạn
    const row = await prisma.form.findUniqueOrThrow({ where: { code: summary.code } });
    const { maxProcessingDays: _maxProcessingDays, ...oldSnapshot } = row.formTypeSnapshot as Record<string, unknown>;
    await prisma.form.update({ where: { code: summary.code }, data: { formTypeSnapshot: oldSnapshot as object } });
    expect((await getDetail()).deadline).toEqual({ state: 'none', maxDays: null, dueAt: null, remainingMinutes: null });
  });

  it('nộp nhiều đơn cùng lúc: mã không trùng, liên tiếp', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const summaries = await Promise.all([1, 2, 3, 4].map(() => submitOk(cookie)));
    const sequences = summaries.map((summary) => Number(summary.code.slice(-5))).sort((a, b) => a - b);
    expect(new Set(sequences).size).toBe(4);
    expect(sequences[3]! - sequences[0]!).toBe(3);
  });

  it('nộp đơn sai: 422 (không lưu đơn, không thêm tệp của đơn), 404 loại đơn không nhận', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const formsBefore = await prisma.form.count();
    const filesBefore = await prisma.fileObject.count();
    const messageOf = async (call: PromiseLike<request.Response>, status: number) => ApiErrorBodySchema.parse((await expectStatus(call, status)).body).message;
    const valid = { formTypeId: 'xmr', answers: answersOf(['local-1']), committed: true };

    // Body sai dạng, không có body
    expect(await messageOf(request(server()).post('/api/forms').set('Cookie', cookie).send({ formTypeId: 1 }), 422)).toBe(FORM_MESSAGES.invalidBody);
    expect(await messageOf(request(server()).post('/api/forms').set('Cookie', cookie), 422)).toBe(FORM_MESSAGES.invalidBody);
    // Chưa cam đoan, thiếu câu trả lời bắt buộc, tệp thiếu / thừa / sai đuôi
    expect(await messageOf(submitXmr(cookie, { body: { ...valid, committed: false } }), 422)).toBe(ANSWER_MESSAGES.commitmentRequired);
    expect(await messageOf(submitXmr(cookie, { body: { ...valid, answers: { ...valid.answers, 'hoc-phan': [] } } }), 422)).toContain('Học phần xin miễn');
    expect(await messageOf(submitXmr(cookie, { files: {}, body: valid }), 422)).toBe(ANSWER_MESSAGES.fileMissing('local-1.pdf'));
    expect(await messageOf(submitXmr(cookie, { files: { 'local-1': 'a', 'local-2': 'b' }, body: valid }), 422)).toBe(ANSWER_MESSAGES.unexpectedFiles);
    expect((await messageOf(submitXmr(cookie, { fileNames: { 'local-1': 'virus.exe' } }), 422))).toContain('virus.exe');
    // Loại đơn không có
    expect(await messageOf(submitXmr(cookie, { body: { ...valid, formTypeId: 'khong-co' } }), 404)).toBe(FORM_MESSAGES.formTypeClosed);

    expect(await prisma.form.count()).toBe(formsBefore);
    expect(await prisma.fileObject.count()).toBe(filesBefore);
  });

  it('tệp tạm: gắn vào đơn thì thành tệp của đơn (cùng tệp trên ổ đĩa); gửi lại mã đã gắn, mã của người khác, mã không có: 422 hết hạn', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const body = { formTypeId: 'xmr', answers: answersOf(['local-1']), committed: true };
    const post = (sentBody: object) => request(server()).post('/api/forms').set('Cookie', cookie).send(sentBody);

    // Gắn: dòng tạm mất, tệp của đơn dùng lại đường dẫn của tệp tạm
    const uploadIds = await uploadTempFiles(app, cookie, { 'local-1': ['local-1.pdf', 'NOI DUNG'] });
    const temp = await prisma.tempUpload.findUniqueOrThrow({ where: { id: uploadIds['local-1'] } });
    const summary = FormSummarySchema.parse((await expectStatus(post({ ...body, uploadIds }), 201)).body);
    createdCodes.push(summary.code);
    expect(await prisma.tempUpload.findUnique({ where: { id: temp.id } })).toBeNull();
    expect(await prisma.fileObject.findFirstOrThrow({ where: { formCode: summary.code } })).toMatchObject({ storagePath: temp.storagePath, name: 'local-1.pdf' });

    // Gửi lại mã đã gắn, mã của người khác, mã không có
    const othersIds = await uploadTempFiles(app, await loginAs('nguoiXuLiDon'), { 'local-1': ['local-1.pdf', 'X'] });
    for (const sentIds of [uploadIds, othersIds, { 'local-1': 'khong-co' }]) {
      expect((await expectStatus(post({ ...body, uploadIds: sentIds }), 422)).body.message).toBe(UPLOAD_MESSAGES.gone);
    }
  });

  it('nộp thay: cần quyền submitForApplicant, người nộp phải có', async () => {
    const applicantCookie = await loginAs('nguoiNopDon');
    const applicantId = (await request(server()).get('/api/auth/me').set('Cookie', applicantCookie).expect(200)).body.user.id as string;
    const body = { formTypeId: 'xmr', answers: answersOf(['local-1']), committed: true, applicantId };

    // Không có quyền thì 403
    const forbidden = await expectStatus(submitXmr(applicantCookie, { body: { ...body, applicantId: 'cb-1' } }), 403);
    expect(forbidden.body.message).toBe(FORM_MESSAGES.submitForApplicantForbidden);

    // Admin nộp thay: đơn thuộc về người nộp, ghi MSSV đang dùng của người nộp (admin không có MSSV); lịch sử ghi admin là người nộp; không có người đó thì 404
    const adminCookie = await loginAs('admin');
    const summary = FormSummarySchema.parse((await expectStatus(submitXmr(adminCookie, { body }), 201)).body);
    createdCodes.push(summary.code);
    const applicantStudents = StudentsResponseSchema.parse((await request(server()).get('/api/profile/me/students').set('Cookie', applicantCookie).expect(200)).body);
    expect(await prisma.form.findUniqueOrThrow({ where: { code: summary.code } })).toMatchObject({ ownerId: applicantId, studentId: applicantStudents.mainStudentId });
    expect(await prisma.formEvent.findMany({ where: { formCode: summary.code } })).toMatchObject([{ action: 'submit', status: 'nop', actorId: 'cb-3' }]);
    expect((await expectStatus(submitXmr(adminCookie, { body: { ...body, applicantId: 'khong-co' } }), 404)).body.message).toBe(FORM_MESSAGES.applicantNotFound);
  });

  it('chi tiết: người nộp chỉ xem đơn của mình (đơn người khác 404), cán bộ viewAll xem được', async () => {
    const applicantCookie = await loginAs('nguoiNopDon');
    const myId = (await request(server()).get('/api/auth/me').set('Cookie', applicantCookie).expect(200)).body.user.id as string;
    const others = await prisma.form.findFirstOrThrow({ where: { ownerId: { not: myId } } });

    const hidden = await request(server()).get(`/api/forms/${others.code}`).set('Cookie', applicantCookie).expect(404);
    expect(hidden.body.message).toBe(FORM_MESSAGES.notFound);
    await request(server()).get('/api/forms/XMR-khong-co').set('Cookie', applicantCookie).expect(404);

    const staffCookie = await loginAs('nguoiXuLiDon');
    const detail = FormDetailSchema.parse((await request(server()).get(`/api/forms/${others.code}`).set('Cookie', staffCookie).expect(200)).body);
    expect(detail.code).toBe(others.code);
  });

  it('sửa đơn: thay tệp thì tệp cũ bị xóa hẳn; Cần bổ sung thành Đã bổ sung; đã tiếp nhận thì 409', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const summary = await submitOk(cookie);
    const put = async (body: object, files: Record<string, string> = {}) => {
      const uploads = Object.fromEntries(Object.entries(files).map(([tempId, content]) => [tempId, [`${tempId}.pdf`, content] as const]));
      const uploadIds = await uploadTempFiles(app, cookie, uploads);
      return request(server()).put(`/api/forms/${summary.code}`).set('Cookie', cookie).send({ uploadIds, ...body });
    };
    const oldFile = ((await prisma.form.findUniqueOrThrow({ where: { code: summary.code } })).answers as { 'minh-chung': { id: string }[] })['minh-chung'][0]!;
    const filesBefore = await filesLeftOnDisk();

    // Thay tệp cũ bằng tệp mới: giữ nguyên trạng thái Đã nộp
    const edited = FormDetailSchema.parse((await expectStatus(put({ answers: answersOf(['local-9']), committed: true }, { 'local-9': 'NOI DUNG MOI' }), 200)).body);
    const newFile = (edited.answers['minh-chung'] as { id: string }[])[0]!;
    expect(newFile.id).not.toBe(oldFile.id);
    expect(edited.status).toBe('nop');
    expect(await filesLeftOnDisk()).toBe(filesBefore);
    await request(server()).get(`/api${fileContentPath(oldFile.id)}`).set('Cookie', cookie).expect(404);
    const content = await request(server()).get(`/api${fileContentPath(newFile.id)}`).set('Cookie', cookie).buffer(true).expect(200);
    expect(content.body.toString()).toBe('NOI DUNG MOI');

    // Giữ nguyên tệp (gửi lại id ở máy chủ, không kèm nội dung) và sửa câu trả lời khác; Cần bổ sung → Đã bổ sung
    await prisma.form.update({ where: { code: summary.code }, data: { status: 'bs' } });
    const keepFile = { ...answersOf([]), 'hoc-phan': [['Luật Dân sự', 4, 'Dân luật', '4 TC', 9]], 'minh-chung': [{ id: newFile.id, name: 'local-9.pdf', sizeBytes: 12 }] };
    const supplemented = FormDetailSchema.parse((await expectStatus(put({ answers: keepFile, committed: true }), 200)).body);
    expect(supplemented.status).toBe('bsg');
    expect(supplemented.answers['hoc-phan']).toEqual(keepFile['hoc-phan']);
    await request(server()).get(`/api${fileContentPath(newFile.id)}`).set('Cookie', cookie).expect(200);

    // Sửa sai thì 422 và không đổi gì
    expect((await expectStatus(put({ answers: keepFile, committed: false }), 422)).body.message).toBe(ANSWER_MESSAGES.commitmentRequired);
    expect((await expectStatus(put({ nope: 1 }), 422)).body.message).toBe(FORM_MESSAGES.invalidBody);

    // Đơn đã tiếp nhận: không sửa được nữa
    await prisma.form.update({ where: { code: summary.code }, data: { status: 'xet' } });
    expect((await expectStatus(put({ answers: keepFile, committed: true }), 409)).body.message).toBe(FORM_MESSAGES.notEditable);
  });

  it('sửa đơn: đơn người khác 404 với người nộp; cán bộ không có quyền sửa đơn người khác 403', async () => {
    const applicantCookie = await loginAs('nguoiNopDon');
    const myId = (await request(server()).get('/api/auth/me').set('Cookie', applicantCookie).expect(200)).body.user.id as string;
    const others = await prisma.form.findFirstOrThrow({ where: { ownerId: { not: myId }, status: { in: ['nop', 'bs', 'bsg'] } } });
    const body = { answers: answersOf([]), committed: true };

    const hidden = await request(server()).put(`/api/forms/${others.code}`).set('Cookie', applicantCookie).send(body).expect(404);
    expect(hidden.body.message).toBe(FORM_MESSAGES.notFound);

    const staffCookie = await loginAs('nguoiXuLiDon');
    const forbidden = await request(server()).put(`/api/forms/${others.code}`).set('Cookie', staffCookie).send(body).expect(403);
    expect(forbidden.body.message).toBe(FORM_MESSAGES.editForbidden);
  });
});
