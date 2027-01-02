/* Test nhóm API label-suggestions. Cần database đã migrate và seed. Test tạo loại đơn có mã đơn ZLA / ZLB rồi xóa sạch khi xong. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { LABEL_SUGGESTION_MESSAGES, LabelSuggestionsResponseSchema, type Question, type RoleId } from '@ulaw/shared';
import { PrismaService } from '../src/common/prisma.service';
import { LABEL_KEEP_DAYS } from '../src/label-suggestions/label-suggestions.service';
import { createTestApp } from './create-test-app';

const TEST_PREFIXES = ['ZLA', 'ZLB'];

/** Câu Tải tệp có một key với các nhãn này. */
const fileQuestion = (labels: string[]): Question => ({ id: 'q1', type: 'file', label: 'Giấy tờ', required: false, accept: ['pdf'], maxMB: 5, checks: [{ id: 'k1', label: labels[0]!, labels }] });

/** Câu Bảng có một cột với các nhãn này. */
const tableQuestion = (labels: string[]): Question => ({
  id: 'q1',
  type: 'table',
  label: 'Bảng thử',
  rowName: 'dòng',
  required: false,
  columns: [{ label: labels[0]!, type: 'text', evidence: { labels } }],
  evidence: { hasKeys: true, accept: ['pdf'], maxMB: 5 },
});

describe('label-suggestions', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;

  /** Đăng nhập thử, trả cookie để gửi kèm các request sau. */
  async function loginAs(role: RoleId): Promise<string> {
    const response = await request(app.getHttpServer()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((line) => line.split(';')[0]).join('; ');
  }

  /** Lưu một loại đơn có một câu hỏi, qua API như trình soạn. */
  const saveFormType = (prefix: string, question: Question) =>
    request(app.getHttpServer())
      .post('/api/form-types')
      .set('Cookie', cookie)
      .send({ prefix, name: `Loại đơn thử ${prefix}`, description: null, status: 'draft', sections: [{ id: 's1', title: 'Phần một', main: true, questions: [question] }] })
      .expect(201);

  /** Gọi API gợi ý nhãn; trả các nhãn của mọi nhóm, viết liền. */
  async function suggest(typed: string, labels: string[] = []): Promise<string[]> {
    const response = await request(app.getHttpServer()).post('/api/label-suggestions').set('Cookie', cookie).send({ typed, labels }).expect(200);
    return LabelSuggestionsResponseSchema.parse(response.body).groups.flat();
  }

  /** Các dòng trong kho nhãn do test này tạo. */
  const TEST_LABELS = { labels: { hasSome: ['Zumbaso', 'ZUMBASO', 'Wolfram', 'Quibbek'] } };

  const cleanUp = async () => {
    await prisma.formType.deleteMany({ where: { prefix: { in: TEST_PREFIXES } } });
    await prisma.savedKeyLabels.deleteMany({ where: TEST_LABELS });
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await cleanUp();
    cookie = await loginAs('admin');
  });

  afterAll(async () => {
    await cleanUp();
    await app.close();
  });

  it('chưa đăng nhập 401, người nộp đơn 403, body sai 422', async () => {
    const send = (sentCookie: string, body: object) => request(app.getHttpServer()).post('/api/label-suggestions').set('Cookie', sentCookie).send(body);
    await send('', { typed: 'a', labels: [] }).expect(401);
    const forbidden = await send(await loginAs('nguoiNopDon'), { typed: 'a', labels: [] }).expect(403);
    expect(forbidden.body.message).toBe(LABEL_SUGGESTION_MESSAGES[403]);
    await send(cookie, { typed: 'a' }).expect(422);
  });

  it('lưu loại đơn là nhãn thành gợi ý, key của mọi loại câu dùng chung; chung một nhãn thì gom nhóm', async () => {
    expect(await suggest('zumbaso')).toEqual([]);
    await saveFormType('ZLA', fileQuestion(['Zumbaso', 'Kyhieuzet']));
    await saveFormType('ZLB', tableQuestion(['ZUMBASO', 'Wolfram']));

    // Gõ từ nào trong nhóm cũng ra cả nhóm; gõ sai chính tả vẫn ra
    for (const typed of ['zumbaso', 'Wolfram', 'wolfarm', 'kyhieuze']) {
      expect((await suggest(typed)).map((label) => label.toLowerCase()).sort()).toEqual(['kyhieuzet', 'wolfram', 'zumbaso']);
    }
  });

  it('nhãn giống chữ đang gõ nhất đứng đầu', async () => {
    expect((await suggest('wolfarm'))[0]).toBe('Wolfram');
    expect((await suggest('zumb'))[0]!.toLowerCase()).toBe('zumbaso');
  });

  it('chưa gõ gì: gợi ý theo nhãn đang có, tên chỉ gần giống cũng ra; key trống hoặc đã có đủ cả nhóm thì không gợi ý', async () => {
    expect((await suggest('', ['Zumbaso trung bình'])).map((label) => label.toLowerCase()).sort()).toEqual(['kyhieuzet', 'wolfram', 'zumbaso']);
    expect((await suggest('', ['Wolfram'])).map((label) => label.toLowerCase()).sort()).toEqual(['kyhieuzet', 'wolfram', 'zumbaso']);
    expect(await suggest('', ['Wolfram', 'Zumbaso', 'Kyhieuzet'])).toEqual([]);
    expect(await suggest('')).toEqual([]);
  });

  /** Lùi lần dùng cuối của các nhãn thử về bấy nhiêu ngày trước. */
  const ageLabels = (days: number) => prisma.savedKeyLabels.updateMany({ where: TEST_LABELS, data: { lastUsedAt: new Date(Date.now() - days * 24 * 60 * 60 * 1000) } });

  it('loại đơn còn dùng thì nhãn không hết hạn; xóa loại đơn thì nhãn vẫn được gợi ý, hạn tính từ lúc xóa', async () => {
    await ageLabels(LABEL_KEEP_DAYS + 1);
    expect(await suggest('wolfram')).toHaveLength(3);

    for (const prefix of TEST_PREFIXES) await request(app.getHttpServer()).delete(`/api/form-types/${prefix.toLowerCase()}`).set('Cookie', cookie).expect(204);
    expect(await suggest('wolfram')).toHaveLength(3);
    await ageLabels(LABEL_KEEP_DAYS - 1);
    expect(await suggest('wolfram')).toHaveLength(3);
  });

  it('quá hạn thì không gợi ý nữa, lần lưu sau dọn khỏi kho; gỡ nhãn khỏi key thì nhãn còn tới hết hạn', async () => {
    await ageLabels(LABEL_KEEP_DAYS + 1);
    expect(await suggest('wolfram')).toEqual([]);

    await saveFormType('ZLA', fileQuestion(['Quibbek', 'Wolfram']));
    expect(await prisma.savedKeyLabels.count({ where: TEST_LABELS })).toBe(1);

    const body = { prefix: 'ZLA', name: 'Loại đơn thử ZLA', description: null, status: 'draft', sections: [{ id: 's1', title: 'Phần một', main: true, questions: [fileQuestion(['Quibbek'])] }] };
    await ageLabels(LABEL_KEEP_DAYS + 1);
    await request(app.getHttpServer()).put('/api/form-types/zla/versions/1').set('Cookie', cookie).send(body).expect(200);
    expect((await suggest('quibbek')).sort()).toEqual(['Quibbek', 'Wolfram']);
    await ageLabels(LABEL_KEEP_DAYS + 1);
    expect(await suggest('quibbek')).toEqual(['Quibbek']);
  });
});
