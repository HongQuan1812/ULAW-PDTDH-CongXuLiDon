/* Nhóm API Thống kê: số liệu theo năm học của sinh viên, học tập, học phí, đơn từ. Mọi lệnh cần quyền viewStats. */
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  STATS_ENDPOINTS,
  STATS_MESSAGES,
  STATS_YEAR_TABS,
  StatsFiltersResponseSchema,
  StatsQuerySchema,
  StatsTabResponseSchema,
  type StatsFiltersResponse,
  type StatsQuery,
  type StatsTabResponse,
  type StatsYearTab,
} from '@ulaw/shared';
import { RequirePermission } from '../auth/require-permission.decorator';
import { ApiException } from '../common/api-exception';
import { openApiSchemaOf } from '../common/swagger';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { StatsService } from './stats.service';

/**
 * Kiểm tra tên tab trong đường dẫn.
 * @param tab  phần :tab của đường dẫn
 * @returns    tab theo năm học
 * @throws     404 không có tab này
 */
function readYearTab(tab: string): StatsYearTab {
  const yearTabs: readonly string[] = STATS_YEAR_TABS;
  if (yearTabs.includes(tab)) return tab as StatsYearTab;
  throw new ApiException(404, STATS_MESSAGES[404]);
}

@ApiTags('stats')
@Controller()
@RequirePermission('viewStats', STATS_MESSAGES[403])
export class StatsController {
  /** @param statsService  tính số liệu thống kê */
  constructor(private readonly statsService: StatsService) {}

  /** @returns  các Bậc, Hình thức, Năm học để chọn, kèm lựa chọn mặc định */
  @Get(STATS_ENDPOINTS.filters)
  @ApiOkResponse({ schema: openApiSchemaOf(StatsFiltersResponseSchema) })
  filters(): StatsFiltersResponse {
    return this.statsService.findFilters();
  }

  /**
   * @param tab    tab theo năm học, vd 'scale'
   * @param query  ?level=&studyType=&year=
   * @returns      thẻ chỉ số và khối biểu đồ của tab
   * @throws       404 tab không có · 422 tham số sai
   */
  @Get(STATS_ENDPOINTS.tab)
  @ApiOkResponse({ schema: openApiSchemaOf(StatsTabResponseSchema) })
  tab(@Param('tab') tab: string, @Query(new ZodValidationPipe(StatsQuerySchema, STATS_MESSAGES[422])) query: StatsQuery): Promise<StatsTabResponse> {
    return this.statsService.findTab(readYearTab(tab), query);
  }
}
