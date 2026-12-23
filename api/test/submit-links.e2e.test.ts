/* Test Link nộp đơn: xem, tạo (thay link cũ), tắt link của loại đơn (quyền manageFormTypes); mở link (ai đăng nhập cũng được);
   link hết hạn, bị tắt, loại đơn bị xóa thì không mở được.
   Cần database đã migrate và seed. Test tạo loại đơn có mã đơn ZSL rồi xóa sạch khi xong. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  ApiErrorBodySchema,
  FormTypeSubmitLinkResponseSchema,
  OpenSubmitLinkResponseSchema,
  SUBMIT_LINK_MESSAGES,
  type RoleId,
  type SaveFormTypeVersionRequest,
} from '@ulaw/shared';
import { PrismaService } from '../src/common/prisma.service';
import { createTestApp } from './create-test-app';

const TEST_PREFIX = 'ZSL';
const TEST_ID = 'zsl';

/** Bản soạn hợp lệ nhỏ nhất: một phần, một câu trả lời ngắn. */
const DRAFT: SaveFormTypeVersionRequest = {
  prefix: TEST_PREFIX,
  name: 'Loại đơn thử link',
  description: null,
  status: 'draft',
  sections: [{ id: 's1', title: 'Phần một', main: true, questions: [{ id: 'q1', type: 'text', label: 'Nội dung thử', required: true }] }],
};

describe('link nộp đơn', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let staffCookie: string;
  let applicantCookie: string;
  const server = () => app.getHttpServer();
  const path = `/api/form-types/${TEST_ID}/submit-link`;

  /** Đăng nhập thử, trả cookie để gửi kèm các request sau. */
  async function loginAs(role: RoleId): Promise<string> {
    const response = await request(server()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((item) => item.split(';')[0]).join('; ');
  }

  /** Tạo link qua API, trả link vừa tạo. */
  async function createLink(duration: string) {
    const response = await request(server()).post(path).set('Cookie', staffCookie).send({ duration }).expect(201);
    const link = FormTypeSubmitLinkResponseSchema.parse(response.body).link;
    if (!link) throw new Error('Tạo link mà không có link');
    return link;
  }

  /** Mở link bằng tài khoản người nộp đơn. */
  const openLink = (code: string) => request(server()).get(`/api/submit-links/${encodeURIComponent(code)}`).set('Cookie', applicantCookie);

  const cleanUp = () => prisma.formType.deleteMany({ where: { prefix: TEST_PREFIX } });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await cleanUp();
    staffCookie = await loginAs('nguoiXuLiDon');
    applicantCookie = await loginAs('nguoiNopDon');
  });

  beforeEach(async () => {
    await cleanUp();
    await request(server()).post('/api/form-types').set('Cookie', staffCookie).send(DRAFT).expect(201);
  });

  afterAll(async () => {
    await cleanUp();
    await app.close();
  });

  it('chưa có link thì link null; tạo link thì mã ngẫu nhiên, không theo mã đơn; mở link ra loại đơn', async () => {
    const before = FormTypeSubmitLinkResponseSchema.parse((await request(server()).get(path).set('Cookie', staffCookie).expect(200)).body);
    expect(before.link).toBeNull();

    const link = await createLink('never');
    expect(link.expiresAt).toBeNull();
    expect(link.code.length).toBeGreaterThanOrEqual(20);
    expect(link.code.toLowerCase()).not.toContain(TEST_ID);

    const opened = OpenSubmitLinkResponseSchema.parse((await openLink(link.code).expect(200)).body);
    expect(opened.formTypeId).toBe(TEST_ID);
  });

  it('có hạn thì ghi giờ hết hạn; quá hạn thì không mở được và xem như chưa có link', async () => {
    const link = await createLink('7d');
    expect(link.expiresAt).not.toBeNull();

    await prisma.formTypeSubmitLink.update({ where: { formTypeId: TEST_ID }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await openLink(link.code).expect(404);
    expect(ApiErrorBodySchema.parse(expired.body).message).toBe(SUBMIT_LINK_MESSAGES.expired);
    const after = FormTypeSubmitLinkResponseSchema.parse((await request(server()).get(path).set('Cookie', staffCookie).expect(200)).body);
    expect(after.link).toBeNull();
  });

  it('tạo link mới thì link cũ thôi dùng; tắt link thì không mở được', async () => {
    const oldLink = await createLink('never');
    const newLink = await createLink('30d');
    expect(newLink.code).not.toBe(oldLink.code);
    await openLink(oldLink.code).expect(404);
    await openLink(newLink.code).expect(200);

    await request(server()).delete(path).set('Cookie', staffCookie).expect(204);
    await openLink(newLink.code).expect(404);
  });

  it('xóa loại đơn thì link mất theo', async () => {
    const link = await createLink('never');
    await cleanUp();
    await openLink(link.code).expect(404);
  });

  it('người nộp đơn không xem, tạo, tắt được link; hạn sai thì 422; loại đơn không có thì 404', async () => {
    await request(server()).get(path).set('Cookie', applicantCookie).expect(403);
    await request(server()).post(path).set('Cookie', applicantCookie).send({ duration: 'never' }).expect(403);
    await request(server()).delete(path).set('Cookie', applicantCookie).expect(403);
    await request(server()).post(path).set('Cookie', staffCookie).send({ duration: '2d' }).expect(422);
    await request(server()).get('/api/form-types/khong-co/submit-link').set('Cookie', staffCookie).expect(404);
  });

  it('chưa đăng nhập thì không mở được link', async () => {
    const link = await createLink('never');
    await request(server()).get(`/api/submit-links/${link.code}`).expect(401);
  });
});
