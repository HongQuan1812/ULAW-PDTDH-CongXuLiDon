/* Thanh ngang "Theo tình trạng hạn": khung thống kê Quản lí đơn, Đơn phụ trách, tab Đơn từ của trang Thống kê.
   Mỗi tình trạng một hàng: tên, thanh dài theo phần trăm (màu như nhãn tình trạng hạn ở bảng: Quá hạn đỏ, Sắp tới hạn vàng…, Không có hạn xám),
   số đơn, phần trăm. Đủ 6 tình trạng (kể cả chưa có đơn, để vẫn bấm lọc được).
   Có onToggleDeadlineState thì bấm một hàng để lọc bảng bên dưới, bấm lại để bỏ lọc; không có thì chỉ xem. */
import { DEADLINE_STATES, DEADLINE_STATE_LABEL, type DeadlineState } from '@ulaw/shared';
import { percentText } from './DonutChart';
import { DEADLINE_STATE_COLOR } from './StatusPill';
import legendStyles from './ChartLegend.module.css';
import styles from './DeadlineBars.module.css';
import statusColors from './StatusColors.module.css';

interface DeadlineBarsProps {
  /** Số đơn theo tình trạng hạn */
  byDeadline: Record<DeadlineState, number>;
  /** Tổng số đơn, để tính phần trăm */
  total: number;
  /** Tình trạng hạn đang lọc ở bảng (null = không lọc) */
  activeDeadlineState?: string | null;
  /** Bấm một tình trạng hạn; bỏ trống = hàng không bấm được */
  onToggleDeadlineState?: (state: DeadlineState) => void;
}

/**
 * Các hàng thanh ngang của khung "Theo tình trạng hạn".
 * @param props  xem DeadlineBarsProps
 * @returns      danh sách hàng; có onToggleDeadlineState thì mỗi hàng là nút bấm để lọc bảng
 */
export function DeadlineBars({ byDeadline, total, activeDeadlineState = null, onToggleDeadlineState }: DeadlineBarsProps) {
  return (
    <ul className={styles.bars}>
      {DEADLINE_STATES.map((state) => {
        const name = DEADLINE_STATE_LABEL[state];
        const count = byDeadline[state];
        const share = total ? count / total : 0;
        const isOn = activeDeadlineState === state;
        const rowClass = `${legendStyles.row} ${styles.barRow} ${isOn ? legendStyles.on : ''}`;
        const cells = (
          <>
            <span className={legendStyles.name}>{name}</span>
            <span className={styles.track} aria-hidden="true">
              <span className={statusColors[`bar_${DEADLINE_STATE_COLOR[state]}`]} style={{ width: `${share * 100}%` }} />
            </span>
            <span className={legendStyles.count}>{count.toLocaleString('vi-VN')} đơn</span>
            <span className={legendStyles.percent}>{percentText(share)}</span>
          </>
        );
        return (
          <li key={state}>
            {onToggleDeadlineState ? (
              <button type="button" className={rowClass} aria-pressed={isOn} title={`Bấm để lọc bảng theo “${name}”`} onClick={() => onToggleDeadlineState(state)}>
                {cells}
              </button>
            ) : (
              <div className={rowClass}>{cells}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
