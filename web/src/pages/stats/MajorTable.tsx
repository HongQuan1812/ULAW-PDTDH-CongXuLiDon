/* Bảng Theo ngành của tab Quy mô: mỗi ngành một dòng, số của năm đang chọn.
   Cột: ngành · Sinh viên có đăng ký học phần (số chính và ▲▼ so với năm trước ở hai ô riêng để số thẳng hàng số, mũi tên thẳng hàng mũi tên;
   màu tốt / xấu như thẻ chỉ số) · Sinh viên nhập học · Sinh viên tốt nghiệp. Hàng Tổng ở cuối, nền xanh nhạt.
   Khung hẹp thì cuộn ngang như mọi bảng của app, cột tên ngành đứng yên. Bấm một dòng (hoặc tên ngành bằng bàn phím) thì mở chi tiết ngành đó. */
import type { StatMajorRow, StatMajorTotal } from '@ulaw/shared';
import { CHANGE_ARROW, changeOf, changeTone, formatStatValue } from './StatCard';
import styles from './StatsPage.module.css';
import tableStyles from './StatsTable.module.css';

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
      <div className={tableStyles.tableBox}>
        <table className={`${tableStyles.table} ${styles.majorTable}`}>
          <thead>
            <tr>
              <th scope="col">Ngành</th>
              <th scope="col" colSpan={2}>
                Sinh viên có đăng ký học phần
              </th>
              <th scope="col">Sinh viên nhập học</th>
              <th scope="col">Sinh viên tốt nghiệp</th>
              <th scope="col" className={styles.majorOpen}>
                <span className="sr-only">Mở chi tiết</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.major} className={styles.majorRow} onClick={() => onOpenMajor(row.major)}>
                {/* tên ngành là nút để mở bằng bàn phím; bấm chỗ khác trong dòng cũng mở */}
                <th scope="row">
                  <button type="button" className={styles.majorName} title={`Bấm để xem chi tiết ${row.major}`}>
                    {row.major}
                  </button>
                </th>
                <RegisteredCells row={row} />
                <td>{formatStatValue(row.enrolled, 'count')}</td>
                <td>{formatStatValue(row.graduated, 'count')}</td>
                <td className={styles.majorOpen} aria-hidden="true">
                  ›
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={styles.majorTotal}>
              <th scope="row">Tổng</th>
              <RegisteredCells row={total} />
              <td>{formatStatValue(total.enrolled, 'count')}</td>
              <td>{formatStatValue(total.graduated, 'count')}</td>
              <td className={styles.majorOpen} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className={styles.majorHint}>Bấm một ngành để xem chi tiết</p>
    </div>
  );
}
