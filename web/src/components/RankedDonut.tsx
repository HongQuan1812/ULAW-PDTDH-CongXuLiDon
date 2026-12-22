/* Vành khuyên xếp hạng có chú thích: vài phần nhiều nhất mỗi phần một màu, còn lại gộp "Khác (n …)" màu xám (bấm để mở danh sách, cuộn khi dài).
   Dùng ở khung "Theo loại đơn" của Quản lí đơn và các vành khuyên của trang Thống kê.
   Bấm một phần (lát hoặc dòng chú thích) gọi onClickItem nếu nơi dùng truyền vào (vd lọc bảng); không truyền thì phần không bấm được. */
import { useState } from 'react';
import { DonutChart, percentText, sliceColorClass, type DonutSlice } from './DonutChart';
import legendStyles from './ChartLegend.module.css';
import styles from './RankedDonut.module.css';

/** Khóa của lát "Khác" (không trùng khóa phần nào). */
const OTHER_KEY = '__other__';

/** Một phần của vành khuyên. */
export interface RankedDonutItem {
  key: string;
  name: string;
  count: number;
  /** chữ tên nhạt (vd loại đơn đã đóng) */
  muted?: boolean;
}

interface RankedDonutProps {
  /** các phần, nhiều trước */
  items: readonly RankedDonutItem[];
  /** số ở giữa hình, cũng là mẫu số của phần trăm */
  total: number;
  /** chữ dưới tổng và sau số ở chú thích, vd 'đơn' */
  unit: string;
  /** tên một phần, ghi ở "Khác (n …)", vd 'loại đơn' */
  itemNoun: string;
  /** số phần nhiều nhất (có số > 0) có màu riêng, tối đa CHART_COLOR_COUNT */
  coloredCount: number;
  /** khóa các phần theo thứ tự màu (coloredCount khóa đầu có màu), để cùng phần cùng màu với một vành khuyên khác; bỏ trống = theo số, nhiều trước */
  colorKeys?: readonly string[];
  /** phần đang chọn (vd đang lọc bảng); null = không */
  activeKey?: string | null;
  /** bấm một phần; bỏ trống = không bấm được */
  onClickItem?: (key: string) => void;
  /** title của dòng bấm được, vd name => `Bấm để lọc bảng theo “${name}”` */
  clickTitle?: (name: string) => string;
  /** lớp thêm cho khối ngoài (vd canh giữa trong khung cao) */
  className?: string;
}

/**
 * Chia các phần thành lát có màu và phần "Khác".
 * @param items         các phần, nhiều trước
 * @param total         mẫu số của phần trăm
 * @param itemNoun      tên một phần
 * @param coloredCount  số phần có màu riêng
 * @param colorKeys     khóa theo thứ tự màu; null = theo số
 * @returns             slices: các lát theo thứ tự vẽ · otherItems: các phần nằm trong "Khác"
 */
function buildSlices(items: readonly RankedDonutItem[], total: number, itemNoun: string, coloredCount: number, colorKeys: readonly string[] | null) {
  // Phần có số và có màu: theo colorKeys (màu theo vị trí khóa), không có thì các phần nhiều nhất
  const shareOf = (count: number) => (total ? count / total : 0);
  const countedItems = items.filter((item) => item.count > 0);
  const colorOrder = colorKeys ? colorKeys.slice(0, coloredCount) : countedItems.slice(0, coloredCount).map((item) => item.key);
  const coloredItems = countedItems.filter((item) => colorOrder.includes(item.key));
  const coloredKeys = new Set(coloredItems.map((item) => item.key));
  const otherItems = items.filter((item) => !coloredKeys.has(item.key));
  const slices: DonutSlice[] = coloredItems.map((item) => ({
    key: item.key,
    name: item.name,
    count: item.count,
    share: shareOf(item.count),
    colorIndex: colorOrder.indexOf(item.key) + 1,
  }));

  // Còn lại gộp thành "Khác" (kể cả phần chưa có số, để vẫn bấm được)
  if (otherItems.length) {
    const otherCount = otherItems.reduce((sum, item) => sum + item.count, 0);
    slices.push({ key: OTHER_KEY, name: `Khác (${otherItems.length} ${itemNoun})`, count: otherCount, share: shareOf(otherCount), colorIndex: 0 });
  }
  return { slices, otherItems };
}

/**
 * Vành khuyên và chú thích.
 * @param props  xem RankedDonutProps
 * @returns      hình (tổng ở giữa) và chú thích: màu, tên, số, phần trăm
 */
