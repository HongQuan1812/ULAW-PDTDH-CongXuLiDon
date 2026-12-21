/* Trang "Lịch học toàn trường" (#/lich-hoc-toan-truong), mọi vai trò: lịch mọi lớp học phần của một học kỳ,
   để sinh viên muốn chuyển lớp, chuyển ngành biết có lớp nào, học khi nào. Chỉ lịch học, không có lịch thi.
   Thẻ gồm: tên học kỳ đang xem + nút ↻, nút Danh sách / Lịch (như app Quản lý công việc), ô tìm, nút Lọc,
   rồi Danh sách (ClassList: nhóm theo môn) hoặc Lịch (ClassCalendar: tuần / tháng, chỉ các lớp đã tìm, lọc).
   Học kỳ chọn trong nút Lọc (điều kiện Học kỳ, mở bảng Lọc là có sẵn): mỗi lần chỉ tải một học kỳ từ máy chủ, nên lấy điều kiện
   "Học kỳ bằng …" đầu tiên (không tính điều kiện "không"); không có thì học kỳ đang học. Các điều kiện khác lọc ngay trên trình duyệt.
   Chưa tìm, chưa lọc gì (chỉ chọn Học kỳ cũng tính là chưa) thì không hiện lớp nào, chỉ có câu nhắc tìm, lọc: cả học kỳ có hàng nghìn lớp.
   Ô tìm, bộ lọc nhớ khi đi trang khác rồi quay lại; đổi học kỳ thì kì xem của Lịch về mặc định. */
import { useMemo, useState } from 'react';
import {
  SCHOOL_CLASS_FIELDS,
  activeFilterRules,
  filterOptionsOf,
  filterRows,
  termLabel,
  type SchoolClass,
  type SchoolTerm,
  type TableField,
} from '@ulaw/shared';
import { useSchoolClasses, useSchoolTerms } from '../../api/school-schedule';
import { PAGE_LABEL } from '../../app/paths';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import type { Period } from '../../components/PeriodNav';
import { RefreshButton } from '../../components/RefreshButton';
import { Segmented } from '../../components/Segmented';
import { TableToolbar } from '../../components/table/TableToolbar';
import { toListFilters } from '../../components/table/tableTools';
import { useRememberedSearch } from '../../components/table/useRememberedSearch';
import profileStyles from '../profile/ProfilePage.module.css';
import { ClassCalendar } from './ClassCalendar';
import { ClassList } from './ClassList';
import styles from './SchoolSchedulePage.module.css';

/** Hai cách xem. */
type ScheduleView = 'list' | 'calendar';
const VIEW_OPTIONS = [
  ['list', 'Danh sách'],
  ['calendar', 'Lịch'],
] as const;

/** Tên cột Học kỳ trong nút Lọc. */
const TERM_FIELD_KEY = 'term';

/**
 * Khóa của một học kỳ (giá trị lựa chọn Học kỳ trong nút Lọc).
 * @param term  học kỳ
 * @returns     vd '2026-2027/HK01'
 */
const termKey = (term: SchoolTerm) => `${term.schoolYear}/${term.term}`;

/**
 * Cột Học kỳ của nút Lọc: lựa chọn là các học kỳ có lịch. Chỉ để chọn học kỳ cần tải, không lọc dòng (lớp đã tải đều thuộc học kỳ đó),
 * nên không nằm trong SCHOOL_CLASS_FIELDS khi lọc.
 * @param terms  các học kỳ, mới trước
 * @returns      cột select
 */
const termFieldOf = (terms: readonly SchoolTerm[]): TableField<SchoolClass> => ({
  key: TERM_FIELD_KEY,
  label: 'Học kỳ',
  type: 'select',
  options: terms.map((term) => ({ value: termKey(term), label: termLabel(term) })),
  getValue: () => null,
});

/**
 * Trang Lịch học toàn trường.
 * @returns  trang: tên trang, câu giới thiệu, thẻ lịch
 */
