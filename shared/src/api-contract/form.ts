/* HỢP ĐỒNG nhóm API MỘT lá đơn: nộp, xem chi tiết, sửa, tiếp nhận, ra quyết định, chuyển giao.
   Các bảng nhiều đơn (đơn của mình, đơn phụ trách, Quản lí đơn) nằm ở forms.ts.
   Frontend và backend cùng theo file này.
   Quy ước tên: form = lá đơn sinh viên nộp · form type = loại đơn (mẫu do cán bộ soạn). */
import { z } from 'zod';
import { FormSectionSchema } from '../aux-schema/form-types--sections';
import { FormAnswersSchema, FormEvidenceSchema } from '../aux-schema/forms--answers';
import { FormDeadlineSchema } from '../aux-schema/forms--deadlines';
import { FORM_EVENT_ACTIONS, type FormEventAction } from '../aux-schema/forms--events';
import { OptionUsageSchema } from '../aux-schema/forms--option-usage';
import { FORM_STATUSES, type FormStatus } from '../aux-schema/forms--statuses';
import { FORM_MATCHES } from '../business-rules/forms--evidence-match';
import { STUDENT_ID_PATTERN, VALIDATION_MESSAGES } from '../validators';
import { UploadIdsSchema } from './uploads';

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const FORM_ENDPOINTS = {
  /** POST SubmitFormRequest → FormSummary (201): nộp đơn mới. Tệp đã tải lên chỗ tạm từ trước (POST /uploads, ngay lúc chọn), ở đây chỉ gửi mã tệp tạm (uploadIds).
      Cần quyền submit; nộp thay (có applicantId) cần quyền submitForApplicant. Máy chủ kiểm tra hết (câu trả lời, minh chứng, ô cam đoan, từng tệp); sai một chỗ thì trả lỗi và KHÔNG lưu gì (tệp tạm vẫn còn, gửi lại được).
      Tệp tạm không có, của người khác, đã gắn hoặc quá hạn: 422 UPLOAD_MESSAGES.gone.
      Lựa chọn đã đủ số lượng tối đa (business-rules/forms--option-limits.ts) thì 409 với ANSWER_MESSAGES.optionFull.
      Lá đơn ghi MSSV đang dùng của người nộp đơn; không đọc được database trường thì ghi manualStudentId (MSSV nhập tay hoặc null = không kèm MSSV),
      không gửi manualStudentId thì 503 STUDENTS_MESSAGES[503].
      Đúng hết thì sinh mã đơn, lưu đơn kèm bản chụp cấu trúc loại đơn lúc nộp và lưu các tệp */
  submit: '/forms',
  /** GET: một lá đơn, đủ nội dung → FormDetail (trang chi tiết đơn, xem nhanh).
      Xem được: người nộp đơn, hoặc cán bộ có quyền viewAll. Không có đơn, hoặc không được xem, đều trả 404 */
  detail: '/forms/:code',
  /** PUT UpdateFormRequest → FormDetail: sửa nội dung đơn (tệp mới gửi như POST /forms).
      Được sửa khi canEditForm. Tệp giữ lại mang id ở máy chủ, tệp mới mang id tạm, kèm mã tệp tạm ở uploadIds.
      Tệp đã lưu mà không còn trong câu trả lời, minh chứng là tệp bị gỡ: máy chủ XÓA HẲN (cả nội dung trên ổ đĩa), sau khi đơn lưu xong.
      Sai một chỗ thì không lưu gì; lựa chọn đã đủ số lượng tối đa thì 409 như khi nộp. Đơn Cần bổ sung sau khi lưu chuyển sang Đã bổ sung */
  update: '/forms/:code',
  /** POST (không có body) → FormDetail: Tiếp nhận đơn. Được tiếp nhận khi canReceiveForm (quyền receive, đơn Đã nộp / Đã bổ sung).
      Đơn chuyển sang Đang xét; người bấm thành người tiếp nhận và người xử lí (từ lúc tiếp nhận);
      lí do của lần Yêu cầu bổ sung trước được xóa (bắt đầu lượt xét mới) */
  receive: '/forms/:code/receive',
  /** POST DecideFormRequest → FormDetail: Yêu cầu bổ sung / Duyệt / Từ chối đơn Đang xét. Được làm khi canDecideOn
      (quyền decide và mình là người xử lí của đơn, hoặc quyền decideAny). Đơn chuyển sang trạng thái của quyết định;
      lí do lưu vào đơn (Duyệt thì xóa lí do). Không đổi người xử lí, không đổi lần lưu gần nhất của đơn */
  decide: '/forms/:code/decision',
  /** GET → { staff: StaffRef[] }: cán bộ có thể nhận đơn khi Chuyển giao (có quyền decide, trừ người đang xử lí đơn).
      Chỉ cho người được chuyển giao đơn này (canTransferForm); không có đơn, hoặc không được xem, thì 404 */
  transferTargets: '/forms/:code/transfer-targets',
  /** POST TransferFormRequest → FormDetail: Chuyển giao đơn cho cán bộ khác. Được làm khi canTransferForm
      (quyền transfer, không cần là người đang xử lí). Người nhận thành người xử lí, "Phụ trách từ" tính lại từ lúc này;
      người tiếp nhận, trạng thái, lí do không đổi */
  transfer: '/forms/:code/transfer',
  /** DELETE → 204: xóa lá đơn, kèm ghi chú nội bộ, lịch sử và các tệp (cả nội dung trên ổ đĩa). Được làm khi canDeleteForm
      (đơn chưa được tiếp nhận: của mình, hoặc có quyền deleteAnyForm; hoặc quyền deleteForm, đơn Đã duyệt / Từ chối, mình là người xử lí hoặc có quyền deleteAnyForm) */
  remove: '/forms/:code',
} as const;

