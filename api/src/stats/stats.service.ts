/* Số liệu trang Thống kê.
   - Đơn từ: bản thật, tính từ đơn của cổng (shared/business-rules/stats--forms.ts).
   - Bộ lọc, Quy mô, Học tập, Học phí: bản thật chưa làm (plan.md, mục Thống kê, bước 4–6); chưa bật bản giả dev-stats thì báo 501. */
import { Injectable } from '@nestjs/common';
import {
  formsStatsTab,
  toVietnamTime,
  type FormType,
  type StatsFiltersResponse,
  type StatsForm,
  type StatsQuery,
  type StatsTabResponse,
  type StatsYearTab,
} from '@ulaw/shared';
import { PrismaService } from '../common/prisma.service';
import { AppConfig } from '../config/app-config';
import { realApiNotBuilt } from '../config/demo-apis';
import { HolidaysService } from '../holidays/holidays.service';
import { devStatsFilters, devStatsTab } from './dev-stats';

@Injectable()
export class StatsService {
  /**
   * @param appConfig  chọn bản giả hay bản thật
   * @param prisma     đọc đơn của cổng
   * @param holidays   ngày nghỉ, để tính hạn xử lí
   */
  constructor(
    private readonly appConfig: AppConfig,
    private readonly prisma: PrismaService,
    private readonly holidays: HolidaysService,
  ) {}

  /**
   * Bậc, Hình thức, Năm học để chọn ở đầu trang.
   * @returns  danh sách và lựa chọn mặc định
   * @throws   501 bản thật chưa làm
   */
  findFilters(): StatsFiltersResponse {
    /* JUST FOR DEMO: START · dev-stats: bộ lọc giả. Bản thật: đọc psc_GraduateLevels, psc_StudyTypes của database trường */
    if (this.appConfig.usesDemoApi('dev-stats')) return devStatsFilters();
    /* JUST FOR DEMO: END */
    throw realApiNotBuilt('dev-stats');
  }

  /**
   * Thẻ chỉ số và khối biểu đồ của một tab.
   * @param tab    tab theo năm học
   * @param query  Bậc, Hình thức, năm học (Đơn từ chỉ dùng năm học)
   * @returns      số liệu của tab
   * @throws       501 bản thật chưa làm (trừ Đơn từ)
   */
  async findTab(tab: StatsYearTab, query: StatsQuery): Promise<StatsTabResponse> {
    if (tab === 'forms') return this.findFormsTab(query.year);
    /* JUST FOR DEMO: START · dev-stats: số liệu giả. Bản thật: database trường (Quy mô, Học tập, Học phí) */
    if (this.appConfig.usesDemoApi('dev-stats')) return devStatsTab(tab, query);
    /* JUST FOR DEMO: END */
    throw realApiNotBuilt('dev-stats');
  }

  /**
   * Tab Đơn từ: đọc mọi đơn kèm lịch sử, tên loại đơn, ngày nghỉ rồi tính (formsStatsTab).
   * @param year  năm học đang chọn
   * @returns     bốn thẻ, vành khuyên Theo loại đơn, thanh Theo tình trạng hạn
   */
  private async findFormsTab(year: string): Promise<StatsTabResponse> {
    const [forms, latestVersions, holidayDates] = await Promise.all([
      this.prisma.form.findMany({
        select: {
          submittedAt: true,
          formTypeId: true,
          formTypeSnapshot: true,
          events: { select: { action: true, at: true, status: true }, orderBy: [{ at: 'asc' }, { id: 'asc' }] },
        },
      }),
      this.prisma.formTypeVersion.findMany({ select: { formTypeId: true, name: true }, orderBy: { version: 'desc' }, distinct: ['formTypeId'] }),
      this.holidays.holidayDates(),
    ]);

    // Hạn xử lí lấy theo bản chụp loại đơn lúc nộp, như Quản lí đơn; đơn nộp trước khi có hạn xử lí thì không giới hạn
    const statsForms: StatsForm[] = forms.map((form) => ({
      submittedAt: toVietnamTime(form.submittedAt),
      formTypeId: form.formTypeId,
      maxDays: (form.formTypeSnapshot as unknown as Partial<FormType>).maxProcessingDays ?? null,
      history: form.events.map((event) => ({ action: event.action, at: toVietnamTime(event.at), status: event.status })),
    }));
    const formTypeNames = new Map(latestVersions.map((version) => [version.formTypeId, version.name]));
    return formsStatsTab(statsForms, formTypeNames, year, toVietnamTime(new Date()), holidayDates);
  }
}
