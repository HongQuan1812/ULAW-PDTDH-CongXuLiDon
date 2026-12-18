/* Hook gọi API lịch thi. */
import { useQuery } from "@tanstack/react-query";
import { ENDPOINTS, personExamsPath, type ExamsResponse } from "@ulaw/shared";
import { apiFetch } from "./client";
import { useStudentsOf } from "./profile";

/**
 * Lịch thi của mình hoặc của người khác, mọi học kỳ của MSSV chính, đọc từ database trường. Tải một lần, tìm, lọc làm ở trình duyệt.
 * Đổi MSSV chính (khung Thông tin) thì tải lịch của MSSV mới; hồ sơ chung thì lịch rỗng.
 * @param userId  id người cần xem (cần quyền viewApplicant); bỏ trống = của mình
 * @returns       kết quả useQuery; data = { exams }; database trường lỗi thì lỗi 503; thông tin sinh viên đang tải thì chưa tải
 */
export function useExamsOf(userId?: string) {
  const studentsQuery = useStudentsOf(userId);
  return useQuery({
    queryKey: [
      "profile",
      userId ?? "me",
      "exams",
      studentsQuery.data?.mainStudentId,
    ],
    queryFn: () =>
      apiFetch<ExamsResponse>(
        userId ? personExamsPath(userId) : ENDPOINTS.exams.myExams,
      ),
    enabled: !studentsQuery.isPending,
  });
}
