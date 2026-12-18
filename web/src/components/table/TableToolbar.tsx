/* Thanh công cụ phía trên bảng: ô tìm kiếm, nút Sắp xếp, nút Lọc. Mỗi lúc chỉ mở một bảng nổi.
   Nút riêng của từng trang (vd Hiện CCCD) nằm ở đầu thẻ, không nằm ở đây. Danh sách không sắp xếp được (vd Lịch học xếp theo ngày giờ) thì không có Sắp xếp. */
import { useCallback, useState } from 'react';
import { FilterPanel } from './FilterPanel';
import { FilterIcon, SortIcon } from './icons';
import { SearchField } from './SearchField';
import { SortPanel } from './SortPanel';
import { activeFilterRules, createFilterRule, defaultFilterOperator, type FieldOption, type FilterGroup, type SortRules, type TableField } from './tableTools';
import { ToolPopover } from './ToolPopover';
import styles from './table.module.css';

interface TableToolbarProps<Row> {
  fields: readonly TableField<Row>[];
  /** Lựa chọn của các cột select không có lựa chọn cố định, theo tên cột (máy chủ gửi kèm trang, hoặc filterOptionsOf) */
  filterOptions: Readonly<Record<string, FieldOption[]>>;
  query: string;
  onQueryChange: (query: string) => void;
  /** Gợi ý trong ô tìm kiếm, vd "Tìm theo mã đơn, loại đơn…" */
  searchPlaceholder: string;
  /** Tên ô tìm kiếm cho trình đọc màn hình, vd "Tìm đơn đã nộp" */
  searchLabel: string;
  /** Sắp xếp: các dòng sắp xếp, đổi sắp xếp, câu giải thích thứ tự mặc định trong bảng Sắp xếp; không có thì không có nút Sắp xếp */
  sorting?: SortRules;
  onSortingChange?: (sorting: SortRules) => void;
  defaultSortNote?: string;
  filters: FilterGroup;
  onFiltersChange: (filters: FilterGroup) => void;
  /** Cột của điều kiện lọc mới thêm, vd 'status' */
  defaultFilterKey: string;
}

type OpenTool = 'sort' | 'filter' | null;

/**
 * Thanh công cụ của bảng.
 * @param props  xem TableToolbarProps
 * @returns      ô tìm kiếm, hai nút Sắp xếp / Lọc và các nút thêm (nếu có)
 */
export function TableToolbar<Row>(props: TableToolbarProps<Row>) {
  const { fields, filterOptions, query, onQueryChange, searchPlaceholder, searchLabel } = props;
  const { sorting, onSortingChange, defaultSortNote, filters, onFiltersChange, defaultFilterKey } = props;
  const [openTool, setOpenTool] = useState<OpenTool>(null);

  // Bấm nút: mở bảng của nút (đóng bảng kia), bấm lại thì đóng.
  // Mở bảng Lọc khi chưa có điều kiện nào thì thêm sẵn một điều kiện trống
  const toggle = (tool: Exclude<OpenTool, null>) => {
    if (openTool === tool) {
      setOpenTool(null);
      return;
    }
    if (tool === 'filter' && !filters.children.length) {
      onFiltersChange({ ...filters, children: [createFilterRule(defaultFilterKey, defaultFilterOperator(fields, defaultFilterKey))] });
    }
    setOpenTool(tool);
  };
  const close = useCallback(() => setOpenTool(null), []);

  return (
    <div className={styles.toolbar}>
      <SearchField placeholder={searchPlaceholder} aria-label={searchLabel} value={query} onValueChange={onQueryChange} />
      <div className={styles.toolButtons}>
        {sorting && onSortingChange && (
          <ToolPopover
            label="Sắp xếp"
            icon={<SortIcon />}
            count={sorting.length}
            open={openTool === 'sort'}
            onToggle={() => toggle('sort')}
            onClose={close}
          >
            <SortPanel fields={fields} sorting={sorting} onChange={onSortingChange} defaultNote={defaultSortNote ?? ''} />
          </ToolPopover>
        )}
        <ToolPopover
          label="Lọc"
          icon={<FilterIcon />}
          count={activeFilterRules(filters).length}
          open={openTool === 'filter'}
          onToggle={() => toggle('filter')}
          onClose={close}
          wide
        >
          <FilterPanel
            fields={fields}
            filterOptions={filterOptions}
            filters={filters}
            onChange={onFiltersChange}
            defaultFieldKey={defaultFilterKey}
          />
        </ToolPopover>
      </div>
    </div>
  );
}
