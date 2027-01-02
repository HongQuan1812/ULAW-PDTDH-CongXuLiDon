/* Mẫu xuất file của loại đơn (danh sách, lưu các thay đổi, mẫu gốc, kiểm tra mã), xuất một lá đơn (điền mẫu Word, trả PDF)
   và xuất danh sách mọi lá đơn của loại đơn (mẫu Excel, hoặc Bảng để lọc không cần mẫu).
   Đọc, kiểm tra, điền mẫu bằng các hàm của shared/ (exports--docx.ts, exports--xlsx.ts); đổi Word sang PDF ở docx-to-pdf.ts. */
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  EXPORTED_FILE,
  EXPORT_MESSAGES,
  EXPORT_TEMPLATE_FILE,
  EXPORT_TEMPLATE_MAX_MB,
  FILTER_TABLE_NAME,
  FORM_COUNT_TAG,
  buildExportData,
  checkDocxTemplate,
  checkXlsxTemplate,
  createFilterTableXlsx,
  explainDocxError,
  TEMPLATE_FILE_MESSAGES,
  hasTemplateExtension,
  isReadableTemplateFile,
  renderDocxTemplate,
  renderXlsxByVersion,
  selectFormsForList,
  formListSheetName,
  templatePurposeOfFile,
  textToTag,
  UPLOAD_MESSAGES,
  type ExportSource,
  type ExportFormListRequest,
  type ExportTemplate,
  type ExportTemplateCheck,
  type ExportTemplatePurpose,
  type ExportTemplatesResponse,
  type FormAnswers,
  type FormEvidence,
  type FormSection,
  type FormType,
  type SaveExportTemplatesRequest,
  toVietnamTime,
} from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../common/prisma.service';
import { attachFiles, type AttachedFile } from './attach-files';
import { docxToPdf } from './docx-to-pdf';
import { FileStorageService } from '../files/file-storage.service';
import { TempUploadsService, claimTempUpload } from '../files/temp-uploads.service';
import { FormService } from '../form/form.service';
import type { ExportTemplate as ExportTemplateRow, Form, TempUpload as TempUploadRow, User } from '../generated/prisma/client';
import { StudentDirectoryService } from '../student-directory/student-directory.service';

/** Một file mẫu nhận được trong body multipart (kiểm tra mã mẫu chưa lưu). */
export interface UploadedTemplateFile {
  /** Tên file người dùng đặt (đã đọc đúng chữ có dấu) */
  fileName: string;
  content: Buffer;
}

/** Một file (Word / Excel) trả về cho trình duyệt. */
export interface DownloadFile {
  fileName: string;
  contentType: string;
  content: Buffer;
}

/** Mẫu kèm họ tên người tải lên, đủ để dựng ExportTemplate. */
type TemplateWithUploader = ExportTemplateRow & { uploadedBy: { name: string } };

/** Lá đơn kèm người nộp, người tiếp nhận, người xử lí. */
type FormWithPeople = Form & { owner: User; receiver: User | null; handler: User | null };

/** Người liên quan cần lấy kèm lá đơn. */
const WITH_PEOPLE = { owner: true, receiver: true, handler: true } as const;


/**
 * Tên file xuất ra, không dấu (một số trình duyệt đổi tên file có dấu thành "download").
 * @param prefix        phần đầu, vd mã đơn, mã loại đơn
 * @param templateName  tên mẫu
 * @param purpose       quyết định đuôi file
 * @returns             vd 'XMR-2026-001-00001_don-gui-phong-dao-tao.pdf'
 */
function exportFileName(prefix: string, templateName: string, purpose: ExportTemplatePurpose): string {
  return `${prefix}_${textToTag(templateName).replace(/_/g, '-')}${EXPORTED_FILE[purpose].extension}`;
}

/**
 * Dựng ExportTemplate từ dòng trong database.
 * @param row  mẫu kèm người tải lên
 * @returns    theo ExportTemplateSchema
 */
function toTemplate(row: TemplateWithUploader): ExportTemplate {
  return {
    id: row.id,
    purpose: row.purpose,
    name: row.name,
    fileName: row.fileName,
    sizeBytes: row.sizeBytes,
    uploadedAt: toVietnamTime(row.uploadedAt),
    uploadedBy: row.uploadedBy.name,
  };
}

