/* Nhóm API Link nộp đơn (shared/src/api-contract/submit-links.ts): xem, tạo, tắt link của loại đơn cần quyền manageFormTypes;
   mở link chỉ cần đăng nhập. */
import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  FORM_TYPE_MESSAGES,
  FormTypeSubmitLinkRequestSchema,
  FormTypeSubmitLinkResponseSchema,
  OpenSubmitLinkResponseSchema,
  SUBMIT_LINK_ENDPOINTS,
  SUBMIT_LINK_MESSAGES,
  type FormTypeSubmitLinkResponse,
  type OpenSubmitLinkResponse,
} from '@ulaw/shared';
import { RequireLogin, RequirePermission } from '../auth/require-permission.decorator';
import { ApiException } from '../common/api-exception';
import { openApiSchemaOf } from '../common/swagger';
import { SubmitLinksService } from './submit-links.service';

@ApiTags('submit-links')
@Controller()
export class SubmitLinksController {
  /** @param submitLinksService  đọc, ghi link nộp đơn */
  constructor(private readonly submitLinksService: SubmitLinksService) {}

  /**
   * @returns  link đang dùng của loại đơn; chưa có hoặc hết hạn: link null
   * @throws   404 không có loại đơn
   */
  @Get(SUBMIT_LINK_ENDPOINTS.formTypeLink)
  @RequirePermission('manageFormTypes', FORM_TYPE_MESSAGES[403])
  @ApiOkResponse({ schema: openApiSchemaOf(FormTypeSubmitLinkResponseSchema) })
  find(@Param('formTypeId') formTypeId: string): Promise<FormTypeSubmitLinkResponse> {
    return this.submitLinksService.findLink(formTypeId);
  }

  /**
   * Tạo link mới (link cũ thôi dùng).
   * @returns  link vừa tạo (201)
   * @throws   404 không có loại đơn · 422 hạn sai
   */
  @Post(SUBMIT_LINK_ENDPOINTS.formTypeLink)
  @RequirePermission('manageFormTypes', FORM_TYPE_MESSAGES[403])
  @ApiCreatedResponse({ schema: openApiSchemaOf(FormTypeSubmitLinkResponseSchema) })
  create(@Param('formTypeId') formTypeId: string, @Body() requestBody: unknown): Promise<FormTypeSubmitLinkResponse> {
    const parsed = FormTypeSubmitLinkRequestSchema.safeParse(requestBody);
    if (!parsed.success) throw new ApiException(422, SUBMIT_LINK_MESSAGES[422]);
    return this.submitLinksService.createLink(formTypeId, parsed.data.duration);
  }

  /** Tắt link; không có link thì thôi. */
  @Delete(SUBMIT_LINK_ENDPOINTS.formTypeLink)
  @HttpCode(204)
  @RequirePermission('manageFormTypes', FORM_TYPE_MESSAGES[403])
  @ApiNoContentResponse()
  remove(@Param('formTypeId') formTypeId: string): Promise<void> {
    return this.submitLinksService.deleteLink(formTypeId);
  }

  /**
   * @returns  mã loại đơn của link
   * @throws   404 không có, hết hạn, bị tắt
   */
  @Get(SUBMIT_LINK_ENDPOINTS.open)
  @RequireLogin()
  @ApiOkResponse({ schema: openApiSchemaOf(OpenSubmitLinkResponseSchema) })
  open(@Param('code') code: string): Promise<OpenSubmitLinkResponse> {
    return this.submitLinksService.openLink(code);
  }
}
