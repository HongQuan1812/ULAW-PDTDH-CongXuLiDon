/* Các bảng danh sách đơn (đơn của tôi, đơn phụ trách, Quản lí đơn), thống kê và CCCD người nộp.
   Chỉ làm việc với database; kiểm tra quyền nằm ở controller. Tìm, lọc, sắp xếp làm trong bộ nhớ bằng applyListQuery
   (đọc hết rồi lọc); khi đơn nhiều và đo thấy chậm thì chuyển sang câu truy vấn SQL. */
import { Injectable } from '@nestjs/common';
import {
  FORM_LIST_DEFAULT_SORTING,
  FORM_LIST_FIELDS,
  FORM_STATUSES,
  HANDLED_FORM_LIST_FIELDS,
  MANAGED_FORM_LIST_FIELDS,
  applyListQuery,
  countDeadlineStates,
  formDeadline,
  formMatchOf,
  maskCccd,
  type DeadlineState,
  type FormAnswers,
  type FormEvidence,
  type FormStats,
  type FormSummary,
  type FormType,
  type HandledFormSummary,
  type HandledFormsResponse,
  type HolidayDates,
  type ListQuery,
  type ManagedFormSummary,
  type ManagedFormsResponse,
  type MyFormsResponse,
  formTypeStatusOf,
  toVietnamTime,
} from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../common/prisma.service';
import { HolidaysService } from '../holidays/holidays.service';
import { StudentDirectoryService } from '../student-directory/student-directory.service';
import type { Form, FormEvent, Prisma, User } from '../generated/prisma/client';

/** Đếm ghi chú nội bộ kèm mỗi đơn (cột Ghi chú). */
const NOTE_COUNT = { _count: { select: { notes: true } } } as const;

/** Số ghi chú Prisma đếm kèm đơn. */
type WithNoteCount = { _count: { notes: number } };

/** Lịch sử đơn kèm mỗi đơn, cũ nhất trước, để tính tình trạng hạn (cột Tình trạng hạn). */
const DEADLINE_EVENTS = {
  events: { select: { action: true, at: true, status: true }, orderBy: [{ at: 'asc' as const }, { id: 'asc' as const }] },
} satisfies Prisma.FormInclude;

/** Lịch sử Prisma đọc kèm đơn. */
type WithDeadlineEvents = { events: Pick<FormEvent, 'action' | 'at' | 'status'>[] };

/** Đơn kèm người nộp, hai cán bộ liên quan, số ghi chú và lịch sử, đủ để dựng dòng "Đơn phụ trách". */
type FormWithStaff = Form & WithNoteCount & WithDeadlineEvents & { owner: User; receiver: User | null; handler: User | null };

@Injectable()
export class FormsService {
  /**
   * @param prisma    kết nối database
   * @param holidays  ngày nghỉ, để tính tình trạng hạn
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly holidays: HolidaysService,
    private readonly studentDirectory: StudentDirectoryService,
  ) {}

  /**
   * Tình trạng hạn xử lí của đơn, tính như ở chi tiết đơn (formDeadline).
   * @param form          đơn kèm lịch sử, cũ nhất trước
   * @param holidayDates  các ngày nghỉ
   * @param now           bây giờ, giờ Việt Nam 'YYYY-MM-DDTHH:mm'
   * @returns             tình trạng hạn ('none' nếu loại đơn lúc nộp không giới hạn)
   */
  private deadlineStateOf(form: Form & WithDeadlineEvents, holidayDates: HolidayDates, now: string): DeadlineState {
    // Đơn nộp trước khi có hạn xử lí thì bản chụp không có mục này: coi như không giới hạn
    const snapshot = form.formTypeSnapshot as unknown as Partial<FormType>;
    const history = form.events.map((event) => ({ action: event.action, at: toVietnamTime(event.at), status: event.status }));
    return formDeadline(snapshot.maxProcessingDays ?? null, history, now, holidayDates).state;
  }

  /**
   * Dựng một dòng tóm tắt của đơn.
   * @param form   đơn trong database
   * @param owner  người nộp, để so họ tên trên giấy
   * @returns      dòng theo FormSummarySchema (tên loại đơn, câu hỏi lấy theo bản chụp lúc nộp)
   */
  private toSummary(form: Form, owner: User): FormSummary {
    const snapshot = form.formTypeSnapshot as unknown as FormType;
    const content = { answers: form.answers as unknown as FormAnswers, evidence: form.evidence as unknown as FormEvidence };
    return {
      code: form.code,
      formTypeId: form.formTypeId,
      formTypeName: snapshot.name,
      submittedAt: toVietnamTime(form.submittedAt),
      status: form.status,
      match: formMatchOf(snapshot.sections, content, { name: owner.name, studentId: form.studentId }),
    };
  }

