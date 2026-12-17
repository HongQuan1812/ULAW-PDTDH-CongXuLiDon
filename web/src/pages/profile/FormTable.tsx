/* Bảng đơn dùng chung cho mục "Đơn đã nộp", "Đơn phụ trách" và trang Quản lí đơn
   cùng các cột thông tin đơn, tìm kiếm / Sắp xếp / Lọc,
   phân trang ở máy chủ (trạng thái do useServerTable giữ); bấm một dòng để mở trang chi tiết đơn.
   Nút › đầu dòng (và nút mở / đóng tất cả ở tiêu đề) sổ xuống phần xem nhanh ngay trong bảng (QuickView). */
import { Fragment, useMemo, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { DEADLINE_STATE_FIELD_KEY, NOTE_COUNT_FIELD_KEY, can, type DeadlineState, type FormSummary } from '@ulaw/shared';
import { formFlashKey, formPath, PAGE_LABEL, type FormPageState } from '../../app/paths';
import { DeadlinePill, StatusPill } from '../../components/StatusPill';
import { LoadError } from '../../components/LoadError';
import { HeaderCell } from '../../components/table/HeaderCell';
import { Highlight } from '../../components/table/Highlight';
import { Pager } from '../../components/table/Pager';
import { TableToolbar } from '../../components/table/TableToolbar';
import { displayText, type TableField } from '../../components/table/tableTools';
import type { ServerTable } from '../../components/table/useServerTable';
import { useAuth } from '../../features/auth/useAuth';
import { NoteCountButton } from '../../features/form-notes/NoteCountButton';
import { FLASH_CLASS, useFlashing } from '../../lib/flash';
import { EMPTY_TEXT, formatDate } from '../../lib/format';
import tableStyles from '../../components/table/table.module.css';
import { QuickView } from './QuickView';
import quickStyles from './QuickView.module.css';

/** Số đơn mỗi trang (cũng là số đơn mỗi lần tải). */
export const FORM_PAGE_SIZE = 8;

interface FormTableProps<Row extends FormSummary> {
  /** Trạng thái và dữ liệu của bảng, từ useServerTable */
  table: ServerTable<Row>;
  /** Các cột: FORM_LIST_FIELDS, hoặc bảng cột có thêm cột phía sau (vd Người tiếp nhận). Khai báo ngoài component.
      Cột Ghi chú (NOTE_COUNT_FIELD_KEY) chỉ hiện khi người xem có quyền internalNotes */
  fields: readonly TableField<Row>[];
  /** Tùy chọn: các đơn cần vẽ thay cho table.rows (vd đã thay CCCD che bằng số đầy đủ) */
  rows?: readonly Row[];
  /** Gợi ý trong ô tìm kiếm */
  searchPlaceholder: string;
  /** Tên ô tìm kiếm cho trình đọc màn hình */
  searchLabel: string;
  /** Câu hiện khi chưa có đơn nào (không tính lúc đang tìm, lọc) */
  emptyText: string;
  /** Cột mở đầu nhóm cột bên phải, có đường kẻ dọc ngăn cách (như trang Quản lí đơn), vd 'receiver' */
  groupStartKey?: string;
  /** Tên trang này trong nút quay lại của trang đơn ("‹ Quay lại …"); bỏ trống = Thông tin cá nhân */
  pageLabel?: string;
  /** Tự vẽ ô của một số cột (vd nút Tiếp nhận); trả về thẻ <td> có key, hoặc undefined để dùng cách vẽ mặc định */
  renderCell?: (field: TableField<Row>, form: Row, query: string) => ReactElement | undefined;
  /** Tùy chọn: nút riêng của một dòng (vd Xóa đơn), đặt trước chữ "Chi tiết ›" ở cột cuối; không có thì trả về null */
  renderRowActions?: (form: Row) => ReactNode;
}

/** Cột chữ cần rộng hơn (min-width 200px): Loại đơn, Họ và tên */
const WIDE_TEXT_KEYS = new Set(['formType', 'name']);

/**
 * Thanh công cụ, bảng và phân trang của một bảng đơn (phần dưới tiêu đề của mục).
 * Đang chờ trang mới thì trang cũ mờ đi, không bấm được, có vạch tải ở mép trên bảng.
 * @param props  xem FormTableProps
 * @returns      thanh công cụ, bảng, thanh phân trang
 */
export function FormTable<Row extends FormSummary>({
  table,
  fields: allFields,
  rows,
  searchPlaceholder,
  searchLabel,
  emptyText,
  groupStartKey,
  pageLabel = PAGE_LABEL.profile,
  renderCell: renderCustomCell,
  renderRowActions,
}: FormTableProps<Row>) {
  const navigate = useNavigate();
  const { role } = useAuth();
  // Tô sáng theo chữ đã gửi lên máy chủ (ứng với các dòng đang hiện), không theo chữ đang gõ dở
  const { searchText: query, sorting, filters, hasCriteria, isPageLoading } = table;
  const pageRows = rows ?? table.rows;

  // Cột Ghi chú (số ghi chú nội bộ) chỉ dành cho người có quyền internalNotes: không có quyền thì bỏ khỏi bảng, Sắp xếp, Lọc
  const notesAllowed = can(role, 'internalNotes');
  const fields = useMemo(() => (notesAllowed ? allFields : allFields.filter((field) => field.key !== NOTE_COUNT_FIELD_KEY)), [allFields, notesAllowed]);
  const columnCount = fields.length + 2;

  // Các đơn đang mở xem nhanh (theo mã đơn)
  const [openCodes, setOpenCodes] = useState<ReadonlySet<string>>(new Set());
  const allOpen = pageRows.length > 0 && pageRows.every((form) => openCodes.has(form.code));
  /** Mở / đóng xem nhanh của một đơn. */
  const toggleOpen = (code: string) =>
    setOpenCodes((previous) => {
      const next = new Set(previous);
      if (!next.delete(code)) next.add(code);
      return next;
    });
  /** Mở tất cả đơn của trang đang xem; đang mở hết thì đóng hết. */
  const toggleAll = () =>
    setOpenCodes((previous) => {
      const next = new Set(previous);
      pageRows.forEach((form) => (allOpen ? next.delete(form.code) : next.add(form.code)));
      return next;
    });
  const groupClass = (key: string) => (key === groupStartKey ? tableStyles.groupStart : '');

  /**
   * Ô tiêu đề của một cột (bấm để sắp xếp, lọc).
   * @param field  cột
   * @returns      thẻ <th>
   */
  const renderHeaderCell = (field: TableField<Row>) => (
    <HeaderCell
      key={field.key}
      field={field}
      sorting={sorting}
      filters={filters}
      className={`${groupClass(field.key)} ${field.key === NOTE_COUNT_FIELD_KEY ? tableStyles.noteHead : ''}`}
    />
  );

  // Bấm dòng hoặc nhấn Enter khi dòng đang được chọn: mở trang chi tiết đơn (trang đó có nút "‹ Quay lại <pageLabel>")
  const openForm = (code: string, openNotes = false) =>
    navigate(formPath(code), { state: { previousPageLabel: pageLabel, openNotes } satisfies FormPageState });
  const openOnEnter = (event: KeyboardEvent<HTMLTableRowElement>, code: string) => {
    if (event.target !== event.currentTarget || event.key !== 'Enter') return;
    event.preventDefault();
    openForm(code);
  };

  /**
   * Một ô của dòng: 4 cột thông tin đơn và cột Tình trạng hạn có cách hiện riêng; cột thêm hiện chữ, ô trống ghi "—".
   * @param field  cột
   * @param form   đơn của dòng
   * @returns      thẻ <td>
   */
  const renderCell = (field: TableField<Row>, form: Row) => {
    const customCell = renderCustomCell?.(field, form, query);
    if (customCell) return customCell;
    if (field.key === NOTE_COUNT_FIELD_KEY) {
      return (
        <td key={field.key} className={tableStyles.noteCell}>
          <NoteCountButton code={form.code} count={Number(field.getValue(form))} onOpen={() => openForm(form.code, true)} />
        </td>
      );
    }
    if (field.key === 'code') {
      return (
        <td key={field.key} className={tableStyles.codeCell}>
          <Highlight text={form.code} query={query} />
        </td>
      );
    }
    if (field.key === 'submittedAt') {
      return (
        <td key={field.key} className={tableStyles.numberCell}>
          <Highlight text={formatDate(form.submittedAt)} query={query} />
        </td>
      );
    }
    if (field.key === 'status') {
      return (
        <td key={field.key}>
          <StatusPill status={form.status} query={query} />
        </td>
      );
    }
    if (field.key === DEADLINE_STATE_FIELD_KEY) {
      return (
        <td key={field.key}>
          <DeadlinePill state={field.getValue(form) as DeadlineState} query={query} />
        </td>
      );
    }
    const text = displayText(field, form);
    return (
      <td key={field.key} className={`${field.key === 'formType' ? '' : tableStyles.nameCell} ${groupClass(field.key)}`}>
        {text ? (
          <span className={`${tableStyles.wrapText} ${WIDE_TEXT_KEYS.has(field.key) ? tableStyles.wideText : ''}`}>
            <Highlight text={text} query={query} />
          </span>
        ) : (
          <span className={tableStyles.dash}>{EMPTY_TEXT}</span>
        )}
      </td>
    );
  };

  return (
    <>
      <TableToolbar
        fields={fields}
        filterOptions={table.filterOptions}
        query={table.query}
        onQueryChange={table.setQuery}
        searchPlaceholder={searchPlaceholder}
        searchLabel={searchLabel}
        sorting={sorting}
        onSortingChange={table.setSorting}
        defaultSortNote="Bảng đang xếp đơn mới nộp lên trên."
        filters={filters}
        onFiltersChange={table.setFilters}
        defaultFilterKey="status"
      />

      <div className={`${tableStyles.tableWrap} ${isPageLoading ? tableStyles.pageLoading : ''}`}>
        <table className={tableStyles.table} aria-busy={isPageLoading}>
          <thead>
            <tr>
              <th className={quickStyles.expandCell}>
                <button
                  type="button"
                  className={`${quickStyles.expand} ${allOpen ? quickStyles.open : ''}`}
                  aria-expanded={allOpen}
                  aria-label={allOpen ? 'Đóng xem nhanh tất cả đơn' : 'Mở xem nhanh tất cả đơn'}
                  title="Mở / đóng tất cả"
                  disabled={pageRows.length === 0}
                  onClick={toggleAll}
                >
                  ›
                </button>
              </th>
              {fields.map(renderHeaderCell)}
              <th>
                <span className="sr-only">Mở đơn</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {table.isFirstLoad ? (
              <MessageRow columnCount={columnCount} text="Đang tải danh sách đơn…" />
            ) : table.errorMessage ? (
              <tr>
                <td colSpan={columnCount} className={tableStyles.messageCell}>
                  <LoadError message={table.errorMessage} />
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <MessageRow columnCount={columnCount} text={hasCriteria ? 'Không có đơn nào khớp điều kiện tìm kiếm và bộ lọc.' : emptyText} />
            ) : (
              pageRows.map((form) => {
                const isOpen = openCodes.has(form.code);
                return (
                  <Fragment key={form.code}>
                    <FormRow code={form.code} onOpen={() => openForm(form.code)} onKeyDown={(event) => openOnEnter(event, form.code)}>
                      <td className={quickStyles.expandCell}>
                        <button
                          type="button"
                          className={`${quickStyles.expand} ${isOpen ? quickStyles.open : ''}`}
                          aria-expanded={isOpen}
                          aria-label={`Xem nhanh đơn ${form.code}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleOpen(form.code);
                          }}
                        >
                          ›
                        </button>
                      </td>
                      {fields.map((field) => renderCell(field, form))}
                      <td className={tableStyles.goCell}>
                        <span className={tableStyles.goGroup}>
                          {renderRowActions?.(form)}
                          <span className={tableStyles.goLabel}>Chi tiết ›</span>
                        </span>
                      </td>
                    </FormRow>
                    {isOpen && (
                      <tr>
                        <td className={quickStyles.detailCell} />
                        <td colSpan={columnCount - 1} className={quickStyles.detailCell}>
                          <QuickView code={form.code} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Pager
        pageIndex={table.pageIndex}
        pageCount={table.pageCount}
        pageSize={table.pageSize}
        total={table.total}
        unit="đơn"
        onPageChange={table.setPageIndex}
        loading={isPageLoading}
      />
    </>
  );
}

/**
 * Dòng của một đơn (bấm để mở): rời trang chi tiết của đơn này thì dòng cuộn vào tầm nhìn và chớp lên.
 * @param code       mã đơn
 * @param onOpen     mở trang chi tiết đơn
 * @param onKeyDown  phím trên dòng (Enter để mở)
 * @param children   các ô của dòng
 * @returns          thẻ <tr>
 */
function FormRow({
  code,
  onOpen,
  onKeyDown,
  children,
}: {
  code: string;
  onOpen: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => void;
  children: ReactNode;
}) {
  const rowRef = useRef<HTMLTableRowElement>(null);
  const flashing = useFlashing(formFlashKey(code), rowRef);
  return (
    <tr ref={rowRef} className={`${tableStyles.rowLink} ${flashing ? FLASH_CLASS : ''}`} tabIndex={0} onClick={onOpen} onKeyDown={onKeyDown}>
      {children}
    </tr>
  );
}

/**
 * Một dòng chữ chiếm cả bề ngang bảng: đang tải, hoặc không có đơn.
 * @param columnCount  số cột của bảng
 * @param text         câu cần hiện
 * @returns            thẻ <tr>
 */
function MessageRow({ columnCount, text }: { columnCount: number; text: string }) {
  return (
    <tr>
      <td colSpan={columnCount} className={tableStyles.messageCell}>
        {text}
      </td>
    </tr>
  );
}