export function SchoolSchedulePage() {
  const termsQuery = useSchoolTerms();
  const terms = termsQuery.data?.terms;
  const { query, setQuery, filters, setFilters } = useRememberedSearch('schoolSchedule');
  const listFilters = useMemo(() => toListFilters(filters), [filters]);

  // Học kỳ đang xem: điều kiện "Học kỳ bằng …" đầu tiên trong nút Lọc; không có (hoặc học kỳ đó không còn) thì học kỳ đang học, không có thì học kỳ mới nhất
  const chosenTermKey = activeFilterRules(listFilters).find((rule) => rule.fieldKey === TERM_FIELD_KEY && !rule.negate)?.value;
  const term = terms?.find((candidate) => termKey(candidate) === chosenTermKey) ?? termsQuery.data?.currentTerm ?? terms?.[0] ?? null;
  const classesQuery = useSchoolClasses(term);
  const classes = classesQuery.data?.classes;

  // Cách xem; kì xem của Lịch gắn với học kỳ (đổi học kỳ thì về mặc định)
  const [view, setView] = useState<ScheduleView>('list');
  const [periodChoice, setPeriodChoice] = useState<{ termKey: string; period: Period } | null>(null);
  const period = term && periodChoice?.termKey === termKey(term) ? periodChoice.period : null;

  // Cột của nút Lọc: Học kỳ đứng đầu, rồi các cột lọc lớp
  const toolbarFields = useMemo(() => [termFieldOf(terms ?? []), ...SCHOOL_CLASS_FIELDS], [terms]);

  // Lớp khớp ô tìm, bộ lọc (điều kiện Học kỳ không có trong SCHOOL_CLASS_FIELDS nên bỏ qua); lựa chọn lọc lấy từ mọi lớp của học kỳ
  const allClasses = useMemo(() => classes ?? [], [classes]);
  const shownClasses = useMemo(() => filterRows(allClasses, SCHOOL_CLASS_FIELDS, query, listFilters), [allClasses, query, listFilters]);
  const filterOptions = useMemo(() => filterOptionsOf(SCHOOL_CLASS_FIELDS, allClasses), [allClasses]);

  // Đã tìm hoặc lọc gì chưa: điều kiện Học kỳ chỉ chọn học kỳ cần tải nên không tính
  const hasSearch = query.trim() !== '' || activeFilterRules(listFilters).some((rule) => rule.fieldKey !== TERM_FIELD_KEY);

  const loadError = loadErrorMessage(termsQuery) ?? loadErrorMessage(classesQuery);

  return (
    <div className={profileStyles.page}>
      <section className={`${profileStyles.card} ${profileStyles.tableCard}`} aria-labelledby="school-schedule-term">
        {/* đầu thẻ: học kỳ đang xem + ↻ bên trái, Danh sách / Lịch bên phải */}
        <div className={profileStyles.sectionHead}>
          <div className={profileStyles.titleGroup}>
            <h2 id="school-schedule-term">{term ? termLabel(term) : PAGE_LABEL.schoolSchedule}</h2>
            <RefreshButton query={classesQuery} label="Lịch học toàn trường" size="small" onRefresh={() => void termsQuery.refetch()} />
          </div>
          <div className={styles.viewSwitch}>
            <Segmented name="school-schedule-view" label="Cách xem" options={VIEW_OPTIONS} value={view} onChange={setView} />
          </div>
        </div>

        <TableToolbar
          fields={toolbarFields}
          filterOptions={filterOptions}
          query={query}
          onQueryChange={setQuery}
          searchPlaceholder="Tìm theo môn, lớp, giảng viên, phòng"
          searchLabel="Tìm lớp học phần"
          filters={filters}
          onFiltersChange={setFilters}
          defaultFilterKey={TERM_FIELD_KEY}
        />

        {/* phần thân: đang tải / lỗi, câu nhắc khi chưa tìm, lọc, hoặc Danh sách / Lịch */}
        {!classes || !term ? (
          <div className={styles.body}>
            {loadError ? (
              <LoadError message={loadError} />
            ) : (
              <p className={profileStyles.muted}>{termsQuery.data && !term ? 'Chưa có lịch học nào.' : 'Đang tải lịch học…'}</p>
            )}
          </div>
        ) : !hasSearch ? (
          <div className={styles.body}>
            <p className={styles.empty}>Hãy sử dụng ô tìm hoặc bộ lọc để tìm thứ bạn muốn.</p>
          </div>
        ) : (
          // dạng Lịch: khung lịch tự cách viền thẻ (như trang Lịch học), phần thân không cách thêm
          <div className={view === 'list' ? styles.body : styles.calendarBody}>
            {view === 'list' ? (
              <ClassList key={termKey(term)} classes={shownClasses} />
            ) : (
              <ClassCalendar
                term={term}
                allClasses={allClasses}
                classes={shownClasses}
                period={period}
                onPeriodChange={(nextPeriod) => setPeriodChoice({ termKey: termKey(term), period: nextPeriod })}
              />
            )}
          </div>
        )}
      </section>
    </div>
  );
}
