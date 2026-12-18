/* Hook gọi API Nguồn dữ liệu (chỉ vai trò có quyền manageDataSources). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ENDPOINTS, type DataSourcesResponse, type SwitchSchoolDatabaseRequest } from '@ulaw/shared';
import { apiFetch } from './client';

/** Khóa lưu tạm tình trạng nguồn dữ liệu trong TanStack Query. */
export const DATA_SOURCES_KEY = ['dataSources'] as const;

/**
 * Tình trạng các nguồn dữ liệu; máy chủ thử kết nối mỗi lần gọi, nên nút ↻ là kiểm tra lại.
 * @returns  kết quả useQuery; data = { schoolDatabase }
 */
export function useDataSources() {
  return useQuery({
    queryKey: DATA_SOURCES_KEY,
    queryFn: () => apiFetch<DataSourcesResponse>(ENDPOINTS.dataSources.list),
  });
}

/* JUST FOR DEMO: START · dev-school-database-switch: nút Ngắt kết nối / Kết nối database trường ở trang Nguồn dữ liệu. Bản thật: không có */
/**
 * Ngắt hoặc nối lại kết nối database trường để thử cổng khi database trường lỗi.
 * @returns  kết quả useMutation; gọi mutateAsync({ connected }). Thành công thì lưu tình trạng mới,
 *           các dữ liệu khác (thông tin sinh viên, lịch học, Đơn đã nộp…) tải lại theo kết nối mới
 */
export function useSwitchSchoolDatabase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SwitchSchoolDatabaseRequest) =>
      apiFetch<DataSourcesResponse>(ENDPOINTS.dataSources.schoolDatabaseSwitch, { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: (dataSources) => {
      queryClient.setQueryData(DATA_SOURCES_KEY, dataSources);
      return queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== DATA_SOURCES_KEY[0] });
    },
  });
}
/* JUST FOR DEMO: END */
