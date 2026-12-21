/* Thanh chọn kì (chép từ app Quản lý công việc): nút kiểu xem Năm / Tháng / Tuần, ‹ Hôm nay ›, chữ kì đang xem.
   Dùng ở Lịch học. Nút Hôm nay khóa khi kì đang xem đã chứa hôm nay. */
import { PERIOD_VIEW_LABEL, PERIOD_VIEWS, periodHas, periodLabel, stepPeriod, vietnamNow, type PeriodView } from '@ulaw/shared';
import { Button } from './Button';
import { Segmented } from './Segmented';
import styles from './PeriodNav.module.css';

/** Kì đang xem: kiểu xem, ngày mốc 'YYYY-MM-DD'. */
export interface Period {
  view: PeriodView;
  date: string;
}

interface PeriodNavProps {
  /** tên riêng của nhóm nút kiểu xem */
  name: string;
  period: Period;
  onChange: (period: Period) => void;
  /** các kiểu xem có nút; mặc định Năm / Tháng / Tuần */
  views?: readonly PeriodView[];
}

/**
 * Thanh chọn kì.
 * @param props  xem PeriodNavProps
 * @returns      thanh
 */
export function PeriodNav({ name, period, onChange, views = PERIOD_VIEWS }: PeriodNavProps) {
  const today = vietnamNow().slice(0, 10);
  const unit = PERIOD_VIEW_LABEL[period.view];
  const step = (count: number) => onChange({ ...period, date: stepPeriod(period.view, period.date, count) });

  return (
    <div className={styles.nav}>
      <Segmented
        name={name}
        label="Kiểu xem"
        options={views.map((view) => [view, PERIOD_VIEW_LABEL[view]] as const)}
        value={period.view}
        onChange={(view) => onChange({ ...period, view })}
      />
      <span className={styles.steps}>
        <Button aria-label={`${unit} trước`} onClick={() => step(-1)}>
          ‹
        </Button>
        <Button disabled={periodHas(period.view, period.date, today)} onClick={() => onChange({ ...period, date: today })}>
          Hôm nay
        </Button>
        <Button aria-label={`${unit} sau`} onClick={() => step(1)}>
          ›
        </Button>
      </span>
      <strong className={styles.range}>{periodLabel(period.view, period.date)}</strong>
    </div>
  );
}
