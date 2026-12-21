/* Test nhóm API profile. Cần database đã migrate và seed. Test sửa hồ sơ của sv-1 rồi trả về như cũ khi xong. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  ApiErrorBodySchema,
  EMPTY_GRADES,
  ExamsResponseSchema,
  GradesResponseSchema,
  FullCccdResponseSchema,
  HandledFormsResponseSchema,
  MAIN_STUDENT_MESSAGES,
  MyFormsResponseSchema,
  PROFILE_MESSAGES,
  ProfileSchema,
  ScheduleResponseSchema,
  SessionSchema,
  StudentsResponseSchema,
  type RoleId,
} from '@ulaw/shared';
import { PrismaService } from '../src/common/prisma.service';
import { createTestApp } from './create-test-app';

describe('profile', () => {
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
  });

  afterAll(async () => {
    // Trả hồ sơ sv-1 về như seed
    await prisma.user.update({
      where: { id: 'sv-1' },
      data: { name: 'Nguyễn Minh Anh', birthDate: null, phone: null, cccd: null, completed: false, mainStudentId: null, usesCommonProfile: false },
    });
    await app.close();
  });

  it('chưa đăng nhập: 401', async () => {
    const response = await request(server()).get('/api/profile/me').expect(401);
    expect(ApiErrorBodySchema.parse(response.body).message).toBe(PROFILE_MESSAGES[401]);
  });

  it('GET /profile/me trả hồ sơ, CCCD che', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const response = await request(server()).get('/api/profile/me').set('Cookie', cookie).expect(200);
    const profile = ProfileSchema.parse(response.body);
    expect(profile.maskedCccd).toMatch(/•/);
    expect(profile.maskedCccd).not.toBe('079188001122');
  });

  it('GET /profile/me/cccd trả số đầy đủ', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const response = await request(server()).get('/api/profile/me/cccd').set('Cookie', cookie).expect(200);
    expect(FullCccdResponseSchema.parse(response.body).cccd).toBe('079188001122');
  });

  it('GET /profile/me/students: sinh viên có MSSV, MSSV chính là MSSV đầu', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const response = await request(server()).get('/api/profile/me/students').set('Cookie', cookie).expect(200);
    const students = StudentsResponseSchema.parse(response.body);
    expect(students.students.length).toBeGreaterThan(0);
    expect(students.mainStudentId).toBe(students.students[0]!.studentId);
  });

  it('GET /profile/me/schedule: sinh viên có lịch học của MSSV chính, sớm trước, đổi MSSV chính thì đổi lịch; cán bộ không có MSSV thì rỗng', async () => {
    const studentCookie = await loginAs('nguoiNopDon');
    const mySchedule = async () => ScheduleResponseSchema.parse((await request(server()).get('/api/profile/me/schedule').set('Cookie', studentCookie).expect(200)).body);
    const students = StudentsResponseSchema.parse((await request(server()).get('/api/profile/me/students').set('Cookie', studentCookie)).body);
    const schedule = await mySchedule();
    expect(new Set(schedule.sessions.map((session) => session.studentId))).toEqual(new Set([students.mainStudentId]));
    const starts = schedule.sessions.map((session) => session.start);
    expect(starts).toEqual([...starts].sort());

    const second = students.students.find((student) => student.studentId !== students.mainStudentId)!.studentId;
    await request(server()).put('/api/profile/me/main-student').set('Cookie', studentCookie).send({ studentId: second }).expect(200);
    expect(new Set((await mySchedule()).sessions.map((session) => session.studentId))).toEqual(new Set([second]));
    await request(server()).put('/api/profile/me/main-student').set('Cookie', studentCookie).send({ studentId: students.mainStudentId }).expect(200);

    const staffCookie = await loginAs('nguoiXuLiDon');
    const staffSchedule = ScheduleResponseSchema.parse((await request(server()).get('/api/profile/me/schedule').set('Cookie', staffCookie).expect(200)).body);
    expect(staffSchedule.sessions).toEqual([]);
  });

  it('PUT /profile/me/main-student: chọn MSSV của mình được, MSSV lạ thì 422', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const current = StudentsResponseSchema.parse(
      (await request(server()).get('/api/profile/me/students').set('Cookie', cookie)).body,
    );
    const second = current.students[1]!.studentId;
    const saved = await request(server()).put('/api/profile/me/main-student').set('Cookie', cookie).send({ studentId: second }).expect(200);
    expect(StudentsResponseSchema.parse(saved.body).mainStudentId).toBe(second);

    const rejected = await request(server()).put('/api/profile/me/main-student').set('Cookie', cookie).send({ studentId: '000' }).expect(422);
    expect(rejected.body.message).toBe(MAIN_STUDENT_MESSAGES[422]);
  });

  it('PUT /profile/me/main-student null: hồ sơ chung, Đơn đã nộp chỉ đơn không kèm MSSV, Lịch học rỗng; chọn lại MSSV thì về hồ sơ MSSV', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const me = (await request(server()).get('/api/auth/me').set('Cookie', cookie).expect(200)).body.user.id as string;
    const first = StudentsResponseSchema.parse((await request(server()).get('/api/profile/me/students').set('Cookie', cookie)).body).students[0]!.studentId;
    const common = StudentsResponseSchema.parse((await request(server()).put('/api/profile/me/main-student').set('Cookie', cookie).send({ studentId: null }).expect(200)).body);
    expect(common.mainStudentId).toBeNull();
    expect(common.students.length).toBeGreaterThan(0);

    const myForms = MyFormsResponseSchema.parse((await request(server()).get('/api/forms/mine').set('Cookie', cookie).expect(200)).body);
    expect(myForms.total).toBe(await prisma.form.count({ where: { ownerId: me, studentId: null } }));
    expect(ScheduleResponseSchema.parse((await request(server()).get('/api/profile/me/schedule').set('Cookie', cookie).expect(200)).body).sessions).toEqual([]);

    const back = StudentsResponseSchema.parse((await request(server()).put('/api/profile/me/main-student').set('Cookie', cookie).send({ studentId: first }).expect(200)).body);
    expect(back.mainStudentId).toBe(first);
  });

  it('PUT /profile/me lưu hồ sơ và trả phiên đã bổ sung thông tin', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const response = await request(server())
      .put('/api/profile/me')
      .set('Cookie', cookie)
      .send({ name: '  Nguyễn Minh Anh Mới ', birthDate: '2004-05-20', cccd: '079200001234', phone: '0901234567' })
      .expect(200);
    const session = SessionSchema.parse(response.body);
    expect(session.user.name).toBe('Nguyễn Minh Anh Mới');
    expect(session.profileCompleted).toBe(true);
    const profile = ProfileSchema.parse((await request(server()).get('/api/profile/me').set('Cookie', cookie)).body);
    expect(profile.phone).toBe('0901234567');
    expect(profile.birthDate).toBe('2004-05-20');
  });

  it('PUT /profile/me: CCCD đã thuộc tài khoản khác thì 409', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const response = await request(server())
      .put('/api/profile/me')
      .set('Cookie', cookie)
      .send({ name: 'Nguyễn Minh Anh', birthDate: '2004-05-20', cccd: '079188001122', phone: '0901234567' })
      .expect(409);
    expect(response.body.message).toBe(PROFILE_MESSAGES[409]);
  });

  it('PUT /profile/me: body sai thì 422', async () => {
    const cookie = await loginAs('nguoiNopDon');
    await request(server()).put('/api/profile/me').set('Cookie', cookie).send({ name: 'A', birthDate: '2004-05-20', cccd: '', phone: '0901234567' }).expect(422);
  });

  it('PUT /profile/me: số điện thoại hoặc ngày sinh trống, ngày sinh sau hôm nay thì 422', async () => {
    const cookie = await loginAs('nguoiNopDon');
    const valid = { name: 'Nguyễn Minh Anh', birthDate: '2004-05-20', cccd: '', phone: '0901234567' };
    for (const invalid of [{ phone: '' }, { birthDate: '' }, { birthDate: '2999-01-01' }]) {
      await request(server()).put('/api/profile/me').set('Cookie', cookie).send({ ...valid, ...invalid }).expect(422);
    }
  });

  it('hồ sơ người khác: người nộp đơn 403, cán bộ xem được, không có người thì 404', async () => {
    const studentCookie = await loginAs('nguoiNopDon');
    const denied = await request(server()).get('/api/profile/cb-1').set('Cookie', studentCookie).expect(403);
    expect(denied.body.message).toBe(PROFILE_MESSAGES[403]);

    const staffCookie = await loginAs('nguoiXuLiDon');
    const response = await request(server()).get('/api/profile/sv-2').set('Cookie', staffCookie).expect(200);
    expect(ProfileSchema.parse(response.body).role).toBe('nguoiNopDon');
    await request(server()).get('/api/profile/sv-2/cccd').set('Cookie', staffCookie).expect(200);
    await request(server()).get('/api/profile/khong-co').set('Cookie', staffCookie).expect(404);
  });

  it('GET /profile/:userId/forms và /handled-forms trả một trang đúng hợp đồng', async () => {
    const cookie = await loginAs('nguoiXuLiDon');
    const forms = await request(server()).get('/api/profile/sv-2/forms?page=1&pageSize=5').set('Cookie', cookie).expect(200);
    const parsedForms = MyFormsResponseSchema.parse(forms.body);
    expect(parsedForms.forms.length).toBeLessThanOrEqual(5);
    expect(parsedForms.forms.every((form) => form.submittedAt.length === 16)).toBe(true);

    const handled = await request(server()).get('/api/profile/cb-1/handled-forms').set('Cookie', cookie).expect(200);
    HandledFormsResponseSchema.parse(handled.body);

    await request(server()).get('/api/profile/sv-2/forms?page=abc').set('Cookie', cookie).expect(422);
  });

  it('GET /profile/:userId/schedule: cán bộ xem được lịch học của sinh viên (theo MSSV chính của sinh viên đó), người nộp đơn 403', async () => {
    const studentCookie = await loginAs('nguoiNopDon');
    const own = ScheduleResponseSchema.parse((await request(server()).get('/api/profile/me/schedule').set('Cookie', studentCookie).expect(200)).body);
    expect(own.sessions.length).toBeGreaterThan(0);

    const staffCookie = await loginAs('nguoiXuLiDon');
    const seenByStaff = ScheduleResponseSchema.parse((await request(server()).get('/api/profile/sv-1/schedule').set('Cookie', staffCookie).expect(200)).body);
    expect(seenByStaff).toEqual(own);

    const denied = await request(server()).get('/api/profile/sv-2/schedule').set('Cookie', studentCookie).expect(403);
    expect(denied.body.message).toBe(PROFILE_MESSAGES[403]);
    await request(server()).get('/api/profile/khong-co/schedule').set('Cookie', staffCookie).expect(404);
  });

  it('GET /profile/me/exams, /profile/:userId/exams: lịch thi của MSSV chính, sớm trước; cán bộ không có MSSV thì rỗng, xem được của sinh viên; người nộp đơn xem người khác 403', async () => {
    const studentCookie = await loginAs('nguoiNopDon');
    const students = StudentsResponseSchema.parse((await request(server()).get('/api/profile/me/students').set('Cookie', studentCookie)).body);
    const own = ExamsResponseSchema.parse((await request(server()).get('/api/profile/me/exams').set('Cookie', studentCookie).expect(200)).body);
    expect(own.exams.length).toBeGreaterThan(0);
    expect(new Set(own.exams.map((exam) => exam.studentId))).toEqual(new Set([students.mainStudentId]));
    const dates = own.exams.map((exam) => exam.date);
    expect(dates).toEqual([...dates].sort());

    const staffCookie = await loginAs('nguoiXuLiDon');
    expect(ExamsResponseSchema.parse((await request(server()).get('/api/profile/me/exams').set('Cookie', staffCookie).expect(200)).body).exams).toEqual([]);
    expect(ExamsResponseSchema.parse((await request(server()).get('/api/profile/sv-1/exams').set('Cookie', staffCookie).expect(200)).body)).toEqual(own);

    const denied = await request(server()).get('/api/profile/sv-2/exams').set('Cookie', studentCookie).expect(403);
    expect(denied.body.message).toBe(PROFILE_MESSAGES[403]);
    await request(server()).get('/api/profile/khong-co/exams').set('Cookie', staffCookie).expect(404);
  });

  it('GET /profile/me/grades, /profile/:userId/grades: điểm của MSSV chính kèm GPA; cán bộ không có MSSV thì rỗng, xem được của sinh viên; người nộp đơn xem người khác 403', async () => {
    const studentCookie = await loginAs('nguoiNopDon');
    const students = StudentsResponseSchema.parse((await request(server()).get('/api/profile/me/students').set('Cookie', studentCookie)).body);
    const own = GradesResponseSchema.parse((await request(server()).get('/api/profile/me/grades').set('Cookie', studentCookie).expect(200)).body);
    expect(own.subjects.length).toBeGreaterThan(0);
    expect(own.overall?.gpa4).not.toBeNull();
    expect(new Set(own.subjects.map((subject) => subject.studentId))).toEqual(new Set([students.mainStudentId]));

    const staffCookie = await loginAs('nguoiXuLiDon');
    expect(GradesResponseSchema.parse((await request(server()).get('/api/profile/me/grades').set('Cookie', staffCookie).expect(200)).body)).toEqual(EMPTY_GRADES);
    expect(GradesResponseSchema.parse((await request(server()).get('/api/profile/sv-1/grades').set('Cookie', staffCookie).expect(200)).body)).toEqual(own);

    const denied = await request(server()).get('/api/profile/sv-2/grades').set('Cookie', studentCookie).expect(403);
    expect(denied.body.message).toBe(PROFILE_MESSAGES[403]);
    await request(server()).get('/api/profile/khong-co/grades').set('Cookie', staffCookie).expect(404);
  });

  it('chọn MSSV chính cho người khác: cán bộ 403, Admin được', async () => {
    const staffCookie = await loginAs('nguoiXuLiDon');
    const denied = await request(server()).put('/api/profile/sv-2/main-student').set('Cookie', staffCookie).send({ studentId: 'x' }).expect(403);
    expect(denied.body.message).toBe(MAIN_STUDENT_MESSAGES[403]);

    const adminCookie = await loginAs('admin');
    const students = StudentsResponseSchema.parse((await request(server()).get('/api/profile/sv-2/students').set('Cookie', adminCookie)).body);
    const studentId = students.students[0]!.studentId;
    await request(server()).put('/api/profile/sv-2/main-student').set('Cookie', adminCookie).send({ studentId }).expect(200);
    const rejected = await request(server()).put('/api/profile/sv-2/main-student').set('Cookie', adminCookie).send({ studentId: '000' }).expect(422);
    expect(rejected.body.message).toBe(MAIN_STUDENT_MESSAGES.personNotOwned);
    await prisma.user.update({ where: { id: 'sv-2' }, data: { mainStudentId: null } });
  });
});
