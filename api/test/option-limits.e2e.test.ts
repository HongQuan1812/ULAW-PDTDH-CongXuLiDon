/* Test số lượng tối đa của lựa chọn: đếm chỗ, khóa khi đủ, nộp cùng lúc không vượt, đơn Từ chối trả chỗ, sửa đơn không tự chiếm chỗ của mình.
   Tạm đổi câu "Hình thức đào tạo" của loại đơn xmr (phiên bản đang mở) thành câu Chọn một có giới hạn; xong thì trả lại như cũ,
   xóa đơn đã tạo, trả bộ đếm mã đơn về như cũ. Cần database đã migrate và seed. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  ANSWER_MESSAGES,
  ApiErrorBodySchema,
  FormDetailSchema,
  FormSummarySchema,
  FormTypeForSubmitSchema,
  type FormSection,
  type Question,
} from '@ulaw/shared';
import type { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/common/prisma.service';
import { createTestApp } from './create-test-app';
import { usePlainMainFormType } from './plain-main-form-type';
import { removeTestTempUploads, uploadTempFiles } from './temp-uploads';

const QUESTION_ID = 'hinh-thuc-dao-tao';
const LABEL = 'Hình thức đào tạo tại cơ sở đó';
const LIMITED = 'Chính quy';
const OTHER = 'Vừa làm vừa học';

describe('số lượng tối đa của lựa chọn', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restoreMainFormType: () => Promise<void>;
  let uploadDir: string;
  let counterBackup: { prefix: string; year: number; version: number; last: number }[];
  let versionId: { formTypeId: string; version: number };
  let sectionsBackup: Prisma.InputJsonValue;
  const createdCodes: string[] = [];
  const server = () => app.getHttpServer();

  /** Đăng nhập thử theo vai trò, trả cookie. */
  async function loginAs(role: 'nguoiNopDon' | 'admin'): Promise<string> {
    const response = await request(server()).post('/api/auth/login').send({ role }).expect(200);
    return (response.headers['set-cookie'] as unknown as string[]).map((cookie) => cookie.split(';')[0]).join('; ');
  }

  /** Câu trả lời hợp lệ của xmr, chọn một hình thức đào tạo. */
  const answersOf = (choice: string, tempFileId: string) => ({
    'hoc-phan': [['Luật Hiến pháp', 3, 'Hiến pháp học', '3 TC', 8]],
    'co-so-dao-tao': 'ĐH Kinh tế – Luật',
    [QUESTION_ID]: choice,
    'minh-chung': [{ id: tempFileId, name: `${tempFileId}.pdf`, sizeBytes: 1 }],
  });

  /**
   * Gửi nộp đơn xmr chọn một hình thức đào tạo (tệp tải lên chỗ tạm trước).
   * @param cookie  phiên người nộp
   * @param choice  lựa chọn hình thức đào tạo
   * @returns       phản hồi của POST /forms
   */
  async function submit(cookie: string, choice: string): Promise<request.Response> {
    const uploadIds = await uploadTempFiles(app, cookie, { 'local-1': ['local-1.pdf', 'X'] });
    return request(server()).post('/api/forms').set('Cookie', cookie).send({ formTypeId: 'xmr', answers: answersOf(choice, 'local-1'), committed: true, uploadIds });
  }

  /**
   * Nộp đơn phải được nhận (201).
   * @param cookie  phiên người nộp
   * @param choice  lựa chọn hình thức đào tạo
   * @returns       dòng tóm tắt đơn mới
   */
  async function submitOk(cookie: string, choice: string) {
    const response = await submit(cookie, choice);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return FormSummarySchema.parse(response.body);
  }

  /** Đặt câu hỏi thành Chọn một với số lượng tối đa của lựa chọn LIMITED. */
  async function setLimit(limit: number): Promise<void> {
    const sections = structuredClone(sectionsBackup) as unknown as FormSection[];
    for (const section of sections) {
      section.questions = section.questions.map((question): Question =>
        question.id === QUESTION_ID ? { id: QUESTION_ID, type: 'radio', label: LABEL, required: true, options: [LIMITED, OTHER], optionLimits: { [LIMITED]: limit } } : question,
      );
    }
    await prisma.formTypeVersion.update({
      where: { formTypeId_version: versionId },
      data: { sections: sections as unknown as Prisma.InputJsonValue },
    });
  }

  /** Số chỗ đã dùng của LIMITED, như trang nộp đơn thấy. */
  async function usedSlots(cookie: string): Promise<number> {
    const formType = FormTypeForSubmitSchema.parse((await request(server()).get('/api/form-types/xmr').set('Cookie', cookie).expect(200)).body);
    return formType.optionUsage[QUESTION_ID]?.[LIMITED] ?? 0;
  }

  beforeAll(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'ulaw-option-limits-'));
    process.env['UPLOAD_DIR'] = uploadDir;
    app = await createTestApp();
    prisma = app.get(PrismaService);
    counterBackup = await prisma.formCodeCounter.findMany();
    restoreMainFormType = await usePlainMainFormType(prisma);
    const opened = await prisma.formTypeVersion.findFirstOrThrow({ where: { formTypeId: 'xmr', status: 'open' } });
    versionId = { formTypeId: opened.formTypeId, version: opened.version };
    sectionsBackup = opened.sections as Prisma.InputJsonValue;
  });

  afterAll(async () => {
    await removeTestTempUploads(prisma);
    await prisma.formTypeVersion.update({ where: { formTypeId_version: versionId }, data: { sections: sectionsBackup } });
    await prisma.form.deleteMany({ where: { code: { in: createdCodes } } });
    await prisma.formCodeCounter.deleteMany();
    await prisma.formCodeCounter.createMany({ data: counterBackup });
    await restoreMainFormType();
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
    delete process.env['UPLOAD_DIR'];
  });

  it('đủ chỗ thì 409, lựa chọn khác vẫn nộp được; nộp cùng lúc không vượt; đơn Từ chối trả chỗ', async () => {
    const cookie = await loginAs('nguoiNopDon');

    // Đơn mẫu đã chọn "Chính quy" chiếm chỗ; đặt giới hạn còn đúng một chỗ
    await setLimit(100_000);
    const used = await usedSlots(cookie);
    expect(used).toBeGreaterThan(0);
    await setLimit(used + 1);

    // Hai đơn nộp cùng lúc tranh chỗ cuối: đúng một đơn được
    const responses = await Promise.all([submit(cookie, LIMITED), submit(cookie, LIMITED)]);
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409]);
    const accepted = FormSummarySchema.parse(responses.find((response) => response.status === 201)!.body);
    createdCodes.push(accepted.code);
    const rejectedBody = ApiErrorBodySchema.parse(responses.find((response) => response.status === 409)!.body);
    expect(rejectedBody.message).toBe(ANSWER_MESSAGES.optionFull(LABEL, LIMITED));
    expect(await usedSlots(cookie)).toBe(used + 1);

    // Lựa chọn không giới hạn vẫn nộp được
    const other = await submitOk(cookie, OTHER);
    createdCodes.push(other.code);

    // Đơn bị Từ chối trả chỗ lại
    await prisma.form.update({ where: { code: accepted.code }, data: { status: 'tc' } });
    expect(await usedSlots(cookie)).toBe(used);
    const again = await submitOk(cookie, LIMITED);
    createdCodes.push(again.code);
  });

  it('sửa đơn: giữ lựa chọn của chính đơn khi đã đủ; đổi sang lựa chọn đã đủ thì 409', async () => {
    const cookie = await loginAs('nguoiNopDon');
    await setLimit(100_000);
    const used = await usedSlots(cookie);

    // Đơn này lấy chỗ cuối, rồi sửa mà vẫn giữ lựa chọn đó: không tính chính nó
    await setLimit(used + 1);
    const own = await submitOk(cookie, LIMITED);
    createdCodes.push(own.code);
    const detail = FormDetailSchema.parse((await request(server()).get(`/api/forms/${own.code}`).set('Cookie', cookie).expect(200)).body);
    expect(detail.optionUsage[QUESTION_ID]?.[LIMITED]).toBe(used);
    const keep = { answers: { ...detail.answers, 'co-so-dao-tao': 'ĐH Bách khoa' }, committed: true };
    await request(server()).put(`/api/forms/${own.code}`).set('Cookie', cookie).send(keep).expect(200);

    // Đơn khác đang chọn lựa chọn không giới hạn, đổi sang lựa chọn đã đủ: 409, không lưu
    const other = await submitOk(cookie, OTHER);
    createdCodes.push(other.code);
    const otherDetail = FormDetailSchema.parse((await request(server()).get(`/api/forms/${other.code}`).set('Cookie', cookie).expect(200)).body);
    const change = { answers: { ...otherDetail.answers, [QUESTION_ID]: LIMITED }, committed: true };
    const response = await request(server()).put(`/api/forms/${other.code}`).set('Cookie', cookie).send(change).expect(409);
    expect(ApiErrorBodySchema.parse(response.body).message).toBe(ANSWER_MESSAGES.optionFull(LABEL, LIMITED));
    const unchanged = FormDetailSchema.parse((await request(server()).get(`/api/forms/${other.code}`).set('Cookie', cookie).expect(200)).body);
    expect(unchanged.answers[QUESTION_ID]).toBe(OTHER);
  });
});
