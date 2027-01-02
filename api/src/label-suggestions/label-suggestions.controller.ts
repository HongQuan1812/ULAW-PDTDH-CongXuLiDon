/* Nhóm API label-suggestions: gợi ý nhãn câu hỏi lúc soạn loại đơn. Cần quyền manageFormTypes. */
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  LABEL_SUGGESTION_ENDPOINTS,
  LABEL_SUGGESTION_MESSAGES,
  LabelSuggestionsRequestSchema,
  LabelSuggestionsResponseSchema,
  type LabelSuggestionsResponse,
} from '@ulaw/shared';
import { RequirePermission } from '../auth/require-permission.decorator';
import { ApiException } from '../common/api-exception';
import { openApiSchemaOf } from '../common/swagger';
import { LabelSuggestionsService } from './label-suggestions.service';

@ApiTags('label-suggestions')
@Controller()
@RequirePermission('manageFormTypes', LABEL_SUGGESTION_MESSAGES[403])
export class LabelSuggestionsController {
  /** @param labelSuggestionsService  tìm nhãn gợi ý */
  constructor(private readonly labelSuggestionsService: LabelSuggestionsService) {}

  /**
   * Tìm nhãn gợi ý cho một key.
   * @returns  các nhóm nhãn, hợp nhất trước
   * @throws   422 body sai
   */
  @Post(LABEL_SUGGESTION_ENDPOINTS.search)
  @HttpCode(200)
  @ApiOkResponse({ schema: openApiSchemaOf(LabelSuggestionsResponseSchema) })
  async search(@Body() requestBody: unknown): Promise<LabelSuggestionsResponse> {
    const parsed = LabelSuggestionsRequestSchema.safeParse(requestBody);
    if (!parsed.success) throw new ApiException(422, LABEL_SUGGESTION_MESSAGES[422]);
    return { groups: await this.labelSuggestionsService.suggest(parsed.data) };
  }
}
