/* Số liệu trang Thống kê. Bản thật chưa làm (plan.md, mục Thống kê, bước 3–6): chưa bật bản giả dev-stats thì báo 501. */
import { Injectable } from '@nestjs/common';
import type { StatsFiltersResponse, StatsQuery, StatsTabResponse, StatsYearTab } from '@ulaw/shared';
import { AppConfig } from '../config/app-config';
import { realApiNotBuilt } from '../config/demo-apis';
import { devStatsFilters, devStatsTab } from './dev-stats';

@Injectable()
export class StatsService {
  /** @param appConfig  chọn bản giả hay bản thật */
  constructor(private readonly appConfig: AppConfig) {}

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
   * @param query  Bậc, Hình thức, năm học
   * @returns      số liệu của tab
   * @throws       501 bản thật chưa làm
   */
  findTab(tab: StatsYearTab, query: StatsQuery): StatsTabResponse {
    /* JUST FOR DEMO: START · dev-stats: số liệu giả. Bản thật: database trường (Quy mô, Học tập, Học phí), dữ liệu cổng (Đơn từ) */
    if (this.appConfig.usesDemoApi('dev-stats')) return devStatsTab(tab, query);
    /* JUST FOR DEMO: END */
    throw realApiNotBuilt('dev-stats');
  }
}
