/* Ba khung thống kê đầu trang Quản lí đơn:
   "Theo trạng thái" (tổng, thanh tỉ lệ nhiều màu, 6 ô), "Theo loại đơn" (vành khuyên, FormTypeDonut)
   và "Theo tình trạng hạn" (thanh ngang, DeadlineBars; nằm dưới khung trạng thái).
   Số liệu đếm trên TẤT CẢ đơn, không đổi theo ô tìm kiếm / bộ lọc của bảng.
   Khung Theo trạng thái (StatusStatsCard), Theo tình trạng hạn (DeadlineStatsCard) dùng lại ở trang Đơn đã nộp, Đơn phụ trách,
   đếm trên các đơn của riêng danh sách đó; ở đó chỉ một khung nên luôn hiện, không có nút Thống kê.
   Khung Theo loại đơn (FormTypeStatsCard) dùng lại ở trang Quản lí loại đơn, cũng một khung, luôn hiện.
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
import { useEffect, useState, type ReactNode } from 'react';
import { Button, ButtonLabel } from '../../components/Button';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { RefreshButton } from '../../components/RefreshButton';
import { Sheet } from '../../components/Sheet';
import { useMediaQuery } from '../../lib/useMediaQuery';
import type { UseQueryResult } from '@tanstack/react-query';
import statusColors from '../../components/StatusColors.module.css';
import styles from './FormStatsPanel.module.css';
import { DeadlineBars } from '../../components/DeadlineBars';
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
 * Hàng khung thống kê.
 * Nhiều khung (Quản lí đơn): màn hình hẹp thì gom vào khung trượt Thống kê (mở bằng StatsButton).
 * Một khung (Đơn đã nộp, Đơn phụ trách): luôn hiện thẳng trên bảng, rộng hết trang, không có nút Thống kê.
 * @param layout    bố cục hàng thống kê (useFormStatsLayout); bỏ trống = một khung, luôn hiện
 * @param children  các khung
 * @returns         hàng khung, hoặc khung trượt
 */
export function StatsPanel({ layout, children }: { layout?: FormStatsLayout; children: ReactNode }) {
  if (!layout) return <div className={`${styles.stats} ${styles.oneColumn}`}>{children}</div>;
  if (!layout.narrow) return <div className={styles.stats}>{children}</div>;
  return (
    <Sheet open={layout.open} onClose={() => layout.setOpen(false)} title="Thống kê">
      {/* chỉ dựng các khung khi mở, để id tiêu đề các khung không có trong trang lúc đóng */}
      <div className={`${styles.stats} ${styles.sheet}`}>{layout.open && children}</div>
    </Sheet>
  );
}

/**
 * Tổng các số đếm (mỗi đơn nằm đúng một phần, nên là tổng số đơn).
 * @param counts  số đơn từng phần
 * @returns       tổng
 */
const sumOf = (counts: Record<string, number>): number => Object.values(counts).reduce((sum, count) => sum + count, 0);

/**
 * Đầu khung thống kê: tiêu đề, nút ↻ · tổng.
 * @param titleId  id tiêu đề (aria-labelledby của khung)
 * @param title    tiêu đề, vd "Theo trạng thái"
 * @param query    query của khung, cho nút ↻
 * @param total    số bên phải, vd tổng số đơn (chưa có thì bỏ trống)
 * @param unit     chữ sau số, vd "đơn"
 * @returns        hàng đầu khung
 */
