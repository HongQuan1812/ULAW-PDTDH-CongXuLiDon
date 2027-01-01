/* Một lá đơn: chi tiết, nộp mới, sửa, xóa. Kiểm tra quyền, kiểm tra câu trả lời, ghi database.
   Tệp mới đã tải lên chỗ tạm từ trước (TempUploadsService); lưu đơn thì gắn tệp tạm thành tệp của đơn trong cùng transaction, không chép tệp. */
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  ANSWER_MESSAGES,
  FORM_MESSAGES,
  can,
  canDeleteForm,
  canEditForm,
  editEventAction,
  evidenceInUse,
  formDeadline,
  formMatchOf,
  formatFormCode,
  isEditable,
  isFinished,
  isUnreceived,
  validateAnswers,
  validateSentFiles,
  type EvidenceApplicant,
  type FormAnswers,
  type FormDetail,
  type FormEvent,
  type FormEvidence,
  type FormSection,
  type FormSummary,
  type FormType,
  type HolidayDates,
  type OptionUsage,
  type SentFileInfo,
  type SubmitFormRequest,
  type UpdateFormRequest,
  toVietnamTime,
} from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../common/prisma.service';
import { FormEmailService } from '../email/form-email.service';
import { FileStorageService } from '../files/file-storage.service';
import { TempUploadsService, claimTempUpload } from '../files/temp-uploads.service';
import { FormTypesService } from '../form-types/form-types.service';
import { HolidaysService } from '../holidays/holidays.service';
import { StudentDirectoryService } from '../student-directory/student-directory.service';
import type { Prisma, Form, FormEvent as FormEventRow, TempUpload, User } from '../generated/prisma/client';
import { assertOptionSlotsFree, countOptionUsage, type FormTypeVersionRef } from '../form-types/option-usage';
import { CiteReaderService } from '../ocr/cite-reader.service';
import { deleteFormRows } from './delete-forms';
import { formFilesIn, mergeContent, withMachineTexts, type FormContent, type StoredFile } from './form-answers';

/** Một dòng lịch sử kèm người làm và cán bộ nhận (chuyển giao). */
type FormEventWithPeople = FormEventRow & { actor: User; toStaff: User | null };

/** Đơn kèm người nộp, hai cán bộ liên quan và lịch sử, đủ để dựng FormDetail. */
type FormWithPeople = Form & { owner: User; receiver: User | null; handler: User | null; events: FormEventWithPeople[] };
const WITH_PEOPLE = {
  owner: true,
  receiver: true,
  handler: true,
  events: { include: { actor: true, toStaff: true }, orderBy: [{ at: 'asc' }, { id: 'asc' }] },
} as const satisfies Prisma.FormInclude;

/** Tệp mới của đơn, lấy từ tệp tạm: thông tin tệp theo id tạm (để ghi vào câu trả lời, minh chứng) và dòng tạm cần nhận. */
interface NewFormFiles {
  refs: Map<string, StoredFile>;
  rows: { temp: TempUpload; file: Prisma.FileObjectCreateWithoutFormInput }[];
}

/** Nội dung của đơn chưa lưu lần nào. */
const EMPTY_CONTENT: FormContent = { answers: {}, evidence: {} };

/** Câu trả lời, minh chứng đang lưu của một lá đơn. */
const contentOf = (form: Form): FormContent => ({ answers: form.answers as unknown as FormAnswers, evidence: form.evidence as unknown as FormEvidence });

/** Cách đọc body của request (controller đưa vào, để kiểm tra quyền trước khi đọc body). */
export type ReadSubmission<Body> = () => Body;

/** Năm theo giờ Việt Nam, để đánh số mã đơn. */
const yearOf = (moment: Date): number => Number(toVietnamTime(moment).slice(0, 4));

