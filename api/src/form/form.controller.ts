/* Nhóm API form: nộp đơn, chi tiết, sửa, xóa, tiếp nhận, ra quyết định, chuyển giao.
   Module này phải đứng SAU FormsModule trong app.module để /forms/mine… không bị hiểu nhầm là mã đơn của /forms/:code. */
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  FORM_ENDPOINTS,
  FORM_MESSAGES,
  FormDetailSchema,
  FormSummarySchema,
  DecideFormRequestSchema,
  TransferFormRequestSchema,
  TransferTargetsResponseSchema,
  SubmitFormRequestSchema,
  UpdateFormRequestSchema,
  type FormDetail,
  type FormSummary,
  type TransferTargetsResponse,
} from '@ulaw/shared';
import type { ZodType } from 'zod';
import { CurrentUser, RequireLogin } from '../auth/require-permission.decorator';
import { ApiException } from '../common/api-exception';
import { openApiSchemaOf } from '../common/swagger';
import type { User } from '../generated/prisma/client';
import { FormService } from './form.service';
import { WorkflowService } from './workflow.service';

/**
 * Kiểm tra body JSON.
 * @param requestBody  body chưa kiểm tra
 * @param schema       schema của body
 * @returns            body đã kiểm tra
 * @throws             422 body sai dạng
 */
function readJsonBody<Body>(requestBody: unknown, schema: ZodType<Body>): Body {
  const parsed = schema.safeParse(requestBody);
  if (!parsed.success) throw new ApiException(422, FORM_MESSAGES.invalidBody);
  return parsed.data;
}

@ApiTags('form')
@Controller()
export class FormController {
  /**
   * @param formService      nộp, đọc, sửa lá đơn
   * @param workflowService  tiếp nhận, ra quyết định, chuyển giao
   */
  constructor(
    private readonly formService: FormService,
    private readonly workflowService: WorkflowService,
  ) {}

  /**
   * Nộp đơn mới (tệp đã tải lên chỗ tạm, body chỉ kèm mã tệp tạm).
   * @returns  dòng tóm tắt của đơn mới (201)
   * @throws   403 thiếu quyền submit / submitForApplicant · 404 không có người nộp, hoặc loại đơn không nhận đơn · 422 body, câu trả lời hoặc tệp sai, tệp tạm hết hạn
   */
  @Post(FORM_ENDPOINTS.submit)
  @RequireLogin()
  @ApiCreatedResponse({ schema: openApiSchemaOf(FormSummarySchema) })
  async submit(@CurrentUser() submitter: User, @Body() requestBody: unknown): Promise<FormSummary> {
    return this.formService.submit(submitter, () => readJsonBody(requestBody, SubmitFormRequestSchema));
  }

  /**
   * Chi tiết một lá đơn.
   * @returns  theo FormDetailSchema
   * @throws   404 không có đơn, hoặc không được xem
   */
  @Get(FORM_ENDPOINTS.detail)
  @RequireLogin()
  @ApiOkResponse({ schema: openApiSchemaOf(FormDetailSchema) })
  detail(@CurrentUser() viewer: User, @Param('code') code: string): Promise<FormDetail> {
    return this.formService.findDetail(code, viewer);
  }

  /**
   * Sửa nội dung đơn (tệp mới gửi như nộp đơn).
   * @returns  lá đơn sau khi lưu
   * @throws   404 không xem được đơn · 403 không có quyền sửa · 409 đơn đã khóa · 422 body, câu trả lời hoặc tệp sai, tệp tạm hết hạn
   */
  @Put(FORM_ENDPOINTS.update)
  @RequireLogin()
  @ApiOkResponse({ schema: openApiSchemaOf(FormDetailSchema) })
  async update(@CurrentUser() editor: User, @Param('code') code: string, @Body() requestBody: unknown): Promise<FormDetail> {
    return this.formService.update(editor, code, () => readJsonBody(requestBody, UpdateFormRequestSchema));
  }

  /**
   * Xóa đơn chưa được tiếp nhận (của mình, hoặc Admin), hoặc đơn đã Duyệt / Từ chối mình phụ trách, kèm ghi chú, lịch sử và tệp.
   * @throws  404 không xem được đơn · 409 đơn đã tiếp nhận mà chưa có kết quả · 403 không có quyền xóa
   */
  @Delete(FORM_ENDPOINTS.remove)
  @HttpCode(204)
  @RequireLogin()
  @ApiNoContentResponse()
  remove(@CurrentUser() actor: User, @Param('code') code: string): Promise<void> {
    return this.formService.remove(actor, code);
  }

  /**
   * Tiếp nhận đơn.
   * @throws  404 không xem được đơn · 403 thiếu quyền receive · 409 đơn không còn chờ tiếp nhận
   */
  @Post(FORM_ENDPOINTS.receive)
  @HttpCode(200)
  @RequireLogin()
  @ApiOkResponse({ schema: openApiSchemaOf(FormDetailSchema) })
  receive(@CurrentUser() actor: User, @Param('code') code: string): Promise<FormDetail> {
    return this.workflowService.receive(actor, code);
  }

  /**
   * Yêu cầu bổ sung / Duyệt / Từ chối đơn Đang xét. Body đọc trong service để 404, 403 không bị 422 che.
   * @throws  404 · 422 body sai · 403 không có quyền xử lí đơn này · 409 đơn không còn Đang xét
   */
  @Post(FORM_ENDPOINTS.decide)
  @HttpCode(200)
  @RequireLogin()
  @ApiOkResponse({ schema: openApiSchemaOf(FormDetailSchema) })
  decide(@CurrentUser() actor: User, @Param('code') code: string, @Body() requestBody: unknown): Promise<FormDetail> {
    return this.workflowService.decide(actor, code, () => readJsonBody(requestBody, DecideFormRequestSchema));
  }

  /**
   * Cán bộ có thể nhận đơn khi chuyển giao.
   * @throws  404 · 403 thiếu quyền transfer · 409 đơn không còn chuyển giao được
   */
  @Get(FORM_ENDPOINTS.transferTargets)
  @RequireLogin()
  @ApiOkResponse({ schema: openApiSchemaOf(TransferTargetsResponseSchema) })
  transferTargets(@CurrentUser() actor: User, @Param('code') code: string): Promise<TransferTargetsResponse> {
    return this.workflowService.findTransferTargets(actor, code);
  }

  /**
   * Chuyển giao đơn cho cán bộ khác.
   * @throws  404 · 422 body sai hoặc người nhận không hợp lệ · 403 thiếu quyền transfer · 409 đơn không còn chuyển giao được
   */
  @Post(FORM_ENDPOINTS.transfer)
  @HttpCode(200)
  @RequireLogin()
  @ApiOkResponse({ schema: openApiSchemaOf(FormDetailSchema) })
  transfer(@CurrentUser() actor: User, @Param('code') code: string, @Body() requestBody: unknown): Promise<FormDetail> {
    return this.workflowService.transfer(actor, code, () => readJsonBody(requestBody, TransferFormRequestSchema));
  }
}
