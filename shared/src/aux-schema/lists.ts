/* SCHEMA PHỤ của các bảng danh sách phân trang ở máy chủ (bảng đơn, bảng tài khoản):
   kiểu cột, lựa chọn để lọc, dòng sắp xếp, cây điều kiện lọc (nhóm Và / Hoặc), và một lần hỏi trang (ListQuery).
   Cách đọc / ghi ListQuery trên đường dẫn nằm ở api-contract/common.ts; cách tìm, lọc, sắp xếp nằm ở business-rules/lists--query.ts. */
import { z } from 'zod';

/** Kiểu cột: quyết định cách hiện, cách so sánh khi sắp xếp và cách lọc. */
export const FIELD_TYPES = ['text', 'select', 'number', 'date', 'datetime'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** Một lựa chọn của cột kiểu select, vd { value: 'xet', label: 'Đang xét' }. */
export const FieldOptionSchema = z.object({ value: z.string(), label: z.string() });
export type FieldOption = z.infer<typeof FieldOptionSchema>;

/** Một dòng sắp xếp: cột nào, giảm dần không. Nhiều dòng thì dòng đầu ưu tiên nhất. */
export const ListSortRuleSchema = z.object({
  /** Tên cột, trùng TableField.key */
  id: z.string().min(1),
  desc: z.boolean(),
});
export type ListSortRule = z.infer<typeof ListSortRuleSchema>;

/** Điều kiện lọc: "=", "Trong khoảng" (chỉ cột ngày và số), "Chứa" / "Bắt đầu bằng" / "Kết thúc bằng" (chỉ cột chữ). */
export const FILTER_OPERATORS = ['equals', 'range', 'contains', 'startsWith', 'endsWith'] as const;
export type FilterOperator = (typeof FILTER_OPERATORS)[number];

/** Một điều kiện lọc, nằm trong một nhóm lọc (ListFilterGroup). */
export const ListFilterSchema = z.object({
  /** Cột được lọc, trùng TableField.key */
  fieldKey: z.string().min(1),
  operator: z.enum(FILTER_OPERATORS),
  /** Giá trị khi operator khác 'range' */
  value: z.string().default(''),
  /** Hai đầu khoảng khi operator = 'range'; bỏ trống một đầu = không giới hạn đầu đó */
  from: z.string().default(''),
  to: z.string().default(''),
  /** true = phủ định ("không"): dòng thỏa khi KHÔNG khớp điều kiện, vd Trạng thái không = Chờ duyệt (ô trống cũng thỏa) */
  negate: z.boolean().optional(),
});
export type ListFilter = z.infer<typeof ListFilterSchema>;

/** Cách nối các mục trong một nhóm lọc: 'and' = dòng phải thỏa tất cả, 'or' = thỏa ít nhất một. */
export const FILTER_JOINS = ['and', 'or'] as const;
export type FilterJoin = (typeof FILTER_JOINS)[number];

/** Số tầng nhóm lồng nhau nhiều nhất dưới nhóm gốc, vd 2: gốc → nhóm → nhóm (nhóm tầng 2 chỉ chứa điều kiện). */
export const MAX_FILTER_GROUP_DEPTH = 2;

/**
 * Một nhóm lọc: các mục (điều kiện hoặc nhóm con) nối với nhau bằng Và hoặc Hoặc.
 * Bộ lọc của một bảng là một nhóm gốc, vd Loại đơn = XMR Và (Trạng thái = Đã nộp Hoặc Trạng thái = Đã bổ sung).
 */
export interface ListFilterGroup {
  join: FilterJoin;
  /** Các mục của nhóm, theo thứ tự hiện trên bảng Lọc */
  children: ListFilterNode[];
}

/** Một mục trong nhóm lọc: điều kiện, hoặc nhóm con (có children). */
export type ListFilterNode = ListFilter | ListFilterGroup;

export const ListFilterGroupSchema: z.ZodType<ListFilterGroup> = z.object({
  join: z.enum(FILTER_JOINS),
  get children() {
    return z.array(z.union([ListFilterGroupSchema, ListFilterSchema]));
  },
});

/**
 * Mục này là nhóm con hay điều kiện.
 * @param node  một mục trong nhóm lọc
 * @returns     true nếu là nhóm
 */
export function isFilterGroup(node: ListFilterNode): node is ListFilterGroup {
  return 'children' in node;
}

/** Một lần hỏi một trang của bảng: trang nào, mấy dòng, tìm gì, xếp thế nào, lọc gì. */
export interface ListQuery {
  /** Trang cần lấy, đếm từ 1 */
  page: number;
  /** Số dòng mỗi trang */
  pageSize: number;
  /** Chữ trong ô tìm kiếm; "" = không tìm */
  search: string;
  /** Các dòng sắp xếp; [] = thứ tự mặc định của bảng */
  sort: ListSortRule[];
  /** Nhóm lọc gốc, chỉ gồm điều kiện đang có tác dụng; không lọc = nhóm không có mục nào */
  filters: ListFilterGroup;
}