export function RankedDonut({
  items,
  total,
  unit,
  itemNoun,
  coloredCount,
  colorKeys,
  activeKey = null,
  onClickItem,
  clickTitle,
  className = '',
}: RankedDonutProps) {
  const [otherOpen, setOtherOpen] = useState(false);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const { slices, otherItems } = buildSlices(items, total, itemNoun, coloredCount, colorKeys ?? null);
  const itemByKey = new Map(items.map((item) => [item.key, item]));

  // Phần đang chọn nằm trong "Khác" thì mở sẵn danh sách và làm nổi lát "Khác"
  const activeInOther = otherItems.some((item) => item.key === activeKey);
  const showOtherList = otherOpen || activeInOther;
  const focusedKey = hoveredKey ?? (activeInOther ? OTHER_KEY : activeKey);

  /**
   * Bấm lát hoặc dòng chú thích: lát "Khác" thì mở / đóng danh sách, lát khác thì gọi onClickItem.
   * @param key  khóa của lát
   */
  const clickSlice = (key: string) => (key === OTHER_KEY ? setOtherOpen((open) => !open) : onClickItem?.(key));

  return (
    <div className={`${styles.donutBody} ${className}`}>
      <DonutChart
        slices={slices}
        total={total}
        unit={unit}
        focusedKey={slices.some((slice) => slice.key === focusedKey) ? focusedKey : null}
        onHover={setHoveredKey}
        onClickSlice={onClickItem || otherItems.length ? clickSlice : undefined}
      />

      <ul className={styles.legend} onMouseLeave={() => setHoveredKey(null)}>
        {slices.map((slice) => {
          const isOther = slice.key === OTHER_KEY;
          const isOn = !isOther && activeKey === slice.key;
          const rowClass = `${legendStyles.row} ${styles.legendRow} ${slice.key === focusedKey ? legendStyles.focused : ''} ${isOn ? legendStyles.on : ''} ${
            itemByKey.get(slice.key)?.muted ? legendStyles.off : ''
          }`;
          const cells = (
            <>
              <i className={sliceColorClass(slice.colorIndex)} />
              <span className={legendStyles.name}>
                {slice.name}
                {isOther ? <span className={styles.chevron}>{showOtherList ? ' ▴' : ' ▾'}</span> : null}
              </span>
              <span className={legendStyles.count}>
                {slice.count.toLocaleString('vi-VN')} {unit}
              </span>
              <span className={legendStyles.percent}>{percentText(slice.share)}</span>
            </>
          );
          const hoverHandlers = { onMouseEnter: () => setHoveredKey(slice.key), onFocus: () => setHoveredKey(slice.key), onBlur: () => setHoveredKey(null) };
          return (
            <li key={slice.key}>
              {/* dòng bấm được: "Khác", hoặc mọi dòng khi có onClickItem */}
              {isOther || onClickItem ? (
                <button
                  type="button"
                  className={rowClass}
                  aria-pressed={isOther ? undefined : isOn}
                  aria-expanded={isOther ? showOtherList : undefined}
                  title={isOther ? `Bấm để xem các ${itemNoun} còn lại` : clickTitle?.(slice.name)}
                  onClick={() => clickSlice(slice.key)}
                  {...hoverHandlers}
                >
                  {cells}
                </button>
              ) : (
                <div className={rowClass} onMouseEnter={hoverHandlers.onMouseEnter}>
                  {cells}
                </div>
              )}

              {/* Danh sách phần trong "Khác" */}
              {isOther && showOtherList ? (
                <ul className={styles.otherList}>
                  {otherItems.map((otherItem) => {
                    const isOtherOn = activeKey === otherItem.key;
                    const otherClass = `${legendStyles.row} ${styles.otherRow} ${isOtherOn ? legendStyles.on : ''} ${otherItem.muted ? legendStyles.off : ''}`;
                    const otherCells = (
                      <>
                        <span className={legendStyles.name}>{otherItem.name}</span>
                        <span className={legendStyles.count}>
                          {otherItem.count.toLocaleString('vi-VN')} {unit}
                        </span>
                        <span className={legendStyles.percent}>{percentText(total ? otherItem.count / total : 0)}</span>
                      </>
                    );
                    return (
                      <li key={otherItem.key}>
                        {onClickItem ? (
                          <button
                            type="button"
                            className={otherClass}
                            aria-pressed={isOtherOn}
                            title={clickTitle?.(otherItem.name)}
                            onClick={() => onClickItem(otherItem.key)}
                          >
                            {otherCells}
                          </button>
                        ) : (
                          <div className={otherClass}>{otherCells}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