/**
 * Đường dẫn API của một lá đơn.
 * @param code  mã đơn, vd 'XMR-2026-001-00001'
 * @returns     vd '/forms/XMR-2026-001-00001'
 */
export function formDetailPath(code: string): string {
  return FORM_ENDPOINTS.detail.replace(':code', encodeURIComponent(code));
}

/**
 * Đường dẫn API Tiếp nhận một lá đơn.
 * @param code  mã đơn
 * @returns     vd '/forms/XMR-2026-001-00001/receive'
 */
export function formReceivePath(code: string): string {
  return FORM_ENDPOINTS.receive.replace(':code', encodeURIComponent(code));
}

/**
 * Đường dẫn API Ra quyết định (Yêu cầu bổ sung / Duyệt / Từ chối) về một lá đơn.
 * @param code  mã đơn
 * @returns     vd '/forms/XMR-2026-001-00001/decision'
 */
export function formDecisionPath(code: string): string {
  return FORM_ENDPOINTS.decide.replace(':code', encodeURIComponent(code));
}

/**
 * Đường dẫn API danh sách cán bộ có thể nhận đơn khi Chuyển giao.
 * @param code  mã đơn
 * @returns     vd '/forms/XMR-2026-001-00001/transfer-targets'
 */
export function formTransferTargetsPath(code: string): string {
  return FORM_ENDPOINTS.transferTargets.replace(':code', encodeURIComponent(code));
}

/**
 * Đường dẫn API Chuyển giao một lá đơn.
 * @param code  mã đơn
 * @returns     vd '/forms/XMR-2026-001-00001/transfer'
 */
export function formTransferPath(code: string): string {
  return FORM_ENDPOINTS.transfer.replace(':code', encodeURIComponent(code));
}

/* ---------- Dữ liệu gửi / nhận ---------- */

/** Một dòng trong bảng đơn: các cột thông tin chính của lá đơn, chưa có nội dung đơn. */
export const FormSummarySchema = z.object({
  /** Mã đơn, vd 'XMR-2026-001-00001' */
  code: z.string(),
  /** Mã loại đơn, vd 'xmr' */
  formTypeId: z.string(),
  /** Tên loại đơn lúc nộp, vd 'Thôi học' */
  formTypeName: z.string(),
  /** Lúc nộp, giờ Việt Nam, dạng 'YYYY-MM-DDTHH:mm' */
  submittedAt: z.string(),
  status: z.enum(FORM_STATUSES),
  /** Kết quả khớp của cả đơn (chỗ xấu nhất), máy chủ tính lúc trả đơn (formMatchOf); null = đơn không có chỗ nào cần so */
  match: z.enum(FORM_MATCHES).nullable(),
});
export type FormSummary = z.infer<typeof FormSummarySchema>;

/** Cán bộ gắn với một lá đơn (người tiếp nhận, người xử lí). */
export const StaffRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
});
export type StaffRef = z.infer<typeof StaffRefSchema>;

/** Người nộp đơn, hiện trong khung "Thông tin đơn". */
export const ApplicantRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
});
export type ApplicantRef = z.infer<typeof ApplicantRefSchema>;

