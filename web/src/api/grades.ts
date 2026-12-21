/* Hook gọi API điểm. */
import { useQuery } from '@tanstack/react-query';
import { ENDPOINTS, personGradesPath, type GradesResponse } from '@ulaw/shared';
import { apiFetch } from './client';
import { useStudentsOf } from './profile';

/**
 * Điểm của mình hoặc của người khác (MSSV chính), đọc từ database trường: GPA tích lũy, GPA từng học kỳ, điểm từng môn.
 * Đổi MSSV chính (khung Thông tin) thì tải điểm của MSSV mới; hồ sơ chung thì rỗng.
 * Thẻ Điểm và trang Điểm dùng chung một lần tải.
 * @param userId  id người cần xem (cần quyền viewApplicant); bỏ trống = của mình
 * @returns       kết quả useQuery; data = { overall, terms, subjects }; database trường lỗi thì lỗi 503; thông tin sinh viên đang tải thì chưa tải
 */
export function useGradesOf(userId?: string) {
  const studentsQuery = useStudentsOf(userId);
  return useQuery({
    queryKey: ['profile', userId ?? 'me', 'grades', studentsQuery.data?.mainStudentId],
    queryFn: () => apiFetch<GradesResponse>(userId ? personGradesPath(userId) : ENDPOINTS.grades.myGrades),
    enabled: !studentsQuery.isPending,
  });
}
