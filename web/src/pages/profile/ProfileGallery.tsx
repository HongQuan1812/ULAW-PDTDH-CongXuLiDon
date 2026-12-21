/* Lưới thẻ dưới thẻ thông tin (trang của mình và trang người khác): mỗi thẻ dẫn tới một trang con (Đơn đã nộp, Đơn phụ trách…).
   Thẻ theo kiểu thẻ số liệu của app Quản lý công việc: biểu tượng · tên · tổng, thanh chia đoạn, danh sách số từng phần.
   Sau này thêm trang con (vd Điểm) chỉ cần thêm đường dẫn ở PROFILE_SUBPAGES, biểu tượng ở PROFILE_SUBPAGE_ICON
   và một thẻ ở trang thông tin. */
import type { ReactNode } from 'react';
import { Link, useNavigate, useLocation } from 'react-router';
import { DEADLINE_STATES, DEADLINE_STATE_LABEL, FORM_STATUSES, FORM_STATUS_LABEL, type ListFilter } from '@ulaw/shared';
import { DEADLINE_STATE_FILTERS, FORM_STATUS_FILTERS } from '../../api/forms';
import { useListCounts, type ListSource } from '../../api/lists';
import { Icon } from '../../app/pageIcons';
import { FLASH_CLASS, useFlashing } from '../../lib/flash';
import {
  PROFILE_SUBPAGE_LABEL,
  profileSubpagePath,
  profileTileFlashKey,
  readPreviousPageLabel,
  type ProfileSubpage,
  type ReturnState,
} from '../../app/paths';
import { BackButton } from '../../components/BackButton';
import { DEADLINE_STATE_COLOR } from '../../components/StatusPill';
import styles from './ProfilePage.module.css';

/** Biểu tượng của từng trang con trên thẻ. */
const PROFILE_SUBPAGE_ICON: Record<ProfileSubpage, ReactNode> = {
  // tờ đơn có mũi tên gửi đi
  submitted: (
    <Icon>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M12 18v-6M9.5 14.5 12 12l2.5 2.5" />
    </Icon>
  ),
  // khay nhận đơn
  handled: (
    <Icon>
      <path d="M22 12h-6l-2 3h-4l-2-3H2" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </Icon>
  ),
  // mũ tốt nghiệp
  grades: (
    <Icon>
      <path d="M22 10 12 5 2 10l10 5 10-5z" />
      <path d="M6 12v5c3 2 9 2 12 0v-5M22 10v6" />
    </Icon>
  ),
  // tờ lịch có các buổi học
  schedule: (
    <Icon>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4M7.5 14h3M13.5 14h3M7.5 17.5h3" />
    </Icon>
  ),
  // bảng kẹp giấy thi có dấu tích
  exams: (
    <Icon>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3h6v1M9 12.5l2 2 4-4M9 18h6" />
    </Icon>
  ),
};

/** Một thẻ trong lưới. */
export interface ProfileGalleryTile {
  subpage: ProfileSubpage;
  /** tổng bên phải tên, vd "18 đơn" */
  total: ReactNode;
  /** phần dưới tên: thanh chia đoạn và danh sách số */
  body: ReactNode;
  /** nút ở góc phải trên (không bắt buộc), vd Nộp đơn mới */
  action?: ReactNode;
}

/**
 * Lưới thẻ dẫn tới các trang con của một trang thông tin.
 * @param profilePath   đường dẫn trang thông tin, vd PAGE_PATH.profile, personProfilePath('sv-2')
 * @param profileLabel  tên trang thông tin, cho nút "‹ Quay lại …" ở trang con
 * @param tiles         các thẻ, theo thứ tự hiện
 * @returns             lưới thẻ
 */
export function ProfileGallery({ profilePath, profileLabel, tiles }: { profilePath: string; profileLabel: string; tiles: ProfileGalleryTile[] }) {
  return (
    // khối bọc đo độ rộng chỗ đặt lưới (container query) để chọn 1, 2 hoặc 4 cột, không có 3 cột
    <div className={styles.galleryWrap}>
      <nav className={styles.gallery} aria-label="Các mục của trang thông tin">
        {/* nút trong thẻ đặt cạnh link (không lồng nút trong link), đè lên góc phải trên của thẻ */}
        {tiles.map((tile) => (
          <GalleryTile key={tile.subpage} tile={tile} profilePath={profilePath} profileLabel={profileLabel} />
        ))}
      </nav>
    </div>
  );
}

/**
 * Một thẻ của lưới: link tới trang con, nút ở góc phải trên (nếu có); chớp khi có flash([profileTileFlashKey(trang con)]).
 * @param tile          thẻ
 * @param profilePath   đường dẫn trang thông tin
 * @param profileLabel  tên trang thông tin, cho nút "‹ Quay lại …" ở trang con
 * @returns             thẻ
 */
function GalleryTile({ tile, profilePath, profileLabel }: { tile: ProfileGalleryTile; profilePath: string; profileLabel: string }) {
  const { subpage, total, body, action } = tile;
  const flashing = useFlashing(profileTileFlashKey(subpage));
  return (
    <div className={styles.galleryTile}>
      <Link
        to={profileSubpagePath(profilePath, subpage)}
        state={{ previousPageLabel: profileLabel } satisfies ReturnState}
        className={`${styles.galleryCard} ${flashing ? FLASH_CLASS : ''}`}
      >
        <span className={styles.galleryHead}>
          <span className={styles.galleryIcon}>{PROFILE_SUBPAGE_ICON[subpage]}</span>
          <strong className={styles.galleryName}>{PROFILE_SUBPAGE_LABEL[subpage]}</strong>
          <span className={styles.galleryTotal}>{total}</span>
        </span>
        {body}
      </Link>
      {action && <div className={styles.galleryAction}>{action}</div>}
    </div>
  );
}