@Injectable()
export class ExportsService {
  /**
   * @param prisma            kết nối database
   * @param formService       lấy lá đơn người xem được phép xem
   * @param studentDirectory  MSSV chính của người nộp đơn
   * @param tempUploads       tệp tạm của các mẫu mới
   * @param storage           đọc, xóa tệp tạm trên ổ đĩa
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly formService: FormService,
    private readonly studentDirectory: StudentDirectoryService,
    private readonly tempUploads: TempUploadsService,
    private readonly storage: FileStorageService,
  ) {}

  /**
   * Các mẫu của loại đơn (cả mẫu đơn và mẫu danh sách đơn), theo thứ tự tải lên.
   * @param formTypeId  mã loại đơn
   * @returns           theo ExportTemplatesResponseSchema; loại đơn không có thì danh sách rỗng
   */
  async findTemplates(formTypeId: string): Promise<ExportTemplatesResponse> {
    const rows = await this.prisma.exportTemplate.findMany({
      where: { formTypeId },
      include: { uploadedBy: { select: { name: true } } },
      orderBy: [{ uploadedAt: 'asc' }, { id: 'asc' }],
    });
    return { templates: rows.map(toTemplate) };
  }

  /**
   * Báo lỗi nếu không có loại đơn (quản lí mẫu của loại đơn không có).
   * @param formTypeId  mã loại đơn
   * @throws            404 không có loại đơn
   */
  async assertFormTypeExists(formTypeId: string): Promise<void> {
    const formType = await this.prisma.formType.findUnique({ where: { id: formTypeId }, select: { id: true } });
    if (!formType) throw new ApiException(404, EXPORT_MESSAGES.formTypeNotFound);
  }

  /**
   * Lưu các thay đổi về mẫu trong một lần: kiểm tra hết trước, sai một chỗ thì không lưu gì (tệp tạm còn nguyên, gửi lại được).
   * Mẫu mới lấy nội dung từ tệp tạm của cán bộ; lưu xong thì xóa tệp tạm.
   * @param formTypeId  mã loại đơn (đã biết là có)
   * @param changes     xóa, đổi tên, thêm, mã tệp tạm của mẫu mới
   * @param staff       cán bộ đang lưu
   * @returns           các mẫu sau khi lưu
   * @throws            404 mẫu cần xóa / đổi tên không còn · 422 thiếu tệp tạm, tệp tạm hết hạn, sai loại file, quá cỡ, không đọc được
   */
  async saveTemplates(formTypeId: string, changes: SaveExportTemplatesRequest, staff: User): Promise<ExportTemplatesResponse> {
    // Mẫu cần xóa / đổi tên phải còn
    const savedRows = await this.prisma.exportTemplate.findMany({ where: { formTypeId }, select: { id: true } });
    const savedIds = new Set(savedRows.map((row) => row.id));
    const touchedIds = [...changes.removed, ...changes.renamed.map((rename) => rename.templateId)];
    if (touchedIds.some((templateId) => !savedIds.has(templateId))) throw new ApiException(404, EXPORT_MESSAGES.templateNotFound);

    // Mỗi mẫu mới phải có tệp tạm của cán bộ, đúng loại (.docx cho mẫu đơn, .xlsx cho mẫu danh sách đơn), không quá cỡ, đọc được
    const temps = await this.tempUploads.take(staff.id, changes.uploadIds);
    const newTemplates: { name: string; purpose: ExportTemplatePurpose; temp: TempUploadRow; content: Buffer }[] = [];
    for (const added of changes.added) {
      const temp = temps.get(added.tempId);
      if (!temp) throw new ApiException(422, EXPORT_MESSAGES.fileMissing(added.name));
      const messages = TEMPLATE_FILE_MESSAGES[added.purpose];
      if (!hasTemplateExtension(temp.name, added.purpose)) throw new ApiException(422, messages.wrongType);
      if (temp.sizeBytes > EXPORT_TEMPLATE_MAX_MB * 1024 * 1024) throw new ApiException(422, EXPORT_MESSAGES.tooLarge(temp.name));
      const content = await this.storage.read(temp.storagePath);
      if (!content) throw new ApiException(422, UPLOAD_MESSAGES.gone);
      if (!(await isReadableTemplateFile(content, added.purpose))) throw new ApiException(422, `${temp.name}: ${messages.unreadable}`);
      newTemplates.push({ name: added.name.trim(), purpose: added.purpose, temp, content });
    }

    // Lưu theo thứ tự: xóa, đổi tên, thêm (cùng một transaction, nhận tệp tạm trong đó); cùng giờ tải lên thì theo thứ tự gửi
    const uploadedAt = new Date();
    await this.prisma.$transaction(async (transaction) => {
      await transaction.exportTemplate.deleteMany({ where: { formTypeId, id: { in: changes.removed } } });
      for (const { templateId, name } of changes.renamed) await transaction.exportTemplate.update({ where: { id: templateId }, data: { name: name.trim() } });
      for (const [index, { name, purpose, temp, content }] of newTemplates.entries()) {
        await claimTempUpload(transaction, temp);
        await transaction.exportTemplate.create({
          data: {
            id: `tpl-${randomUUID()}`,
            formTypeId,
            purpose,
            name,
            fileName: temp.name,
            sizeBytes: content.byteLength,
            // Prisma nhận Uint8Array trên ArrayBuffer thường; Buffer đọc từ ổ đĩa có thể nằm trên vùng nhớ dùng chung
            content: new Uint8Array(content),
            uploadedAt: new Date(uploadedAt.getTime() + index),
            uploadedById: staff.id,
          },
        });
      }
    });

    // Nội dung đã nằm trong mẫu: xóa tệp tạm trên ổ đĩa
    await this.storage.removeQuietly(newTemplates.map(({ temp }) => temp.storagePath));
    return this.findTemplates(formTypeId);
  }

