/* Hook gọi API một lá đơn: chi tiết, nộp, sửa, xóa, tiếp nhận, ra quyết định, chuyển giao. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ENDPOINTS,
  formDecisionPath,
  formDetailPath,
  formReceivePath,
  formTransferPath,
  formTransferTargetsPath,
  type DecideFormRequest,
  type FormDetail,
  type FormSummary,
  type SubmitFormRequest,
  type TransferFormRequest,
  type TransferTargetsResponse,
  type UpdateFormRequest,
} from '@ulaw/shared';
import { ApiError, apiFetch } from './client';
import { ALL_FORMS_KEY, FORM_STATS_KEY, HANDLED_FORMS_KEY, MY_FORMS_KEY } from './forms';

/**
 * Khóa lưu tạm nội dung một lá đơn.
 * @param code  mã đơn
 * @returns     vd ['forms', 'detail', 'XMR-2026-001-00001']
 */
export const formDetailKey = (code: string) => ['forms', 'detail', code] as const;

/**
 * Một lá đơn đủ nội dung (trang chi tiết đơn).
 * @param code  mã đơn, vd 'XMR-2026-001-00001'
 * @returns     kết quả useQuery; data = lá đơn (FormDetail); không có hoặc không được xem thì lỗi 404
 */
export function useFormDetail(code: string) {
  return useQuery({
    queryKey: formDetailKey(code),
    queryFn: () => apiFetch<FormDetail>(formDetailPath(code)),
  });
}

/**
 * Một thao tác xử lí đơn của cán bộ (tiếp nhận, ra quyết định, chuyển giao); mọi thao tác cùng cách cập nhật giao diện:
 * thành công thì trang chi tiết dùng ngay lá đơn máy chủ trả về, các bảng đơn và thống kê tải lại;
 * đơn không còn làm được thao tác này (409, vd cán bộ khác vừa xử lí) hoặc không còn (404) thì tải lại đơn để trang hiện đúng trạng thái.
 * @param code         mã đơn
 * @param callFormApi  gọi API của thao tác, trả lá đơn sau khi làm
 * @returns            kết quả useMutation; data = lá đơn sau khi làm
 */
function useFormAction<Request = void>(code: string, callFormApi: (request: Request) => Promise<FormDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: callFormApi,
    onSuccess: (changedForm) => {
      queryClient.setQueryData(formDetailKey(code), changedForm);
      for (const listKey of [MY_FORMS_KEY, HANDLED_FORMS_KEY, ALL_FORMS_KEY, FORM_STATS_KEY]) {
        void queryClient.invalidateQueries({ queryKey: listKey });
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && (error.status === 409 || error.status === 404)) {
        void queryClient.invalidateQueries({ queryKey: formDetailKey(code) });
      }
    },
  });
}

/**
 * Tiếp nhận một lá đơn (cán bộ); đơn không còn chờ tiếp nhận thì tải lại đơn (xem useFormAction).
 * @param code  mã đơn
 * @returns     kết quả useMutation; gọi mutate(). data = lá đơn sau khi tiếp nhận
 */
export function useReceiveForm(code: string) {
  return useFormAction(code, () => apiFetch<FormDetail>(formReceivePath(code), { method: 'POST' }));
}

/**
 * Ra quyết định về một đơn Đang xét (cán bộ): Yêu cầu bổ sung, Duyệt hoặc Từ chối; đơn không còn Đang xét thì tải lại đơn (xem useFormAction).
 * @param code  mã đơn
 * @returns     kết quả useMutation; gọi mutate({ decision, note }). data = lá đơn sau khi ra quyết định
 */
export function useDecideForm(code: string) {
  return useFormAction(code, (decideRequest: DecideFormRequest) =>
    apiFetch<FormDetail>(formDecisionPath(code), { method: 'POST', body: JSON.stringify(decideRequest) }),
  );
}

/**
 * Cán bộ có thể nhận một lá đơn khi Chuyển giao (trừ người đang xử lí). Chỉ tải khi hộp thoại Chuyển giao mở.
 * @param code     mã đơn
 * @param enabled  true: tải (hộp thoại đang mở); false: chưa tải
 * @returns        kết quả useQuery; data = mảng cán bộ (StaffRef[])
 */
export function useTransferTargets(code: string, enabled: boolean) {
  return useQuery({
    queryKey: ['forms', 'transfer-targets', code] as const,
    queryFn: () => apiFetch<TransferTargetsResponse>(formTransferTargetsPath(code)),
    select: (response) => response.staff,
    enabled,
    gcTime: 0, // mỗi lần mở hộp thoại tải lại: người xử lí hiện tại có thể đã đổi
  });
}

/**
 * Chuyển giao một lá đơn cho cán bộ khác; đơn không còn chuyển giao được (vd đã có kết quả) thì tải lại đơn (xem useFormAction).
 * @param code  mã đơn
 * @returns     kết quả useMutation; gọi mutate({ toStaffId }). data = lá đơn sau khi chuyển giao
 */
export function useTransferForm(code: string) {
  return useFormAction(code, (transferRequest: TransferFormRequest) =>
    apiFetch<FormDetail>(formTransferPath(code), { method: 'POST', body: JSON.stringify(transferRequest) }),
  );
}

/**
 * Xóa một lá đơn (đơn chưa tiếp nhận, hoặc đơn đã Duyệt / Từ chối). Xong thì bỏ nội dung đơn đã lưu tạm; các bảng đơn, thống kê, loại đơn (số đơn) tải lại.
 * @param code  mã đơn
 * @returns     kết quả useMutation; gọi mutateAsync()
 */
export function useDeleteForm(code: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<void>(formDetailPath(code), { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: formDetailKey(code) });
      for (const listKey of [MY_FORMS_KEY, HANDLED_FORMS_KEY, ALL_FORMS_KEY, FORM_STATS_KEY, ['formTypes']]) {
        void queryClient.invalidateQueries({ queryKey: listKey });
      }
    },
  });
}

/**
 * Gửi đơn mới lên máy chủ: câu trả lời kèm mã tệp tạm (tệp đã tải lên chỗ tạm trước); máy chủ sai một chỗ thì không lưu gì.
 * @param request  loại đơn, câu trả lời (tệp mới mang id tạm), ô cam đoan, mã tệp tạm theo id tạm
 * @returns        dòng tóm tắt của đơn mới, có mã đơn; lỗi thì ném ApiError kèm câu báo
 */
export function submitForm(request: SubmitFormRequest): Promise<FormSummary> {
  return apiFetch<FormSummary>(ENDPOINTS.form.submit, { method: 'POST', body: JSON.stringify(request) });
}

/**
 * Lưu nội dung đã sửa của một lá đơn (tệp mới gửi như nộp đơn); máy chủ sai một chỗ thì không lưu gì.
 * @param code     mã đơn
 * @param request  câu trả lời (tệp giữ lại mang id ở máy chủ, tệp mới mang id tạm), ô cam đoan, mã tệp tạm theo id tạm
 * @returns        lá đơn sau khi lưu; lỗi thì ném ApiError kèm câu báo
 */
export function updateForm(code: string, request: UpdateFormRequest): Promise<FormDetail> {
  return apiFetch<FormDetail>(formDetailPath(code), { method: 'PUT', body: JSON.stringify(request) });
}
