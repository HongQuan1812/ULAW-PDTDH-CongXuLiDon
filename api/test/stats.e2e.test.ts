/* Test nhóm API Thống kê: quyền xem, tab Đơn từ (bản thật, tính từ đơn của dữ liệu mẫu), tab Tốt nghiệp, Học tập, Quy mô theo ngành (bản giả dev-stats khi test). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  STATS_ENDPOINTS,
  STATS_MESSAGES,
  StatsGraduationResponseSchema,
  StatsTabResponseSchema,
  schoolYearOf,
  statsGraduationPath,
  statsLearningUnitPath,
  statsScaleMajorPath,
  statsTabPath,
  vietnamNow,
  type RoleId,
} from '@ulaw/shared';
import { createTestApp } from './create-test-app';

describe('stats', () => {
  let app: INestApplication;
  const server = () => app.getHttpServer();
  const api = (path: string) => `/api${path}`;
  const currentYear = schoolYearOf(vietnamNow());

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

  it('Người xử lí đơn không có quyền xem: 403', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const response = await request(server()).get(api(STATS_ENDPOINTS.filters)).set('Cookie', cookie).expect(403);
    expect(response.body.message).toBe(STATS_MESSAGES[403]);
  });

  it('tab không có: 404 · tham số sai: 422', async () => {
    const cookie = await loginAs('nguoiQuanLi');
    await request(server()).get(api('/stats/tabs/khong-co?level=DH&studyType=CQ&year=2025-2026')).set('Cookie', cookie).expect(404);
    await request(server()).get(api('/stats/tabs/forms?level=DH&studyType=CQ&year=2025')).set('Cookie', cookie).expect(422);
  });

  it('Đơn từ: số của năm đang học khớp giữa thẻ Tổng số đơn, vành khuyên, tình trạng hạn; không theo Bậc, Hình thức', async () => {
    for (const role of ['nguoiQuanLi', 'admin'] as const) {
      const cookie = await loginAs(role);
      const query = { level: 'DH', studyType: 'CQ', year: currentYear };
      const tab = StatsTabResponseSchema.parse((await request(server()).get(api(statsTabPath('forms', query))).set('Cookie', cookie).expect(200)).body);

      // Năm cuối là năm đang chọn; dữ liệu mẫu có đơn trong năm đang học
      const totalCard = tab.cards.find((card) => card.key === 'total')!;
      const total = totalCard.history.at(-1)!;
      expect(total.year).toBe(currentYear);
      expect(total.value).toBeGreaterThan(0);

      // Vành khuyên, tình trạng hạn đếm cùng các đơn đó
      const [types, deadline] = tab.blocks;
      expect(types?.kind === 'donut' && types.items.reduce((sum, item) => sum + item.count, 0)).toBe(total.value);
      expect(deadline?.kind === 'deadline' && Object.values(deadline.byDeadline).reduce((sum, count) => sum + count, 0)).toBe(total.value);

      // Bậc, Hình thức khác vẫn cùng số
      const otherTab = (await request(server()).get(api(statsTabPath('forms', { level: 'CH', studyType: '', year: currentYear }))).set('Cookie', cookie).expect(200)).body;
      expect(otherTab).toEqual(tab);
    }
  });

  it('Tốt nghiệp: mỗi khóa cộng các phần bằng số SV; tham số sai 422; Người xử lí đơn 403', async () => {
    const cookie = await loginAs('nguoiQuanLi');
    const response = StatsGraduationResponseSchema.parse(
      (await request(server()).get(api(statsGraduationPath({ level: 'DH', studyType: 'CQ' }))).set('Cookie', cookie).expect(200)).body,
    );
    expect(response.currentYear).toBe(currentYear);
    expect(response.cohorts.length).toBeGreaterThan(0);
    for (const cohort of response.cohorts) {
      expect(cohort.graduatedAfter.reduce((sum, count) => sum + count, 0) + cohort.dropped + cohort.undetermined).toBe(cohort.total);
    }

    await request(server()).get(api(`${STATS_ENDPOINTS.graduation}?level=DH;&studyType=CQ`)).set('Cookie', cookie).expect(422);
    const processorCookie = await loginAs('nguoiXuLiDon');
    await request(server()).get(api(statsGraduationPath({ level: 'DH', studyType: '' }))).set('Cookie', processorCookie).expect(403);
  });

  it('Học tập: chi tiết đơn vị có bốn thẻ; mã đơn vị sai 422; Người xử lí đơn 403', async () => {
    const cookie = await loginAs('nguoiQuanLi');
    const query = { level: 'DH', studyType: 'CQ', year: currentYear };
    const response = StatsTabResponseSchema.parse((await request(server()).get(api(statsLearningUnitPath('BM.TAPL', query))).set('Cookie', cookie).expect(200)).body);
    expect(response.cards).toHaveLength(4);

    await request(server()).get(api(statsLearningUnitPath('BM;TAPL', query))).set('Cookie', cookie).expect(422);
    const processorCookie = await loginAs('nguoiXuLiDon');
    await request(server()).get(api(statsLearningUnitPath('BMLDS', query))).set('Cookie', processorCookie).expect(403);
  });

  it('Quy mô: bảng Theo ngành; chi tiết ngành (tên có dấu, ngoặc) có sáu thẻ; thiếu ngành 422; Người xử lí đơn 403', async () => {
    const cookie = await loginAs('nguoiQuanLi');
    const query = { level: 'DH', studyType: 'CQ', year: currentYear };
    const scale = StatsTabResponseSchema.parse((await request(server()).get(api(statsTabPath('scale', query))).set('Cookie', cookie).expect(200)).body);
    expect(scale.blocks.map((block) => block.kind)).toEqual(['majors']);

    const majorQuery = { ...query, major: 'Luật (CLC)' };
    const major = StatsTabResponseSchema.parse((await request(server()).get(api(statsScaleMajorPath(majorQuery))).set('Cookie', cookie).expect(200)).body);
    expect(major.cards).toHaveLength(6);
    expect(major.blocks).toEqual([]);

    await request(server()).get(api(statsScaleMajorPath({ ...query, major: ' ' }))).set('Cookie', cookie).expect(422);
    const processorCookie = await loginAs('nguoiXuLiDon');
    await request(server()).get(api(statsScaleMajorPath(majorQuery))).set('Cookie', processorCookie).expect(403);
  });
});
