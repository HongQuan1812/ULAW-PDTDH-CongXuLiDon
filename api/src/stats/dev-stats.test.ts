/* JUST FOR DEMO: START · dev-stats: kiểm số liệu giả. Bản thật: thay bằng test của bản thật */
import { describe, expect, it } from 'vitest';
import { STATS_HISTORY_YEARS, STATS_YEAR_TABS } from '@ulaw/shared';
import { devStatsFilters, devStatsTab } from './dev-stats';

describe('dev-stats', () => {
  it('năm học mặc định là năm học đang học, mới trước', () => {
    const filters = devStatsFilters('2026-12-22');
    expect(filters.defaultYear).toBe('2026-2027');
    expect(filters.years[0]).toBe('2026-2027');
    expect(filters.years.at(-1)).toBe('2019-2020');
  });

  it('thẻ có tối đa 5 năm, năm cuối là năm đang chọn; cùng tham số thì cùng số', () => {
    const query = { level: 'DH', studyType: 'CQ', year: '2025-2026' };
    for (const tab of STATS_YEAR_TABS) {
      const response = devStatsTab(tab, query);
      for (const card of response.cards) {
        expect(card.history.length).toBeLessThanOrEqual(STATS_HISTORY_YEARS);
        expect(card.history.at(-1)?.year).toBe('2025-2026');
      }
      expect(devStatsTab(tab, query)).toEqual(response);
    }
  });

  it('học phí chỉ có từ 2023-2024; đơn từ không theo Bậc, Hình thức, năm cổng chưa chạy thì không có số', () => {
    const fees = devStatsTab('fees', { level: 'DH', studyType: 'CQ', year: '2025-2026' });
    expect(fees.cards[0]!.history.map((point) => point.year)).toEqual(['2023-2024', '2024-2025', '2025-2026']);

    const formsCq = devStatsTab('forms', { level: 'DH', studyType: 'CQ', year: '2025-2026' });
    const formsAll = devStatsTab('forms', { level: 'CH', studyType: '', year: '2025-2026' });
    expect(formsAll).toEqual(formsCq);
    expect(formsCq.cards[0]!.history[0]!.value).toBeNull();
  });
});
/* JUST FOR DEMO: END */