  /**
   * Dựng dòng "Đơn phụ trách": tóm tắt kèm tình trạng hạn, người tiếp nhận, người xử lí, số ghi chú.
   * @param form          đơn kèm người nộp, hai cán bộ, số ghi chú và lịch sử
   * @param holidayDates  các ngày nghỉ, để tính tình trạng hạn
   * @param now           bây giờ, giờ Việt Nam 'YYYY-MM-DDTHH:mm'
   * @returns             dòng theo HandledFormSummarySchema
   */
  private toHandledSummary(form: FormWithStaff, holidayDates: HolidayDates, now: string): HandledFormSummary {
    const toStaff = (staff: User | null) => (staff ? { id: staff.id, name: staff.name, email: staff.email } : null);
    return {
      ...this.toSummary(form, form.owner),
      deadlineState: this.deadlineStateOf(form, holidayDates, now),
      receiver: toStaff(form.receiver),
      handler: toStaff(form.handler),
      noteCount: form._count.notes,
    };
  }

  /**
   * Dựng dòng bảng Quản lí đơn: tóm tắt kèm tình trạng hạn, lúc tiếp nhận, số ghi chú, người xử lí và người nộp (CCCD che).
   * @param form          đơn kèm người nộp, số ghi chú và lịch sử
   * @param holidayDates  các ngày nghỉ, để tính tình trạng hạn
   * @param now           bây giờ, giờ Việt Nam 'YYYY-MM-DDTHH:mm'
   * @returns             dòng theo ManagedFormSummarySchema
   */
  private toManagedSummary(
    form: Form & WithNoteCount & WithDeadlineEvents & { owner: User; handler: User | null },
    holidayDates: HolidayDates,
    now: string,
  ): ManagedFormSummary {
    const { owner, handler } = form;
    return {
      ...this.toSummary(form, owner),
      deadlineState: this.deadlineStateOf(form, holidayDates, now),
      receivedAt: form.receivedAt ? toVietnamTime(form.receivedAt) : null,
      noteCount: form._count.notes,
      handler: handler ? { id: handler.id, name: handler.name, email: handler.email } : null,
      applicant: { id: owner.id, name: owner.name, email: owner.email, phone: owner.phone, maskedCccd: maskCccd(owner.cccd) },
    };
  }

  /**
   * Một trang trong các đơn một người đã nộp bằng MSSV đang dùng (mỗi MSSV như một hồ sơ riêng);
   * đang dùng hồ sơ chung thì các đơn không kèm MSSV.
   * Không có thông tin MSSV (người không có MSSV, hoặc không đọc được database trường) thì mọi đơn của người đó.
   * Đơn ghi MSSV không thuộc người nộp (vd nhập tay sai lúc mất kết nối) tính vào hồ sơ chung; chính người nộp xem thì chuyển hẳn
   * về hồ sơ chung (bỏ MSSV) và báo lại mã các đơn đó.
   * @param owner           người nộp
   * @param listQuery       trang, số dòng, tìm, sắp xếp, lọc
   * @param moveWrongForms  true = chính người nộp xem: chuyển hẳn đơn ghi MSSV sai về hồ sơ chung
   * @returns               theo MyFormsResponseSchema
   */
  async findFormsOf(owner: User, listQuery: ListQuery, moveWrongForms: boolean): Promise<MyFormsResponse> {
    // Thông tin MSSV; database trường lỗi (503) thì coi như không có
    const studentsResponse = await this.studentDirectory.findStudentsResponse(owner).catch((error: unknown) => {
      if (error instanceof ApiException && error.getStatus() === 503) return null;
      throw error;
    });

    // Đơn ghi MSSV không thuộc người nộp; chính người nộp xem thì chuyển hẳn về hồ sơ chung
    const ownedIds = studentsResponse?.students.map((student) => student.studentId) ?? [];
    const wrongStudent = { studentId: { not: null, notIn: ownedIds } };
    let movedToCommon: string[] = [];
    if (studentsResponse && moveWrongForms) {
      const wrongForms = await this.prisma.form.findMany({ where: { ownerId: owner.id, ...wrongStudent }, select: { code: true } });
      movedToCommon = wrongForms.map((form) => form.code);
      if (movedToCommon.length) await this.prisma.form.updateMany({ where: { code: { in: movedToCommon } }, data: { studentId: null } });
    }

    // Có MSSV thì lọc theo hồ sơ đang dùng (mainStudentId null = hồ sơ chung: đơn không kèm MSSV, cộng đơn ghi MSSV sai)
    const mainStudentId = studentsResponse?.mainStudentId;
    const profileFilter = !ownedIds.length ? {} : mainStudentId ? { studentId: mainStudentId } : { OR: [{ studentId: null }, wrongStudent] };
    const forms = await this.prisma.form.findMany({ where: { ownerId: owner.id, ...profileFilter } });
    const { rows, ...pageMeta } = applyListQuery(
      forms.map((form) => this.toSummary(form, owner)),
      FORM_LIST_FIELDS,
      listQuery,
      FORM_LIST_DEFAULT_SORTING,
    );
    return { forms: rows, ...pageMeta, movedToCommon };
  }

