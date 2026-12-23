/* Thẻ chỉ số của trang Thống kê: tên đầy đủ · số của năm đang chọn · so với năm trước · cột nhỏ các năm · dòng cách tính.
   So với năm trước: màu theo tốt / xấu chứ không theo tăng / giảm (card.better): tốt xanh, xấu đỏ, không tốt không xấu xám.
   Cột nhỏ: năm đang chọn bên phải cùng (tô đậm) và các năm liền trước; bấm cột để đổi năm của cả trang.
   Thẻ chiếm 4 dòng của lưới cha (subgrid) để các thẻ cạnh nhau thẳng hàng tên, số, cột, cách tính dù có thẻ xuống dòng. */
import { previousSchoolYear, type StatBetter, type StatCard as StatCardData, type StatFormat } from '@ulaw/shared';
import styles from './StatsPage.module.css';

/** Câu hiện thay số khi năm đang chọn không có số liệu, nếu thẻ không ghi câu riêng. */
const DEFAULT_MISSING_TEXT = 'Chưa có số liệu';

/**
 * Ghi một số theo cách ghi của thẻ.
 * @param value   số
 * @param format  count: 1.234 · decimal: 52,4 · percent: 12,3% · days: 4,2 ngày
 * @returns       chữ để hiện
 */
export function formatStatValue(value: number, format: StatFormat): string {
  const text = value.toLocaleString('vi-VN', { maximumFractionDigits: format === 'count' ? 0 : 1 });
  if (format === 'percent') return `${text}%`;
  if (format === 'days') return `${text} ngày`;
  return text;
}

/**
 * Số ghi trên đầu cột nhỏ: như số lớn của thẻ nhưng bỏ chữ "ngày" cho vừa cột.
 * @param value   số của năm, null khi năm đó không có số liệu
 * @param format  cách ghi số của thẻ
 * @returns       vd '24.840', '12,3%', '4,2'; '–' khi không có số liệu
 */
function formatBarValue(value: number | null, format: StatFormat): string {
  if (value == null) return '–';
  return formatStatValue(value, format === 'days' ? 'decimal' : format);
}

/** Mũi tên trước câu so với năm trước. */
export const CHANGE_ARROW = { up: '▲ ', down: '▼ ', same: '' } as const;

/**
 * Câu so với năm trước: số đếm, số thập phân, số ngày so theo phần trăm thay đổi; tỉ lệ so theo điểm phần trăm.
 * @param current   số năm đang chọn
 * @param previous  số năm trước
 * @param format    cách ghi số của thẻ
 * @returns         direction: up / down / same · text: vd '5,2%' hoặc '1,3 điểm %'; null nếu không so được (năm trước không có hoặc bằng 0)
 */
export function changeOf(current: number, previous: number, format: StatFormat): { direction: 'up' | 'down' | 'same'; text: string } | null {
  if (format !== 'percent' && previous === 0) return null;
  const difference = format === 'percent' ? current - previous : ((current - previous) / previous) * 100;
  const rounded = Math.round(Math.abs(difference) * 10) / 10;
  const direction = rounded === 0 ? 'same' : difference > 0 ? 'up' : 'down';
  const amount = rounded.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  return { direction, text: format === 'percent' ? `${amount} điểm %` : `${amount}%` };
}

/**
 * Câu so với năm trước để hiện ra, dùng chung cho thẻ chỉ số và bảng Theo ngành.
 * @param change  kết quả changeOf
 * @returns       vd '▲ 5,2% so với năm trước' · 'Bằng năm trước'
 */
export function changeSentence(change: { direction: 'up' | 'down' | 'same'; text: string }): string {
  return change.direction === 'same' ? 'Bằng năm trước' : `${CHANGE_ARROW[change.direction]}${change.text} so với năm trước`;
}

/**
 * Màu của câu so với năm trước: tăng / giảm là tốt hay xấu tùy thẻ.
 * @param direction  up / down / same
 * @param better     higher: tăng là tốt · lower: giảm là tốt · neither: không tốt không xấu
 * @returns          good (xanh) · bad (đỏ) · neutral (xám)
 */
export function changeTone(direction: 'up' | 'down' | 'same', better: StatBetter): 'good' | 'bad' | 'neutral' {
  if (direction === 'same' || better === 'neither') return 'neutral';
  return (direction === 'up') === (better === 'higher') ? 'good' : 'bad';
}

/**
 * Tên ngắn của năm học dưới cột nhỏ.
 * @param year  vd '2025-2026'
 * @returns     vd '25-26'
 */
function shortYear(year: string): string {
  return `${year.slice(2, 4)}-${year.slice(7, 9)}`;
}

/**
 * Thẻ chỉ số.
 * @param card          số liệu của thẻ (history: cũ trước, năm cuối là năm đang chọn)
 * @param onSelectYear  bấm cột của một năm
 * @returns             <section> chiếm 4 dòng lưới cha
 */
export function StatCard({ card, onSelectYear }: { card: StatCardData; onSelectYear: (year: string) => void }) {
  const selected = card.history.at(-1);
  const previous = card.history.find((point) => selected && point.year === previousSchoolYear(selected.year));
  const change = selected?.value != null && previous?.value != null ? changeOf(selected.value, previous.value, card.format) : null;
  const maxValue = Math.max(0, ...card.history.map((point) => point.value ?? 0));
  const titleId = `stat-${card.key}`;

  return (
    <section className={`${styles.frame} ${styles.statCard}`} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.statTitle}>
        {card.title}
      </h3>

      {/* số năm đang chọn và so với năm trước */}
      <div className={styles.statValueRow}>
        {selected?.value != null ? (
          <b className={styles.statValue}>{formatStatValue(selected.value, card.format)}</b>
        ) : (
          <span className={styles.statMissing}>{card.missingText ?? DEFAULT_MISSING_TEXT}</span>
        )}
        {change && (
          <span className={`${styles.statChange} ${styles[`change_${changeTone(change.direction, card.better)}`]}`}>
            {changeSentence(change)}
          </span>
        )}
      </div>

      {/* cột nhỏ các năm: năm đang chọn bên phải cùng; bấm để đổi năm */}
      <div className={styles.yearBars} role="group" aria-label={`${card.title} các năm`}>
        {card.history.map((point) => {
          const isSelected = point.year === selected?.year;
          const valueText = point.value != null ? formatStatValue(point.value, card.format) : (card.missingText ?? DEFAULT_MISSING_TEXT);
          return (
            <button
              key={point.year}
              type="button"
              className={`${styles.yearBar} ${isSelected ? styles.yearBarSelected : ''}`}
              aria-pressed={isSelected}
              title={`${point.year}: ${valueText}`}
              onClick={() => onSelectYear(point.year)}
            >
              {/* số của năm ngay trên đầu cột, để so các năm mà không phải bấm */}
              <span className={styles.yearBarTrack}>
                <span className={styles.yearBarValue} aria-hidden="true">
                  {formatBarValue(point.value, card.format)}
                </span>
                <span
                  className={point.value != null ? styles.yearBarFill : styles.yearBarEmpty}
                  style={point.value != null ? { height: `calc(var(--bar-plot) * ${maxValue ? Math.max(point.value / maxValue, 0.04) : 0.04})` } : undefined}
                />
              </span>
              <span className={styles.yearBarLabel}>{shortYear(point.year)}</span>
            </button>
          );
        })}
      </div>

      <p className={styles.statNote}>{card.note}</p>
    </section>
  );
}
