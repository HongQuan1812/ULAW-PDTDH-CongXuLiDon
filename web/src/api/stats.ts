/* Hook gọi API Thống kê. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ENDPOINTS, statsTabPath, type StatsFiltersResponse, type StatsQuery, type StatsTabResponse, type StatsYearTab } from '@ulaw/shared';
import { apiFetch } from './client';

/**
 * Bậc, Hình thức, Năm học để chọn ở đầu trang Thống kê.
 * @returns  kết quả useQuery; data = { levels, studyTypes, years, default… }
 */
export function useStatsFilters() {
  return useQuery({
    queryKey: ['stats', 'filters'],
    queryFn: () => apiFetch<StatsFiltersResponse>(ENDPOINTS.stats.filters),
  });
}

/**
 * Thẻ chỉ số và khối biểu đồ của một tab; đổi Bậc, Hình thức, Năm học thì giữ số cũ trên màn hình tới khi có số mới.
 * @param tab    tab theo năm học
 * @param query  Bậc, Hình thức, Năm học; null = chưa có bộ lọc (chưa tải)
 * @returns      kết quả useQuery; data = { cards, blocks }
 */
export function useStatsTab(tab: StatsYearTab, query: StatsQuery | null) {
  return useQuery({
    queryKey: ['stats', 'tab', tab, query?.level, query?.studyType, query?.year],
    queryFn: () => apiFetch<StatsTabResponse>(statsTabPath(tab, query!)),
    enabled: query !== null,
    placeholderData: keepPreviousData,
  });
}
