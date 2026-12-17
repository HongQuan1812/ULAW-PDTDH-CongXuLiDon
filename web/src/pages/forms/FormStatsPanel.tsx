/* Ba khung thống kê đầu trang Quản lí đơn:
   "Theo trạng thái" (tổng, thanh tỉ lệ nhiều màu, 6 ô), "Theo loại đơn" (vành khuyên, FormTypeDonut)
   và "Theo tình trạng hạn" (thanh ngang, DeadlineBars; nằm dưới khung trạng thái).
   Số liệu đếm trên TẤT CẢ đơn, không đổi theo ô tìm kiếm / bộ lọc của bảng.
   Bấm một ô trạng thái, một loại đơn hoặc một ô tình trạng hạn thì lọc bảng bên dưới; bấm lại để bỏ lọc.
   Màn hình hẹp (dưới 960 px, ba khung sẽ xếp thành ba hàng) thì ẩn đi như Quản lý công việc: nút Thống kê ở đầu khung Quản lí đơn
   mở ba khung trong khung trượt từ phải (đang lọc theo một ô thống kê thì nút có chấm xanh). Màn hình rộng ra thì khung trượt tự đóng. */
import {
  FORM_STATUSES,
  FORM_STATUS_LABEL,
  type DeadlineState,
  type FormStats,
  type FormStatus,
} from '@ulaw/shared';
import { useEffect, useState } from 'react';
import { Button, ButtonLabel } from '../../components/Button';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { RefreshButton } from '../../components/RefreshButton';
import { Sheet } from '../../components/Sheet';
import { useMediaQuery } from '../../lib/useMediaQuery';
import type { UseQueryResult } from '@tanstack/react-query';
import styles from './FormStatsPanel.module.css';
import { DeadlineBars } from './DeadlineBars';
import { FormTypeDonut } from './FormTypeDonut';

/** Biểu tượng biểu đồ cột của nút Thống kê. */
const CHART_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 20h16" />
    <path d="M7 16v-5" />
    <path d="M12 16V6" />
    <path d="M17 16v-8" />
  </svg>
);

/**
 * Hàng thống kê đang hiện hay đã thay bằng nút Thống kê, khung trượt đang mở không.
 * @returns  narrow (hàng ẩn, có nút Thống kê), open, setOpen
 */
export function useFormStatsLayout() {
  const narrow = useMediaQuery('(max-width:960px)');
  const [open, setOpen] = useState(false);

  // Màn hình rộng ra, hàng thống kê hiện lại: đóng khung trượt
  useEffect(() => {
    if (!narrow) setOpen(false);
  }, [narrow]);

  return { narrow, open: open && narrow, setOpen };
}

/** Bố cục hàng thống kê (useFormStatsLayout). */
export type FormStatsLayout = ReturnType<typeof useFormStatsLayout>;

/**
 * Nút Thống kê ở đầu khung Quản lí đơn: chỉ có khi hàng thống kê ẩn.
 * @param layout  bố cục hàng thống kê
 * @param active  đang lọc theo một ô thống kê (chấm xanh)
 * @returns       nút, hoặc null
 */
export function StatsButton({ layout, active }: { layout: FormStatsLayout; active: boolean }) {
  if (!layout.narrow) return null;
  return (
    <Button className={styles.statsButton} aria-label="Thống kê" title={`${active ? 'Đang lọc theo thống kê. ' : ''}Xem thống kê`} onClick={() => layout.setOpen(true)}>
      {CHART_ICON}
      <ButtonLabel narrowHidden>Thống kê</ButtonLabel>
      {active && <i className={styles.dot} aria-label="đang lọc" />}
    </Button>
  );
}

interface FormStatsPanelProps {
  /** Bố cục hàng thống kê (useFormStatsLayout) */
  layout: FormStatsLayout;
  /** Kết quả useFormStats() */
  statsQuery: UseQueryResult<FormStats>;
  /** Trạng thái đang lọc ở bảng (null = không lọc) */
  activeStatus: string | null;
  /** Loại đơn đang lọc ở bảng (null = không lọc) */
  activeFormTypeId: string | null;
  /** Tình trạng hạn đang lọc ở bảng (null = không lọc) */
  activeDeadlineState: string | null;
  /** Bấm ô trạng thái */
  onToggleStatus: (status: FormStatus) => void;
  /** Bấm một loại đơn (lát hoặc dòng chú thích) */
  onToggleFormType: (formTypeId: string) => void;
  /** Bấm ô tình trạng hạn */
  onToggleDeadlineState: (state: DeadlineState) => void;
}

/** Một ô đếm: mã (để lọc), tên, số đơn, màu (theo màu trạng thái lá đơn). */
interface CountTile<Key extends string> {
  key: Key;
  label: string;
  count: number;
  color: FormStatus;
}

/** Phần trăm làm tròn của một phần trên tổng (tổng 0 thì 0). */
const percentOf = (part: number, total: number): number => (total ? Math.round((part * 100) / total) : 0);

/**
 * Ba khung thống kê; màn hình hẹp: khung trượt Thống kê.
 * @param props  xem FormStatsPanelProps
 * @returns      hàng ba thẻ (đang tải hiện khung trống, lỗi hiện câu báo kèm nút ↻), hoặc khung trượt
 */