@Injectable()
export class FormService {
  /**
   * @param prisma      kết nối database
   * @param storage     xóa tệp bị gỡ trên ổ đĩa
   * @param tempUploads lấy tệp tạm đã tải lên để gắn vào đơn
   * @param formTypes   lấy cấu trúc loại đơn đang mở
   * @param formEmail   gửi thư báo đã nhận đơn cho người nộp đơn
   * @param holidays    ngày nghỉ, để tính hạn xử lí
   * @param studentDirectory  MSSV đang dùng của người nộp đơn
   * @param citeReader  lấy chữ máy của đoạn trích từ tệp thật
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorageService,
    private readonly tempUploads: TempUploadsService,
    private readonly formTypes: FormTypesService,
    private readonly formEmail: FormEmailService,
    private readonly holidays: HolidaysService,
    private readonly studentDirectory: StudentDirectoryService,
    private readonly citeReader: CiteReaderService,
  ) {}

  /**
   * Dựng FormDetail từ đơn trong database.
   * @param form          đơn kèm người nộp, người tiếp nhận, người xử lí
   * @param holidayDates  các ngày nghỉ, để tính hạn xử lí
   * @param now           bây giờ, giờ Việt Nam 'YYYY-MM-DDTHH:mm'
   * @param optionUsage   số chỗ các đơn khác cùng phiên bản đã dùng của lựa chọn có giới hạn
   * @returns             theo FormDetailSchema
   */
  toDetail(form: FormWithPeople, holidayDates: HolidayDates, now: string, optionUsage: OptionUsage): FormDetail {
    const snapshot = form.formTypeSnapshot as unknown as FormType;
    const toStaff = (staff: User | null) => (staff ? { id: staff.id, name: staff.name, email: staff.email } : null);
    const history = form.events.map((event): FormEvent => ({
      action: event.action,
      at: toVietnamTime(event.at),
      actor: { id: event.actor.id, name: event.actor.name, email: event.actor.email },
      status: event.status,
      note: event.note,
      toStaff: toStaff(event.toStaff),
    }));
    return {
      code: form.code,
      formTypeId: form.formTypeId,
      formTypeName: snapshot.name,
      submittedAt: toVietnamTime(form.submittedAt),
      status: form.status,
      match: formMatchOf(snapshot.sections, contentOf(form), { name: form.owner.name, studentId: form.studentId }),
      updatedAt: toVietnamTime(form.updatedAt),
      note: form.note,
      applicant: { id: form.owner.id, name: form.owner.name, email: form.owner.email },
      studentId: form.studentId,
      receiver: toStaff(form.receiver),
      receivedAt: form.receivedAt ? toVietnamTime(form.receivedAt) : null,
      handler: toStaff(form.handler),
      handlerSince: form.handlerSince ? toVietnamTime(form.handlerSince) : null,
      decidedAt: form.decidedAt ? toVietnamTime(form.decidedAt) : null,
      // Đơn nộp trước khi có hạn xử lí thì bản chụp không có mục này: coi như không giới hạn
      deadline: formDeadline(snapshot.maxProcessingDays ?? null, history, now, holidayDates),
      sections: snapshot.sections,
      ...contentOf(form),
      optionUsage,
      history,
    };
  }

  /**
   * Lấy một lá đơn nếu người xem được phép: người nộp đơn, hoặc cán bộ có quyền viewAll.
   * @param code    mã đơn
   * @param viewer  người đang đăng nhập
   * @returns       đơn kèm người liên quan
   * @throws        404 không có đơn, hoặc không được xem (cùng một câu để không lộ mã đơn của người khác)
   */
  async loadViewable(code: string, viewer: User): Promise<FormWithPeople> {
    const form = await this.prisma.form.findUnique({ where: { code }, include: WITH_PEOPLE });
    if (!form || (form.ownerId !== viewer.id && !can(viewer.role, 'viewAll'))) throw new ApiException(404, FORM_MESSAGES.notFound);
    return form;
  }

  /**
   * Chi tiết một lá đơn.
   * @param code    mã đơn
   * @param viewer  người đang đăng nhập
   * @returns       theo FormDetailSchema
   * @throws        404 không có đơn, hoặc không được xem
   */
  async findDetail(code: string, viewer: User): Promise<FormDetail> {
    const [form, holidayDates] = await Promise.all([this.loadViewable(code, viewer), this.holidays.holidayDates()]);
    const optionUsage = await countOptionUsage(this.prisma, this.versionOf(form), form.code);
    return this.toDetail(form, holidayDates, toVietnamTime(new Date()), optionUsage);
  }

  /**
   * Phiên bản loại đơn của một lá đơn, theo bản chụp lúc nộp (để đếm chỗ của lựa chọn có giới hạn).
   * @param form  lá đơn trong database
   * @returns     mã loại đơn, số phiên bản, các phần
   */
  private versionOf(form: Form): FormTypeVersionRef {
    const snapshot = form.formTypeSnapshot as unknown as FormType;
    return { formTypeId: form.formTypeId, version: form.formTypeVersion, sections: snapshot.sections };
  }