/** Một dòng lịch sử của lá đơn: ai làm gì, lúc nào, đơn sang trạng thái nào. */
export const FormEventSchema = z.object({
  action: z.enum(FORM_EVENT_ACTIONS),
  /** Lúc làm, giờ Việt Nam 'YYYY-MM-DDTHH:mm' */
  at: z.string(),
  /** Người làm (người nộp đơn, hoặc cán bộ) */
  actor: ApplicantRefSchema,
  /** Trạng thái đơn ngay sau việc này (sửa đơn, chuyển giao thì giữ trạng thái cũ) */
  status: z.enum(FORM_STATUSES),
  /** Lí do khi Yêu cầu bổ sung / Từ chối; "" = không có */
  note: z.string(),
  /** Cán bộ nhận đơn khi Chuyển giao; việc khác thì null */
  toStaff: StaffRefSchema.nullable(),
});
export type FormEvent = z.infer<typeof FormEventSchema>;

/** Trả về từ GET /forms/:code: một lá đơn đủ nội dung, đủ để vẽ trang chi tiết đơn. */
export const FormDetailSchema = FormSummarySchema.extend({
  /** Lần lưu gần nhất (nộp, sửa, bổ sung), giờ Việt Nam 'YYYY-MM-DDTHH:mm'; chưa sửa lần nào thì bằng submittedAt */
  updatedAt: z.string(),
  /** Lí do Phòng Đào tạo ghi khi Yêu cầu bổ sung / Từ chối; "" = không có */
  note: z.string(),
  applicant: ApplicantRefSchema,
  /** MSSV ghi trong đơn lúc nộp (so với định danh trên minh chứng); null = đơn không có MSSV */
  studentId: z.string().nullable(),
  /** Cán bộ đã bấm "Tiếp nhận" và lúc tiếp nhận; null = chưa tiếp nhận */
  receiver: StaffRefSchema.nullable(),
  receivedAt: z.string().nullable(),
  /** Cán bộ đang xử lí và phụ trách từ lúc nào (đổi khi chuyển giao); null = chưa tiếp nhận */
  handler: StaffRefSchema.nullable(),
  handlerSince: z.string().nullable(),
  /** Lúc ra quyết định gần nhất (Yêu cầu bổ sung / Duyệt / Từ chối), giờ Việt Nam 'YYYY-MM-DDTHH:mm'; null = chưa ra quyết định */
  decidedAt: z.string().nullable(),
  /** Hạn xử lí và tình trạng hạn, máy chủ tính lúc trả đơn (formDeadline) */
  deadline: FormDeadlineSchema,
  /** Các phần, câu hỏi của loại đơn LÚC NỘP (bản chụp), để sửa loại đơn sau này không làm hỏng đơn cũ */
  sections: z.array(FormSectionSchema),
  /** Câu trả lời theo id câu hỏi */
  answers: FormAnswersSchema,
  /** Minh chứng theo id câu hỏi; không có: {} */
  evidence: FormEvidenceSchema,
  /** Số chỗ các đơn KHÁC cùng phiên bản loại đơn đã dùng của các lựa chọn có giới hạn số lượng (không tính chính đơn này), để khóa lựa chọn đã đủ khi sửa đơn */
  optionUsage: OptionUsageSchema,
  /** Lịch sử của đơn, cũ nhất trước */
  history: z.array(FormEventSchema),
});
export type FormDetail = z.infer<typeof FormDetailSchema>;

/**
 * Body của POST /forms.
 * Câu trả lời của câu hỏi tải tệp là các FileRef; tệp mới có id tạm do trình duyệt đặt (vd 'local-…'),
 * nội dung đã tải lên chỗ tạm, uploadIds cho biết mã tệp tạm của từng id tạm.
 * Máy chủ lấy tên, dung lượng theo tệp tạm và đặt id mới cho tệp khi lưu.
 */
export const SubmitFormRequestSchema = z.object({
  /** Mã loại đơn, vd 'xmr' */
  formTypeId: z.string().min(1),
  /** Câu trả lời theo id câu hỏi */
  answers: FormAnswersSchema,
  /** Minh chứng theo id câu hỏi (câu hỏi có bật minh chứng); tệp mới mang id tạm như ở câu trả lời. Không có: {} */
  evidence: FormEvidenceSchema.default({}),
  /** Người nộp đã đánh dấu ô cam đoan "các thông tin và minh chứng trên là đúng sự thật" */
  committed: z.boolean(),
  /** Nộp thay: id người nộp đơn mà đơn thuộc về (cần quyền submitForApplicant). Bỏ trống = đơn của chính mình (quyền submit) */
  applicantId: z.string().min(1).optional(),
  /** Mã tệp tạm (POST /uploads) theo id tạm của tệp mới trong câu trả lời, minh chứng. Không có tệp mới: {} */
  uploadIds: UploadIdsSchema,
  /** MSSV của đơn khi không đọc được database trường: MSSV nhập tay (13 chữ số), hoặc null = không kèm MSSV.
      Bỏ trống = MSSV đang dùng của người nộp đơn (database trường lỗi thì 503). Đọc được database trường thì bỏ qua trường này */
  manualStudentId: z.string().trim().regex(STUDENT_ID_PATTERN, VALIDATION_MESSAGES.studentId).nullable().optional(),
});
export type SubmitFormRequest = z.infer<typeof SubmitFormRequestSchema>;