function StatsHead({ titleId, title, query, total, unit }: { titleId: string; title: string; query: UseQueryResult<unknown>; total?: number; unit: string }) {
  return (
    <div className={styles.head}>
      <div className={styles.titleGroup}>
        <h2 id={titleId}>{title}</h2>
        <RefreshButton query={query} label={`thống kê ${title.toLowerCase()}`} size="small" />
      </div>
      {total !== undefined ? (
        <span className={styles.total}>
          <b>{total}</b> {unit}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Câu lỗi hoặc khung trống lúc đang tải, dưới đầu khung thống kê.
 * @param query    query của khung
 * @param hasData  đã có số liệu
 * @returns        câu báo lỗi (kèm ↻), khung trống, hoặc null
 */
function StatsLoadState({ query, hasData }: { query: UseQueryResult<unknown>; hasData: boolean }) {
  const errorMessage = loadErrorMessage(query);
  if (errorMessage) return <LoadError message={errorMessage} />;
  return hasData ? null : <div className={styles.placeholder} aria-busy="true" />;
}

/**
 * Khung "Theo trạng thái": tổng, thanh tỉ lệ, 6 ô trạng thái; bấm ô để lọc bảng.
 * @param query           query của số liệu (nút ↻, câu lỗi)
 * @param byStatus        số đơn theo trạng thái (chưa tải xong thì undefined)
 * @param activeStatus    trạng thái đang lọc ở bảng (null = không lọc)
 * @param onToggleStatus  bấm một ô
 * @returns               khung
 */
export function StatusStatsCard({
  query,
  byStatus,
  activeStatus,
  onToggleStatus,
}: {
  query: UseQueryResult<unknown>;
  byStatus: Record<FormStatus, number> | undefined;
  activeStatus: string | null;
  onToggleStatus: (status: FormStatus) => void;
}) {
  const total = byStatus && sumOf(byStatus);
  return (
    <section className={`${styles.card} ${styles.tileCard}`} aria-labelledby="stats-status-title">
      <StatsHead titleId="stats-status-title" title="Theo trạng thái" query={query} total={total} unit="đơn" />
      <StatsLoadState query={query} hasData={!!byStatus} />
      {byStatus ? (
        <CountTiles
          tiles={FORM_STATUSES.map((status) => ({ key: status, label: FORM_STATUS_LABEL[status], count: byStatus[status], color: status }))}
          total={total ?? 0}
          activeKey={activeStatus}
          onToggle={onToggleStatus}
        />
      ) : null}
    </section>
  );
}

/**
 * Khung "Theo tình trạng hạn": tổng và mỗi tình trạng một thanh ngang; bấm hàng để lọc bảng.
 * @param query                  query của số liệu (nút ↻, câu lỗi)
 * @param byDeadline             số đơn theo tình trạng hạn (chưa tải xong thì undefined)
 * @param activeDeadlineState    tình trạng đang lọc ở bảng (null = không lọc)
 * @param onToggleDeadlineState  bấm một hàng
 * @returns                      khung
 */
export function DeadlineStatsCard({
  query,
  byDeadline,
  activeDeadlineState,
  onToggleDeadlineState,
}: {
  query: UseQueryResult<unknown>;
  byDeadline: Record<DeadlineState, number> | undefined;
  activeDeadlineState: string | null;
  onToggleDeadlineState: (state: DeadlineState) => void;
}) {
  const total = byDeadline && sumOf(byDeadline);
  return (
    <section className={styles.card} aria-labelledby="stats-deadline-title">
      <StatsHead titleId="stats-deadline-title" title="Theo tình trạng hạn" query={query} total={total} unit="đơn" />
      <StatsLoadState query={query} hasData={!!byDeadline} />
      {byDeadline ? (
        <DeadlineBars byDeadline={byDeadline} total={total ?? 0} activeDeadlineState={activeDeadlineState} onToggleDeadlineState={onToggleDeadlineState} />
      ) : null}
    </section>
  );
}

/**
 * Khung "Theo loại đơn": vành khuyên và chú thích; bấm một loại đơn để lọc bảng.
 * @param query              query của số liệu (nút ↻, câu lỗi); trang Quản lí đơn: cả ba khung dùng chung một lần tải
 * @param activeFormTypeId   loại đơn đang lọc ở bảng (null = không lọc)
 * @param onToggleFormType   bấm một loại đơn (lát hoặc dòng chú thích)
 * @returns                  khung
 */
export function FormTypeStatsCard({
  query,
  activeFormTypeId,
  onToggleFormType,
}: {
  query: UseQueryResult<FormStats>;
  activeFormTypeId: string | null;
  onToggleFormType: (formTypeId: string) => void;
}) {
  const stats = query.data;
  return (
    <section className={`${styles.card} ${styles.typeCard}`} aria-labelledby="stats-type-title">
      <StatsHead titleId="stats-type-title" title="Theo loại đơn" query={query} total={stats?.byType.length} unit="loại đơn" />
      <StatsLoadState query={query} hasData={!!stats} />
      {stats ? <FormTypeDonut stats={stats} activeFormTypeId={activeFormTypeId} onToggleFormType={onToggleFormType} /> : null}
    </section>
  );
}

/**
 * Ba khung thống kê của trang Quản lí đơn; màn hình hẹp: khung trượt Thống kê.
 * @param props  xem FormStatsPanelProps
 * @returns      hàng ba khung (đang tải hiện khung trống, lỗi hiện câu báo kèm nút ↻), hoặc khung trượt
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
  return (
    <StatsPanel layout={layout}>
      <StatusStatsCard query={statsQuery} byStatus={stats?.byStatus} activeStatus={activeStatus} onToggleStatus={onToggleStatus} />

      {/* Ba khung dùng chung một lần tải, nên bấm ↻ ở khung nào cũng tải lại cả ba */}
      <FormTypeStatsCard query={statsQuery} activeFormTypeId={activeFormTypeId} onToggleFormType={onToggleFormType} />

      <DeadlineStatsCard
        query={statsQuery}
        byDeadline={stats?.byDeadline}
        activeDeadlineState={activeDeadlineState}
        onToggleDeadlineState={onToggleDeadlineState}
      />
    </StatsPanel>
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
          shown.map((tile) => <span key={tile.key} className={statusColors[`bar_${tile.color}`]} style={{ flex: tile.count }} title={`${tile.label}: ${tile.count}`} />)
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
                <i className={statusColors[`bar_${tile.color}`]} />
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