  /**
   * Lấy một mẫu của loại đơn.
   * @param formTypeId  mã loại đơn
   * @param templateId  id mẫu
   * @param purpose     chỉ nhận mẫu có mục đích này; bỏ trống = mẫu nào cũng được
   * @returns           mẫu kèm nội dung
   * @throws            404 mẫu không có, không thuộc loại đơn này, hoặc khác mục đích
   */
  private async loadTemplate(formTypeId: string, templateId: string, purpose?: ExportTemplatePurpose): Promise<ExportTemplateRow> {
    const row = await this.prisma.exportTemplate.findFirst({ where: { id: templateId, formTypeId, ...(purpose && { purpose }) } });
    if (!row) throw new ApiException(404, EXPORT_MESSAGES.templateNotFound);
    return row;
  }

  /**
   * Mẫu gốc còn nguyên các mã (nút Xem mẫu).
   * @param formTypeId  mã loại đơn
   * @param templateId  id mẫu
   * @returns           tên file lúc tải lên, kiểu nội dung, nội dung
   * @throws            404 mẫu không có
   */
  async findTemplateFile(formTypeId: string, templateId: string): Promise<DownloadFile> {
    const row = await this.loadTemplate(formTypeId, templateId);
    return { fileName: row.fileName, contentType: EXPORT_TEMPLATE_FILE[row.purpose].contentType, content: Buffer.from(row.content) };
  }

  /**
   * Kiểm tra mã trong một mẫu đã lưu theo bản soạn hiện tại của loại đơn.
   * @param formTypeId  mã loại đơn
   * @param templateId  id mẫu
   * @param sections    các phần của bản soạn
   * @returns           kết quả kiểm tra
   * @throws            404 mẫu không có
   */
  async checkSavedTemplate(formTypeId: string, templateId: string, sections: readonly FormSection[]): Promise<ExportTemplateCheck> {
    const row = await this.loadTemplate(formTypeId, templateId);
    return row.purpose === 'form' ? checkDocxTemplate(row.content, sections) : checkXlsxTemplate(row.content, sections);
  }

  /**
   * Kiểm tra mã trong một file mẫu chưa lưu (không lưu lại): .docx như mẫu đơn, .xlsx như mẫu danh sách đơn.
   * @param upload    file gửi kèm
   * @param sections  các phần của bản soạn
   * @returns         kết quả kiểm tra
   * @throws          422 không phải .docx / .xlsx, hoặc không đọc được
   */
  async checkUploadedTemplate(upload: UploadedTemplateFile, sections: readonly FormSection[]): Promise<ExportTemplateCheck> {
    const purpose = templatePurposeOfFile(upload.fileName);
    if (!purpose) throw new ApiException(422, EXPORT_MESSAGES.notTemplateFile);
    if (!(await isReadableTemplateFile(upload.content, purpose))) throw new ApiException(422, TEMPLATE_FILE_MESSAGES[purpose].unreadable);
    return purpose === 'form' ? checkDocxTemplate(upload.content, sections) : checkXlsxTemplate(upload.content, sections);
  }

  /**
   * Thông tin điền mẫu của một lá đơn: người nộp đơn (MSSV ghi trong lá đơn lúc nộp), đơn lúc nộp, người xử lí.
   * @param form  lá đơn kèm người liên quan
   * @returns     thông tin để điền
   */
  private async exportSourceOf(form: FormWithPeople): Promise<ExportSource> {
    const students = form.studentId ? await this.studentDirectory.findStudents(form.owner) : [];
    const snapshot = form.formTypeSnapshot as unknown as FormType;
    const decided = form.status === 'duyet' || form.status === 'tc';
    return {
      code: form.code,
      formTypeName: snapshot.name,
      submittedAt: toVietnamTime(form.submittedAt),
      status: form.status,
      receiverName: form.receiver?.name ?? null,
      handlerName: form.handler?.name ?? null,
      decidedAt: decided ? toVietnamTime(form.decidedAt ?? form.updatedAt) : null,
      note: form.note,
      applicant: { name: form.owner.name, email: form.owner.email, phone: form.owner.phone, cccd: form.owner.cccd },
      mainStudent: students.find((student) => student.studentId === form.studentId) ?? null,
      sections: snapshot.sections,
      answers: form.answers as unknown as FormAnswers,
      evidence: form.evidence as unknown as FormEvidence,
    };
  }

