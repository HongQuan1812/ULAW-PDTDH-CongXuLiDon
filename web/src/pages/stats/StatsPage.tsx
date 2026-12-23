/* Trang Thống kê (Người quản lí, Admin): số liệu theo năm học, không chọn học kỳ.
   Đầu trang chọn Bậc · Hình thức · Năm học; các tab Quy mô · Tốt nghiệp · Học tập và đào tạo · Học phí · Đơn từ.
   Mỗi tab là một lưới: thẻ chỉ số trước, khối biểu đồ sau; khối đầu lấp các ô còn trống của hàng thẻ cuối, không để ô trống (StatsPage.module.css).
   Học tập và đào tạo: bấm một đơn vị ở vành khuyên thì mở chi tiết đơn vị đó; Quy mô: bấm một ngành ở bảng Theo ngành thì mở chi tiết ngành đó
   (nút Quay lại về trang đầu của tab). */
import { useState, type CSSProperties } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  STATS_TABS,
  STATS_TAB_LABEL,
  type StatBlock,
  type StatsOption,
  type StatsQuery,
  type StatsTabResponse,
  type StatsTab,
  type StatsYearTab,
} from '@ulaw/shared';
import { useStatsFilters, useStatsLearningUnit, useStatsScaleMajor, useStatsTab } from '../../api/stats';
import { BackButton } from '../../components/BackButton';
import { DeadlineBars } from '../../components/DeadlineBars';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { RankedDonut } from '../../components/RankedDonut';
import { RefreshButton } from '../../components/RefreshButton';
import { Tabs, tabButtonId, tabPanelId } from '../../components/Tabs';
import { PAGE_LABEL } from '../../app/paths';
import { GraduationPanel } from './GraduationPanel';
import { MajorBlock } from './MajorBlock';
import { StatCard } from './StatCard';
import styles from './StatsPage.module.css';

/** Tiền tố id của hàng tab. */
const TAB_ID_PREFIX = 'stats';

/** Lưới 2 cột (2 rãnh, thẻ chiếm 1) và 3 cột (6 rãnh, thẻ chiếm 2, để hai khối chia đôi được một hàng). */
const GRID_LAYOUTS = [
  { columns: 2, tracks: 2 },
  { columns: 3, tracks: 6 },
] as const;

/** Chữ của lựa chọn "Tất cả hình thức" (mã ''). */
const ALL_STUDY_TYPES_LABEL = 'Tất cả hình thức';

/**
 * Số rãnh mỗi khối biểu đồ chiếm trong lưới, để không còn ô trống: khối đầu lấp các ô còn trống ở hàng thẻ cuối;
 * các khối sau xếp từng cặp chia đôi hàng, lẻ một khối thì khối cuối rộng hết hàng.
 * @param cardCount   số thẻ chỉ số
 * @param blockCount  số khối biểu đồ
 * @param columns     số thẻ một hàng
 * @param tracks      số rãnh của lưới
 * @returns           số rãnh của từng khối, theo thứ tự khối
 */
function blockSpans(cardCount: number, blockCount: number, columns: number, tracks: number): number[] {
  // Khối đầu lấp phần còn trống của hàng thẻ cuối
  const spans: number[] = [];
  const freeCards = cardCount % columns ? columns - (cardCount % columns) : 0;
  if (freeCards && blockCount) spans.push((freeCards * tracks) / columns);

  // Các khối còn lại: từng cặp chia đôi hàng, khối lẻ cuối cùng rộng hết hàng
  const restCount = blockCount - spans.length;
  for (let i = 0; i < restCount; i++) spans.push(i === restCount - 1 && restCount % 2 ? tracks : tracks / 2);
  return spans;
}

/**
 * Một khối biểu đồ trong khung: tên khối và hình.
 * @param block        vành khuyên, thanh Theo tình trạng hạn hoặc khối Theo ngành (bảng | ba vành khuyên)
 * @param spanStyle    số rãnh khối chiếm ở lưới 2 cột, 3 cột (biến CSS --span-2, --span-3)
 * @param onOpenUnit   bấm một đơn vị ở vành khuyên có opensUnit
 * @param onOpenMajor  bấm một ngành ở bảng Theo ngành
 * @returns            <section> có khung
 */
