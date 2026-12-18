/* Trang con "Lịch học" của trang thông tin cá nhân (#/thong-tin-ca-nhan/lich-hoc) hoặc của trang xem người khác (#/ho-so/<id>/lich-hoc),
   mở từ thẻ Lịch học: lịch theo MSSV chính của người đó. Xem người khác cần quyền viewApplicant (cán bộ, Admin).
   Thẻ gồm ô tìm (môn, lớp học phần, phòng…), nút Lọc (Học kỳ, Môn học, Lớp học phần, Phòng, Ngày học) và lịch (features/calendar).
   Lịch tải một lần mọi học kỳ; tìm, lọc, đổi kì xem làm ở trình duyệt. Mở trang là xem tuần hiện tại; ô tìm, bộ lọc nhớ khi đi trang khác rồi quay lại. */
import { useMemo, useState } from 'react';
import { SCHEDULE_FIELDS, filterOptionsOf, filterRows, vietnamNow, type ClassSession } from '@ulaw/shared';
import { useParams } from 'react-router';
import { useScheduleOf } from '../../api/schedule';
import { PAGE_LABEL, PAGE_PATH, PERSON_PROFILE_LABEL, PROFILE_SUBPAGE_LABEL, personProfilePath } from '../../app/paths';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import type { Period } from '../../components/PeriodNav';
import { RefreshButton } from '../../components/RefreshButton';
import { TableToolbar } from '../../components/table/TableToolbar';
import { readTableState, saveTableState } from '../../components/table/tableStateStore';
import { createFilterGroup, toListFilters, type FilterGroup } from '../../components/table/tableTools';
import { ScheduleCalendar } from '../../features/calendar/ScheduleCalendar';
import { subjectColors } from '../../features/calendar/subjectColors';
import { ProfileSubpageLayout } from './ProfileGallery';
import styles from './ProfilePage.module.css';


/** Chưa tải xong thì chưa có buổi học nào. */
const NO_SESSIONS: ClassSession[] = [];

/**
 * Trang Lịch học của mình.
 * @returns  trang: nút quay lại, thẻ Lịch học
 */
export function MySchedulePage() {
  return <SchedulePage profilePath={PAGE_PATH.profile} profileLabel={PAGE_LABEL.profile} tableId="profile.schedule" />;
}

/**
 * Trang Lịch học của người trong đường dẫn.
 * @returns  trang: nút quay lại, thẻ Lịch học
 */
export function PersonSchedulePage() {
  const { userId = '' } = useParams();
  return <SchedulePage userId={userId} profilePath={personProfilePath(userId)} profileLabel={PERSON_PROFILE_LABEL} tableId="person.schedule" />;
}

/**
 * Trang Lịch học: nút quay lại trang thông tin, thẻ Lịch học (ô tìm, lọc, lịch).
 * @param userId        id người đang xem; bỏ trống = của mình
 * @param profilePath   đường dẫn trang thông tin để quay lại
 * @param profileLabel  tên trang thông tin trên nút quay lại
 * @param tableId       tên riêng để nhớ ô tìm, bộ lọc
 * @returns             trang
 */
function SchedulePage({ userId, profilePath, profileLabel, tableId }: { userId?: string; profilePath: string; profileLabel: string; tableId: string }) {
  const scheduleQuery = useScheduleOf(userId);
  const sessions = scheduleQuery.data?.sessions ?? NO_SESSIONS;

  // Ô tìm, bộ lọc: nhớ khi đi trang khác rồi quay lại (như các bảng); kì xem luôn bắt đầu ở tuần hiện tại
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
  const [period, setPeriod] = useState<Period>(() => ({ view: 'week', date: vietnamNow().slice(0, 10) }));

  // Buổi học khớp ô tìm, bộ lọc; lựa chọn lọc và màu môn lấy từ mọi buổi học (không đổi theo bộ lọc)
  const shownSessions = useMemo(() => filterRows(sessions, SCHEDULE_FIELDS, query, toListFilters(filters)), [sessions, query, filters]);
  const filterOptions = useMemo(() => filterOptionsOf(SCHEDULE_FIELDS, sessions), [sessions]);
  const colorOf = useMemo(() => subjectColors(sessions), [sessions]);
  const loadError = loadErrorMessage(scheduleQuery);

  return (
    <ProfileSubpageLayout profilePath={profilePath} profileLabel={profileLabel}>
      <section className={`${styles.card} ${styles.tableCard}`} aria-labelledby="schedule-title">
        <div className={styles.sectionHead}>
          <div className={styles.titleGroup}>
            <h1 id="schedule-title">{PROFILE_SUBPAGE_LABEL.schedule}</h1>
            <RefreshButton query={scheduleQuery} label={PROFILE_SUBPAGE_LABEL.schedule} size="small" />
          </div>
        </div>
        <TableToolbar
          fields={SCHEDULE_FIELDS}
          filterOptions={filterOptions}
          query={query}
          onQueryChange={setQuery}
          searchPlaceholder="Tìm theo môn, lớp học phần, phòng"
          searchLabel="Tìm buổi học"
          filters={filters}
          onFiltersChange={setFilters}
          defaultFilterKey="term"
        />
        {scheduleQuery.data ? (
          <ScheduleCalendar
            sessions={shownSessions}
            colorOf={colorOf}
            period={period}
            onPeriodChange={setPeriod}
          />
        ) : (
          <div className={styles.scheduleState}>{loadError ? <LoadError message={loadError} /> : <p className={styles.muted}>Đang tải lịch học…</p>}</div>
        )}
      </section>
    </ProfileSubpageLayout>
  );
}