  /**
   * Kiểm tra câu trả lời, minh chứng, ô cam đoan và các tệp gửi kèm theo cấu trúc loại đơn.
   * @param sections      các phần của loại đơn
   * @param content       câu trả lời, minh chứng; tệp mới mang id tạm
   * @param committed     đã đánh dấu ô cam đoan chưa
   * @param temps         tệp tạm theo id tạm
   * @param savedFiles    tệp đơn đang có theo id (sửa đơn); nộp mới thì rỗng
   * @throws              422 câu trả lời sai, thiếu minh chứng, chưa cam đoan, hoặc tệp thiếu / sai / thừa
   */
  private assertContentValid(
    sections: readonly FormSection[],
    { answers, evidence }: FormContent,
    committed: boolean,
    temps: ReadonlyMap<string, TempUpload>,
    savedFiles: ReadonlyMap<string, SentFileInfo>,
  ): void {
    const { invalidSectionTitles } = validateAnswers(sections, answers, evidence);
    if (invalidSectionTitles.length) throw new ApiException(422, ANSWER_MESSAGES.sectionsToCheck(invalidSectionTitles));
    if (!committed) throw new ApiException(422, ANSWER_MESSAGES.commitmentRequired);
    const sentFiles = new Map<string, SentFileInfo>([...temps].map(([tempId, temp]) => [tempId, { name: temp.name, sizeBytes: temp.sizeBytes }]));
    const fileError = validateSentFiles(sections, answers, sentFiles, savedFiles, evidence);
    if (fileError) throw new ApiException(422, fileError);
  }

  /**
   * Không nhận đơn còn minh chứng phải làm lại: Lệch, Chưa thấy trong khung, Không đọc được. Gọi sau khi máy chủ đã tự đọc lại chữ trên tệp (readCites), vì chữ trình duyệt gửi không tin được.
   * @param sections   các phần của loại đơn
   * @param content    câu trả lời, minh chứng mang chữ máy của máy chủ
   * @param applicant  hồ sơ của đơn, để so định danh
   * @throws           422 kèm tên các chỗ phải làm lại của câu đầu tiên
   */
  private assertEvidenceMatches(sections: readonly FormSection[], { answers, evidence }: FormContent, applicant: EvidenceApplicant): void {
    const { questionErrors, evidenceErrors } = validateAnswers(sections, answers, evidence, applicant);
    const [message] = [...Object.values(questionErrors), ...Object.values(evidenceErrors)];
    if (message) throw new ApiException(422, message);
  }

  /**
   * Dựng tệp mới của đơn từ tệp tạm, đặt id mới cho từng tệp (tệp trên ổ đĩa giữ nguyên chỗ).
   * @param temps  tệp tạm theo id tạm
   * @returns      refs: id, tên, dung lượng theo id tạm · rows: dòng tạm cần nhận và dữ liệu tạo FileObject
   */
  private newFormFiles(temps: ReadonlyMap<string, TempUpload>): NewFormFiles {
    const refs = new Map<string, StoredFile>();
    const rows: NewFormFiles['rows'] = [];
    for (const [tempId, temp] of temps) {
      const ref = { id: `file-${randomUUID()}`, name: temp.name, sizeBytes: temp.sizeBytes };
      refs.set(tempId, ref);
      rows.push({ temp, file: { ...ref, storagePath: temp.storagePath } });
    }
    return { refs, rows };
  }

  /**
   * Lấy lại chữ máy của mọi đoạn trích từ tệp thật trên ổ đĩa (không tin chữ trình duyệt gửi lên). Chạy trước transaction vì đọc chữ có thể lâu.
   * @param sections      các phần của loại đơn
   * @param content       câu trả lời, minh chứng đã kiểm tra; tệp mới mang id tạm
   * @param oldContent    bản đang lưu (nộp đơn mới: trống)
   * @param storagePaths  đường dẫn trên ổ đĩa theo id tệp (tệp mới: id tạm; tệp đã lưu: id ở máy chủ)
   * @returns             nội dung đơn, đoạn trích mang chữ máy của máy chủ
   */
  private readCites(
    sections: readonly FormSection[],
    content: FormContent,
    oldContent: FormContent,
    storagePaths: ReadonlyMap<string, string>,
  ): Promise<FormContent> {
    return withMachineTexts(sections, content, oldContent, async (fileId, cite, besideIds) => {
      const storagePath = storagePaths.get(fileId);
      return storagePath ? this.citeReader.readCite(storagePath, cite, besideIds.flatMap((id) => storagePaths.get(id) ?? [])) : { text: '' };
    });
  }