  /**
   * Các tệp đã nộp của một lá đơn, theo thứ tự câu hỏi trên đơn: tệp của câu Tải tệp, tệp minh chứng kèm câu trả lời.
   * @param source  thông tin lá đơn
   * @returns       các tệp để nối sau tờ đơn
   */
  private async attachedFilesOf(source: ExportSource): Promise<AttachedFile[]> {
    const files = source.sections
      .flatMap((section) => section.questions)
      .flatMap((question) => (question.type === 'file' ? ((source.answers[question.id] ?? []) as { id: string; name: string }[]) : (source.evidence[question.id] ?? [])));
    const rows = await this.prisma.fileObject.findMany({ where: { id: { in: files.map(({ id }) => id) }, formCode: source.code }, select: { id: true, storagePath: true } });
    const pathById = new Map(rows.map(({ id, storagePath }) => [id, storagePath]));
    return files.map(({ id, name }) => ({
      name,
      read: async () => {
        const storagePath = pathById.get(id);
        return storagePath ? this.storage.read(storagePath) : null;
      },
    }));
  }

  /**
   * Điền dữ liệu của một lá đơn vào một mẫu xuất đơn của loại đơn đó, các tệp đã nộp nối sau tờ đơn.
   * @param code        mã đơn
   * @param templateId  id mẫu
   * @param viewer      người đang đăng nhập
   * @returns           file PDF của lá đơn
   * @throws            404 không có đơn / không được xem, mẫu không phải mẫu đơn của loại đơn này · 422 mẫu sai cú pháp · 503 máy chủ không đổi được sang PDF
   */
  async exportForm(code: string, templateId: string, viewer: User): Promise<DownloadFile> {
    // Xem được đơn thì xuất được; không thì 404 (FORM_MESSAGES.notFound, cùng câu với EXPORT_MESSAGES.formNotFound)
    const form = await this.formService.loadViewable(code, viewer);

    // Mẫu phải là mẫu xuất đơn của loại đơn này
    const template = await this.loadTemplate(form.formTypeId, templateId, 'form');

    // Điền mẫu; mẫu sai cú pháp thì báo lí do
    const exportedOn = toVietnamTime(new Date()).slice(0, 10);
    const source = await this.exportSourceOf(form);
    let filledDocx: ArrayBuffer;
    try {
      filledDocx = renderDocxTemplate(template.content, buildExportData(source, exportedOn, true), source.sections);
    } catch (docxError) {
      throw new ApiException(422, EXPORT_MESSAGES.renderFailed(explainDocxError(docxError)));
    }
    const content = await attachFiles(await docxToPdf(new Uint8Array(filledDocx)), await this.attachedFilesOf(source));
    return { fileName: exportFileName(form.code, template.name, 'form'), contentType: EXPORTED_FILE.form.contentType, content };
  }

  /**
   * So mã trong một mẫu xuất đơn với các câu hỏi của lá đơn (bản chụp lúc nộp).
   * @param code        mã đơn
   * @param templateId  id mẫu
   * @param viewer      người đang đăng nhập
   * @returns           kết quả kiểm tra: mã nào đơn này không có (sẽ để trống), lỗi cú pháp
   * @throws            404 không có đơn / không được xem, mẫu không phải mẫu đơn của loại đơn này
   */
  async checkTemplateForForm(code: string, templateId: string, viewer: User): Promise<ExportTemplateCheck> {
    const form = await this.formService.loadViewable(code, viewer);
    const template = await this.loadTemplate(form.formTypeId, templateId, 'form');
    return checkDocxTemplate(template.content, (form.formTypeSnapshot as unknown as FormType).sections);
  }