export function FormStatsPanel({
  layout,
  statsQuery,
  activeStatus,
  activeFormTypeId,
  activeDeadlineState,
  onToggleStatus,
  onToggleFormType,
  onToggleDeadlineState,
}: FormStatsPanelProps) {
  const stats = statsQuery.data;
  const errorMessage = loadErrorMessage(statsQuery);

  const cards = (
    <>
      <section className={`${styles.card} ${styles.tileCard}`} aria-labelledby="stats-status-title">
        {/* Tiêu đề, nút ↻ (tải lại số liệu thống kê) · tổng số đơn */}
        <div className={styles.head}>
          <div className={styles.titleGroup}>
            <h2 id="stats-status-title">Theo trạng thái</h2>
            <RefreshButton query={statsQuery} label="thống kê theo trạng thái" size="small" />
          </div>
          {stats ? (
            <span className={styles.total}>
              <b>{stats.total}</b> đơn
            </span>
          ) : null}
        </div>
        {errorMessage ? <LoadError message={errorMessage} /> : null}
        {stats ? (
          <CountTiles
            tiles={FORM_STATUSES.map((status) => ({ key: status, label: FORM_STATUS_LABEL[status], count: stats.byStatus[status], color: status }))}
            total={stats.total}
            activeKey={activeStatus}
            onToggle={onToggleStatus}
          />
        ) : null}
        {!stats && !errorMessage ? <div className={styles.placeholder} aria-busy="true" /> : null}
      </section>

      <section className={`${styles.card} ${styles.typeCard}`} aria-labelledby="stats-type-title">
        {/* Tiêu đề, nút ↻ · số loại đơn. Hai khung dùng chung một lần tải, nên bấm ↻ ở khung nào cũng tải lại cả hai */}
        <div className={styles.head}>
          <div className={styles.titleGroup}>
            <h2 id="stats-type-title">Theo loại đơn</h2>
            <RefreshButton query={statsQuery} label="thống kê theo loại đơn" size="small" />
          </div>
          {stats ? (
            <span className={styles.total}>
              <b>{stats.byType.length}</b> loại đơn
            </span>
          ) : null}
        </div>
        {/* Lỗi tải: câu báo đỏ như khung Theo trạng thái; đang tải: khung trống */}
        {errorMessage ? <LoadError message={errorMessage} /> : null}
        {stats ? <FormTypeDonut stats={stats} activeFormTypeId={activeFormTypeId} onToggleFormType={onToggleFormType} /> : null}
        {!stats && !errorMessage ? <div className={styles.placeholder} aria-busy="true" /> : null}
      </section>

      <section className={styles.card} aria-labelledby="stats-deadline-title">
        {/* Tiêu đề, nút ↻ · tổng số đơn */}
        <div className={styles.head}>
          <div className={styles.titleGroup}>
            <h2 id="stats-deadline-title">Theo tình trạng hạn</h2>
            <RefreshButton query={statsQuery} label="thống kê theo tình trạng hạn" size="small" />
          </div>
          {stats ? (
            <span className={styles.total}>
              <b>{stats.total}</b> đơn
            </span>
          ) : null}
        </div>
        {errorMessage ? <LoadError message={errorMessage} /> : null}
        {stats ? (
          <DeadlineBars stats={stats} activeDeadlineState={activeDeadlineState} onToggleDeadlineState={onToggleDeadlineState} />
        ) : null}
        {!stats && !errorMessage ? <div className={styles.placeholder} aria-busy="true" /> : null}
      </section>
    </>
  );

  if (!layout.narrow) return <div className={styles.stats}>{cards}</div>;
  return (
    <Sheet open={layout.open} onClose={() => layout.setOpen(false)} title="Thống kê">
      {/* chỉ dựng các khung khi mở, để id tiêu đề các khung không có trong trang lúc đóng */}
      <div className={`${styles.stats} ${styles.sheet}`}>{layout.open && cards}</div>
    </Sheet>
  );
}

/**
 * Thanh tỉ lệ nhiều màu và các ô đếm (6 ô trạng thái, hoặc 6 ô tình trạng hạn).
 * @param tiles      các ô, theo thứ tự hiện
 * @param total      tổng để tính phần trăm
 * @param activeKey  ô đang lọc ở bảng (null = không lọc)
 * @param onToggle   bấm một ô
 * @returns          thanh và lưới ô; mỗi ô là nút bấm để lọc bảng
 */
function CountTiles<Key extends string>({
  tiles,
  total,
  activeKey,
  onToggle,
}: {
  tiles: CountTile<Key>[];
  total: number;
  activeKey: string | null;
  onToggle: (key: Key) => void;
}) {
  const shown = tiles.filter((tile) => tile.count > 0);
  return (
    <>
      <div className={styles.ratioBar} aria-hidden="true">
        {shown.length ? (
          shown.map((tile) => <span key={tile.key} className={styles[`bar_${tile.color}`]} style={{ flex: tile.count }} title={`${tile.label}: ${tile.count}`} />)
        ) : (
          <span style={{ flex: 1 }} />
        )}
      </div>
      <div className={styles.tiles}>
        {tiles.map((tile) => {
          const isOn = activeKey === tile.key;
          return (
            <button
              key={tile.key}
              type="button"
              className={`${styles.tile} ${isOn ? styles.on : ''}`}
              aria-pressed={isOn}
              title={`Bấm để lọc bảng theo “${tile.label}”`}
              onClick={() => onToggle(tile.key)}
            >
              <span className={styles.tileLabel}>
                <i className={styles[`bar_${tile.color}`]} />
                {tile.label}
              </span>
              <span className={styles.tileCount}>{tile.count}</span>
              <span className={styles.tilePercent}>{percentOf(tile.count, total)}%</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
