/* Trang Quản lí đơn: bảng mọi đơn của mọi người nộp, gộp thông tin đơn
   và thông tin người nộp (cột theo MANAGED_FORM_LIST_FIELDS, Họ và tên mở đầu nhóm bên phải);
   tìm kiếm / Sắp xếp / Lọc / phân trang ở máy chủ, dùng chung với các bảng đơn khác.
   Cột "Thời gian tiếp nhận" có nút Tiếp nhận cho đơn đang chờ; cột cuối có nút xóa (icon) cho đơn mình được xóa.
   Không có cột CCCD, SĐT (vẫn tìm được theo hai số này). Màn hình hẹp: nút Thống kê ở đầu khung mở các khung thống kê (FormStatsPanel). */
import { type ReactElement } from 'react';
import { DEADLINE_STATE_FIELD_KEY, MANAGED_FORM_LIST_FIELDS, canDeleteForm, canReceiveForm, type ManagedFormSummary } from '@ulaw/shared';
import { ALL_FORMS_SOURCE, useFormStats } from '../../api/forms';
import { RefreshButton } from '../../components/RefreshButton';
import { Highlight } from '../../components/table/Highlight';
import { equalsFilterValue, toggleEqualsFilter, type TableField } from '../../components/table/tableTools';
import { useServerTable, useTableFilters } from '../../components/table/useServerTable';
import { useAuth } from '../../features/auth/useAuth';
import { ReceiveFormButton } from '../../features/receive/ReceiveFormButton';
import { DeleteFormButton } from '../form/DeleteFormButton';
import { EMPTY_TEXT, formatDateTime } from '../../lib/format';
import tableStyles from '../../components/table/table.module.css';
import profileStyles from '../profile/ProfilePage.module.css';
import { FORM_PAGE_SIZE, FormTable } from '../profile/FormTable';
import { FormStatsPanel, StatsButton, useFormStatsLayout } from './FormStatsPanel';
import styles from './FormsPage.module.css';

/** Tên bảng, để nhớ cách xem khi đi qua trang khác. */
const TABLE_ID = 'forms.all';

/**
 * Trang Quản lí đơn.
 * @returns  tiêu đề và bảng mọi đơn (đầu thẻ: nút Thống kê khi màn hình hẹp)
 */
export function FormsPage() {
  const { user, role } = useAuth();
  const statsQuery = useFormStats();
  const statsLayout = useFormStatsLayout();

  // Điều kiện lọc của bảng do trang giữ, để ô thống kê bấm được là lọc bảng (bắt đầu từ cách xem đã nhớ)
  const [filters, setFilters] = useTableFilters(TABLE_ID);
  const formsTable = useServerTable({
    tableId: TABLE_ID,
    source: ALL_FORMS_SOURCE,
    pageSize: FORM_PAGE_SIZE,
    filters,
    onFiltersChange: setFilters,
  });

  /**
   * Tự vẽ ô "Thời gian tiếp nhận" (nút Tiếp nhận cho đơn đang chờ).
   * @param field  cột
   * @param form   đơn của dòng
   * @param query  chữ đang tìm, để tô sáng
   * @returns      thẻ <td>; cột khác thì undefined (dùng cách vẽ mặc định)
   */
  const renderCell = (field: TableField<ManagedFormSummary>, form: ManagedFormSummary, query: string): ReactElement | undefined => {
    if (field.key === 'receivedAt') {
      return (
        <td key={field.key} className={tableStyles.numberCell}>
          {canReceiveForm(role, form.status) ? (
            <ReceiveFormButton code={form.code} className={styles.receiveButton} inRow />
          ) : form.receivedAt ? (
            <Highlight text={formatDateTime(form.receivedAt)} query={query} />
          ) : (
            <span className={tableStyles.dash}>{EMPTY_TEXT}</span>
          )}
        </td>
      );
    }
    return undefined;
  };

  const activeStatus = equalsFilterValue(filters, 'status');
  const activeFormTypeId = equalsFilterValue(filters, 'formType');
  const activeDeadlineState = equalsFilterValue(filters, DEADLINE_STATE_FIELD_KEY);

  return (
    <div className={profileStyles.page}>
      <FormStatsPanel
        layout={statsLayout}
        statsQuery={statsQuery}
        activeStatus={activeStatus}
        activeFormTypeId={activeFormTypeId}
        onToggleStatus={(status) => setFilters((rules) => toggleEqualsFilter(rules, 'status', status))}
        onToggleFormType={(formTypeId) => setFilters((rules) => toggleEqualsFilter(rules, 'formType', formTypeId))}
        activeDeadlineState={activeDeadlineState}
        onToggleDeadlineState={(state) => setFilters((rules) => toggleEqualsFilter(rules, DEADLINE_STATE_FIELD_KEY, state))}
      />
      <section className={`${profileStyles.card} ${profileStyles.tableCard}`} aria-labelledby="all-forms-title">
        <div className={profileStyles.sectionHead}>
          <div className={profileStyles.titleGroup}>
            <h1 id="all-forms-title" className={styles.title}>
              Quản lí đơn
            </h1>
            <RefreshButton query={formsTable.pageQuery} label="Quản lí đơn" size="small" />
          </div>
          <div className={profileStyles.headActions}>
            <StatsButton layout={statsLayout} active={Boolean(activeStatus ?? activeFormTypeId ?? activeDeadlineState)} />
          </div>
        </div>

        <FormTable
          table={formsTable}
          fields={MANAGED_FORM_LIST_FIELDS}
          searchPlaceholder="Tìm theo mã đơn, loại đơn, họ tên, CCCD, số điện thoại, email"
          searchLabel="Tìm đơn"
          emptyText="Chưa có đơn nào."
          groupStartKey="name"
          pageLabel="Quản lí đơn"
          renderCell={renderCell}
          renderRowActions={(form) =>
            canDeleteForm({ email: user.email, role }, form) ? <DeleteFormButton code={form.code} className={styles.rowDeleteButton} inRow /> : null
          }
        />
      </section>
    </div>
  );
}
