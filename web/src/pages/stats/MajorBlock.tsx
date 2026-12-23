/* Khối Theo ngành của tab Quy mô: tên khối, nút Bảng | Biểu đồ (như tab Tốt nghiệp, mở ra là Biểu đồ), số của năm đang chọn; cả hai cách xem trong cùng một khung.
   Bảng: mỗi ngành một dòng. Cột: ngành · Sinh viên có đăng ký học phần (số chính và câu so với năm trước như thẻ chỉ số, vd "▲ 6,8% so với năm trước",
   ở hai ô riêng, canh trái, mũi tên thẳng hàng mũi tên; màu tốt / xấu như thẻ chỉ số) · Sinh viên nhập học · Sinh viên tốt nghiệp. Hàng Tổng ở cuối, nền xanh nhạt.
   Chức năng bảng từ lõi bảng (components/table): khung hẹp thì cuộn ngang, cột tên ngành đứng yên; bấm một dòng (hoặc Enter khi dòng đang chọn) thì mở chi tiết ngành.
   Biểu đồ: ba vành khuyên, mỗi vành một cột số của bảng; một ngành cùng một màu ở cả ba vành (màu theo thứ tự SV có đăng ký);
   7 ngành có màu, còn lại gộp "Khác"; bấm một ngành thì mở chi tiết ngành. */
import { useState } from 'react';
import type { StatMajorRow, StatMajorTotal } from '@ulaw/shared';
import { CHART_COLOR_COUNT } from '../../components/DonutChart';
import { RankedDonut } from '../../components/RankedDonut';
import { Segmented } from '../../components/Segmented';
import { rowLinkProps } from '../../components/table/rowLink';
import tableStyles from '../../components/table/table.module.css';
import { changeOf, changeSentence, changeTone, formatStatValue } from './StatCard';
import styles from './StatsPage.module.css';
import statsTableStyles from './StatsTable.module.css';
import { STATS_VIEW_OPTIONS, type StatsView } from './statsView';

/** Ba số của một ngành, theo thứ tự cột của bảng và vành khuyên của biểu đồ. */
const MAJOR_MEASURES = [
  { key: 'registered', title: 'Sinh viên có đăng ký học phần' },
  { key: 'enrolled', title: 'Sinh viên nhập học' },
  { key: 'graduated', title: 'Sinh viên tốt nghiệp' },
] as const satisfies readonly { key: keyof StatMajorTotal; title: string }[];

/**
 * Hai ô SV có đăng ký học phần: số và câu so với năm trước như thẻ chỉ số, canh trái.
 * @param row  dòng của một ngành hoặc hàng Tổng
 * @returns    hai <td>; năm trước không có SV có đăng ký thì ô sau trống
 */
function RegisteredCells({ row }: { row: StatMajorTotal }) {
  const change = row.registeredPrevious != null ? changeOf(row.registered, row.registeredPrevious, 'count') : null;
  return (
    <>
      <td className={styles.majorValue}>{formatStatValue(row.registered, 'count')}</td>
      <td className={styles.majorChange}>
        {change && <span className={styles[`change_${changeTone(change.direction, 'higher')}`]}>{changeSentence(change)}</span>}
      </td>
    </>
  );
}

/**
 * Bảng Theo ngành.
 * @param rows         các ngành, nhiều SV có đăng ký trước
 * @param total        hàng Tổng
 * @param onOpenMajor  bấm một ngành
 * @returns            bảng
 */
