/* Hook gọi API Link nộp đơn: xem, tạo, tắt link ở hộp Link nộp đơn của trình soạn; mở link ở trang link nộp đơn. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formTypeSubmitLinkPath,
  openSubmitLinkPath,
  type FormTypeSubmitLinkResponse,
  type OpenSubmitLinkResponse,
  type SubmitLinkDuration,
} from '@ulaw/shared';
import { apiFetch } from './client';

/**
 * Khóa lưu tạm link nộp đơn của một loại đơn.
 * @param formTypeId  mã loại đơn
 * @returns           vd ['submitLinks', 'formType', 'xmr']
 */
const submitLinkKey = (formTypeId: string) => ['submitLinks', 'formType', formTypeId] as const;

/**
 * Link nộp đơn đang dùng của loại đơn.
 * @param formTypeId  mã loại đơn
 * @param enabled     chỉ gọi khi hộp Link nộp đơn mở
 * @returns           kết quả useQuery; data = { link } (chưa có: null)
 */
export function useFormTypeSubmitLink(formTypeId: string, enabled: boolean) {
  return useQuery({
    queryKey: submitLinkKey(formTypeId),
    queryFn: () => apiFetch<FormTypeSubmitLinkResponse>(formTypeSubmitLinkPath(formTypeId)),
    enabled,
  });
}

/**
 * Tạo link mới (thay link cũ).
 * @param formTypeId  mã loại đơn
 * @returns           kết quả useMutation; gọi mutate(hạn). data = { link } vừa tạo
 */
export function useCreateSubmitLink(formTypeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (duration: SubmitLinkDuration) =>
      apiFetch<FormTypeSubmitLinkResponse>(formTypeSubmitLinkPath(formTypeId), { method: 'POST', body: JSON.stringify({ duration }) }),
    onSuccess: (response) => queryClient.setQueryData(submitLinkKey(formTypeId), response),
  });
}

/**
 * Tắt link.
 * @param formTypeId  mã loại đơn
 * @returns           kết quả useMutation; gọi mutate()
 */
export function useDeleteSubmitLink(formTypeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<void>(formTypeSubmitLinkPath(formTypeId), { method: 'DELETE' }),
    onSuccess: () => queryClient.setQueryData<FormTypeSubmitLinkResponse>(submitLinkKey(formTypeId), { link: null }),
  });
}

/**
 * Mở link nộp đơn: loại đơn của link.
 * @param code  mã trong link
 * @returns     kết quả useQuery; data = { formTypeId }; lỗi 404: link hết hạn, bị tắt
 */
export function useOpenSubmitLink(code: string) {
  return useQuery({
    queryKey: ['submitLinks', 'open', code],
    queryFn: () => apiFetch<OpenSubmitLinkResponse>(openSubmitLinkPath(code)),
    retry: false,
  });
}