/** Body của PUT /forms/:code: câu trả lời, minh chứng mới (bỏ trống minh chứng = gỡ hết), ô cam đoan, mã tệp tạm của tệp mới. */
export const UpdateFormRequestSchema = SubmitFormRequestSchema.omit({ formTypeId: true, applicantId: true, manualStudentId: true });
export type UpdateFormRequest = z.infer<typeof UpdateFormRequestSchema>;

/** Các quyết định cán bộ ra cho đơn Đang xét: mã trùng mã trạng thái đơn chuyển sang (Cần bổ sung, Đã duyệt, Từ chối). */
export const FORM_DECISIONS = ['bs', 'duyet', 'tc'] as const;
export type FormDecision = (typeof FORM_DECISIONS)[number];

/** Việc ghi vào lịch sử khi ra từng quyết định. */
export const DECISION_EVENT_ACTION: Record<FormDecision, FormEventAction> = { bs: 'requestSupplement', duyet: 'approve', tc: 'reject' };

/**
 * Việc ghi vào lịch sử khi lưu nội dung đơn đã sửa.
 * @param statusBefore  trạng thái đơn trước khi lưu
 * @returns             'supplement' nếu đơn đang Cần bổ sung (lưu xong sang Đã bổ sung), còn lại 'edit'
 */
export function editEventAction(statusBefore: FormStatus): FormEventAction {
  return statusBefore === 'bs' ? 'supplement' : 'edit';
}

/**
 * Body của POST /forms/:code/decision. Lí do không bắt buộc (gửi chuỗi rỗng "" nếu không có);
 * người nộp đơn thấy lí do khi đơn Cần bổ sung hoặc Từ chối. Duyệt thì lí do bị bỏ qua.
 */
export const DecideFormRequestSchema = z.object({
  decision: z.enum(FORM_DECISIONS),
  note: z.string().trim(),
});
export type DecideFormRequest = z.infer<typeof DecideFormRequestSchema>;

/** Body của POST /forms/:code/transfer. */
export const TransferFormRequestSchema = z.object({
  /** Id cán bộ nhận đơn (một trong danh sách transfer-targets) */
  toStaffId: z.string().min(1),
});
export type TransferFormRequest = z.infer<typeof TransferFormRequestSchema>;

/** Trả về từ GET /forms/:code/transfer-targets. */
export const TransferTargetsResponseSchema = z.object({ staff: z.array(StaffRefSchema) });
export type TransferTargetsResponse = z.infer<typeof TransferTargetsResponseSchema>;

/* ---------- Câu thông báo ---------- */

