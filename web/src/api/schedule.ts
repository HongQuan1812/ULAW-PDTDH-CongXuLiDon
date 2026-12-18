/* Hook gọi API lịch học. */
import { useQuery } from '@tanstack/react-query';
import { ENDPOINTS, type ScheduleResponse } from '@ulaw/shared';
import { apiFetch } from './client';
import { useMyStudents } from './profile';

/** Khóa lưu tạm lịch học của mình. */
const MY_SCHEDULE_KEY = ['profile', 'me', 'schedule'] as const;

/**
 * Lịch học của mình, mọi học kỳ của MSSV chính, đọc từ database trường. Tải một lần, tìm, lọc, đổi kì xem làm ở trình duyệt.
 * Đổi MSSV chính (khung Thông tin) thì tải lịch của MSSV mới; hồ sơ chung thì lịch rỗng.
 * @returns  kết quả useQuery; data = { sessions }; database trường lỗi thì lỗi 503; chưa tải xong thông tin sinh viên thì chưa tải
 */
export function useMySchedule() {
  const studentsQuery = useMyStudents();
  return useQuery({
    queryKey: [...MY_SCHEDULE_KEY, studentsQuery.data?.mainStudentId],
    queryFn: () => apiFetch<ScheduleResponse>(ENDPOINTS.schedule.mySchedule),
    enabled: studentsQuery.isSuccess,
  });
}
