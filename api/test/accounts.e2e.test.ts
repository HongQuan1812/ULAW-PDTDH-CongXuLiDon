/* Test nhóm API accounts. Cần database đã migrate và seed. Test tạo, sửa, xóa tài khoản rồi xóa những tài khoản, đơn đã tạo và trả cb-2 về như seed. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  ACCOUNT_MESSAGES,
  AccountCccdsResponseSchema,
  AccountSchema,
  AccountsResponseSchema,
  ApiErrorBodySchema,
  COMMON_MESSAGES,
  type RoleId,
} from '@ulaw/shared';
import { PrismaService } from '../src/common/prisma.service';
import { createTestApp } from './create-test-app';

const TEST_EMAIL = 'tai.khoan.thu@hcmulaw.edu.vn';

/** Tài khoản, đơn tạo riêng cho test xóa tài khoản. */
const DELETE_APPLICANT_ID = 'test-xoa-sv';
const DELETE_STAFF_ID = 'test-xoa-cb';
const DELETE_FORM_CODES = { nop: 'TESTXOA-2026-001-00001', duyet: 'TESTXOA-2026-001-00002', xet: 'TESTXOA-2026-001-00003' };

describe('accounts', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const server = () => app.getHttpServer();

  /** Đăng nhập thử, trả cookie để gửi kèm các request sau. */
  async function loginAs(role: RoleId): Promise<string> {
    const response = await request(server()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((cookie) => cookie.split(';')[0]).join('; ');
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
  });

  afterAll(async () => {
    await prisma.form.deleteMany({ where: { code: { in: Object.values(DELETE_FORM_CODES) } } });
    await prisma.user.deleteMany({ where: { OR: [{ email: TEST_EMAIL }, { id: { in: [DELETE_APPLICANT_ID, DELETE_STAFF_ID] } }] } });
    await prisma.user.update({ where: { id: 'cb-2' }, data: { name: 'Trần Quốc Việt', birthDate: null, phone: null, cccd: null, role: 'nguoiXuLiDon' } });
    await app.close();
  });

  it('chưa đăng nhập: 401', async () => {
    const response = await request(server()).get('/api/accounts').expect(401);
    expect(ApiErrorBodySchema.parse(response.body).message).toBe(ACCOUNT_MESSAGES[401]);
  });

  it('thiếu quyền manageAccounts: 403 ở danh sách, tạo, CCCD, sửa, xóa', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    for (const call of [
      request(server()).get('/api/accounts').set('Cookie', cookie),
      request(server()).get('/api/accounts/cccds?userIds=sv-1').set('Cookie', cookie),
      request(server()).post('/api/accounts').set('Cookie', cookie).send({}),
      request(server()).put('/api/accounts/sv-2').set('Cookie', cookie).send({}),
      request(server()).delete('/api/accounts/sv-2').set('Cookie', cookie),
    ]) {
      const response = await call.expect(403);
      expect(ApiErrorBodySchema.parse(response.body).message).toBe(ACCOUNT_MESSAGES[403]);
    }
  });

  it('GET /accounts trả một trang, CCCD che, tìm được theo số CCCD đầy đủ', async () => {
    const cookie = await loginAs('admin');
    const page = AccountsResponseSchema.parse((await request(server()).get('/api/accounts').set('Cookie', cookie).expect(200)).body);
    expect(page.accounts.length).toBeGreaterThan(0);
    expect(JSON.stringify(page)).not.toContain('079188001122');

    const found = AccountsResponseSchema.parse(
      (await request(server()).get('/api/accounts').query({ search: '079188001122' }).set('Cookie', cookie).expect(200)).body,
    );
    expect(found.accounts.map((account) => account.id)).toEqual(['cb-1']);
  });

  it('GET /accounts tham số sai: 422', async () => {
    const cookie = await loginAs('admin');
    const response = await request(server()).get('/api/accounts?page=abc').set('Cookie', cookie).expect(422);
    expect(ApiErrorBodySchema.parse(response.body).message).toBe(COMMON_MESSAGES.listQuery);
  });

  it('GET /accounts/cccds chỉ trả CCCD của người được hỏi; thiếu userIds: 422', async () => {
    const cookie = await loginAs('admin');
    const response = await request(server()).get('/api/accounts/cccds?userIds=cb-1,sv-2').set('Cookie', cookie).expect(200);
    expect(AccountCccdsResponseSchema.parse(response.body).cccds).toEqual({ 'cb-1': '079188001122' });
    const bad = await request(server()).get('/api/accounts/cccds').set('Cookie', cookie).expect(422);
    expect(ApiErrorBodySchema.parse(bad.body).message).toBe(COMMON_MESSAGES.userIds);
  });

  it('POST /accounts tạo tài khoản (201), chưa bổ sung thông tin; trùng email hoặc CCCD: 409; body sai: 422', async () => {
    const cookie = await loginAs('admin');
    const input = { name: 'Tài Khoản Thử', email: TEST_EMAIL, role: 'nguoiNopDon', birthDate: '', cccd: '', phone: '' };
    const created = AccountSchema.parse((await request(server()).post('/api/accounts').set('Cookie', cookie).send(input).expect(201)).body);
    expect(created).toMatchObject({ name: 'Tài Khoản Thử', email: TEST_EMAIL, role: 'nguoiNopDon', birthDate: null, phone: null, maskedCccd: null });
    expect((await prisma.user.findUnique({ where: { id: created.id } }))?.completed).toBe(false);

    const sameEmail = await request(server()).post('/api/accounts').set('Cookie', cookie).send(input).expect(409);
    expect(ApiErrorBodySchema.parse(sameEmail.body).message).toBe(ACCOUNT_MESSAGES.emailTaken);

    const sameCccd = await request(server())
      .post('/api/accounts')
      .set('Cookie', cookie)
      .send({ ...input, email: 'khac.thu@hcmulaw.edu.vn', cccd: '079188001122' })
      .expect(409);
    expect(ApiErrorBodySchema.parse(sameCccd.body).message).toBe(ACCOUNT_MESSAGES.cccdTaken);

    await request(server()).post('/api/accounts').set('Cookie', cookie).send({ ...input, email: 'ai.do@gmail.com' }).expect(422);
  });

  it('PUT /accounts/:userId sửa tên, SĐT, CCCD, vai trò; CCCD trùng: 409; không có tài khoản: 404', async () => {
    const cookie = await loginAs('admin');
    const edit = { name: 'Trần Quốc Việt Mới', birthDate: '1985-11-02', phone: '0911222333', cccd: '079199009900', role: 'admin' };
    const saved = AccountSchema.parse((await request(server()).put('/api/accounts/cb-2').set('Cookie', cookie).send(edit).expect(200)).body);
    expect(saved).toMatchObject({ id: 'cb-2', name: 'Trần Quốc Việt Mới', birthDate: '1985-11-02', phone: '0911222333', role: 'admin' });
    expect(saved.maskedCccd).toMatch(/•/);

    const taken = await request(server()).put('/api/accounts/cb-2').set('Cookie', cookie).send({ ...edit, cccd: '079188001122' }).expect(409);
    expect(ApiErrorBodySchema.parse(taken.body).message).toBe(ACCOUNT_MESSAGES.cccdTaken);

    const missing = await request(server()).put('/api/accounts/khong-co').set('Cookie', cookie).send(edit).expect(404);
    expect(ApiErrorBodySchema.parse(missing.body).message).toBe(ACCOUNT_MESSAGES[404]);

    await request(server()).put('/api/accounts/cb-2').set('Cookie', cookie).send({ ...edit, name: 'A' }).expect(422);
  });

  it('Admin không tự đổi vai trò của mình: 422; đổi tên của mình thì được', async () => {
    const cookie = await loginAs('admin');
    const own = { name: 'Lê Ngọc Diệp', birthDate: '1990-07-25', phone: '0987654321', cccd: '079190003344', role: 'nguoiXuLiDon' };
    const response = await request(server()).put('/api/accounts/cb-3').set('Cookie', cookie).send(own).expect(422);
    expect(ApiErrorBodySchema.parse(response.body).message).toBe(ACCOUNT_MESSAGES.ownRole);
    await request(server()).put('/api/accounts/cb-3').set('Cookie', cookie).send({ ...own, role: 'admin' }).expect(200);
  });

  it('DELETE /accounts/:userId: xóa đơn Đã nộp của người đó, giữ đơn khác; đơn người đó đang xét về Đã nộp; tài khoản ẩn khỏi bảng, email dùng lại được', async () => {
    // Một người nộp đơn, một cán bộ; ba đơn chép từ một đơn mẫu
    const cookie = await loginAs('admin');
    await prisma.user.createMany({
      data: [
        { id: DELETE_APPLICANT_ID, email: 'xoa.sv@hcmulaw.edu.vn', role: 'nguoiNopDon', name: 'Người Nộp Xóa', cccd: '079199998888' },
        { id: DELETE_STAFF_ID, email: 'xoa.cb@hcmulaw.edu.vn', role: 'nguoiXuLiDon', name: 'Cán Bộ Xóa' },
      ],
    });
    const { formTypeId, formTypeVersion, answers, formTypeSnapshot, submittedAt } = await prisma.form.findFirstOrThrow();
    const base = { formTypeId, formTypeVersion, answers: answers as object, formTypeSnapshot: formTypeSnapshot as object, submittedAt, updatedAt: submittedAt };
    const now = new Date();
    await prisma.form.createMany({
      data: [
        { ...base, code: DELETE_FORM_CODES.nop, ownerId: DELETE_APPLICANT_ID, status: 'nop' },
        { ...base, code: DELETE_FORM_CODES.duyet, ownerId: DELETE_APPLICANT_ID, status: 'duyet', receiverId: DELETE_STAFF_ID, handlerId: DELETE_STAFF_ID },
        { ...base, code: DELETE_FORM_CODES.xet, ownerId: 'sv-1', status: 'xet', receiverId: DELETE_STAFF_ID, receivedAt: now, handlerId: DELETE_STAFF_ID, handlerSince: now },
      ],
    });

    // Không xóa được tài khoản của mình, tài khoản không có
    const self = await request(server()).delete('/api/accounts/cb-3').set('Cookie', cookie).expect(422);
    expect(ApiErrorBodySchema.parse(self.body).message).toBe(ACCOUNT_MESSAGES.deleteSelf);
    await request(server()).delete('/api/accounts/khong-co').set('Cookie', cookie).expect(404);

    // Xóa cả hai
    await request(server()).delete(`/api/accounts/${DELETE_APPLICANT_ID}`).set('Cookie', cookie).expect(204);
    await request(server()).delete(`/api/accounts/${DELETE_STAFF_ID}`).set('Cookie', cookie).expect(204);
    await request(server()).delete(`/api/accounts/${DELETE_STAFF_ID}`).set('Cookie', cookie).expect(404);

    // Đơn: Đã nộp bị xóa, Đã duyệt giữ, Đang xét về Đã nộp không còn người xử lí
    const forms = await prisma.form.findMany({ where: { code: { in: Object.values(DELETE_FORM_CODES) } }, orderBy: { code: 'asc' } });
    expect(forms.map((form) => [form.code, form.status, form.handlerId])).toEqual([
      [DELETE_FORM_CODES.duyet, 'duyet', DELETE_STAFF_ID],
      [DELETE_FORM_CODES.xet, 'nop', null],
    ]);

    // Tài khoản: giữ dòng, tên thêm " (đã xóa)", CCCD bỏ; không còn trong bảng; email cũ tạo lại được
    const deleted = await prisma.user.findUniqueOrThrow({ where: { id: DELETE_APPLICANT_ID } });
    expect([deleted.name, deleted.cccd, deleted.deletedAt !== null]).toEqual(['Người Nộp Xóa (đã xóa)', null, true]);
    const page = AccountsResponseSchema.parse((await request(server()).get('/api/accounts').query({ search: 'Xóa' }).set('Cookie', cookie).expect(200)).body);
    expect(page.accounts).toEqual([]);
    const created = await request(server())
      .post('/api/accounts')
      .set('Cookie', cookie)
      .send({ name: 'Người Nộp Mới', email: 'xoa.sv@hcmulaw.edu.vn', role: 'nguoiNopDon', birthDate: '', cccd: '079199998888', phone: '' })
      .expect(201);
    await prisma.user.delete({ where: { id: AccountSchema.parse(created.body).id } });
  });
});