/** Cách chia đơn của thẻ: các phần (tên, màu) và điều kiện lọc ra đơn của từng phần, cùng thứ tự. */
export interface FormCountParts {
  filters: readonly ListFilter[];
  /** từng phần: mã, tên, màu CSS (vd var(--s-xet-fg)) */
  parts: { key: string; label: string; color: string }[];
}

/** Chia theo trạng thái đơn, màu như nhãn trạng thái. */
export const FORM_STATUS_PARTS: FormCountParts = {
  filters: FORM_STATUS_FILTERS,
  parts: FORM_STATUSES.map((status) => ({ key: status, label: FORM_STATUS_LABEL[status], color: `var(--s-${status}-fg)` })),
};

/** Chia theo tình trạng hạn, màu như khung Theo tình trạng hạn của Quản lí đơn. */
export const DEADLINE_STATE_PARTS: FormCountParts = {
  filters: DEADLINE_STATE_FILTERS,
  parts: DEADLINE_STATES.map((state) => ({
    key: state,
    label: DEADLINE_STATE_LABEL[state],
    color: DEADLINE_STATE_COLOR[state] === 'none' ? 'var(--faint)' : `var(--s-${DEADLINE_STATE_COLOR[state]}-fg)`,
  })),
};

/**
 * Đếm đơn của một nguồn theo từng phần. Tổng và phần thân của thẻ cùng gọi, dùng chung một lần tải
 * (cùng lần tải với khung thống kê ở trang con).
 * Các phần phải chia hết đơn (mỗi đơn đúng một phần) để tổng các phần là tổng số đơn.
 * @param source  nguồn danh sách đơn
 * @param parts   cách chia, vd FORM_STATUS_PARTS
 * @returns       số đơn từng phần (theo thứ tự parts), tổng, đang tải, lỗi
 */
function useFormPartCounts<Row>(source: ListSource<Row>, { filters }: FormCountParts) {
  const { data: counts = [], isPending, isError } = useListCounts(source, filters);
  const total = counts.reduce((sum, count) => sum + count, 0);
  return { counts, total, isPending, isError };
}

/**
 * Tổng số đơn bên phải tên thẻ.
 * @param source  nguồn danh sách đơn của thẻ
 * @param parts   các phần của thân thẻ (cùng lần tải với thân thẻ)
 * @returns       "N đơn"; chưa tải xong hoặc lỗi thì để trống
 */
export function FormTotal<Row>({ source, parts }: { source: ListSource<Row>; parts: FormCountParts }) {
  const { total, isPending, isError } = useFormPartCounts(source, parts);
  return isPending || isError ? null : <>{total} đơn</>;
}

/**
 * Phần thân thẻ đơn: thanh chia đoạn theo từng phần, mỗi phần có đơn một dòng: chấm màu · tên · số.
 * @param source  nguồn danh sách đơn của thẻ
 * @param parts   các phần, vd FORM_STATUS_PARTS (theo trạng thái), DEADLINE_STATE_PARTS (theo tình trạng hạn)
 * @returns       thanh và danh sách; đang tải / lỗi / chưa có đơn thì thanh xám và một câu
 */
export function FormBreakdown<Row>({ source, parts }: { source: ListSource<Row>; parts: FormCountParts }) {
  const { counts, isPending, isError } = useFormPartCounts(source, parts);
  const shownParts = parts.parts.map((part, index) => ({ ...part, count: counts[index] ?? 0 })).filter((part) => part.count > 0);

  // chưa có số: thanh xám và câu báo
  const emptyText = isPending ? 'Đang tải…' : isError ? 'Không tải được số đơn' : shownParts.length ? null : 'Chưa có đơn nào';
  if (emptyText) {
    return (
      <span className={styles.galleryBody}>
        <span className={`${styles.galleryBar} ${styles.galleryBarEmpty}`} aria-hidden="true" />
        <span className={styles.galleryEmpty}>{emptyText}</span>
      </span>
    );
  }

  return (
    <span className={styles.galleryBody}>
      <span className={styles.galleryBar} aria-hidden="true">
        {shownParts.map(({ key, color, count }) => (
          <i key={key} style={{ flex: count, background: color }} />
        ))}
      </span>
      <span className={styles.galleryList}>
        {shownParts.map(({ key, label, color, count }) => (
          <span key={key} className={styles.galleryRow}>
            <i className={styles.galleryDot} style={{ background: color }} />
            <span>{label}</span>
            <b>{count}</b>
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * Khung trang con: nút "‹ Quay lại <trang thông tin>" rồi nội dung.
 * Mở từ thẻ thì quay lại trang trước (giữ nút quay lại của trang thông tin); mở thẳng bằng link thì về trang thông tin.
 * @param profilePath   đường dẫn trang thông tin
 * @param profileLabel  tên trang thông tin
 * @param children      nội dung trang con
 * @returns             trang
 */
export function ProfileSubpageLayout({ profilePath, profileLabel, children }: { profilePath: string; profileLabel: string; children: ReactNode }) {
  const navigate = useNavigate();
  const openedFromGallery = !!readPreviousPageLabel(useLocation().state);

  return (
    <div className={styles.page}>
      <BackButton label={profileLabel} onClick={() => (openedFromGallery ? navigate(-1) : navigate(profilePath))} />
      {children}
    </div>
  );
}
