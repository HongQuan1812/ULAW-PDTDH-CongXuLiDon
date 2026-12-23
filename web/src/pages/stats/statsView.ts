/* Nút Bảng | Biểu đồ dùng chung của trang Thống kê: tab Tốt nghiệp, khối Theo ngành của tab Quy mô. */

/** Cách xem: bảng hoặc biểu đồ. */
export type StatsView = 'table' | 'chart';

/** Các lựa chọn của nút Segmented, theo thứ tự hiện. */
export const STATS_VIEW_OPTIONS = [
  ['table', 'Bảng'],
  ['chart', 'Biểu đồ'],
] as const satisfies readonly (readonly [StatsView, string])[];