  /**
   * Nhận các tệp tạm trong transaction ghi đơn, trả dữ liệu tạo FileObject.
   * @param transaction  transaction đang ghi đơn
   * @param rows         tệp mới (newFormFiles)
   * @param uploadedAt   giờ gắn vào đơn
   * @returns            dữ liệu tạo FileObject
   * @throws             422 tệp tạm vừa bị gắn, bị xóa
   */
  private async claimFiles(
    transaction: Prisma.TransactionClient,
    rows: NewFormFiles['rows'],
    uploadedAt: Date,
  ): Promise<Prisma.FileObjectCreateWithoutFormInput[]> {
    for (const row of rows) await claimTempUpload(transaction, row.temp);
    return rows.map((row) => ({ ...row.file, uploadedAt }));
  }

  /**
   * MSSV ghi vào đơn mới: MSSV đang dùng của người nộp đơn. Không đọc được database trường thì lấy MSSV nhập tay
   * (hoặc null = không kèm MSSV); không gửi kèm thì báo lỗi để người nộp chọn.
   * @param owner            người nộp đơn
   * @param manualStudentId  MSSV nhập tay, null = không kèm MSSV, undefined = không gửi
   * @returns                MSSV của đơn, null = không kèm MSSV
   * @throws                 503 không đọc được database trường mà không gửi manualStudentId
   */
  private async studentOfNewForm(owner: User, manualStudentId: string | null | undefined): Promise<string | null> {
    return this.studentDirectory.findMainStudentId(owner).catch((error: unknown) => {
      if (error instanceof ApiException && error.getStatus() === 503 && manualStudentId !== undefined) return manualStudentId;
      throw error;
    });
  }

  /**
   * Nộp đơn mới: kiểm tra hết, rồi sinh mã đơn, lưu đơn (kèm MSSV đang dùng của người nộp), bản chụp cấu trúc loại đơn, tệp và dòng lịch sử trong một transaction.
   * Sai một chỗ thì không lưu gì (tệp tạm còn nguyên, gửi lại được). Lưu xong thì gửi thư báo đã nhận đơn (không chờ).
   * @param submitter  người đang đăng nhập (cần quyền submit; nộp thay cần submitForApplicant)
   * @param readSubmission  đọc body (gọi sau khi kiểm tra quyền)
   * @returns          dòng tóm tắt của đơn mới
   * @throws           403 thiếu quyền · 404 không có người nộp / loại đơn không nhận đơn · 422 câu trả lời hoặc tệp sai, minh chứng còn chỗ phải làm lại
   *                   · 503 không đọc được database trường mà không gửi kèm MSSV nhập tay (manualStudentId)
   */
  async submit(submitter: User, readSubmission: ReadSubmission<SubmitFormRequest>): Promise<FormSummary> {
    // Quyền: nộp đơn; rồi mới đọc body (sai thì 422); nộp thay thì người đó phải có
    if (!can(submitter.role, 'submit')) throw new ApiException(403, FORM_MESSAGES.submitForbidden);
    const request = readSubmission();
    const ownerId = request.applicantId ?? submitter.id;
    if (ownerId !== submitter.id && !can(submitter.role, 'submitForApplicant')) throw new ApiException(403, FORM_MESSAGES.submitForApplicantForbidden);
    const owner = ownerId === submitter.id ? submitter : await this.prisma.user.findUnique({ where: { id: ownerId } });
    if (!owner) throw new ApiException(404, FORM_MESSAGES.applicantNotFound);

    // Loại đơn phải đang mở; câu trả lời, ô cam đoan, tệp phải hợp lệ
    const formType = await this.formTypes.findOpenDetail(request.formTypeId).catch((error: unknown) => {
      throw error instanceof ApiException ? new ApiException(404, FORM_MESSAGES.formTypeClosed) : error;
    });
    const temps = await this.tempUploads.take(submitter.id, request.uploadIds);
    const sent: FormContent = { answers: request.answers, evidence: evidenceInUse(formType.sections, request.answers, request.evidence) };
    this.assertContentValid(formType.sections, sent, request.committed, temps, new Map());

    // Đúng hết: lấy chữ máy của đoạn trích, lưu đơn, gắn tệp tạm thành tệp của đơn
    const storagePaths = new Map([...temps].map(([tempId, temp]) => [tempId, temp.storagePath]));
    const checked = await this.readCites(formType.sections, sent, EMPTY_CONTENT, storagePaths);
    const studentId = await this.studentOfNewForm(owner, request.manualStudentId);
    this.assertEvidenceMatches(formType.sections, checked, { name: owner.name, studentId });
    const { refs, rows } = this.newFormFiles(temps);
    const content = mergeContent(formType.sections, checked, EMPTY_CONTENT, refs);
    const summary = await this.prisma.$transaction(async (transaction) => {
      // Lựa chọn có giới hạn còn chỗ (khóa theo phiên bản, đếm lại trong transaction); rồi mới cấp mã đơn
      await assertOptionSlotsFree(transaction, { formTypeId: formType.id, version: formType.version, sections: formType.sections }, request.answers, null);
      const submittedAt = new Date();
      const code = await this.nextFormCode(transaction, formType.prefix, yearOf(submittedAt), formType.version);
      const form = await transaction.form.create({
        data: {
          code,
          ownerId,
          studentId,
          formTypeId: formType.id,
          formTypeVersion: formType.version,
          status: 'nop',
          submittedAt,
          updatedAt: submittedAt,
          answers: content.answers as unknown as Prisma.InputJsonValue,
          evidence: content.evidence as unknown as Prisma.InputJsonValue,
          formTypeSnapshot: formType as unknown as Prisma.InputJsonValue,
          files: { create: await this.claimFiles(transaction, rows, submittedAt) },
          events: { create: { action: 'submit', status: 'nop', actorId: submitter.id, at: submittedAt } },
        },
      });
      return { code, formTypeId: form.formTypeId, formTypeName: formType.name, submittedAt: toVietnamTime(submittedAt), status: form.status, match: formMatchOf(formType.sections, content, { name: owner.name, studentId }) };
    });

    // Đơn đã lưu: báo cho người nộp đơn
    this.formEmail.notifyStatusChange(summary.code, 'nop');
    return summary;
  }

