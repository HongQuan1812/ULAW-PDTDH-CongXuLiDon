/* Hook gọi API nhiều lá đơn: bảng đơn của mình, đơn phụ trách, Quản lí đơn (từng trang), thống kê, CCCD người nộp. */
import { useQuery } from '@tanstack/react-query';
import {
  DEADLINE_STATES,
  DEADLINE_STATE_FIELD_KEY,
  ENDPOINTS,
  FORM_STATUSES,
  userIdsParams,
  type DeadlineState,
  type FormCccdsResponse,
  type FormStats,
  type FormStatus,
  type FormSummary,
  type HandledFormSummary,
  type HandledFormsResponse,
  type ListFilter,
  type ManagedFormSummary,
  type ManagedFormsResponse,
  type MyFormsResponse,
} from '@ulaw/shared';
import { apiFetch } from './client';
import { listPath, toListPage, useListCounts, type ListSource } from './lists';

/** Khóa lưu tạm các trang đơn của mình trong TanStack Query. */
export const MY_FORMS_KEY = ['forms', 'mine'] as const;

/** Bảng "Đơn đã nộp": từng trang trong các đơn mình đã nộp. */
export const MY_FORMS_SOURCE: ListSource<FormSummary> = {
  queryKey: MY_FORMS_KEY,
  fetchPage: async (listQuery) => {
    const { forms, ...pageMeta } = await apiFetch<MyFormsResponse>(listPath(ENDPOINTS.forms.mine, listQuery));
    return toListPage(forms, pageMeta);
  },
};

/** Khóa lưu tạm các trang đơn phụ trách của mình. */
export const HANDLED_FORMS_KEY = ['forms', 'handled'] as const;

/** Bảng "Đơn phụ trách" của mình (chỉ vai trò có quyền decide): từng trang, kèm người tiếp nhận, người xử lí. */
export const HANDLED_FORMS_SOURCE: ListSource<HandledFormSummary> = {
  queryKey: HANDLED_FORMS_KEY,
  fetchPage: async (listQuery) => {
    const { forms, ...pageMeta } = await apiFetch<HandledFormsResponse>(listPath(ENDPOINTS.forms.handled, listQuery));
    return toListPage(forms, pageMeta);
  },
};

/** Khóa lưu tạm các trang của bảng Quản lí đơn. */
export const ALL_FORMS_KEY = ['forms', 'all'] as const;

/** Bảng Quản lí đơn (chỉ vai trò có quyền viewAll): từng trang trong mọi đơn, kèm người nộp. */
export const ALL_FORMS_SOURCE: ListSource<ManagedFormSummary> = {
  queryKey: ALL_FORMS_KEY,
  fetchPage: async (listQuery) => {
    const { forms, ...pageMeta } = await apiFetch<ManagedFormsResponse>(listPath(ENDPOINTS.forms.list, listQuery));
    return toListPage(forms, pageMeta);
  },
};

/** Khóa lưu tạm số liệu thống kê; tải lại cùng lúc với bảng Quản lí đơn (tiếp nhận, duyệt… làm số đổi). */
export const FORM_STATS_KEY = ['forms', 'stats'] as const;

/**
 * Số đơn theo trạng thái và theo loại đơn (chỉ vai trò có quyền viewAll).
 * @returns  kết quả useQuery; data = FormStats
 */
export function useFormStats() {
  return useQuery({ queryKey: FORM_STATS_KEY, queryFn: () => apiFetch<FormStats>(ENDPOINTS.forms.stats) });
}

/**
 * Dựng các điều kiện lọc "cột = giá trị", mỗi giá trị một điều kiện.
 * @param fieldKey  khóa cột, vd 'status'
 * @param values    các giá trị, vd FORM_STATUSES
 * @returns         điều kiện lọc theo thứ tự values
 */
function equalsFilters(fieldKey: string, values: readonly string[]): ListFilter[] {
  return values.map((value) => ({ fieldKey, operator: 'equals', value, from: '', to: '' }));
}

/** Điều kiện lọc từng trạng thái đơn, theo thứ tự FORM_STATUSES. */
export const FORM_STATUS_FILTERS = equalsFilters('status', FORM_STATUSES);

/** Điều kiện lọc từng tình trạng hạn, theo thứ tự DEADLINE_STATES. */
export const DEADLINE_STATE_FILTERS = equalsFilters(DEADLINE_STATE_FIELD_KEY, DEADLINE_STATES);

/**
 * Đếm đơn của một danh sách theo từng giá trị của một cột (mỗi đơn đúng một giá trị).
 * @param source   nguồn danh sách đơn, vd MY_FORMS_SOURCE
 * @param filters  điều kiện lọc từng giá trị, theo thứ tự values
 * @param values   các giá trị
 * @returns        query (cho nút ↻, câu lỗi) và số đơn theo giá trị (chưa tải xong thì undefined)
 */
function useCountsByValue<Row, Value extends string>(source: ListSource<Row>, filters: ListFilter[], values: readonly Value[]) {
  const query = useListCounts(source, filters);
  const counts = query.data && (Object.fromEntries(values.map((value, index) => [value, query.data[index]])) as Record<Value, number>);
  return { query, counts };
}

/**
 * Số đơn theo trạng thái của riêng một danh sách (khung Theo trạng thái ở trang Đơn đã nộp).
 * @param source  nguồn danh sách đơn
 * @returns       query và số đơn theo trạng thái
 */
export function useFormStatusCounts<Row>(source: ListSource<Row>) {
  return useCountsByValue<Row, FormStatus>(source, FORM_STATUS_FILTERS, FORM_STATUSES);
}

/**
 * Số đơn theo tình trạng hạn của riêng một danh sách (khung Theo tình trạng hạn ở trang Đơn phụ trách).
 * @param source  nguồn danh sách đơn
 * @returns       query và số đơn theo tình trạng hạn
 */
export function useDeadlineStateCounts<Row>(source: ListSource<Row>) {
  return useCountsByValue<Row, DeadlineState>(source, DEADLINE_STATE_FILTERS, DEADLINE_STATES);
}

/**
 * CCCD đầy đủ của những người nộp đang có trên trang bảng; chỉ tải khi bấm "Hiện CCCD", không giữ lại sau khi ẩn.
 * @param enabled       true = tải
 * @param applicantIds  id những người nộp đang có trên trang bảng
 * @returns             kết quả useQuery; data = CCCD theo id người nộp
 */
export function useApplicantCccds(enabled: boolean, applicantIds: readonly string[]) {
  const sortedIds = [...new Set(applicantIds)].sort();
  return useQuery({
    queryKey: ['forms', 'cccds', sortedIds],
    queryFn: () => apiFetch<FormCccdsResponse>(`${ENDPOINTS.forms.cccds}?${new URLSearchParams(userIdsParams(sortedIds))}`),
    select: (response) => response.cccds,
    enabled: enabled && sortedIds.length > 0,
    gcTime: 0,
  });
}
