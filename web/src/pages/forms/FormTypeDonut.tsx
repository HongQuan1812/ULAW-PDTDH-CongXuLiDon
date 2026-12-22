/* Vành khuyên "Theo loại đơn" ở khung thống kê Quản lí đơn (dùng RankedDonut).
   5 loại đơn nhiều đơn nhất mỗi loại một màu, các loại còn lại gộp thành "Khác" màu xám (bấm để xem danh sách); loại đơn không mở thì tên nhạt.
   Bấm một loại đơn (lát hoặc dòng chú thích) thì lọc bảng bên dưới; bấm lại để bỏ lọc. */
import type { FormStats } from '@ulaw/shared';
import { RankedDonut } from '../../components/RankedDonut';
import styles from './FormStatsPanel.module.css';

/** Số loại đơn có màu riêng; còn lại gộp thành "Khác". */
const COLORED_TYPE_COUNT = 5;

interface FormTypeDonutProps {
  stats: FormStats;
  /** Loại đơn đang lọc ở bảng (null = không lọc) */
  activeFormTypeId: string | null;
  /** Bấm một loại đơn */
  onToggleFormType: (formTypeId: string) => void;
}

/**
 * Vành khuyên và chú thích của khung "Theo loại đơn".
 * @param props  xem FormTypeDonutProps
 * @returns      hình (tổng số đơn ở giữa) và chú thích; mỗi dòng chú thích là nút bấm để lọc bảng
 */
export function FormTypeDonut({ stats, activeFormTypeId, onToggleFormType }: FormTypeDonutProps) {
  return (
    <RankedDonut
      className={styles.donutBody}
      items={stats.byType.map((type) => ({ key: type.formTypeId, name: type.formTypeName, count: type.count, muted: type.formTypeStatus !== 'open' }))}
      total={stats.total}
      unit="đơn"
      itemNoun="loại đơn"
      coloredCount={COLORED_TYPE_COUNT}
      activeKey={activeFormTypeId}
      onClickItem={onToggleFormType}
      clickTitle={(name) => `Bấm để lọc bảng theo “${name}”`}
    />
  );
}
