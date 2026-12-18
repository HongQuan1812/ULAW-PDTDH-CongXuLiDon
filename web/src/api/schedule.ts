/* Hook gọi API lịch học. */
import { useQuery } from '@tanstack/react-query';
import { ENDPOINTS, personSchedulePath, type ScheduleResponse } from '@ulaw/shared';
import { apiFetch } from './client';
import { useStudentsOf } from './profile';

/**
 * Lịch học của mình hoặc của người khác, mọi học kỳ của MSSV chính, đọc từ database trường. Tải một lần, tìm, lọc, đổi kì xem làm ở trình duyệt.
 * Đổi MSSV chính (khung Thông tin) thì tải lịch của MSSV mới; hồ sơ chung thì lịch rỗng.
 * @param userId  id người cần xem (cần quyền viewApplicant); bỏ trống = của mình
 * @returns       kết quả useQuery; data = { sessions }; database trường lỗi thì lỗi 503; thông tin sinh viên đang tải thì chưa tải
 */
export function useScheduleOf(userId?: string) {
  const studentsQuery = useStudentsOf(userId);
  return useQuery({
    queryKey: ['profile', userId ?? 'me', 'schedule', studentsQuery.data?.mainStudentId],
    queryFn: () => apiFetch<ScheduleResponse>(userId ? personSchedulePath(userId) : ENDPOINTS.schedule.mySchedule),
    enabled: !studentsQuery.isPending,
  });
}
