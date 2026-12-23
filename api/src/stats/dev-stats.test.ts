/* JUST FOR DEMO: START · dev-stats: kiểm số liệu giả. Bản thật: thay bằng test của bản thật */
import { describe, expect, it } from 'vitest';
import { STATS_HISTORY_YEARS, STATS_YEAR_TABS } from '@ulaw/shared';
import { devStatsFilters, devStatsGraduation, devStatsLearningUnit, devStatsScaleMajor, devStatsTab } from './dev-stats';

/** Các tab có số giả (Đơn từ đã là bản thật). */
const DEMO_TABS = STATS_YEAR_TABS.filter((tab) => tab !== 'forms');

describe('dev-stats', () => {
  it('năm học mặc định là năm học đang học, mới trước', () => {
    const filters = devStatsFilters('2026-12-22');
    expect(filters.defaultYear).toBe('2026-2027');
    expect(filters.years[0]).toBe('2026-2027');
    expect(filters.years.at(-1)).toBe('2019-2020');
  });

  it('thẻ có tối đa 5 năm, năm cuối là năm đang chọn; cùng tham số thì cùng số', () => {
    const query = { level: 'DH', studyType: 'CQ', year: '2025-2026' };
    for (const tab of DEMO_TABS) {
      const response = devStatsTab(tab, query);
      for (const card of response.cards) {
        expect(card.history.length).toBeLessThanOrEqual(STATS_HISTORY_YEARS);
        expect(card.history.at(-1)?.year).toBe('2025-2026');
      }
      expect(devStatsTab(tab, query)).toEqual(response);
    }
  });

  it('Học tập: vành khuyên theo mã đơn vị, vành Rớt tô màu theo vành Đăng ký; chi tiết đơn vị bốn thẻ, một vành khuyên', () => {
    const query = { level: 'DH', studyType: 'CQ', year: '2025-2026' };
    const [registrations, fails] = devStatsTab('learning', query).blocks;
    expect(registrations!.kind === 'donut' && registrations!.opensUnit && registrations!.items.some((item) => item.key === 'BMLDS')).toBe(true);
    expect(fails!.kind === 'donut' && fails!.colorKeys).toEqual(registrations!.kind === 'donut' && registrations!.items.map((item) => item.key));
    const unit = devStatsLearningUnit('BMLDS', query);
    expect(unit.cards.map((card) => card.key)).toEqual(['openClasses', 'avgClassSize', 'onlineRate', 'failedStudentRate']);
    expect(unit.blocks.map((block) => block.key)).toEqual(['topSubjects']);
  });

  it('Quy mô: bảng Theo ngành nhiều SV có đăng ký trước, ngành chưa mở thì không có; chi tiết ngành sáu thẻ từ năm ngành mở', () => {
    const [majors] = devStatsTab('scale', { level: 'DH', studyType: 'CQ', year: '2025-2026' }).blocks;
    const rows = majors!.kind === 'majors' ? majors!.rows : [];
    expect(rows[0]!.major).toBe('Luật');
    expect(rows.map((row) => row.registered)).toEqual(rows.map((row) => row.registered).sort((left, right) => right - left));
    expect(rows.some((row) => row.major === 'Kinh tế số')).toBe(false);
    expect(majors!.kind === 'majors' && majors!.total.registered).toBe(rows.reduce((sum, row) => sum + row.registered, 0));
    const newMajor = devStatsScaleMajor({ level: 'DH', studyType: 'CQ', year: '2026-2027', major: 'Kinh tế số' });
    expect(newMajor.cards.map((card) => card.key)).toEqual(['enrolled', 'studying', 'registered', 'dropped', 'graduated', 'paused']);
    expect(newMajor.cards[0]!.history.map((point) => point.year)).toEqual(['2026-2027']);
    expect(devStatsScaleMajor({ level: 'DH', studyType: 'CQ', year: '2026-2027', major: 'Không có' }).cards[0]!.history).toEqual([{ year: '2026-2027', value: null }]);
  });

  it('học phí chỉ có từ 2023-2024', () => {
    const fees = devStatsTab('fees', { level: 'DH', studyType: 'CQ', year: '2025-2026' });
    expect(fees.cards[0]!.history.map((point) => point.year)).toEqual(['2023-2024', '2024-2025', '2025-2026']);
  });

  it('Tốt nghiệp: khóa từ 2012 tới năm đang học, các phần cộng bằng số SV, khóa mới chưa có tốt nghiệp', () => {
    const { cohorts, currentYear } = devStatsGraduation({ level: 'DH', studyType: 'CQ' }, '2026-12-22');
    expect(currentYear).toBe('2026-2027');
    expect([cohorts[0]!.enrollYear, cohorts.at(-1)!.enrollYear]).toEqual([2012, 2026]);
    for (const cohort of cohorts) expect(cohort.graduatedAfter.reduce((sum, count) => sum + count, 0) + cohort.dropped + cohort.undetermined).toBe(cohort.total);
    expect(cohorts.at(-1)!.graduatedAfter).toEqual([0, 0, 0, 0, 0]);
  });
});
/* JUST FOR DEMO: END */
