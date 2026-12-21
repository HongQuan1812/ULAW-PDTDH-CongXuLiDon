/* Biểu đồ đường GPA từng học kỳ ở thẻ Điểm (nhỏ) và thẻ Thống kê GPA của trang Điểm (cao hơn): học kỳ cũ bên trái, mới bên phải, theo thang đang chọn.
   Một đường nên không có chú thích; rê chuột thì vạch dọc bắt học kỳ gần nhất và hiện tên học kỳ, GPA.
   Hình ẩn với trình đọc màn hình: số liệu đủ ở các nhóm học kỳ của trang Điểm (dòng GPA học kỳ).
   Đường vẽ trong SVG co giãn theo khung (nét giữ 2px), chấm và chữ là thẻ HTML đặt theo %.
   Trục ngang: thẻ Điểm (hẹp) chỉ ghi học kỳ đầu và cuối; trang Điểm ghi dưới từng chấm, đo độ rộng khung để thiếu chỗ thì ghi cách đều. */
import { useEffect, useRef, useState } from 'react';
import { markLabel, type GradeTerm } from '@ulaw/shared';
import type { GpaScale } from './GpaScale';
import styles from './GpaTrendChart.module.css';

/** Một điểm trên biểu đồ: một học kỳ đã có GPA theo thang đang chọn. */
interface TrendPoint {
  key: string;
  /** vd 'Học kỳ 1 · 2024-2025' */
  label: string;
  /** vd 'HK1 24-25' */
  shortLabel: string;
  gpa: number;
}

/**
 * Tên ngắn của học kỳ cho trục ngang.
 * @param term  học kỳ (mã, năm học) của GPA
 * @returns     vd 'HK1 24-25'; mã không theo dạng HKnn thì giữ mã
 */
function shortTermLabel(term: { schoolYear: string; term: string }): string {
  const termNumber = /^HK0*(\d+)$/i.exec(term.term)?.[1];
  const years = /^(\d{4})-(\d{4})$/.exec(term.schoolYear);
  const yearText = years ? `${years[1]!.slice(2)}-${years[2]!.slice(2)}` : term.schoolYear;
  return `${termNumber ? `HK${termNumber}` : term.term} ${yearText}`;
}

/**
 * Các điểm của biểu đồ: học kỳ có GPA theo thang đang chọn, cũ trước.
 * @param terms  các học kỳ (groupGradesByTerm, mới trước)
 * @param scale  thang đang chọn
 * @returns      điểm theo thứ tự thời gian
 */
function trendPointsOf(terms: GradeTerm[], scale: GpaScale): TrendPoint[] {
  const points: TrendPoint[] = [];
  for (const term of [...terms].reverse()) {
    const gpa = term.gpa ? (scale === '10' ? term.gpa.gpa10 : term.gpa.gpa4) : null;
    if (term.gpa && gpa !== null) points.push({ key: term.key, label: term.label, shortLabel: shortTermLabel(term.gpa), gpa });
  }
  return points;
}

/** Khoảng cách ngang tối thiểu giữa hai chấm có nhãn, px: nhãn 'HK1 24-25' cỡ 11px rộng chừng 55px, nhãn đầu, cuối canh mép nên lấn sang bên cạnh cả nhãn, cộng khoảng hở. */
const X_LABEL_SLOT = 96;

/**
 * Học kỳ nào ghi nhãn trên trục ngang (trang Điểm): mọi học kỳ nếu đủ chỗ; thiếu chỗ thì cách đều, luôn có đầu và cuối.
 * @param pointCount  số học kỳ trên biểu đồ
 * @param plotWidth   độ rộng khung vẽ, px
 * @returns           thứ tự các học kỳ được ghi nhãn
 */
function labeledIndexesOf(pointCount: number, plotWidth: number): number[] {
  if (pointCount <= 1) return [0];

  // cách bao nhiêu học kỳ thì ghi một nhãn để các nhãn không chạm nhau
  const gapWidth = plotWidth / (pointCount - 1);
  const step = Math.max(1, Math.ceil(X_LABEL_SLOT / gapWidth));

  // ghi từ đầu theo bước; nhãn cuối luôn có, nhãn kề trước nó quá gần thì bỏ
  const indexes: number[] = [];
  for (let index = 0; index < pointCount - 1; index += step) indexes.push(index);
  if (indexes.length > 1 && pointCount - 1 - indexes[indexes.length - 1]! < step) indexes.pop();
  indexes.push(pointCount - 1);
  return indexes;
}

/**
 * Khoảng trục dọc: tròn theo bước (0,5 ở thang 4, 1 ở thang 10), rộng ít nhất 2 bước, nằm trong 0 … thang.
 * @param gpas   các GPA
 * @param scale  thang đang chọn
 * @returns      giá trị thấp nhất, cao nhất của trục
 */
function yRangeOf(gpas: number[], scale: GpaScale): { low: number; high: number } {
  const top = Number(scale);
  const step = scale === '10' ? 1 : 0.5;

  // tròn ra ngoài theo bước
  let low = Math.floor(Math.min(...gpas) / step) * step;
  let high = Math.ceil(Math.max(...gpas) / step) * step;

  // đủ rộng để đường không dẹt, không vượt thang
  while (high - low < 2 * step) {
    if (high < top) high += step;
    else low -= step;
  }
  return { low: Math.max(0, low), high: Math.min(top, high) };
}