  /**
   * Các đơn để xuất danh sách đơn, chia theo phiên bản.
   * @param formTypeId  mã loại đơn (đã biết là có)
   * @param filter      phiên bản (số hoặc 'all') và khoảng ngày nộp
   * @returns           tiền tố mã đơn (để đặt tên file) và từng phiên bản kèm đơn của nó, cũ trước
   * @throws            404 phiên bản không có
   */
  private async loadFormList(formTypeId: string, filter: ExportFormListRequest) {
    // Các phiên bản đã từng mở (bản nháp chưa có đơn nào); chọn một phiên bản thì phải có
    const versions = await this.prisma.formTypeVersion.findMany({
      where: { formTypeId, status: { not: 'draft' } },
      orderBy: { version: 'asc' },
      select: { version: true, name: true, sections: true },
    });
    const chosenVersions = filter.version === 'all' ? versions : versions.filter(({ version }) => version === filter.version);
    if (!chosenVersions.length) throw new ApiException(404, EXPORT_MESSAGES.versionNotFound);

    // Đơn của loại đơn, cũ trước, lọc theo điều kiện; tiền tố mã đơn để đặt tên file
    const allForms = await this.prisma.form.findMany({ where: { formTypeId }, include: WITH_PEOPLE, orderBy: [{ submittedAt: 'asc' }, { code: 'asc' }] });
    const selectedForms = selectFormsForList(
      allForms.map((form) => ({ form, version: form.formTypeVersion, submittedAt: toVietnamTime(form.submittedAt) })),
      filter,
    );
    const formType = await this.prisma.formType.findUnique({ where: { id: formTypeId }, select: { prefix: true } });

    // Mỗi phiên bản một nhóm đơn, kèm thông tin để điền của từng đơn
    const groups = [];
    for (const { version, name, sections } of chosenVersions) {
      const forms = [];
      for (const { form } of selectedForms.filter((selected) => selected.version === version)) forms.push({ form, source: await this.exportSourceOf(form) });
      groups.push({ name, sheetName: formListSheetName(version), sections: sections as unknown as FormSection[], forms });
    }
    return { prefix: formType?.prefix ?? formTypeId, groups };
  }

  /**
   * Điền các lá đơn của loại đơn vào một mẫu xuất danh sách đơn: mỗi phiên bản một sheet (bản sao cấu trúc của mẫu).
   * @param formTypeId  mã loại đơn (đã biết là có)
   * @param templateId  id mẫu
   * @param filter      phiên bản (số hoặc 'all') và khoảng ngày nộp
   * @returns           file Excel đã điền
   * @throws            404 mẫu không phải mẫu danh sách đơn của loại đơn này, phiên bản không có · 422 không đọc được mẫu
   */
  async exportFormList(formTypeId: string, templateId: string, filter: ExportFormListRequest): Promise<DownloadFile> {
    const template = await this.loadTemplate(formTypeId, templateId, 'list');
    const { prefix, groups } = await this.loadFormList(formTypeId, filter);

    // Mỗi phiên bản: dữ liệu từng đơn và mã chung (tên loại đơn là tên của phiên bản đó)
    const exportedOn = toVietnamTime(new Date()).slice(0, 10);
    const sheetGroups = groups.map(({ name, sheetName, forms }) => ({
      sheetName,
      formsData: forms.map(({ source }) => buildExportData(source, exportedOn)),
      summaryData: { [FORM_COUNT_TAG]: forms.length, loai_don: name, ngay_xuat: exportedOn.split('-').reverse().join('/') },
    }));

    // Điền mẫu; không đọc được thì báo lí do
    try {
      const filled = await renderXlsxByVersion(template.content, sheetGroups);
      return { fileName: exportFileName(prefix, template.name, 'list'), contentType: EXPORTED_FILE.list.contentType, content: Buffer.from(filled) };
    } catch (xlsxError) {
      throw new ApiException(422, EXPORT_MESSAGES.renderFailed(xlsxError instanceof Error ? xlsxError.message : String(xlsxError)));
    }
  }

  /**
   * Xuất Bảng để lọc của các lá đơn: mỗi phiên bản một sheet, có kết quả khớp từng câu, không cần mẫu.
   * @param formTypeId  mã loại đơn (đã biết là có)
   * @param filter      phiên bản (số hoặc 'all') và khoảng ngày nộp
   * @returns           file Excel
   * @throws            404 phiên bản không có
   */
  async exportFilterTable(formTypeId: string, filter: ExportFormListRequest): Promise<DownloadFile> {
    const { prefix, groups } = await this.loadFormList(formTypeId, filter);
    const content = await createFilterTableXlsx(
      groups.map(({ sheetName, sections, forms }) => ({
        sheetName,
        sections,
        forms: forms.map(({ form, source }) => ({ ...source, studentId: form.studentId })),
      })),
    );
    return { fileName: exportFileName(prefix, FILTER_TABLE_NAME, 'list'), contentType: EXPORTED_FILE.list.contentType, content: Buffer.from(content) };
  }
}
