/* Gửi lá đơn mới: đợi tệp vừa chọn tải lên chỗ tạm xong rồi gửi câu trả lời kèm mã tệp tạm. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { evidenceInUse, type FormSummary, type FormType, type SubmitFormRequest } from '@ulaw/shared';
import { ApiError } from '../../api/client';
import { submitForm } from '../../api/form';
import { formTypeDetailKey } from '../../api/form-types';
import { MY_FORMS_KEY } from '../../api/forms';
import { studentsKeyOf } from '../../api/profile';
import type { FormContent } from './formAnswers';
import { sendWithLocalFiles } from './localFiles';

/**
 * Gửi lá đơn mới của một loại đơn: của mình, hoặc thay cho người khác (Admin).
 * Thành công thì bảng "Đơn đã nộp" (của mình / của người đó) và các bảng đơn của cán bộ tải lại để có đơn mới.
 * Lựa chọn vừa đủ số lượng (409) thì tải lại loại đơn để khóa lựa chọn đó.
 * Không đọc được database trường (503) thì tải lại thông tin sinh viên: lần gửi sau trang biết để hỏi MSSV nhập tay.
 * @param formType     loại đơn đang nộp
 * @param applicantId  nộp thay: id người nộp đơn; bỏ trống = đơn của mình
 * @returns            kết quả useMutation; gọi mutate({ answers, evidence, committed, manualStudentId }) (manualStudentId: xem SubmitFormRequest). data = dòng tóm tắt của đơn mới (có mã đơn)
 */
export function useSubmitNewForm(formType: FormType, applicantId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ answers, evidence, committed, manualStudentId }: FormContent & Pick<SubmitFormRequest, 'committed' | 'manualStudentId'>): Promise<FormSummary> => {
      const content: FormContent = { answers, evidence: evidenceInUse(formType.sections, answers, evidence) };
      return sendWithLocalFiles(formType.sections, content, (uploadIds) =>
        submitForm({ formTypeId: formType.id, ...content, committed, applicantId, uploadIds, manualStudentId }),
      );
    },
    onSuccess: () =>
      applicantId
        ? Promise.all([
            queryClient.invalidateQueries({ queryKey: ['profile', 'person', applicantId] }),
            queryClient.invalidateQueries({ queryKey: ['forms'] }),
          ])
        : queryClient.invalidateQueries({ queryKey: MY_FORMS_KEY }),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) void queryClient.invalidateQueries({ queryKey: formTypeDetailKey(formType.id) });
      if (error instanceof ApiError && error.status === 503) void queryClient.invalidateQueries({ queryKey: studentsKeyOf(applicantId) });
    },
  });
}
