/* Khung "Đơn đã nộp": bảng các đơn một người đã nộp, tải từng trang. Nút "Nộp đơn mới" mở hộp "Chọn loại đơn".
   Trên bảng: khung thống kê Theo trạng thái (như Quản lí đơn, nhưng chỉ đếm đơn của người này), bấm ô để lọc bảng;
   Đơn mình được xóa (canDeleteForm) thì có icon xóa ở cuối hàng. Dùng ở trang con "Đơn đã nộp" của trang thông tin của mình và của người khác. */
import type { ReactNode } from 'react';
import { FORM_LIST_FIELDS, type FormSummary } from '@ulaw/shared';
import { useFormStatusCounts } from '../../api/forms';
import type { ListSource } from '../../api/lists';
import { PROFILE_SUBPAGE_LABEL } from '../../app/paths';
import { RefreshButton } from '../../components/RefreshButton';
import { equalsFilterValue, toggleEqualsFilter } from '../../components/table/tableTools';
import { useServerTable, useTableFilters } from '../../components/table/useServerTable';
import { useAuth } from '../../features/auth/useAuth';
import { useDeleteFormRowAction } from '../form/DeleteFormButton';
import { StatsPanel, StatusStatsCard } from '../forms/FormStatsPanel';
import { FORM_PAGE_SIZE, FormTable } from './FormTable';
import styles from './ProfilePage.module.css';

/**
 * Khung "Đơn đã nộp".
 * @param source         nguồn của bảng (đơn của mình, hoặc của một người khác)
 * @param isMine         true: đơn của mình (để biết đơn chưa tiếp nhận thì mình được xóa)
 * @param tableId        tên bảng, để nhớ cách xem
 * @param newFormButton  nút "Nộp đơn mới" (không có quyền nộp thì bỏ trống)
 * @param emptyText      câu khi chưa có đơn nào
 * @returns              khung thống kê theo trạng thái; khung có tiêu đề, nút Nộp đơn mới, bảng đơn
 */
export function SubmittedFormsSection({
  source,
  isMine = false,
  tableId,
  newFormButton,
  emptyText,
}: {
  source: ListSource<FormSummary>;
  isMine?: boolean;
  tableId: string;
  newFormButton?: ReactNode;
  emptyText: string;
}) {
  // Điều kiện lọc do khung giữ, để bấm ô thống kê là lọc bảng
  const [filters, setFilters] = useTableFilters(tableId);
  const formsTable = useServerTable({ tableId, source, pageSize: FORM_PAGE_SIZE, filters, onFiltersChange: setFilters });

  // Thống kê theo trạng thái trên các đơn của danh sách này
  const { query: countsQuery, counts: byStatus } = useFormStatusCounts(source);
  const { user } = useAuth();
  const deleteRowAction = useDeleteFormRowAction();
  const activeStatus = equalsFilterValue(filters, 'status');

  return (
    <>
      <StatsPanel>
        <StatusStatsCard
          query={countsQuery}
          byStatus={byStatus}
          activeStatus={activeStatus}
          onToggleStatus={(status) => setFilters((rules) => toggleEqualsFilter(rules, 'status', status))}
        />
      </StatsPanel>
      <section className={`${styles.card} ${styles.tableCard}`} aria-labelledby="submitted-forms-title">
        <div className={styles.sectionHead}>
          <div className={styles.titleGroup}>
            <h1 id="submitted-forms-title">{PROFILE_SUBPAGE_LABEL.submitted}</h1>
            <RefreshButton query={formsTable.pageQuery} label={PROFILE_SUBPAGE_LABEL.submitted} size="small" />
          </div>
          {newFormButton}
        </div>

        <FormTable
          table={formsTable}
          fields={FORM_LIST_FIELDS}
          searchPlaceholder="Tìm theo mã đơn, loại đơn, ngày nộp, trạng thái"
          searchLabel="Tìm đơn đã nộp"
          emptyText={emptyText}
          pageLabel={PROFILE_SUBPAGE_LABEL.submitted}
          renderRowActions={(form) => deleteRowAction(isMine ? { ...form, applicant: { id: user.id } } : form)}
        />
      </section>
    </>
  );
}