function StatBlockFrame({ block, spanStyle, onOpenUnit, onOpenMajor }: { block: StatBlock; spanStyle: CSSProperties } & Omit<StatsGridHandlers, 'onSelectYear'>) {
  const titleId = `stat-block-${block.key}`;
  return (
    <section className={`${styles.frame} ${styles.block}`} style={spanStyle} aria-labelledby={titleId}>
      {/* khối Theo ngành tự ghi tên khối (kèm nút Bảng | Biểu đồ) */}
      {block.kind !== 'majors' && (
        <h3 id={titleId} className={styles.blockTitle}>
          {block.title}
        </h3>
      )}
      {block.kind === 'donut' ? (
        <RankedDonut
          items={block.items}
          total={block.items.reduce((sum, item) => sum + item.count, 0)}
          unit={block.unit}
          itemNoun={block.itemNoun}
          coloredCount={block.coloredCount}
          colorKeys={block.colorKeys}
          onClickItem={block.opensUnit ? (key) => onOpenUnit({ id: key, name: block.items.find((item) => item.key === key)?.name ?? key }) : undefined}
          clickTitle={(name) => `Bấm để xem chi tiết ${name}`}
        />
      ) : block.kind === 'majors' ? (
        <MajorBlock titleId={titleId} title={block.title} rows={block.rows} total={block.total} onOpenMajor={onOpenMajor} />
      ) : (
        <DeadlineBars byDeadline={block.byDeadline} total={Object.values(block.byDeadline).reduce((sum, count) => sum + count, 0)} />
      )}
    </section>
  );
}

/** Bấm cột năm ở một thẻ, bấm một đơn vị ở vành khuyên, bấm một ngành ở bảng Theo ngành. */
interface StatsGridHandlers {
  onSelectYear: (year: string) => void;
  onOpenUnit: (unit: StatsOption) => void;
  onOpenMajor: (major: string) => void;
}

/**
 * Lưới thẻ chỉ số và khối biểu đồ của một tab, hoặc câu đang tải / lỗi.
 * @param tabQuery  kết quả useQuery của tab (data = { cards, blocks })
 * @param handlers  xem StatsGridHandlers
 * @returns         lưới
 */
