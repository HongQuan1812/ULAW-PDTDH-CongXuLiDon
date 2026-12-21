/* Hook gọi API Lịch học toàn trường. Máy chủ giữ kết quả SCHOOL_SCHEDULE_CACHE_MINUTES phút nên trình duyệt cũng không tải lại sớm hơn. */
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  ENDPOINTS,
  SCHOOL_SCHEDULE_CACHE_MINUTES,
  schoolClassesPath,
  schoolSessionsPath,
  type SchoolClassesResponse,
  type SchoolSessionsResponse,
  type SchoolTerm,
  type SchoolTermsResponse,
} from '@ulaw/shared';
import { apiFetch } from './client';

/** Dữ liệu đã tải coi là còn mới trong chừng này (máy chủ cũng giữ chừng này). */
const STALE_TIME_MS = SCHOOL_SCHEDULE_CACHE_MINUTES * 60_000;

/**
 * Các học kỳ có lịch học, kèm học kỳ đang học.
 * @returns  kết quả useQuery; data = { terms, currentTerm }
 */
export function useSchoolTerms() {
  return useQuery({
    queryKey: ['school-schedule', 'terms'],
    queryFn: () => apiFetch<SchoolTermsResponse>(ENDPOINTS.schoolSchedule.terms),
    staleTime: STALE_TIME_MS,
  });
}

/**
 * Mọi lớp học phần của một học kỳ, kèm khung học, giảng viên, lớp sinh hoạt.
 * @param term  học kỳ; null = chưa chọn (chưa tải)
 * @returns     kết quả useQuery; data = { schoolYear, term, classes, readAt }
 */
export function useSchoolClasses(term: SchoolTerm | null) {
  return useQuery({
    queryKey: ['school-schedule', 'classes', term?.schoolYear, term?.term],
    queryFn: () => apiFetch<SchoolClassesResponse>(schoolClassesPath(term!)),
    enabled: term !== null,
    staleTime: STALE_TIME_MS,
  });
}

/**
 * Từng buổi học của một học kỳ trong các tháng, mỗi tháng một lần tải (tháng đã tải thì dùng lại).
 * @param term    học kỳ
 * @param months  các tháng 'YYYY-MM'; [] thì không tải gì
 * @returns       kết quả useQuery của từng tháng, theo thứ tự months
 */
export function useSchoolSessions(term: SchoolTerm, months: readonly string[]) {
  return useQueries({
    queries: months.map((month) => ({
      queryKey: ['school-schedule', 'sessions', term.schoolYear, term.term, month],
      queryFn: () => apiFetch<SchoolSessionsResponse>(schoolSessionsPath({ ...term, month })),
      staleTime: STALE_TIME_MS,
    })),
  });
}
