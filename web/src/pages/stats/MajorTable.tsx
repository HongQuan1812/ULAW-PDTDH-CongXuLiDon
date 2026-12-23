/* Bảng Theo ngành của tab Quy mô: mỗi ngành một dòng, số của năm đang chọn.
   Cột: ngành · Sinh viên có đăng ký học phần (số chính và ▲▼ so với năm trước ở hai ô riêng để số thẳng hàng số, mũi tên thẳng hàng mũi tên;
   màu tốt / xấu như thẻ chỉ số) · Sinh viên nhập học · Sinh viên tốt nghiệp. Hàng Tổng ở cuối, nền xanh nhạt.
   Chức năng từ lõi bảng (components/table): khung hẹp thì cuộn ngang, cột tên ngành đứng yên; bấm một dòng (hoặc Enter khi dòng đang chọn) thì mở chi tiết ngành. */
import type { StatMajorRow, StatMajorTotal } from '@ulaw/shared';
import { rowLinkProps } from '../../components/table/rowLink';
import tableStyles from '../../components/table/table.module.css';
import { CHANGE_ARROW, changeOf, changeTone, formatStatValue } from './StatCard';
import styles from './StatsPage.module.css';
import statsTableStyles from './StatsTable.module.css';

/**
 * Hai ô SV có đăng ký học phần: số (canh phải) và so với năm trước (canh trái).
 * @param row  dòng của một ngành hoặc hàng Tổng
 * @returns    hai <td>; không so được hoặc bằng năm trước thì ô sau trống
 */
function RegisteredCells({ row }: { row: StatMajorTotal }) {
  const change = row.registeredPrevious != null ? changeOf(row.registered, row.registeredPrevious, 'count') : null;
  return (
    <>
      <td className={styles.majorValue}>{formatStatValue(row.registered, 'count')}</td>
      <td className={styles.majorChange}>
        {change && change.direction !== 'same' && (
          <span className={styles[`change_${changeTone(change.direction, 'higher')}`]} title={`${change.text} so với năm trước`}>
            {CHANGE_ARROW[change.direction]}
            {change.text}
          </span>
        )}
      </td>
    </>
  );
}

/**
 * Bảng Theo ngành.
 * @param rows         các ngành, nhiều SV có đăng ký trước
 * @param total        hàng Tổng
 * @param onOpenMajor  bấm một ngành
 * @returns            bảng và dòng hướng dẫn; không có ngành nào thì câu Chưa có số liệu
 */
export function MajorTable({ rows, total, onOpenMajor }: { rows: StatMajorRow[]; total: StatMajorTotal; onOpenMajor: (major: string) => void }) {
  if (!rows.length) return <p className={styles.muted}>Chưa có số liệu</p>;
  return (
    <div className={styles.majorTableBox}>
      <div className={tableStyles.tableScroll}>
        <table className={`${statsTableStyles.table} ${tableStyles.stickyFirst} ${styles.majorTable}`}>
          <thead>
            <tr>
              <th scope="col">Ngành</th>
              <th scope="col" colSpan={2}>
                Sinh viên có đăng ký học phần
              </th>
              <th scope="col">Sinh viên nhập học</th>
              <th scope="col">Sinh viên tốt nghiệp</th>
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
      <p className={styles.majorHint}>Bấm một ngành để xem chi tiết</p>
    </div>
  );
}
