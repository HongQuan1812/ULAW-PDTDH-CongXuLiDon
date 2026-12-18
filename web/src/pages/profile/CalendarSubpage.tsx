/* Khung chung của trang con dạng lịch (Lịch học, Lịch thi) ở trang thông tin cá nhân / trang xem người khác:
   nút quay lại trang thông tin, thẻ gồm tiêu đề + nút ↻, ô tìm, nút Lọc, câu ghi chú (nếu có) và lịch Năm / Tháng / Tuần (features/calendar).
   Tải một lần mọi học kỳ; tìm, lọc, đổi kì xem làm ở trình duyệt. Ô tìm, bộ lọc nhớ khi đi trang khác rồi quay lại; kì xem mỗi lần mở trang về kì mặc định. */
import { useMemo, useState, type ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { filterOptionsOf, filterRows, type TableField } from '@ulaw/shared';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import type { Period } from '../../components/PeriodNav';
import { RefreshButton } from '../../components/RefreshButton';
import { TableToolbar } from '../../components/table/TableToolbar';
import { readTableState, saveTableState } from '../../components/table/tableStateStore';
import { createFilterGroup, toListFilters, type FilterGroup } from '../../components/table/tableTools';
import { ScheduleCalendar, type CalendarEntry, type CalendarEntryText, type CalendarUnit } from '../../features/calendar/ScheduleCalendar';
import { subjectColors, type SubjectColorOf } from '../../features/calendar/subjectColors';
import { ProfileSubpageLayout } from './ProfileGallery';
import styles from './ProfilePage.module.css';

interface CalendarSubpageProps<Entry extends CalendarEntry> {
  /** tiêu đề thẻ, vd 'Lịch học' */
  title: string;
  /** lần tải dữ liệu (cho nút ↻, báo lỗi) */
  query: UseQueryResult<unknown>;
  /** mọi buổi học / ca thi; undefined = chưa tải xong */
  entries: readonly Entry[] | undefined;
  /** các cột để tìm, lọc */
  fields: readonly TableField<Entry>[];
  /** chữ trên khối lịch */
  textOf: (entry: Entry) => CalendarEntryText;
  /** tên một khối khi đếm, khi báo trống */
  unit: CalendarUnit;
  /** chữ ô tìm, vd 'Tìm buổi học' */
  searchLabel: string;
  /** màu môn; bỏ trống thì gán theo entries (subjectColors) */
  colorOf?: SubjectColorOf;
  /** câu ghi chú trên lịch (vd lịch thi dự kiến) */
  notice?: ReactNode;
  /** kì xem khi mở trang, vd tuần hiện tại */
  defaultPeriod: Period;
  /** đường dẫn, tên trang thông tin để quay lại */
  profilePath: string;
  profileLabel: string;
  /** tên riêng để nhớ ô tìm, bộ lọc */
  tableId: string;
}

/**
 * Trang con dạng lịch.
 * @param props  xem CalendarSubpageProps
 * @returns      trang
 */
export function CalendarSubpage<Entry extends CalendarEntry>({
  title,
  query: dataQuery,
  entries,
  fields,
  textOf,
  unit,
  searchLabel,
  colorOf: givenColorOf,
  notice,
  defaultPeriod,
  profilePath,
  profileLabel,
  tableId,
}: CalendarSubpageProps<Entry>) {
  const allEntries = useMemo(() => entries ?? [], [entries]);

  // Ô tìm, bộ lọc: nhớ khi đi trang khác rồi quay lại (như các bảng); kì xem: chưa đổi thì theo defaultPeriod
  const [saved] = useState(() => readTableState(tableId));
  const [query, setQueryState] = useState(saved?.query ?? '');
  const [filters, setFiltersState] = useState<FilterGroup>(() => saved?.filters ?? createFilterGroup());
  const remember = (nextQuery: string, nextFilters: FilterGroup) => saveTableState(tableId, { query: nextQuery, sorting: [], filters: nextFilters, pageIndex: 0 });
  const setQuery = (nextQuery: string) => {
    setQueryState(nextQuery);
    remember(nextQuery, filters);
  };
  const setFilters = (nextFilters: FilterGroup) => {
    setFiltersState(nextFilters);
    remember(query, nextFilters);
  };
  const [chosenPeriod, setPeriod] = useState<Period | null>(null);

  // Khối khớp ô tìm, bộ lọc; lựa chọn lọc và màu môn lấy từ mọi khối (không đổi theo bộ lọc)
  const shownEntries = useMemo(() => filterRows(allEntries, fields, query, toListFilters(filters)), [allEntries, fields, query, filters]);
  const filterOptions = useMemo(() => filterOptionsOf(fields, allEntries), [fields, allEntries]);
  const ownColorOf = useMemo(() => subjectColors(allEntries), [allEntries]);
  const colorOf = givenColorOf ?? ownColorOf;
  const loadError = loadErrorMessage(dataQuery);
  const titleId = `${tableId}-title`;

  return (
    <ProfileSubpageLayout profilePath={profilePath} profileLabel={profileLabel}>
      <section className={`${styles.card} ${styles.tableCard}`} aria-labelledby={titleId}>
        <div className={styles.sectionHead}>
          <div className={styles.titleGroup}>
            <h1 id={titleId}>{title}</h1>
            <RefreshButton query={dataQuery} label={title} size="small" />
          </div>
        </div>
        <TableToolbar
          fields={fields}
          filterOptions={filterOptions}
          query={query}
          onQueryChange={setQuery}
          searchPlaceholder="Tìm theo môn, lớp học phần, phòng"
          searchLabel={searchLabel}
          filters={filters}
          onFiltersChange={setFilters}
          defaultFilterKey="term"
        />
        {notice && <div className={styles.calendarNotice}>{notice}</div>}
        {entries ? (
          <ScheduleCalendar
            sessions={shownEntries}
            textOf={textOf}
            unit={unit}
            colorOf={colorOf}
            period={chosenPeriod ?? defaultPeriod}
            onPeriodChange={setPeriod}
          />
        ) : (
          <div className={styles.scheduleState}>{loadError ? <LoadError message={loadError} /> : <p className={styles.muted}>Đang tải {title.toLowerCase()}…</p>}</div>
        )}
      </section>
    </ProfileSubpageLayout>
  );
}
