/* Khung "Đơn phụ trách": mọi đơn một cán bộ là người tiếp nhận hoặc người xử lí,
   tải từng trang. Bên phải bảng có 2 cột Người tiếp nhận / Người xử lí, ngăn bằng đường kẻ dọc.
   Đơn mình được xóa (Đã duyệt / Từ chối) có icon xóa ở hàng như Quản lí đơn.
   Trên bảng: khung thống kê Theo tình trạng hạn (như Quản lí đơn, nhưng chỉ đếm đơn phụ trách của cán bộ này), bấm hàng để lọc bảng;
   Là trang con "Đơn phụ trách" của trang Thông tin cá nhân (vai trò có quyền decide),
   và của trang thông tin một cán bộ khác khi người xem có quyền viewAll. */
import { useMemo } from 'react';
import { DEADLINE_STATE_FIELD_KEY, HANDLED_FORM_LIST_FIELDS, type HandledFormSummary } from '@ulaw/shared';
import { HANDLED_FORMS_SOURCE, useDeadlineStateCounts } from '../../api/forms';
import type { ListSource } from '../../api/lists';
import { personHandledFormsSource } from '../../api/profile';
import { PROFILE_SUBPAGE_LABEL } from '../../app/paths';
import { RefreshButton } from '../../components/RefreshButton';
import { equalsFilterValue, toggleEqualsFilter } from '../../components/table/tableTools';
import { useServerTable, useTableFilters } from '../../components/table/useServerTable';
import { useDeleteFormRowAction } from '../form/DeleteFormButton';
import { DeadlineStatsCard, StatsPanel } from '../forms/FormStatsPanel';
import { FORM_PAGE_SIZE, FormTable } from './FormTable';
import styles from './ProfilePage.module.css';

/**
 * Mục "Đơn phụ trách" của chính mình.
 * @returns  khung có tiêu đề và bảng đơn phụ trách
 */
export function HandledForms() {
  return (
    <HandledFormsSection
      source={HANDLED_FORMS_SOURCE}
      tableId="profile.handledForms"
      emptyText="Bạn chưa tiếp nhận hay phụ trách đơn nào."
    />
  );
}

/**
 * Mục "Đơn phụ trách" của một cán bộ khác (trang thông tin người khác).
 * @param userId  id cán bộ
 * @returns       khung có tiêu đề và bảng đơn phụ trách
 */
export function PersonHandledForms({ userId }: { userId: string }) {
  const source = useMemo(() => personHandledFormsSource(userId), [userId]);
  return (
    <HandledFormsSection
      source={source}
      tableId="person.handledForms"
      emptyText="Cán bộ này chưa tiếp nhận hay phụ trách đơn nào."
    />
  );
}

/**
 * Khung thống kê theo tình trạng hạn và khung "Đơn phụ trách": tiêu đề, nút ↻ và bảng.
 * @param source     nguồn của bảng (đơn phụ trách của mình, hoặc của một cán bộ khác)
 * @param tableId    tên bảng, để nhớ cách xem
 * @param emptyText  câu khi chưa có đơn nào
 * @returns          khung thống kê; khung có tiêu đề và bảng
 */
function HandledFormsSection({
  source,
  tableId,
  emptyText,
}: {
  source: ListSource<HandledFormSummary>;
  tableId: string;
  emptyText: string;
}) {
  // Điều kiện lọc do khung giữ, để bấm hàng thống kê là lọc bảng
  const [filters, setFilters] = useTableFilters(tableId);
  const formsTable = useServerTable({ tableId, source, pageSize: FORM_PAGE_SIZE, filters, onFiltersChange: setFilters });

  // Thống kê theo tình trạng hạn trên các đơn của danh sách này
  const { query: countsQuery, counts: byDeadline } = useDeadlineStateCounts(source);
  const activeDeadlineState = equalsFilterValue(filters, DEADLINE_STATE_FIELD_KEY);
  const deleteRowAction = useDeleteFormRowAction();

  return (
    <>
      <StatsPanel>
        <DeadlineStatsCard
          query={countsQuery}
          byDeadline={byDeadline}
          activeDeadlineState={activeDeadlineState}
          onToggleDeadlineState={(state) => setFilters((rules) => toggleEqualsFilter(rules, DEADLINE_STATE_FIELD_KEY, state))}
        />
      </StatsPanel>
      <section className={`${styles.card} ${styles.tableCard}`} aria-labelledby="handled-forms-title">
        <div className={styles.sectionHead}>
          <div className={styles.titleGroup}>
            <h1 id="handled-forms-title">{PROFILE_SUBPAGE_LABEL.handled}</h1>
            <RefreshButton query={formsTable.pageQuery} label={PROFILE_SUBPAGE_LABEL.handled} size="small" />
          </div>
        </div>

        <FormTable
          table={formsTable}
          fields={HANDLED_FORM_LIST_FIELDS}
          searchPlaceholder="Tìm theo mã đơn, trạng thái, người tiếp nhận, người xử lí"
          searchLabel="Tìm đơn phụ trách"
          emptyText={emptyText}
          groupStartKey="receiver"
          pageLabel={PROFILE_SUBPAGE_LABEL.handled}
          renderRowActions={deleteRowAction}
        />
      </section>
    </>
  );
}
