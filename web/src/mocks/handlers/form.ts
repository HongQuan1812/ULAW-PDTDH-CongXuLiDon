/* API giả: MỘT lá đơn (nộp đơn mới, chi tiết, sửa, xóa, tiếp nhận, ra quyết định, chuyển giao). Các bảng nhiều đơn ở forms.ts. */
import { delay, http, HttpResponse } from 'msw';
import {
  ANSWER_MESSAGES,
  DecideFormRequestSchema,
  ENDPOINTS,
  FORM_MESSAGES,
  SUBMIT_FORM_FIELDS,
  SubmitFormRequestSchema,
  TransferFormRequestSchema,
  UpdateFormRequestSchema,
  can,
  canDecideOn,
  canDeleteForm,
  canEditForm,
  canTransferForm,
  findOverLimitChoice,
  isDecidable,
  isEditable,
  isFinished,
  isReceivable,
  validateAnswers,
  validateSentFiles,
  type FormAnswers,
  type FormDetail,
  type FormSection,
  type OptionUsage,
  type FormSummary,
  type TransferTargetsResponse,
} from '@ulaw/shared';
import {
  addForm,
  decideForm,
  deleteForm,
  findPerson,
  getFormDetail,
  getFormType,
  getOptionUsage,
  getSavedFileIds,
  getTransferTargets,
  readSession,
  receiveForm,
  transferForm,
  updateForm,
} from '../db';
import { MOCK_DELAY_MS, api, apiError } from '../http';

/**
 * Tách body multipart của POST /forms và PUT /forms/:code: phần chữ (chuỗi JSON) và các tệp theo id tạm.
 * @param request  request nhận được
 * @returns        jsonValue: phần chữ đã đọc (hỏng thì null) · filesByTempId: tệp gửi kèm; body không phải multipart thì null
 */
async function readMultipart(request: Request): Promise<{ jsonValue: unknown; filesByTempId: Map<string, File> } | null> {
  const body = await request.formData().catch(() => null);
  if (!body) return null;
  const requestText = body.get(SUBMIT_FORM_FIELDS.request);
  const filesByTempId = new Map<string, File>();
  body.forEach((part, fieldName) => {
    if (part instanceof File) filesByTempId.set(fieldName, part);
  });
  return { jsonValue: typeof requestText === 'string' ? readJson(requestText) : null, filesByTempId };
}

/**
 * Tên và dung lượng của các tệp gửi kèm, để kiểm tra bằng validateSentFiles.
 * @param filesByTempId  tệp gửi kèm theo id tạm
 * @returns              thông tin tệp theo id tạm
 */
function sentFileInfos(filesByTempId: ReadonlyMap<string, File>) {
  return new Map([...filesByTempId].map(([tempId, file]) => [tempId, { name: file.name, sizeBytes: file.size }]));
}

/**
 * Đọc chuỗi JSON.
 * @param jsonText  chuỗi JSON
 * @returns         dữ liệu đọc được; chuỗi hỏng thì null
 */
function readJson(jsonText: string): unknown {
  try {
    return JSON.parse(jsonText);
  } catch {
    return null;
  }
}

/**
 * Lỗi 409 khi câu trả lời chọn lựa chọn đã đủ số lượng tối đa (như backend).
 * @param sections      các phần của loại đơn
 * @param answers       câu trả lời sẽ lưu
 * @param usedByOthers  số chỗ các đơn khác cùng phiên bản đã dùng
 * @returns             response lỗi; còn chỗ thì null
 */
function optionFullError(sections: readonly FormSection[], answers: FormAnswers, usedByOthers: OptionUsage) {
  const overLimit = findOverLimitChoice(sections, answers, usedByOthers);
  return overLimit ? apiError(409, ANSWER_MESSAGES.optionFull(overLimit.questionLabel, overLimit.option)) : null;
}

