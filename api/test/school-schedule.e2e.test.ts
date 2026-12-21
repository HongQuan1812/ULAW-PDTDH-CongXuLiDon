/* Test nhóm API lịch học toàn trường (bản giả dev-student-schedule, test/setup-env.ts). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  AUTH_MESSAGES,
  DATA_SOURCE_ENDPOINTS,
  SCHOOL_SCHEDULE_ENDPOINTS,
  SCHOOL_SCHEDULE_MESSAGES,
  SchoolClassesResponseSchema,
  SchoolSessionsResponseSchema,
  SchoolTermsResponseSchema,
  schoolClassesPath,
  schoolSessionsPath,
  type RoleId,
} from '@ulaw/shared';
import { createTestApp } from './create-test-app';

describe('school-schedule', () => {
  let app: INestApplication;
  const server = () => app.getHttpServer();
  const api = (path: string) => `/api${path}`;

  /** Đăng nhập thử, trả cookie để gửi kèm các request sau. */
  async function loginAs(role: RoleId): Promise<string> {
    const response = await request(server()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((cookie) => cookie.split(';')[0]).join('; ');
  }

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('chưa đăng nhập: 401', async () => {
    const response = await request(server()).get(api(SCHOOL_SCHEDULE_ENDPOINTS.terms)).expect(401);
    expect(response.body.message).toBe(AUTH_MESSAGES[401]);
  });

  it('mọi vai trò xem được học kỳ, danh sách lớp kèm khung học, buổi học theo tháng', async () => {
    for (const role of ['nguoiNopDon', 'nguoiXuLiDon', 'admin'] as const) {
      const cookie = await loginAs(role);
      const { terms, currentTerm } = SchoolTermsResponseSchema.parse((await request(server()).get(api(SCHOOL_SCHEDULE_ENDPOINTS.terms)).set('Cookie', cookie).expect(200)).body);
      expect(terms.length).toBeGreaterThan(0);
      expect(terms).toContainEqual(currentTerm);

      const classesResponse = SchoolClassesResponseSchema.parse((await request(server()).get(api(schoolClassesPath(currentTerm!))).set('Cookie', cookie).expect(200)).body);
      expect(classesResponse).toMatchObject(currentTerm!);
      expect(classesResponse.classes.length).toBeGreaterThan(0);
      expect(classesResponse.classes.every((schoolClass) => schoolClass.slots.length > 0)).toBe(true);

      // Tháng có buổi đầu tiên của học kỳ: mọi buổi thuộc lớp trong danh sách, nằm trong tháng
      const month = classesResponse.classes[0]!.slots[0]!.firstDay.slice(0, 7);
      const sessionsResponse = SchoolSessionsResponseSchema.parse((await request(server()).get(api(schoolSessionsPath({ ...currentTerm!, month }))).set('Cookie', cookie).expect(200)).body);
      const classIds = new Set(classesResponse.classes.map((schoolClass) => schoolClass.id));
      expect(sessionsResponse.sessions.length).toBeGreaterThan(0);
      expect(sessionsResponse.sessions.every((session) => classIds.has(session.classId) && session.start.startsWith(month))).toBe(true);
    }
  });

  it('tham số sai: 422 · học kỳ không có: 404', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const badTerm = await request(server()).get(api(`${SCHOOL_SCHEDULE_ENDPOINTS.classes}?schoolYear=2026&term=HK01`)).set('Cookie', cookie).expect(422);
    expect(badTerm.body.message).toBe('Năm học không đúng dạng.');
    await request(server()).get(api(`${SCHOOL_SCHEDULE_ENDPOINTS.sessions}?schoolYear=2026-2027&term=HK01&month=2026-13`)).set('Cookie', cookie).expect(422);
    await request(server()).get(api(SCHOOL_SCHEDULE_ENDPOINTS.classes)).set('Cookie', cookie).expect(422);

    const unknown = await request(server()).get(api(schoolClassesPath({ schoolYear: '2001-2002', term: 'HK01' }))).set('Cookie', cookie).expect(404);
    expect(unknown.body.message).toBe(SCHOOL_SCHEDULE_MESSAGES[404]);
  });

  it('Ngắt kết nối (bản giả): báo 503 cả khi máy chủ đang giữ kết quả', async () => {
    const admin = await loginAs('admin');
    const switchUrl = api(DATA_SOURCE_ENDPOINTS.schoolDatabaseSwitch);
    await request(server()).get(api(SCHOOL_SCHEDULE_ENDPOINTS.terms)).set('Cookie', admin).expect(200);

    try {
      await request(server()).put(switchUrl).set('Cookie', admin).send({ connected: false }).expect(200);
      const off = await request(server()).get(api(SCHOOL_SCHEDULE_ENDPOINTS.terms)).set('Cookie', admin).expect(503);
      expect(off.body.message).toBe(SCHOOL_SCHEDULE_MESSAGES[503]);
    } finally {
      await request(server()).put(switchUrl).set('Cookie', admin).send({ connected: true }).expect(200);
    }
    await request(server()).get(api(SCHOOL_SCHEDULE_ENDPOINTS.terms)).set('Cookie', admin).expect(200);
  });
});
