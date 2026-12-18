/* Nhóm API Nguồn dữ liệu: cấu hình (không có mật khẩu) và tình trạng kết nối tới database trường. Cần quyền manageDataSources. */
import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  toVietnamTime,
  DATA_SOURCE_ENDPOINTS,
  DATA_SOURCE_MESSAGES,
  DataSourcesResponseSchema,
  SwitchSchoolDatabaseRequestSchema,
  type DataSourcesResponse,
} from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { RequirePermission } from '../auth/require-permission.decorator';
import { openApiSchemaOf } from '../common/swagger';
import { AppConfig } from '../config/app-config';
import { realApiNotBuilt } from '../config/demo-apis';
import { SchoolDatabaseService } from '../student-directory/school-database.service';
import { SCHOOL_DATABASE_NAME } from '../student-directory/school-students-query';
import { StudentDirectoryService } from '../student-directory/student-directory.service';

@ApiTags('data-sources')
@Controller()
@RequirePermission('manageDataSources', DATA_SOURCE_MESSAGES[403])
export class DataSourcesController {
  /**
   * @param appConfig       cấu hình đang dùng (địa chỉ, tài khoản database trường; bản giả hay thật)
   * @param schoolDatabase  thử kết nối database trường
   * @param studentDirectory  biết đã bấm Ngắt kết nối chưa (bản giả dev-school-database-switch)
   */
  constructor(
    private readonly appConfig: AppConfig,
    private readonly schoolDatabase: SchoolDatabaseService,
    private readonly studentDirectory: StudentDirectoryService,
  ) {}

  /**
   * Các nguồn dữ liệu và tình trạng kết nối, thử ngay lúc gọi.
   * @returns  database trường: cấu hình (không có mật khẩu), đã kết nối chưa, mất bao lâu, vì sao chưa kết nối (đã bấm Ngắt kết nối thì không thử)
   */
  @Get(DATA_SOURCE_ENDPOINTS.list)
  @ApiOkResponse({ schema: openApiSchemaOf(DataSourcesResponseSchema) })
  async list(): Promise<DataSourcesResponse> {
    const config = this.appConfig.schoolDatabase;
    const check = this.studentDirectory.switchedOff
      ? { connected: false, latencyMs: null, problem: 'switchedOff' as const }
      : await this.schoolDatabase.checkConnection();
    return {
      schoolDatabase: {
        host: config?.host ?? null,
        port: config?.port ?? 1433,
        database: SCHOOL_DATABASE_NAME,
        user: config?.user || null,
        ...check,
        usesSampleData: this.appConfig.usesDemoApi('dev-student-directory'),
        checkedAt: toVietnamTime(new Date()),
      },
    };
  }

  /* JUST FOR DEMO: START · dev-school-database-switch: ngắt / nối lại kết nối database trường để thử. Bản thật: không có (501) */
  /**
   * Ngắt hoặc nối lại kết nối database trường (chỉ trong bộ nhớ, restart backend là nối lại).
   * @param requestBody  { connected }: false = ngắt, true = nối lại
   * @returns            tình trạng các nguồn dữ liệu sau khi đổi
   * @throws             422 body sai · 501 bản thật (không có nút này)
   */
  @Put(DATA_SOURCE_ENDPOINTS.schoolDatabaseSwitch)
  @ApiOkResponse({ schema: openApiSchemaOf(DataSourcesResponseSchema) })
  async switchSchoolDatabase(@Body() requestBody: unknown): Promise<DataSourcesResponse> {
    if (!this.appConfig.usesDemoApi('dev-school-database-switch')) throw realApiNotBuilt('dev-school-database-switch');
    const parsed = SwitchSchoolDatabaseRequestSchema.safeParse(requestBody);
    if (!parsed.success) throw new ApiException(422, DATA_SOURCE_MESSAGES.invalidSwitch);
    this.studentDirectory.switchedOff = !parsed.data.connected;
    return this.list();
  }
  /* JUST FOR DEMO: END */
}
