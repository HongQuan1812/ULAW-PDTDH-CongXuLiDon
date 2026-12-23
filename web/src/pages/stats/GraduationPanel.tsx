/* Tab Tốt nghiệp của trang Thống kê: Tỉ lệ tốt nghiệp theo năm nhập học, theo Bậc, Hình thức (không theo năm học).
   Nút Bảng | Biểu đồ, mở ra là Biểu đồ. Là khối duy nhất của tab nên không có khung.
   Biểu đồ cột chồng: mỗi năm nhập học một cột (cao = số SV), các phần trên xuống: tốt nghiệp sau ≤3 … 7+ năm (xanh đậm dần), thôi học (đỏ), chưa xác định (sọc xám).
   Cột rộng cố định, nhiều cột thì cuộn ngang, mở ra sát phải (khóa mới nhất); trục số SV đứng yên bên trái, co giãn theo các cột đang thấy.
   Rê chuột hoặc chạm (focus) một cột thì hiện số từng phần bên cạnh cột. Bảng: mỗi khóa một dòng, phần trăm từng phần, khóa chưa đủ số năm ghi —. */
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { GRADUATION_YEAR_GROUPS, type StatsCohort, type StatsGraduationQuery } from '@ulaw/shared';
import { useStatsGraduation } from '../../api/stats';
import { percentText } from '../../components/DonutChart';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { Segmented } from '../../components/Segmented';
import styles from './GraduationPanel.module.css';
import tableStyles from '../../components/table/table.module.css';
import statsTableStyles from './StatsTable.module.css';

/** Cách xem. */
type GraduationView = 'table' | 'chart';
const VIEW_OPTIONS = [
  ['table', 'Bảng'],
  ['chart', 'Biểu đồ'],
] as const satisfies readonly (readonly [GraduationView, string])[];

/** Một phần của cột / một cột của bảng. */
interface CohortPart {
  key: string;
  label: string;
  /** lớp CSS tô màu phần */
  colorClass: string;
  /** số SV của phần trong một khóa */
  countOf: (cohort: StatsCohort) => number;
  /** khóa phải học ít nhất chừng này năm mới có thể có phần này (tốt nghiệp sau n năm); null = luôn có */
  minYears: number | null;
}

/** Các phần, theo thứ tự trên xuống trong cột, trái qua phải ở chú thích và bảng. */
const COHORT_PARTS: CohortPart[] = [
  ...GRADUATION_YEAR_GROUPS.map((years, i) => ({
    key: `after${years}`,
    label: i === 0 ? `Sau ≤${years} năm` : i === GRADUATION_YEAR_GROUPS.length - 1 ? `Sau ${years}+ năm` : `Sau ${years} năm`,
    colorClass: styles[`grad${i + 1}`]!,
    countOf: (cohort: StatsCohort) => cohort.graduatedAfter[i]!,
    minYears: years,
  })),
  { key: 'dropped', label: 'Thôi học', colorClass: styles.dropped!, countOf: (cohort) => cohort.dropped, minYears: null },
  { key: 'undetermined', label: 'Chưa xác định', colorClass: styles.undetermined!, countOf: (cohort) => cohort.undetermined, minYears: null },
];

/** Dòng cách tính dưới biểu đồ / bảng. */
const GRADUATION_NOTE =
  'Số năm tính cả năm nhập học: khóa 2020 tốt nghiệp trong năm học 2023-2024 là tốt nghiệp sau 4 năm. ' +
  'Năm tốt nghiệp theo quyết định công nhận tốt nghiệp; không có quyết định thì theo trạng thái Tốt nghiệp. ' +
  'Chưa xác định: chưa có quyết định hay trạng thái tốt nghiệp, cũng không thôi học. Mỗi khóa cộng lại 100%.';

/** Bề ngang một cột và khoảng cách giữa hai cột, px (khớp GraduationPanel.module.css). */
const COLUMN_WIDTH = 40;
const COLUMN_GAP = 8;
const COLUMN_PITCH = COLUMN_WIDTH + COLUMN_GAP;

/**
 * Bề ngang hàng cột.
 * @param columnCount  số cột
 * @returns            px
 */
const columnsWidthOf = (columnCount: number) => columnCount * COLUMN_PITCH - COLUMN_GAP;

/**
 * Mép trái của một cột so với phần đang thấy của khung cuộn; ít cột thì hàng cột dồn sang phải (margin-left:auto).
 * @param scroller     khung cuộn
 * @param columnCount  số cột
 * @param index        thứ tự cột
 * @returns            px, âm khi cột đã cuộn qua bên trái
 */
function columnLeftOf(scroller: HTMLElement, columnCount: number, index: number): number {
  const leadingSpace = Math.max(0, scroller.clientWidth - columnsWidthOf(columnCount));
  return leadingSpace + index * COLUMN_PITCH - scroller.scrollLeft;
}

