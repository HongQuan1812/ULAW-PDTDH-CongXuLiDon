/* Lưu nội dung đã sửa của một lá đơn: đợi tệp vừa chọn tải lên chỗ tạm xong rồi gửi câu trả lời kèm mã tệp tạm. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { evidenceInUse, type FormDetail } from '@ulaw/shared';
import { formDetailKey, updateForm } from '../../api/form';
import { HANDLED_FORMS_KEY, MY_FORMS_KEY } from '../../api/forms';
import { ApiError } from '../../api/client';
import type { FormContent } from './formAnswers';
import { sendWithLocalFiles } from './localFiles';

/**
 * Lưu thay đổi của một lá đơn. Thành công thì trang chi tiết dùng ngay lá đơn máy chủ trả về,
 * các bảng đơn tải lại (trạng thái có thể đổi từ Cần bổ sung sang Đã bổ sung). Đơn vừa bị khóa thì tải lại đơn.
 * @param form  lá đơn đang sửa (cần code, sections)
 * @returns     kết quả useMutation; gọi mutate({ answers, evidence, committed }). data = lá đơn sau khi lưu
 */
export function useSaveFormChanges(form: Pick<FormDetail, 'code' | 'sections'>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ answers, evidence, committed }: FormContent & { committed: boolean }): Promise<FormDetail> => {
      const content: FormContent = { answers, evidence: evidenceInUse(form.sections, answers, evidence) };
      return sendWithLocalFiles(form.sections, content, (uploadIds) => updateForm(form.code, { ...content, committed, uploadIds }));
    },
    onSuccess: (savedForm) => {
      queryClient.setQueryData(formDetailKey(form.code), savedForm);
      void queryClient.invalidateQueries({ queryKey: MY_FORMS_KEY });
      void queryClient.invalidateQueries({ queryKey: HANDLED_FORMS_KEY });
    },
    // Đơn vừa bị khóa (vd cán bộ đã tiếp nhận) hoặc không còn: tải lại đơn để trang hiện đúng trạng thái mới
    onError: (error) => {
      if (error instanceof ApiError && (error.status === 409 || error.status === 404)) {
        void queryClient.invalidateQueries({ queryKey: formDetailKey(form.code) });
      }
    },
  });
}