function MajorTable({ rows, total, onOpenMajor }: { rows: StatMajorRow[]; total: StatMajorTotal; onOpenMajor: (major: string) => void }) {
  const [registered, enrolled, graduated] = MAJOR_MEASURES;
  return (
    <div className={`${tableStyles.tableScroll} ${styles.majorTableBox}`}>
      <table className={`${statsTableStyles.table} ${tableStyles.stickyFirst} ${styles.majorTable}`}>
        <thead>
          <tr>
            <th scope="col">Ngành</th>
            <th scope="col" colSpan={2}>
              {registered.title}
            </th>
            <th scope="col">{enrolled.title}</th>
            <th scope="col">{graduated.title}</th>
            <th scope="col" className={tableStyles.goCell}>
              <span className="sr-only">Mở chi tiết</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.major} {...rowLinkProps(() => onOpenMajor(row.major))} title={`Bấm để xem chi tiết ${row.major}`}>
              <th scope="row">{row.major}</th>
              <RegisteredCells row={row} />
              <td>{formatStatValue(row.enrolled, 'count')}</td>
              <td>{formatStatValue(row.graduated, 'count')}</td>
              <td className={tableStyles.goCell} aria-hidden="true">
                <span className={tableStyles.goLabel}>›</span>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className={tableStyles.totalRow}>
            <th scope="row">Tổng</th>
            <RegisteredCells row={total} />
            <td>{formatStatValue(total.enrolled, 'count')}</td>
            <td>{formatStatValue(total.graduated, 'count')}</td>
            <td className={tableStyles.goCell} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/**
 * Ba vành khuyên Theo ngành, mỗi vành một số (như ba cột của bảng).
 * @param rows         các ngành, nhiều SV có đăng ký trước (thứ tự màu)
 * @param total        tổng của từng số (số ở giữa vành)
 * @param onOpenMajor  bấm một ngành
 * @returns            lưới ba vành khuyên, mỗi vành có tên ở trên
 */
function MajorDonuts({ rows, total, onOpenMajor }: { rows: StatMajorRow[]; total: StatMajorTotal; onOpenMajor: (major: string) => void }) {
  const colorKeys = rows.map((row) => row.major);
  return (
    <div className={styles.majorDonuts}>
      {MAJOR_MEASURES.map((measure) => (
        <section key={measure.key} className={styles.majorDonut} aria-label={measure.title}>
          <h4 className={styles.majorDonutTitle}>{measure.title}</h4>
          <RankedDonut
            items={rows.map((row) => ({ key: row.major, name: row.major, count: row[measure.key] })).sort((a, b) => b.count - a.count)}
            total={total[measure.key]}
            unit="SV"
            itemNoun="ngành"
            coloredCount={CHART_COLOR_COUNT}
            colorKeys={colorKeys}
            onClickItem={onOpenMajor}
            clickTitle={(name) => `Bấm để xem chi tiết ${name}`}
          />
        </section>
      ))}
    </div>
  );
}

/**
 * Khối Theo ngành (nằm trong khung của StatBlockFrame).
 * @param titleId      id của tên khối (khung dùng làm aria-labelledby)
 * @param title        tên khối
 * @param rows         các ngành, nhiều SV có đăng ký trước
 * @param total        hàng Tổng
 * @param onOpenMajor  bấm một ngành
 * @returns            tên khối và nút Bảng | Biểu đồ, bảng hoặc ba vành khuyên, dòng hướng dẫn; không có ngành nào thì câu Chưa có số liệu
 */
export function MajorBlock({
  titleId,
  title,
  rows,
  total,
  onOpenMajor,
}: {
  titleId: string;
  title: string;
  rows: StatMajorRow[];
  total: StatMajorTotal;
  onOpenMajor: (major: string) => void;
}) {
  const [view, setView] = useState<StatsView>('chart');
  return (
    <>
      {/* tên khối, nút Bảng | Biểu đồ */}
      <div className={styles.blockHead}>
        <h3 id={titleId} className={styles.blockTitle}>
          {title}
        </h3>
        {rows.length ? <Segmented name="major-view" label="Cách xem" options={STATS_VIEW_OPTIONS} value={view} onChange={setView} /> : null}
      </div>

      {/* bảng hoặc ba vành khuyên */}
      {!rows.length ? (
        <p className={styles.muted}>Chưa có số liệu</p>
      ) : (
        <>
          {view === 'table' ? (
            <MajorTable rows={rows} total={total} onOpenMajor={onOpenMajor} />
          ) : (
            <MajorDonuts rows={rows} total={total} onOpenMajor={onOpenMajor} />
          )}
          <p className={styles.majorHint}>Bấm một ngành để xem chi tiết</p>
        </>
      )}
    </>
  );
}
