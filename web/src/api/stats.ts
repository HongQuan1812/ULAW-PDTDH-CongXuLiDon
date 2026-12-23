/* Hook gọi API Thống kê. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ENDPOINTS,
  statsGraduationPath,
  statsLearningUnitPath,
  statsScaleMajorPath,
  statsTabPath,
  type StatsFiltersResponse,
  type StatsGraduationQuery,
  type StatsGraduationResponse,
  type StatsMajorQuery,
  type StatsQuery,
  type StatsTabResponse,
  type StatsYearTab,
} from '@ulaw/shared';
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

/**
 * Tab Học tập và đào tạo của một đơn vị phụ trách học phần; đổi Bậc, Hình thức, Năm học thì giữ số cũ tới khi có số mới.
 * @param unit   mã đơn vị
 * @param query  Bậc, Hình thức, Năm học
 * @returns      kết quả useQuery; data = { cards, blocks }
 */
export function useStatsLearningUnit(unit: string, query: StatsQuery) {
  return useQuery({
    queryKey: ['stats', 'learningUnit', unit, query.level, query.studyType, query.year],
    queryFn: () => apiFetch<StatsTabResponse>(statsLearningUnitPath(unit, query)),
    placeholderData: keepPreviousData,
  });
}

/**
 * Tab Quy mô của một ngành; đổi Bậc, Hình thức, Năm học thì giữ số cũ tới khi có số mới.
 * @param query  Bậc, Hình thức, Năm học, tên ngành
 * @returns      kết quả useQuery; data = { cards, blocks }
 */
export function useStatsScaleMajor(query: StatsMajorQuery) {
  return useQuery({
    queryKey: ['stats', 'scaleMajor', query.major, query.level, query.studyType, query.year],
    queryFn: () => apiFetch<StatsTabResponse>(statsScaleMajorPath(query)),
    placeholderData: keepPreviousData,
  });
}

/**
 * Tab Tốt nghiệp: các năm nhập học của Bậc, Hình thức; đổi lựa chọn thì giữ số cũ trên màn hình tới khi có số mới.
 * @param query  Bậc, Hình thức
 * @returns      kết quả useQuery; data = { cohorts, currentYear }
 */
export function useStatsGraduation(query: StatsGraduationQuery) {
  return useQuery({
    queryKey: ['stats', 'graduation', query.level, query.studyType],
    queryFn: () => apiFetch<StatsGraduationResponse>(statsGraduationPath(query)),
    placeholderData: keepPreviousData,
  });
}
