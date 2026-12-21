/* Nhóm API lịch học toàn trường: các học kỳ, danh sách lớp của một học kỳ, buổi học theo tháng. Chỉ xem, mọi người đã đăng nhập. */
import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  SCHOOL_SCHEDULE_ENDPOINTS,
  SCHOOL_SCHEDULE_MESSAGES,
  SchoolClassesResponseSchema,
  SchoolSessionsQuerySchema,
  SchoolSessionsResponseSchema,
  SchoolTermSchema,
  SchoolTermsResponseSchema,
  type SchoolClassesResponse,
  type SchoolSessionsQuery,
  type SchoolSessionsResponse,
  type SchoolTerm,
  type SchoolTermsResponse,
} from '@ulaw/shared';
import { RequireLogin } from '../auth/require-permission.decorator';
import { openApiSchemaOf } from '../common/swagger';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SchoolScheduleService } from './school-schedule.service';

@ApiTags('school-schedule')
@Controller()
@RequireLogin()
export class SchoolScheduleController {
  /** @param schoolScheduleService  đọc lịch học toàn trường, có giữ kết quả */
  constructor(private readonly schoolScheduleService: SchoolScheduleService) {}

  /**
   * @returns  các học kỳ có lịch học, mới trước, kèm học kỳ đang học
   * @throws   503 không đọc được database trường
   */
  @Get(SCHOOL_SCHEDULE_ENDPOINTS.terms)
  @ApiOkResponse({ schema: openApiSchemaOf(SchoolTermsResponseSchema) })
  terms(): Promise<SchoolTermsResponse> {
    return this.schoolScheduleService.findTerms();
  }

  /**
   * @param term  ?schoolYear=&term=
   * @returns     các lớp học phần có lịch của học kỳ, mỗi lớp kèm các khung học
   * @throws      422 tham số sai · 404 học kỳ không có trong danh sách học kỳ · 503 không đọc được database trường
   */
  @Get(SCHOOL_SCHEDULE_ENDPOINTS.classes)
  @ApiOkResponse({ schema: openApiSchemaOf(SchoolClassesResponseSchema) })
  classes(@Query(new ZodValidationPipe(SchoolTermSchema, SCHOOL_SCHEDULE_MESSAGES[422])) term: SchoolTerm): Promise<SchoolClassesResponse> {
    return this.schoolScheduleService.findClasses(term);
  }

  /**
   * @param query  ?schoolYear=&term=&month=
   * @returns      các buổi học của học kỳ trong tháng, sớm trước
   * @throws       422 tham số sai · 404 học kỳ không có trong danh sách học kỳ · 503 không đọc được database trường
   */
  @Get(SCHOOL_SCHEDULE_ENDPOINTS.sessions)
  @ApiOkResponse({ schema: openApiSchemaOf(SchoolSessionsResponseSchema) })
  sessions(@Query(new ZodValidationPipe(SchoolSessionsQuerySchema, SCHOOL_SCHEDULE_MESSAGES[422])) query: SchoolSessionsQuery): Promise<SchoolSessionsResponse> {
    return this.schoolScheduleService.findSessions(query);
  }
}