/**
 * Đỉnh trục số SV: số tròn (1, 2, 2,5, 5, 7,5 × 10ⁿ) nhỏ nhất không thấp hơn cột cao nhất.
 * @param highest  số SV của cột cao nhất đang thấy
 * @returns        đỉnh trục, ít nhất 10
 */
function axisTopOf(highest: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(highest, 10)));
  return [1, 2, 2.5, 5, 7.5, 10].map((factor) => factor * magnitude).find((top) => top >= highest) ?? 10 * magnitude;
}

/**
 * Khóa có thể có phần này chưa: tốt nghiệp sau n năm chỉ có khi khóa đã học tới năm thứ n.
 * @param cohort            khóa
 * @param part              phần
 * @param currentStartYear  năm bắt đầu của năm học đang học
 * @returns                 true nếu có thể có
 */
function partPossible(cohort: StatsCohort, part: CohortPart, currentStartYear: number): boolean {
  return part.minYears === null || cohort.enrollYear + part.minYears - 1 <= currentStartYear;
}

/**
 * Chú thích màu các phần.
 * @returns  danh sách chú thích
 */
function GraduationLegend() {
  return (
    <ul className={styles.legend}>
      {COHORT_PARTS.map((part) => (
        <li key={part.key}>
          <i className={`${styles.swatch} ${part.colorClass}`} aria-hidden="true" />
          {part.label}
        </li>
      ))}
    </ul>
  );
}

/**
 * Bảng: mỗi khóa một dòng, mới trên cùng.
 * @param cohorts           các khóa, cũ trước
 * @param currentStartYear  năm bắt đầu của năm học đang học
 * @returns                 bảng cuộn ngang khi hẹp
 */
