/* Ô tìm và bộ lọc của một danh sách tải hết một lượt (lọc ở trình duyệt, không chia trang, không sắp xếp), vd Lịch học, Lịch học toàn trường:
   nhớ khi đi trang khác rồi quay lại, như các bảng (tableStateStore). */
import { useState } from 'react';
import { readTableState, saveTableState } from './tableStateStore';
import { createFilterGroup, type FilterGroup } from './tableTools';

/**
 * Ô tìm, bộ lọc nhớ theo tên riêng của danh sách.
 * @param tableId  tên riêng, vd 'profile.schedule'
 * @returns        query, filters đang dùng và hàm đổi (đổi là nhớ luôn)
 */
export function useRememberedSearch(tableId: string) {
  const [saved] = useState(() => readTableState(tableId));
  const [query, setQueryState] = useState(saved?.query ?? '');
  const [filters, setFiltersState] = useState<FilterGroup>(() => saved?.filters ?? createFilterGroup());

  // Nhớ cả hai mỗi lần đổi một cái
  const remember = (nextQuery: string, nextFilters: FilterGroup) => saveTableState(tableId, { query: nextQuery, sorting: [], filters: nextFilters, pageIndex: 0 });
  const setQuery = (nextQuery: string) => {
    setQueryState(nextQuery);
    remember(nextQuery, filters);
  };
  const setFilters = (nextFilters: FilterGroup) => {
    setFiltersState(nextFilters);
    remember(query, nextFilters);
  };

  return { query, setQuery, filters, setFilters };
}