  /**
   * Một trang trong các đơn một cán bộ đã tiếp nhận hoặc đang xử lí.
   * @param staffId    id cán bộ
   * @param listQuery  trang, số dòng, tìm, sắp xếp, lọc
   * @returns          theo HandledFormsResponseSchema
   */
  async findFormsHandledBy(staffId: string, listQuery: ListQuery): Promise<HandledFormsResponse> {
    const [forms, holidayDates] = await Promise.all([
      this.prisma.form.findMany({
        where: { OR: [{ receiverId: staffId }, { handlerId: staffId }] },
        include: { owner: true, receiver: true, handler: true, ...NOTE_COUNT, ...DEADLINE_EVENTS },
      }),
      this.holidays.holidayDates(),
    ]);
    const now = toVietnamTime(new Date());
    const { rows, ...pageMeta } = applyListQuery(
      forms.map((form) => this.toHandledSummary(form, holidayDates, now)),
      HANDLED_FORM_LIST_FIELDS,
      listQuery,
      FORM_LIST_DEFAULT_SORTING,
    );
    return { forms: rows, ...pageMeta };
  }

  /**
   * Một trang trong mọi đơn của mọi người nộp (bảng Quản lí đơn).
   * @param listQuery       trang, số dòng, tìm, sắp xếp, lọc
   * @param canSearchCccd   người xem có quyền viewApplicant: tìm được theo số CCCD đầy đủ (số điện thoại thì ai cũng tìm được)
   * @returns               theo ManagedFormsResponseSchema
   */
  async findManaged(listQuery: ListQuery, canSearchCccd: boolean): Promise<ManagedFormsResponse> {
    const [forms, holidayDates] = await Promise.all([
      this.prisma.form.findMany({ include: { owner: true, handler: true, ...NOTE_COUNT, ...DEADLINE_EVENTS } }),
      this.holidays.holidayDates(),
    ]);
    const now = toVietnamTime(new Date());
    const fullCccdByFormCode = new Map(forms.map((form) => [form.code, form.owner.cccd ?? '']));
    const { rows, ...pageMeta } = applyListQuery(
      forms.map((form) => this.toManagedSummary(form, holidayDates, now)),
      MANAGED_FORM_LIST_FIELDS,
      listQuery,
      FORM_LIST_DEFAULT_SORTING,
      (row) => [row.applicant.phone ?? '', canSearchCccd ? (fullCccdByFormCode.get(row.code) ?? '') : ''],
    );
    return { forms: rows, ...pageMeta };
  }

  /**
   * Đếm đơn theo trạng thái, theo loại đơn và theo tình trạng hạn, trên tất cả đơn.
   * @returns  tổng số đơn, số đơn mỗi trạng thái (đủ 6 trạng thái), số đơn mỗi loại đơn
   *           (nhiều nhất trước, bằng nhau thì theo tên; tên và trạng thái theo phiên bản mới nhất),
   *           số đơn mỗi tình trạng hạn
   */
  async getStats(): Promise<FormStats> {
    const [statusGroups, typeGroups, formTypes, formsWithEvents, holidayDates] = await Promise.all([
      this.prisma.form.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.form.groupBy({ by: ['formTypeId'], _count: { _all: true } }),
      this.prisma.formType.findMany({ include: { versions: { orderBy: { version: 'asc' } } } }),
      this.prisma.form.findMany({ include: DEADLINE_EVENTS }),
      this.holidays.holidayDates(),
    ]);

    const byStatus = Object.fromEntries(FORM_STATUSES.map((status) => [status, 0])) as FormStats['byStatus'];
    for (const group of statusGroups) byStatus[group.status] = group._count._all;
    const countByType = new Map(typeGroups.map((group) => [group.formTypeId, group._count._all]));

    const byType = formTypes
      .flatMap((formType) => {
        // Tên theo phiên bản mới nhất; trạng thái: có phiên bản nào đang mở thì cả loại đơn là Đang mở
        const latest = formType.versions[formType.versions.length - 1];
        if (!latest) return [];
        const formTypeStatus = formTypeStatusOf(formType.versions.map((version) => version.status));
        return [{ formTypeId: formType.id, formTypeName: latest.name, formTypeStatus, count: countByType.get(formType.id) ?? 0 }];
      })
      .sort((a, b) => b.count - a.count || a.formTypeName.localeCompare(b.formTypeName, 'vi'));

    // Tình trạng hạn: tính từng đơn như ở bảng, rồi đếm
    const now = toVietnamTime(new Date());
    const byDeadline = countDeadlineStates(formsWithEvents.map((form) => this.deadlineStateOf(form, holidayDates, now)));
    return { total: Object.values(byStatus).reduce((sum, count) => sum + count, 0), byStatus, byType, byDeadline };
  }
}