  /**
   * Sinh mã đơn kế tiếp: số thứ tự lớn nhất đang có của cùng tiền tố và năm (mọi phiên bản), cộng 1.
   * Khóa theo tiền tố và năm trong suốt transaction, để hai đơn nộp cùng lúc không trùng mã.
   * @param transaction  transaction đang chạy
   * @param prefix       tiền tố loại đơn, vd 'XMR'
   * @param year         năm nộp
   * @param version      phiên bản loại đơn
   * @returns            vd 'XMR-2026-001-00038'
   */
  private async nextFormCode(transaction: Prisma.TransactionClient, prefix: string, year: number, version: number): Promise<string> {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`form-code:${prefix}-${year}`}))`;
    const { _max } = await transaction.formCodeCounter.aggregate({ where: { prefix, year }, _max: { last: true } });
    const sequence = (_max.last ?? 0) + 1;
    await transaction.formCodeCounter.upsert({
      where: { prefix_year_version: { prefix, year, version } },
      create: { prefix, year, version, last: sequence },
      update: { last: sequence },
    });
    return formatFormCode(prefix, year, version, sequence);
  }

  /**
   * Sửa nội dung đơn: kiểm tra hết, rồi lưu câu trả lời, tệp mới và dòng lịch sử trong một transaction; tệp bị gỡ xóa hẳn sau khi đơn lưu xong.
   * Đơn Cần bổ sung sau khi lưu chuyển sang Đã bổ sung.
   * @param editor   người đang đăng nhập
   * @param code     mã đơn
   * @param readSubmission  đọc body (gọi sau khi kiểm tra quyền)
   * @returns        lá đơn sau khi lưu
   * @throws         404 không xem được đơn · 403 không có quyền sửa · 409 đơn đã khóa · 422 câu trả lời hoặc tệp sai, minh chứng còn chỗ phải làm lại
   */
  async update(editor: User, code: string, readSubmission: ReadSubmission<UpdateFormRequest>): Promise<FormDetail> {
    // Quyền: không xem được thì 404; xem được mà không sửa được thì 409 (đơn đã khóa) hoặc 403 (không có quyền)
    const form = await this.loadViewable(code, editor);
    if (!canEditForm(editor, { status: form.status, applicantId: form.ownerId })) {
      throw isEditable(form.status) ? new ApiException(403, FORM_MESSAGES.editForbidden) : new ApiException(409, FORM_MESSAGES.notEditable);
    }

    // Đọc body (sai thì 422), kiểm tra theo cấu trúc loại đơn lúc nộp
    const request = readSubmission();
    const sections = (form.formTypeSnapshot as unknown as FormType).sections;
    const oldContent = contentOf(form);
    const oldFiles = formFilesIn(sections, oldContent);
    const temps = await this.tempUploads.take(editor.id, request.uploadIds);
    const sent: FormContent = { answers: request.answers, evidence: evidenceInUse(sections, request.answers, request.evidence) };
    this.assertContentValid(sections, sent, request.committed, temps, new Map(oldFiles.map((file) => [file.id, file])));

    // Lấy chữ máy của đoạn trích (tệp mới ở chỗ tạm, tệp cũ của đơn); lưu đơn, gắn tệp tạm thành tệp của đơn
    const savedPaths = await this.prisma.fileObject.findMany({ where: { formCode: code }, select: { id: true, storagePath: true } });
    const storagePaths = new Map([
      ...savedPaths.flatMap((file) => (file.storagePath ? [[file.id, file.storagePath] as const] : [])),
      ...[...temps].map(([tempId, temp]) => [tempId, temp.storagePath] as const),
    ]);
    const checked = await this.readCites(sections, sent, oldContent, storagePaths);
    this.assertEvidenceMatches(sections, checked, { name: form.owner.name, studentId: form.studentId });
    const { refs, rows } = this.newFormFiles(temps);
    const content = mergeContent(sections, checked, oldContent, refs);
    const keptIds = new Set(formFilesIn(sections, content).map((file) => file.id));
    const removedIds = oldFiles.map((file) => file.id).filter((id) => !keptIds.has(id));
    const nextStatus = form.status === 'bs' ? 'bsg' : form.status;
    const removedPaths: string[] = [];
    await this.prisma.$transaction(async (transaction) => {
      // Lựa chọn có giới hạn còn chỗ (không tính câu trả lời cũ của chính đơn này)
      await assertOptionSlotsFree(transaction, this.versionOf(form), content.answers, code);
      const updatedAt = new Date();
      const removedRows = await transaction.fileObject.findMany({ where: { id: { in: removedIds }, formCode: code } });
      removedPaths.push(...removedRows.flatMap((row) => (row.storagePath ? [row.storagePath] : [])));
      await transaction.fileObject.deleteMany({ where: { id: { in: removedRows.map((row) => row.id) } } });
      await transaction.form.update({
        where: { code },
        data: {
          answers: content.answers as unknown as Prisma.InputJsonValue,
          evidence: content.evidence as unknown as Prisma.InputJsonValue,
          status: nextStatus,
          updatedAt,
          files: { create: await this.claimFiles(transaction, rows, updatedAt) },
          events: { create: { action: editEventAction(form.status), status: nextStatus, actorId: editor.id, at: updatedAt } },
        },
      });
    });

    // Đơn đã lưu xong: xóa hẳn nội dung các tệp bị gỡ trên ổ đĩa
    await this.storage.removeQuietly(removedPaths);
    return this.findDetail(code, editor);
  }

  /**
   * Xóa lá đơn chưa được tiếp nhận (người nộp, Admin) hoặc đã có kết quả (cán bộ), kèm ghi chú nội bộ, lịch sử và các tệp (cả nội dung trên ổ đĩa).
   * @param actor  người đang đăng nhập
   * @param code   mã đơn
   * @throws       404 không xem được đơn · 409 đơn đã tiếp nhận mà chưa có kết quả · 403 không có quyền xóa (canDeleteForm)
   */
  async remove(actor: User, code: string): Promise<void> {
    const form = await this.loadViewable(code, actor);
    if (!isUnreceived(form.status) && !isFinished(form.status)) throw new ApiException(409, FORM_MESSAGES.notDeletable);
    if (!canDeleteForm(actor, { status: form.status, handler: form.handler, applicant: form.owner })) throw new ApiException(403, FORM_MESSAGES.deleteForbidden);

    // Chỉ xóa khi đơn vẫn như lúc kiểm tra. Ghi lại đúng trạng thái cũ để khóa dòng đơn: cán bộ bấm Tiếp nhận cùng lúc thì phải chờ, không xóa nửa chừng
    const storagePaths = await this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.form.updateMany({ where: { code, status: form.status, handlerId: form.handlerId }, data: { status: form.status } });
      if (!count) throw new ApiException(409, FORM_MESSAGES.notDeletable);
      return deleteFormRows(transaction, { code });
    });
    await this.storage.removeQuietly(storagePaths);
  }
}