function GraduationTable({ cohorts, currentStartYear }: { cohorts: StatsCohort[]; currentStartYear: number }) {
  return (
    <div className={`${tableStyles.tableScroll} ${statsTableStyles.tableFramed}`}>
      <table className={`${statsTableStyles.table} ${tableStyles.stickyFirst}`}>
        <thead>
          <tr>
            <th scope="col">Năm nhập học</th>
            <th scope="col">Số SV</th>
            {COHORT_PARTS.map((part) => (
              <th key={part.key} scope="col">
                {part.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...cohorts].reverse().map((cohort) => (
            <tr key={cohort.enrollYear}>
              <th scope="row">{cohort.enrollYear}</th>
              <td>{cohort.total.toLocaleString('vi-VN')}</td>
              {COHORT_PARTS.map((part) => (
                <td key={part.key}>
                  {partPossible(cohort, part, currentStartYear) ? percentText(cohort.total ? part.countOf(cohort) / cohort.total : 0) : '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Biểu đồ cột chồng, cuộn ngang, mở ra sát phải; trục co giãn theo các cột đang thấy.
 * @param cohorts  các khóa, cũ trước
 * @returns        trục + khung cuộn + chữ nổi của cột đang rê / chạm
 */
function GraduationChart({ cohorts }: { cohorts: StatsCohort[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [visibleRange, setVisibleRange] = useState<[number, number]>([0, cohorts.length - 1]);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  // Các cột đang thấy (kể cả thấy một phần), tính từ vị trí cuộn và bề ngang cố định của cột
  const measure = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const indexes = cohorts.map((_, index) => index);
    const visible = indexes.filter((index) => {
      const left = columnLeftOf(scroller, cohorts.length, index);
      return left + COLUMN_WIDTH > 0 && left < scroller.clientWidth;
    });
    const first = visible[0] ?? 0;
    const last = visible.at(-1) ?? cohorts.length - 1;
    setVisibleRange((current) => (current[0] === first && current[1] === last ? current : [first, last]));
  }, [cohorts.length]);

  // Mở ra (hoặc đổi Bậc, Hình thức) thì cuộn sát phải; đổi khổ màn hình thì đo lại
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollLeft = scroller.scrollWidth;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [cohorts, measure]);

  // Trục theo cột cao nhất đang thấy: cuộn tới cột cao hơn thì trục giãn
  const visibleTotals = cohorts.slice(visibleRange[0], visibleRange[1] + 1).map((cohort) => cohort.total);
  const axisTop = axisTopOf(Math.max(0, ...visibleTotals));
  const ticks = [axisTop, axisTop / 2, 0];

  // Chữ nổi: bên phải cột nếu cột ở nửa trái khung, không thì bên trái cột; màn hẹp không đủ chỗ thì giữ trong khối biểu đồ (đè lên cột)
  const hovered = hoveredIndex === null ? null : cohorts[hoveredIndex];
  useLayoutEffect(() => {
    const tooltip = tooltipRef.current;
    const scroller = scrollerRef.current;
    if (!tooltip || !scroller || hoveredIndex === null) return;
    const columnLeft = columnLeftOf(scroller, cohorts.length, hoveredIndex);
    const chartLeft = scroller.offsetLeft + columnLeft; // tính từ mép trái khối biểu đồ (gồm trục)
    const wanted = columnLeft + COLUMN_WIDTH / 2 < scroller.clientWidth / 2 ? chartLeft + COLUMN_WIDTH + 8 : chartLeft - 8 - tooltip.offsetWidth;
    const chartWidth = tooltip.offsetParent?.clientWidth ?? tooltip.offsetWidth;
    tooltip.style.left = `${Math.max(0, Math.min(wanted, chartWidth - tooltip.offsetWidth))}px`;
  }, [hoveredIndex, cohorts.length]);

  return (
    <div className={styles.chart}>
      {/* trục số SV, đứng yên khi cuộn */}
      <div className={styles.axis} aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} className={styles.tick} style={{ top: `${(1 - tick / axisTop) * 100}%` }}>
            {tick.toLocaleString('vi-VN')} SV
          </span>
        ))}
      </div>

      <div ref={scrollerRef} className={styles.scroller} onScroll={measure}>
        <div className={styles.columns} style={{ width: columnsWidthOf(cohorts.length) }}>
          {/* lưới ngang theo vạch trục */}
          {ticks.map((tick) => (
            <span key={tick} className={styles.gridLine} style={{ top: `${(1 - tick / axisTop) * 100}%` }} aria-hidden="true" />
          ))}

          {cohorts.map((cohort, index) => (
            <div
              key={cohort.enrollYear}
              className={`${styles.column} ${index === hoveredIndex ? styles.columnHovered : ''}`}
              role="img"
              tabIndex={0}
              aria-label={`Nhập học ${cohort.enrollYear}, ${cohort.total.toLocaleString('vi-VN')} SV: ${COHORT_PARTS.map((part) => `${part.label} ${part.countOf(cohort).toLocaleString('vi-VN')}`).join(', ')}`}
              onPointerEnter={() => setHoveredIndex(index)}
              onPointerLeave={() => setHoveredIndex(null)}
              onFocus={() => setHoveredIndex(index)}
              onBlur={() => setHoveredIndex(null)}
            >
              <span
                className={styles.bar}
                style={{
                  height: `${Math.min(100, (cohort.total / axisTop) * 100)}%`,
                }}
              >
                {COHORT_PARTS.map((part) => {
                  const count = part.countOf(cohort);
                  return count > 0 ? <span key={part.key} className={part.colorClass} style={{ flexGrow: count }} /> : null;
                })}
              </span>
            </div>
          ))}
        </div>

        {/* năm nhập học dưới từng cột, cuộn cùng cột */}
        <div className={styles.labels} style={{ width: columnsWidthOf(cohorts.length) }} aria-hidden="true">
          {cohorts.map((cohort) => (
            <span key={cohort.enrollYear}>{cohort.enrollYear}</span>
          ))}
        </div>
      </div>

      {hovered && (
        <div ref={tooltipRef} className={styles.tooltip} aria-hidden="true">
          <b>
            Nhập học {hovered.enrollYear} · {hovered.total.toLocaleString('vi-VN')} SV
          </b>
          {COHORT_PARTS.map((part) => (
            <span key={part.key} className={styles.tooltipRow}>
              <i className={`${styles.swatch} ${part.colorClass}`} />
              <span>{part.label}</span>
              <span className={styles.tooltipCount}>{part.countOf(hovered).toLocaleString('vi-VN')}</span>
              <b className={styles.tooltipPercent}>{percentText(hovered.total ? part.countOf(hovered) / hovered.total : 0)}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Tab Tốt nghiệp.
 * @param query  Bậc, Hình thức đang chọn
 * @returns      tên khối, nút Bảng | Biểu đồ, chú thích, biểu đồ hoặc bảng, dòng cách tính
 */
export function GraduationPanel({ query }: { query: StatsGraduationQuery }) {
  const graduationQuery = useStatsGraduation(query);
  const [view, setView] = useState<GraduationView>('chart');
  const data = graduationQuery.data;
  const loadError = loadErrorMessage(graduationQuery);
  if (!data) return loadError ? <LoadError message={loadError} /> : <p className={styles.muted}>Đang tải số liệu…</p>;

  const currentStartYear = Number(data.currentYear.slice(0, 4));
  return (
    <section className={styles.panel} aria-labelledby="graduation-title">
      <div className={styles.head}>
        <h3 id="graduation-title" className={styles.title}>
          Tỉ lệ tốt nghiệp theo năm nhập học
        </h3>
        <Segmented name="graduation-view" label="Cách xem" options={VIEW_OPTIONS} value={view} onChange={setView} />
      </div>

      {!data.cohorts.length ? (
        <p className={styles.muted}>Chưa có sinh viên của Bậc, Hình thức này.</p>
      ) : view === 'chart' ? (
        <>
          <GraduationLegend />
          <GraduationChart cohorts={data.cohorts} />
        </>
      ) : (
        <GraduationTable cohorts={data.cohorts} currentStartYear={currentStartYear} />
      )}

      <p className={styles.note}>{GRADUATION_NOTE}</p>
    </section>
  );
}