/**
 * Biểu đồ đường GPA từng học kỳ.
 * @param terms    các học kỳ (groupGradesByTerm, mới trước)
 * @param scale    thang đang chọn
 * @param variant  'tile' nhỏ (thẻ Điểm) · 'page' khung vẽ cao hơn (thẻ Thống kê GPA của trang Điểm)
 * @returns        khối biểu đồ; chưa học kỳ nào có GPA thì không vẽ gì
 */
export function GpaTrendChart({ terms, scale, variant }: { terms: GradeTerm[]; scale: GpaScale; variant: 'tile' | 'page' }) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const points = trendPointsOf(terms, scale);
  const hasPoints = points.length > 0;

  // độ rộng khung vẽ (trang Điểm) để biết ghi được bao nhiêu nhãn học kỳ
  const plotRef = useRef<HTMLSpanElement>(null);
  const [plotWidth, setPlotWidth] = useState(0);
  useEffect(() => {
    const plot = plotRef.current;
    if (variant !== 'page' || !plot) return;
    const observer = new ResizeObserver(() => setPlotWidth(plot.clientWidth));
    observer.observe(plot);
    return () => observer.disconnect();
  }, [variant, hasPoints]);

  if (!hasPoints) return null;

  // vị trí từng điểm theo % khung vẽ: ngang chia đều (một điểm thì ở giữa), dọc theo khoảng trục
  const { low, high } = yRangeOf(points.map((point) => point.gpa), scale);
  const ticks = [high, (low + high) / 2, low];
  const xPercentOf = (index: number) => (points.length === 1 ? 50 : (index / (points.length - 1)) * 100);
  const yPercentOf = (gpa: number) => ((high - gpa) / (high - low)) * 100;
  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${xPercentOf(index)},${yPercentOf(point.gpa)}`).join(' ');
  const areaPath = `${linePath} L${xPercentOf(points.length - 1)},100 L${xPercentOf(0)},100 Z`;

  /**
   * Rê chuột trong khung vẽ: bắt học kỳ gần nhất theo chiều ngang.
   * @param event  sự kiện con trỏ trên khung vẽ
   */
  const trackPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const frame = event.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - frame.left) / frame.width));
    setHoveredIndex(Math.round(share * (points.length - 1)));
  };

  const hovered = hoveredIndex === null ? null : points[hoveredIndex];
  // chữ nổi ở hai đầu canh theo mép để không tràn khỏi thẻ
  const tooltipAlign = hoveredIndex === 0 && points.length > 1 ? styles.alignStart : hoveredIndex === points.length - 1 && points.length > 1 ? styles.alignEnd : '';

  return (
    <span className={`${styles.chart} ${styles[variant]}`} aria-hidden="true">
      <span className={styles.title}>GPA từng học kỳ</span>
      <span className={styles.frame}>
        {/* trục dọc: cao nhất, giữa, thấp nhất */}
        <span className={styles.yAxis}>
          {ticks.map((tick) => (
            <span key={tick} className={styles.tick} style={{ top: `${yPercentOf(tick)}%` }}>
              {markLabel(tick)}
            </span>
          ))}
        </span>

        <span ref={plotRef} className={styles.plot} onPointerMove={trackPointer} onPointerLeave={() => setHoveredIndex(null)}>
          {/* lưới, vùng nhạt dưới đường, đường */}
          <svg className={styles.lines} viewBox="0 0 100 100" preserveAspectRatio="none">
            {ticks.map((tick) => (
              <line key={tick} className={styles.grid} x1="0" x2="100" y1={yPercentOf(tick)} y2={yPercentOf(tick)} vectorEffect="non-scaling-stroke" />
            ))}
            <path className={styles.area} d={areaPath} />
            <path className={styles.line} d={linePath} vectorEffect="non-scaling-stroke" />
          </svg>

          {/* vạch dọc, chấm từng học kỳ, chữ nổi */}
          {hovered && <span className={styles.crosshair} style={{ left: `${xPercentOf(hoveredIndex!)}%` }} />}
          {points.map((point, index) => (
            <span
              key={point.key}
              className={`${styles.dot} ${index === hoveredIndex ? styles.dotHovered : ''}`}
              style={{ left: `${xPercentOf(index)}%`, top: `${yPercentOf(point.gpa)}%` }}
            />
          ))}
          {hovered && (
            <span className={`${styles.tooltip} ${tooltipAlign}`} style={{ left: `${xPercentOf(hoveredIndex!)}%` }}>
              <span className={styles.tooltipTerm}>{hovered.label}</span>
              <span className={styles.tooltipValue}>
                <i className={styles.lineKey} />
                GPA <b>{markLabel(hovered.gpa)}</b> / {scale}
              </span>
            </span>
          )}
        </span>

        {/* trục ngang: thẻ Điểm chỉ ghi học kỳ đầu và cuối; trang Điểm ghi dưới từng chấm, thiếu chỗ thì cách đều */}
        {variant === 'tile' ? (
          <span className={styles.xAxis}>
            <span>{points[0]!.shortLabel}</span>
            {points.length > 1 && <span>{points[points.length - 1]!.shortLabel}</span>}
          </span>
        ) : (
          <span className={styles.xAxisPlaced}>
            {plotWidth > 0 &&
              labeledIndexesOf(points.length, plotWidth).map((index) => {
                const edgeClass = points.length > 1 && index === 0 ? styles.alignStart : points.length > 1 && index === points.length - 1 ? styles.alignEnd : '';
                return (
                  <span key={points[index]!.key} className={`${styles.xLabel} ${edgeClass}`} style={{ left: `${xPercentOf(index)}%` }}>
                    {points[index]!.shortLabel}
                  </span>
                );
              })}
          </span>
        )}
      </span>
    </span>
  );
}