export const FORM_MESSAGES = {
  /** Gọi API khi chưa đăng nhập */
  401: 'Bạn chưa đăng nhập.',
  /** POST /forms khi vai trò không được nộp đơn (không có quyền submit) */
  submitForbidden: 'Bạn không có quyền nộp đơn.',
  /** POST /forms có applicantId (nộp thay) khi không có quyền submitForApplicant */
  submitForApplicantForbidden: 'Bạn không có quyền nộp đơn thay cho người khác.',
  /** POST /forms có applicantId mà không có người dùng này (404) */
  applicantNotFound: 'Không có người dùng này.',
  /** POST /forms khi loại đơn không có hoặc không còn nhận đơn (404) */
  formTypeClosed: 'Loại đơn này không có hoặc đã ngừng nhận đơn.',
  /** POST /forms khi body sai định dạng (422). Câu trả lời sai, chưa cam đoan, tệp thiếu / sai / thừa thì báo bằng ANSWER_MESSAGES */
  invalidBody: 'Dữ liệu đơn không hợp lệ.',
  /** GET /forms/:code khi không có đơn, hoặc không được xem đơn này (404; không nói rõ để không lộ mã đơn của người khác) */
  notFound: 'Không có đơn này, hoặc bạn không có quyền xem.',
  /** PUT /forms/:code khi không phải đơn của mình mà không có quyền sửa đơn người khác (403) */
  editForbidden: 'Bạn không có quyền sửa đơn này.',
  /** PUT /forms/:code khi đơn đã được tiếp nhận hoặc đã có kết quả (409) */
  notEditable: 'Đơn đã được tiếp nhận hoặc đã có kết quả, không sửa được nữa.',
  /** POST /forms/:code/receive khi vai trò không có quyền receive (403) */
  receiveForbidden: 'Bạn không có quyền tiếp nhận đơn.',
  /** POST /forms/:code/receive khi đơn không còn chờ tiếp nhận, vd cán bộ khác vừa tiếp nhận (409) */
  notReceivable: 'Đơn không còn chờ tiếp nhận (có thể đã được tiếp nhận).',
  /** Tiếp nhận xong (toast), vd "Đã tiếp nhận đơn XMR-2026-001-01521 lúc 09:30 · 10/11/2026." */
  received: (code: string, timeText: string) => `Đã tiếp nhận đơn ${code} lúc ${timeText}.`,
  /** POST /forms/:code/decision khi mình không được ra quyết định về đơn này: không có quyền decide, hoặc đơn do người khác phụ trách (403) */
  decideForbidden: 'Bạn không có quyền xử lí đơn này.',
  /** POST /forms/:code/decision khi đơn không còn Đang xét, vd cán bộ khác vừa xử lí xong (409) */
  notDecidable: 'Đơn không còn ở trạng thái Đang xét (có thể đã được xử lí).',
  /** Ra quyết định xong (toast), vd "Đã duyệt đơn XMR-2026-001-01521." */
  decided: {
    bs: (code: string) => `Đã yêu cầu bổ sung đơn ${code}.`,
    duyet: (code: string) => `Đã duyệt đơn ${code}.`,
    tc: (code: string) => `Đã từ chối đơn ${code}.`,
  },
  /** POST /forms/:code/transfer và GET transfer-targets khi mình không được chuyển giao đơn: không có quyền transfer (403) */
  transferForbidden: 'Bạn không có quyền chuyển giao đơn này.',
  /** POST /forms/:code/transfer và GET transfer-targets khi đơn không còn chuyển giao được, vd đã có kết quả (409) */
  notTransferable: 'Đơn không còn chuyển giao được (có thể đã có kết quả).',
  /** POST /forms/:code/transfer khi cán bộ nhận không có trong danh sách transfer-targets (422) */
  invalidTransferTarget: 'Cán bộ nhận đơn không hợp lệ.',
  /** Chuyển giao xong (toast), vd "Đã chuyển giao đơn XMR-2026-001-01521 cho Trần Quốc Việt." */
  transferred: (code: string, staffName: string) => `Đã chuyển giao đơn ${code} cho ${staffName}.`,
  /** DELETE /forms/:code khi không có quyền xóa đơn này: đơn chưa tiếp nhận của người khác, thiếu quyền deleteForm, hoặc đơn do người khác phụ trách (403) */
  deleteForbidden: 'Bạn không có quyền xóa đơn này.',
  /** DELETE /forms/:code khi đơn đã được tiếp nhận mà chưa có kết quả, hoặc vừa đổi trạng thái (409) */
  notDeletable: 'Đơn đã được tiếp nhận và chưa có kết quả, không xóa được.',
  /** Xóa đơn xong (toast), vd "Đã xóa đơn XMR-2026-001-01521." */
  deleted: (code: string) => `Đã xóa đơn ${code}.`,
  /** Bấm Lưu thay đổi mà câu trả lời vẫn như đã lưu (toast) */
  noChanges: 'Không có thay đổi nào để lưu.',
  /** Bấm Bỏ thay đổi: câu trả lời về như đã lưu (toast) */
  discarded: 'Đã bỏ các thay đổi chưa lưu.',
  /** Lưu thay đổi xong (toast), vd "Đã lưu thay đổi lúc 09:30 · 10/11/2026." */
  saved: (timeText: string) => `Đã lưu thay đổi lúc ${timeText}.`,
  /** Lưu đơn Cần bổ sung xong (toast) */
  supplemented: (timeText: string) => `Đã bổ sung đơn lúc ${timeText}, đơn chuyển sang “Đã bổ sung”.`,
  /** Nộp đơn xong (toast), vd "Đã nộp đơn XMR-2026-001-01521." */
  submitted: (code: string) => `Đã nộp đơn ${code}.`,
  /** Nộp thay xong (toast), vd "Đã nộp đơn XMR-2026-001-01521 thay cho Võ Minh Khang." */
  submittedFor: (code: string, applicantName: string) => `Đã nộp đơn ${code} thay cho ${applicantName}.`,
} as const;
