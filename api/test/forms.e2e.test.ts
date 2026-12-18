/* Test nhóm API forms (các bảng danh sách đơn, thống kê, CCCD). Đọc dữ liệu mẫu đã seed; chỉ tạm đặt CCCD cho một người nộp đơn
   (dữ liệu mẫu chưa có) và trả lại như cũ khi xong. Cần database đã migrate và seed. */
import { describe, expect, it, beforeAll, afterAll, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  ApiErrorBodySchema,
  COMMON_MESSAGES,
  FORMS_MESSAGES,
  FormDetailSchema,
  FormStatsSchema,
  HandledFormsResponseSchema,
  ManagedFormsResponseSchema,
  MyFormsResponseSchema,
  STUDENTS_MESSAGES,
  StudentsResponseSchema,
  type RoleId,
} from '@ulaw/shared';
import { ApiException } from '../src/common/api-exception';
import { PrismaService } from '../src/common/prisma.service';
import { StudentDirectoryService } from '../src/student-directory/student-directory.service';
import { createTestApp } from './create-test-app';

const TEST_CCCD = '079199009988';

describe('forms (danh sách đơn)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ownerWithCccd: { id: string; cccd: string };
  const server = () => app.getHttpServer();

  /** Đăng nhập thử, trả cookie để gửi kèm các request sau. */
  async function loginAs(role: RoleId): Promise<string> {
    const response = await request(server()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((cookie) => cookie.split(';')[0]).join('; ');
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);

    // Dữ liệu mẫu chưa có người nộp đơn nào có CCCD: tạm đặt cho một người
    const owner = await prisma.user.findFirstOrThrow({ where: { cccd: null, forms: { some: {} } } });
    await prisma.user.update({ where: { id: owner.id }, data: { cccd: TEST_CCCD } });
    ownerWithCccd = { id: owner.id, cccd: TEST_CCCD };
  });

  afterAll(async () => {
    await prisma.user.update({ where: { id: ownerWithCccd.id }, data: { cccd: null } });
    await app.close();
  });

  it('chưa đăng nhập: 401', async () => {
    for (const path of ['/api/forms', '/api/forms/mine', '/api/forms/handled', '/api/forms/stats']) {
      const response = await request(server()).get(path).expect(401);
      expect(ApiErrorBodySchema.parse(response.body).message).toBe(FORMS_MESSAGES[401]);
    }
  });

  it('người nộp đơn: xem được đơn của mình nộp bằng MSSV đang dùng, đổi MSSV thì đổi danh sách; 403 ở các bảng của cán bộ', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const me = (await request(server()).get('/api/auth/me').set('Cookie', cookie).expect(200)).body.user.id as string;
    const myFormCount = async () => MyFormsResponseSchema.parse((await request(server()).get('/api/forms/mine').set('Cookie', cookie).expect(200)).body).total;
    const students = StudentsResponseSchema.parse((await request(server()).get('/api/profile/me/students').set('Cookie', cookie).expect(200)).body);
    const [first, second] = students.students.map((student) => student.studentId);
    await request(server()).put('/api/profile/me/main-student').set('Cookie', cookie).send({ studentId: first }).expect(200);
    expect(await myFormCount()).toBe(await prisma.form.count({ where: { ownerId: me, studentId: first } }));
    expect(await myFormCount()).toBeGreaterThan(0);

    await request(server()).put('/api/profile/me/main-student').set('Cookie', cookie).send({ studentId: second }).expect(200);
    expect(await myFormCount()).toBe(await prisma.form.count({ where: { ownerId: me, studentId: second } }));
    expect(await myFormCount()).toBeGreaterThan(0);
    await request(server()).put('/api/profile/me/main-student').set('Cookie', cookie).send({ studentId: first }).expect(200);

    const expectedMessages: [string, string][] = [
      ['/api/forms', FORMS_MESSAGES.listForbidden],
      ['/api/forms/handled', FORMS_MESSAGES.handledForbidden],
      ['/api/forms/stats', FORMS_MESSAGES.statsForbidden],
    ];
    for (const [path, message] of expectedMessages) {
      const response = await request(server()).get(path).set('Cookie', cookie).expect(403);
      expect(ApiErrorBodySchema.parse(response.body).message).toBe(message);
    }
  });

  it('database trường lỗi: Đơn đã nộp hiện mọi đơn như tài khoản không có MSSV', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const me = (await request(server()).get('/api/auth/me').set('Cookie', cookie).expect(200)).body.user.id as string;
    const schoolDown = vi
      .spyOn(app.get(StudentDirectoryService), 'findStudents')
      .mockRejectedValue(new ApiException(503, STUDENTS_MESSAGES[503]));
    try {
      const mine = MyFormsResponseSchema.parse((await request(server()).get('/api/forms/mine').set('Cookie', cookie).expect(200)).body);
      expect(mine.total).toBe(await prisma.form.count({ where: { ownerId: me } }));
    } finally {
      schoolDown.mockRestore();
    }
  });

  it('đơn ghi MSSV không thuộc người nộp: người khác xem thì tính vào hồ sơ chung, chính người nộp xem thì chuyển hẳn và báo mã đơn', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const adminCookie = await loginAs('admin');
    const me = (await request(server()).get('/api/auth/me').set('Cookie', cookie).expect(200)).body.user.id as string;
    const form = await prisma.form.findFirstOrThrow({ where: { ownerId: me, studentId: { not: null } } });
    const profileBefore = await prisma.user.findUniqueOrThrow({ where: { id: me }, select: { mainStudentId: true, usesCommonProfile: true } });
    const mine = async () => MyFormsResponseSchema.parse((await request(server()).get('/api/forms/mine?pageSize=100').set('Cookie', cookie).expect(200)).body);
    const asAdmin = async () =>
      MyFormsResponseSchema.parse((await request(server()).get(`/api/profile/${me}/forms?pageSize=100`).set('Cookie', adminCookie).expect(200)).body);
    try {
      await prisma.form.update({ where: { code: form.code }, data: { studentId: '2253801019999' } });
      await request(server()).put('/api/profile/me/main-student').set('Cookie', cookie).send({ studentId: null }).expect(200);

      const adminView = await asAdmin();
      expect(adminView.forms.map((row) => row.code)).toContain(form.code);
      expect(adminView.movedToCommon).toEqual([]);
      expect((await prisma.form.findUniqueOrThrow({ where: { code: form.code } })).studentId).toBe('2253801019999');

      expect((await mine()).movedToCommon).toEqual([form.code]);
      expect((await prisma.form.findUniqueOrThrow({ where: { code: form.code } })).studentId).toBeNull();
      expect((await mine()).movedToCommon).toEqual([]);
    } finally {
      await prisma.form.update({ where: { code: form.code }, data: { studentId: form.studentId } });
      await prisma.user.update({ where: { id: me }, data: profileBefore });
    }
  });

  it('GET /forms: mọi đơn, mới nộp lên trên, CCCD người nộp che, chia trang đúng', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const totalInDb = await prisma.form.count();
    const all = ManagedFormsResponseSchema.parse((await request(server()).get('/api/forms').query({ pageSize: 100 }).set('Cookie', cookie).expect(200)).body);
    expect(all.total).toBe(totalInDb);
    const times = all.forms.map((form) => form.submittedAt);
    expect(times).toEqual([...times].sort().reverse());
    const fullCccds = (await prisma.user.findMany({ where: { cccd: { not: null } }, select: { cccd: true } })).map((user) => user.cccd!);
    for (const cccd of fullCccds) expect(JSON.stringify(all)).not.toContain(cccd);

    const secondPage = ManagedFormsResponseSchema.parse((await request(server()).get('/api/forms').query({ page: 2, pageSize: 5 }).set('Cookie', cookie).expect(200)).body);
    expect(secondPage.page).toBe(2);
    expect(secondPage.forms.map((form) => form.code)).toEqual(all.forms.slice(5, 10).map((form) => form.code));
  });

  it('GET /forms: tìm theo số CCCD đầy đủ được, dù ô CCCD vẫn che', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const owner = ownerWithCccd;
    const page = ManagedFormsResponseSchema.parse((await request(server()).get('/api/forms').query({ search: owner.cccd, pageSize: 100 }).set('Cookie', cookie).expect(200)).body);
    expect(page.total).toBe(await prisma.form.count({ where: { ownerId: owner.id } }));
    expect(page.forms.every((form) => form.applicant.id === owner.id)).toBe(true);
    expect(page.forms[0]?.applicant.maskedCccd).not.toBe(owner.cccd);
  });

  it('tham số trang sai: 422', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    for (const path of ['/api/forms?page=abc', '/api/forms/mine?pageSize=0', '/api/forms/handled?page=-1']) {
      const response = await request(server()).get(path).set('Cookie', cookie).expect(422);
      expect(ApiErrorBodySchema.parse(response.body).message).toBe(COMMON_MESSAGES.listQuery);
    }
  });

  it('GET /forms/stats: tổng, theo trạng thái và theo loại đơn khớp database', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const stats = FormStatsSchema.parse((await request(server()).get('/api/forms/stats').set('Cookie', cookie).expect(200)).body);
    expect(stats.total).toBe(await prisma.form.count());
    expect(Object.values(stats.byStatus).reduce((sum, count) => sum + count, 0)).toBe(stats.total);
    expect(Object.values(stats.byDeadline).reduce((sum, count) => sum + count, 0)).toBe(stats.total);
    expect(stats.byType.reduce((sum, row) => sum + row.count, 0)).toBe(stats.total);
    const counts = stats.byType.map((row) => row.count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    expect(stats.byType.find((row) => row.formTypeId === 'xmr')?.formTypeName).toBeTruthy();
    expect(stats.byType.length).toBe(await prisma.formType.count());
  });

  it('GET /forms/handled: chỉ đơn mình tiếp nhận hoặc xử lí', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const me = (await request(server()).get('/api/auth/me').set('Cookie', cookie).expect(200)).body.user.id as string;
    const page = HandledFormsResponseSchema.parse((await request(server()).get('/api/forms/handled').query({ pageSize: 100 }).set('Cookie', cookie).expect(200)).body);
    expect(page.total).toBe(await prisma.form.count({ where: { OR: [{ receiverId: me }, { handlerId: me }] } }));
    expect(page.forms.every((form) => form.receiver?.id === me || form.handler?.id === me)).toBe(true);
  });

  it('GET /forms, /forms/handled: tình trạng hạn mỗi dòng khớp chi tiết đơn; lọc, sắp xếp được theo tình trạng hạn', async () => {
    const cookie = await loginAs('admin');
    const all = ManagedFormsResponseSchema.parse((await request(server()).get('/api/forms').query({ pageSize: 100 }).set('Cookie', cookie).expect(200)).body);
    const handled = HandledFormsResponseSchema.parse((await request(server()).get('/api/forms/handled').query({ pageSize: 100 }).set('Cookie', cookie).expect(200)).body);

    // Vài đơn mỗi bảng: tình trạng hạn như ở chi tiết đơn (dữ liệu mẫu có đơn có hạn lẫn đơn không có hạn)
    expect(all.forms.some((form) => form.deadlineState !== 'none')).toBe(true);
    for (const row of [...all.forms.slice(0, 5), ...handled.forms.slice(0, 5)]) {
      const detail = FormDetailSchema.parse((await request(server()).get(`/api/forms/${row.code}`).set('Cookie', cookie).expect(200)).body);
      expect(row.deadlineState).toBe(detail.deadline.state);
    }

    // Lọc theo một tình trạng đang có: chỉ còn dòng đúng tình trạng đó
    const someState = all.forms.find((form) => form.deadlineState !== 'none')!.deadlineState;
    const filters = JSON.stringify({ join: 'and', children: [{ fieldKey: 'deadlineState', operator: 'equals', value: someState, from: '', to: '' }] });
    const filtered = ManagedFormsResponseSchema.parse((await request(server()).get('/api/forms').query({ pageSize: 100, filters }).set('Cookie', cookie).expect(200)).body);
    expect(filtered.total).toBeGreaterThanOrEqual(all.forms.filter((form) => form.deadlineState === someState).length);
    expect(filtered.forms.every((form) => form.deadlineState === someState)).toBe(true);

    // Lọc "không": bỏ đúng các dòng của tình trạng đó
    const notFilters = JSON.stringify({ join: 'and', children: [{ fieldKey: 'deadlineState', operator: 'equals', value: someState, from: '', to: '', negate: true }] });
    const notFiltered = ManagedFormsResponseSchema.parse((await request(server()).get('/api/forms').query({ pageSize: 100, filters: notFilters }).set('Cookie', cookie).expect(200)).body);
    expect(notFiltered.forms.every((form) => form.deadlineState !== someState)).toBe(true);
    expect(notFiltered.total + filtered.total).toBe(all.total);
  });
});