export const formHandlers = [
  // Nộp đơn mới: câu trả lời và mọi tệp đến trong một lần. Kiểm tra hết rồi mới lưu; sai một chỗ thì không lưu gì
  http.post(api(ENDPOINTS.form.submit), async ({ request }) => {
    await delay(MOCK_DELAY_MS);

    // Chưa đăng nhập thì 401, không được nộp đơn thì 403
    const session = await readSession();
    if (!session) return apiError(401, FORM_MESSAGES[401]);
    if (!can(session.role, 'submit')) return apiError(403, FORM_MESSAGES.submitForbidden);

    // Tách body multipart: phần chữ (JSON) và các tệp theo id tạm; sai định dạng thì 422
    const multipart = await readMultipart(request);
    const parsed = SubmitFormRequestSchema.safeParse(multipart?.jsonValue);
    if (!multipart || !parsed.success) return apiError(422, FORM_MESSAGES.invalidBody);
    const { formTypeId, answers, committed, applicantId } = parsed.data;
    const { filesByTempId } = multipart;

    // Nộp thay cho người khác: cần quyền submitForApplicant (403), người đó phải có (404)
    const ownerId = applicantId ?? session.user.id;
    if (ownerId !== session.user.id) {
      if (!can(session.role, 'submitForApplicant')) return apiError(403, FORM_MESSAGES.submitForApplicantForbidden);
      if (!findPerson(ownerId)) return apiError(404, FORM_MESSAGES.applicantNotFound);
    }

    // Loại đơn không có hoặc không còn nhận đơn thì 404
    const formType = getFormType(formTypeId);
    if (!formType) return apiError(404, FORM_MESSAGES.formTypeClosed);

    // Câu trả lời sai, chưa cam đoan, hoặc tệp thiếu / sai định dạng / quá dung lượng / thừa thì 422; câu báo giống trang nộp đơn
    const { invalidSectionTitles } = validateAnswers(formType.sections, answers);
    if (invalidSectionTitles.length) return apiError(422, ANSWER_MESSAGES.sectionsToCheck(invalidSectionTitles));
    if (!committed) return apiError(422, ANSWER_MESSAGES.commitmentRequired);
    const fileError = validateSentFiles(formType.sections, answers, sentFileInfos(filesByTempId));
    if (fileError) return apiError(422, fileError);

    // Lựa chọn đã đủ số lượng tối đa thì 409
    const fullError = optionFullError(formType.sections, answers, getOptionUsage(formType.id, formType.version, formType.sections, null));
    if (fullError) return fullError;

    // Đúng hết: lưu đơn và tệp cùng lúc
    return HttpResponse.json<FormSummary>(addForm(session.user.id, ownerId, formType, answers, filesByTempId), { status: 201 });
  }),

  // Một lá đơn đủ nội dung. Đăng ký SAU các handler của forms.ts (/forms/mine, /forms/handled, /forms/cccds) để các đường dẫn đó không bị hiểu là mã đơn
  http.get(api(ENDPOINTS.form.detail), async ({ params }) => {
    await delay(MOCK_DELAY_MS);
    const session = await readSession();
    if (!session) return apiError(401, FORM_MESSAGES[401]);

    // Không có đơn, hoặc không phải đơn của mình mà không được xem mọi đơn: cùng trả 404
    const form = getFormDetail(String(params.code), { id: session.user.id, role: session.role });
    if (!form) return apiError(404, FORM_MESSAGES.notFound);
    return HttpResponse.json<FormDetail>(form);
  }),

  // Sửa đơn: câu trả lời mới và tệp mới đến trong một lần. Kiểm tra hết rồi mới lưu; sai một chỗ thì không lưu gì
  http.put(api(ENDPOINTS.form.update), async ({ params, request }) => {
    await delay(MOCK_DELAY_MS);
    const session = await readSession();
    if (!session) return apiError(401, FORM_MESSAGES[401]);

    // Không xem được đơn thì 404; xem được mà không sửa được: đơn đã khóa thì 409, không có quyền thì 403
    const code = String(params.code);
    const form = getFormDetail(code, { id: session.user.id, role: session.role });
    if (!form) return apiError(404, FORM_MESSAGES.notFound);
    if (!canEditForm({ id: session.user.id, role: session.role }, { status: form.status, applicantId: form.applicant.id })) {
      return isEditable(form.status) ? apiError(403, FORM_MESSAGES.editForbidden) : apiError(409, FORM_MESSAGES.notEditable);
    }

    // Tách body multipart; sai định dạng thì 422
    const multipart = await readMultipart(request);
    const parsed = UpdateFormRequestSchema.safeParse(multipart?.jsonValue);
    if (!multipart || !parsed.success) return apiError(422, FORM_MESSAGES.invalidBody);
    const { answers, committed } = parsed.data;

    // Câu trả lời sai, chưa cam đoan, hoặc tệp thiếu / sai / thừa thì 422 (kiểm tra theo cấu trúc loại đơn lúc nộp)
    const { invalidSectionTitles } = validateAnswers(form.sections, answers);
    if (invalidSectionTitles.length) return apiError(422, ANSWER_MESSAGES.sectionsToCheck(invalidSectionTitles));
    if (!committed) return apiError(422, ANSWER_MESSAGES.commitmentRequired);
    const fileError = validateSentFiles(form.sections, answers, sentFileInfos(multipart.filesByTempId), getSavedFileIds(code));
    if (fileError) return apiError(422, fileError);

    // Lựa chọn đã đủ số lượng tối đa thì 409 (số chỗ của lá đơn không tính câu trả lời cũ của chính nó)
    const fullError = optionFullError(form.sections, answers, form.optionUsage);
    if (fullError) return fullError;

    // Đúng hết: lưu nội dung và tệp mới cùng lúc
    return HttpResponse.json<FormDetail>(updateForm(session.user.id, code, answers, multipart.filesByTempId)!);
  }),

  // Tiếp nhận đơn: Đã nộp / Đã bổ sung → Đang xét, người bấm thành người tiếp nhận và người xử lí
  http.post(api(ENDPOINTS.form.receive), async ({ params }) => {
    await delay(MOCK_DELAY_MS);
    const session = await readSession();
    if (!session) return apiError(401, FORM_MESSAGES[401]);

    // Không xem được đơn thì 404; không có quyền receive thì 403; đơn không còn chờ tiếp nhận thì 409
    const code = String(params.code);
    const form = getFormDetail(code, { id: session.user.id, role: session.role });
    if (!form) return apiError(404, FORM_MESSAGES.notFound);
    if (!can(session.role, 'receive')) return apiError(403, FORM_MESSAGES.receiveForbidden);
    if (!isReceivable(form.status)) return apiError(409, FORM_MESSAGES.notReceivable);

    return HttpResponse.json<FormDetail>(receiveForm(code, session.user.id)!);
  }),

  // Ra quyết định: đơn Đang xét → Cần bổ sung / Đã duyệt / Từ chối (kèm lí do, không bắt buộc)
  http.post(api(ENDPOINTS.form.decide), async ({ params, request }) => {
    await delay(MOCK_DELAY_MS);
    const session = await readSession();
    if (!session) return apiError(401, FORM_MESSAGES[401]);

    // Không xem được đơn thì 404; body sai thì 422
    const code = String(params.code);
    const form = getFormDetail(code, { id: session.user.id, role: session.role });
    if (!form) return apiError(404, FORM_MESSAGES.notFound);
    const decideRequest = DecideFormRequestSchema.safeParse(await request.json().catch(() => null));
    if (!decideRequest.success) return apiError(422, FORM_MESSAGES.invalidBody);

    // Không có quyền decide thì 403; đơn không còn Đang xét thì 409; đơn người khác phụ trách (không có decideAny) thì 403
    if (!can(session.role, 'decide')) return apiError(403, FORM_MESSAGES.decideForbidden);
    if (!isDecidable(form.status)) return apiError(409, FORM_MESSAGES.notDecidable);
    if (!canDecideOn({ email: session.user.email, role: session.role }, form)) return apiError(403, FORM_MESSAGES.decideForbidden);

    const { decision, note } = decideRequest.data;
    return HttpResponse.json<FormDetail>(decideForm(code, decision, note, session.user.id)!);
  }),

  // Cán bộ có thể nhận đơn khi Chuyển giao (trừ người đang xử lí)
  http.get(api(ENDPOINTS.form.transferTargets), async ({ params }) => {
    await delay(MOCK_DELAY_MS);
    const session = await readSession();
    if (!session) return apiError(401, FORM_MESSAGES[401]);

    // Không xem được đơn thì 404; không được chuyển giao thì 403 (không có quyền transfer) hoặc 409 (đơn không còn chuyển giao được)
    const code = String(params.code);
    const form = getFormDetail(code, { id: session.user.id, role: session.role });
    if (!form) return apiError(404, FORM_MESSAGES.notFound);
    if (!can(session.role, 'transfer')) return apiError(403, FORM_MESSAGES.transferForbidden);
    if (!canTransferForm(session.role, form)) return apiError(409, FORM_MESSAGES.notTransferable);

    return HttpResponse.json<TransferTargetsResponse>({ staff: getTransferTargets(code)! });
  }),

  // Chuyển giao: đổi người xử lí của đơn (không đổi trạng thái)
  http.post(api(ENDPOINTS.form.transfer), async ({ params, request }) => {
    await delay(MOCK_DELAY_MS);
    const session = await readSession();
    if (!session) return apiError(401, FORM_MESSAGES[401]);

    // Không xem được đơn thì 404; body sai thì 422
    const code = String(params.code);
    const form = getFormDetail(code, { id: session.user.id, role: session.role });
    if (!form) return apiError(404, FORM_MESSAGES.notFound);
    const transferRequest = TransferFormRequestSchema.safeParse(await request.json().catch(() => null));
    if (!transferRequest.success) return apiError(422, FORM_MESSAGES.invalidBody);

    // Không có quyền transfer thì 403; đơn không còn chuyển giao được thì 409; cán bộ nhận không có trong danh sách thì 422
    if (!can(session.role, 'transfer')) return apiError(403, FORM_MESSAGES.transferForbidden);
    if (!canTransferForm(session.role, form)) return apiError(409, FORM_MESSAGES.notTransferable);
    const { toStaffId } = transferRequest.data;
    if (!getTransferTargets(code)!.some((staff) => staff.id === toStaffId)) return apiError(422, FORM_MESSAGES.invalidTransferTarget);

    return HttpResponse.json<FormDetail>(transferForm(code, toStaffId, session.user.id)!);
  }),

  // Xóa đơn đã Duyệt / Từ chối (204)
  http.delete(api(ENDPOINTS.form.remove), async ({ params }) => {
    await delay(MOCK_DELAY_MS);
    const session = await readSession();
    if (!session) return apiError(401, FORM_MESSAGES[401]);

    // Không xem được đơn thì 404; chưa có kết quả thì 409; không có quyền, hoặc đơn người khác phụ trách, thì 403
    const code = String(params.code);
    const form = getFormDetail(code, { id: session.user.id, role: session.role });
    if (!form) return apiError(404, FORM_MESSAGES.notFound);
    if (!isFinished(form.status)) return apiError(409, FORM_MESSAGES.notDeletable);
    if (!canDeleteForm({ email: session.user.email, role: session.role }, form)) return apiError(403, FORM_MESSAGES.deleteForbidden);

    deleteForm(code);
    return new HttpResponse(null, { status: 204 });
  }),
];