function StatsGrid({ tabQuery, onSelectYear, onOpenUnit, onOpenMajor }: { tabQuery: UseQueryResult<StatsTabResponse> } & StatsGridHandlers) {
  const data = tabQuery.data;
  const loadError = loadErrorMessage(tabQuery);
  if (!data) return loadError ? <LoadError message={loadError} /> : <p className={styles.muted}>Đang tải số liệu…</p>;

  // Số rãnh của từng khối ở lưới 2 cột, 3 cột; CSS chọn theo bề rộng lưới
  const spansByLayout = GRID_LAYOUTS.map(({ columns, tracks }) => blockSpans(data.cards.length, data.blocks.length, columns, tracks));
  return (
    <div className={styles.gridBox}>
      <div className={styles.grid}>
        {data.cards.map((card) => (
          <StatCard key={card.key} card={card} onSelectYear={onSelectYear} />
        ))}
        {data.blocks.map((block, i) => (
          <StatBlockFrame
            key={block.key}
            block={block}
            spanStyle={{ '--span-2': spansByLayout[0]![i], '--span-3': spansByLayout[1]![i] } as CSSProperties}
            onOpenUnit={onOpenUnit}
            onOpenMajor={onOpenMajor}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Nội dung một tab theo năm học.
 * @param tab       tab
 * @param query     Bậc, Hình thức, Năm học
 * @param handlers  xem StatsGridHandlers
 * @returns         lưới của tab
 */
function YearTabPanel({ tab, query, ...handlers }: { tab: StatsYearTab; query: StatsQuery } & StatsGridHandlers) {
  return <StatsGrid tabQuery={useStatsTab(tab, query)} {...handlers} />;
}

/**
 * Chi tiết một phần của tab (một đơn vị, một ngành): nút quay lại trang đầu của tab, tên, lưới.
 * @param title      tên đơn vị / ngành
 * @param backLabel  chữ sau "Quay lại", vd 'tất cả đơn vị'
 * @param tabQuery   kết quả useQuery của phần đó
 * @param onBack     về trang đầu của tab
 * @param handlers   xem StatsGridHandlers
 * @returns          đầu khối và lưới
 */
function DetailPanel({
  title,
  backLabel,
  tabQuery,
  onBack,
  ...handlers
}: { title: string; backLabel: string; tabQuery: UseQueryResult<StatsTabResponse>; onBack: () => void } & StatsGridHandlers) {
  return (
    <div className={styles.unitPanel}>
      <BackButton label={backLabel} onClick={onBack} />
      <h2 className={styles.unitTitle}>{title}</h2>
      <StatsGrid tabQuery={tabQuery} {...handlers} />
    </div>
  );
}

/**
 * Tab Học tập và đào tạo của một đơn vị phụ trách.
 * @param unit      đơn vị đang xem
 * @param query     Bậc, Hình thức, Năm học
 * @param onBack    về trang đầu của tab
 * @param handlers  xem StatsGridHandlers
 * @returns         chi tiết đơn vị
 */
function LearningUnitPanel({ unit, query, onBack, ...handlers }: { unit: StatsOption; query: StatsQuery; onBack: () => void } & StatsGridHandlers) {
  return <DetailPanel title={unit.name} backLabel="tất cả đơn vị" tabQuery={useStatsLearningUnit(unit.id, query)} onBack={onBack} {...handlers} />;
}

/**
 * Tab Quy mô của một ngành: sáu thẻ chỉ đếm SV ngành đó.
 * @param major     tên ngành đang xem
 * @param query     Bậc, Hình thức, Năm học
 * @param onBack    về trang đầu của tab
 * @param handlers  xem StatsGridHandlers
 * @returns         chi tiết ngành
 */
function ScaleMajorPanel({ major, query, onBack, ...handlers }: { major: string; query: StatsQuery; onBack: () => void } & StatsGridHandlers) {
  return <DetailPanel title={major} backLabel="tất cả ngành" tabQuery={useStatsScaleMajor({ ...query, major })} onBack={onBack} {...handlers} />;
}

/**
 * Trang Thống kê.
 * @returns  đầu trang (tên, bộ lọc), hàng tab, nội dung tab
 */
export function StatsPage() {
  const filtersQuery = useStatsFilters();
  const filters = filtersQuery.data;
  const [tab, setTab] = useState<StatsTab>('scale');
  // Đơn vị đang xem chi tiết ở tab Học tập; null = trang đầu của tab
  const [learningUnit, setLearningUnit] = useState<StatsOption | null>(null);
  // Ngành đang xem chi tiết ở tab Quy mô; null = trang đầu của tab
  const [scaleMajor, setScaleMajor] = useState<string | null>(null);

  // Bộ lọc người dùng đã chọn; chưa chọn thì lấy mặc định của máy chủ
  const [chosen, setChosen] = useState<Partial<StatsQuery>>({});
  const query: StatsQuery | null = filters
    ? { level: chosen.level ?? filters.defaultLevel, studyType: chosen.studyType ?? filters.defaultStudyType, year: chosen.year ?? filters.defaultYear }
    : null;

  /**
   * Đổi một bộ lọc.
   * @param changes  Bậc, Hình thức hoặc Năm học mới
   */
  const choose = (changes: Partial<StatsQuery>) => setChosen((current) => ({ ...current, ...changes }));
  // Bấm cột năm, đơn vị, ngành: dùng chung cho mọi lưới
  const gridHandlers: StatsGridHandlers = { onSelectYear: (year) => choose({ year }), onOpenUnit: setLearningUnit, onOpenMajor: setScaleMajor };

  return (
    <div className={styles.page}>
      {/* Đầu trang: tên + ↻ bên trái, Bậc · Hình thức · Năm học bên phải (hẹp thì xuống dòng) */}
      <div className={styles.head}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>{PAGE_LABEL.stats}</h1>
          <RefreshButton query={filtersQuery} label={PAGE_LABEL.stats} size="small" />
        </div>
        {filters && query && (
          <div className={styles.filters}>
            <label className={styles.filter}>
              <span>Bậc</span>
              <select value={query.level} onChange={(event) => choose({ level: event.target.value })}>
                {filters.levels.map((level) => (
                  <option key={level.id} value={level.id}>
                    {level.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.filter}>
              <span>Hình thức</span>
              <select value={query.studyType} onChange={(event) => choose({ studyType: event.target.value })}>
                <option value="">{ALL_STUDY_TYPES_LABEL}</option>
                {filters.studyTypes.map((studyType) => (
                  <option key={studyType.id} value={studyType.id}>
                    {studyType.name}
                  </option>
                ))}
              </select>
            </label>
            {/* Tốt nghiệp theo năm nhập học, không chọn năm học */}
            {tab !== 'graduation' && (
              <label className={styles.filter}>
                <span>Năm học</span>
                <select value={query.year} onChange={(event) => choose({ year: event.target.value })}>
                  {filters.years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
      </div>

      <Tabs
        idPrefix={TAB_ID_PREFIX}
        label="Nhóm số liệu"
        selectedId={tab}
        onSelect={setTab}
        tabs={STATS_TABS.map((statsTab) => ({ id: statsTab, content: STATS_TAB_LABEL[statsTab] }))}
      />

      {/* Nội dung tab; Tốt nghiệp theo năm nhập học (chỉ Bậc, Hình thức) */}
      <div id={tabPanelId(TAB_ID_PREFIX)} role="tabpanel" aria-labelledby={tabButtonId(TAB_ID_PREFIX, tab)} className={styles.panel}>
        {!query ? (
          loadErrorMessage(filtersQuery) ? <LoadError message={loadErrorMessage(filtersQuery)!} /> : <p className={styles.muted}>Đang tải…</p>
        ) : tab === 'graduation' ? (
          <GraduationPanel query={{ level: query.level, studyType: query.studyType }} />
        ) : tab === 'learning' && learningUnit ? (
          <LearningUnitPanel key={learningUnit.id} unit={learningUnit} query={query} onBack={() => setLearningUnit(null)} {...gridHandlers} />
        ) : tab === 'scale' && scaleMajor ? (
          <ScaleMajorPanel key={scaleMajor} major={scaleMajor} query={query} onBack={() => setScaleMajor(null)} {...gridHandlers} />
        ) : (
          <YearTabPanel key={tab} tab={tab} query={query} {...gridHandlers} />
        )}
      </div>
    </div>
  );
}
