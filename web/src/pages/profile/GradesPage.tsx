/* Trang con "Điểm" của trang thông tin cá nhân (#/thong-tin-ca-nhan/diem) hoặc của trang xem người khác (#/ho-so/<id>/diem),
   mở từ thẻ Điểm: điểm theo MSSV chính của người đó. Xem người khác cần quyền viewApplicant (cán bộ, Admin).
   Trên cùng là thẻ Thống kê GPA (GPA tích lũy theo thang đang chọn, biểu đồ GPA từng học kỳ), dưới là thẻ Điểm từng học kỳ:
   tiêu đề + nút ↻. Cả hai thẻ có nút Thang 4 / Thang 10 (GpaScaleSwitch, chung một lựa chọn với nhau và với thẻ Điểm ở trang thông tin),
   rồi các học kỳ theo khung nhóm đóng / mở của Danh sách công việc (app Quản lý công việc):
   mỗi học kỳ một nhóm, mới trên cùng; mở trang thì chỉ học kỳ mới nhất đã có điểm mở. Đóng: GPA học kỳ bên phải hàng tên; mở: bảng điểm, GPA học kỳ là dòng cuối.
   Bảng: môn (tên, mã), tín chỉ, điểm theo thang đang chọn, điểm chữ; chưa có điểm ghi "Chưa có điểm"; môn chỉ chấm Đạt / Không đạt không tính GPA. */
import { useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { GRADES_NOTICE, groupGradesByTerm, markLabel, subjectGradeKind, type GradeTerm, type OverallGpa, type SubjectGrade, type TermGpa } from '@ulaw/shared';
import { useGradesOf } from '../../api/grades';
import { PAGE_LABEL, PAGE_PATH, PERSON_PROFILE_LABEL, personProfilePath } from '../../app/paths';
import { CollapsibleGroup, CollapsibleGroupBox } from '../../components/CollapsibleGroup';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { RefreshButton } from '../../components/RefreshButton';
import tableStyles from '../../components/table/table.module.css';
import { formatDate } from '../../lib/format';
import { GpaScaleSwitch, useGpaScale, type GpaScale } from './GpaScale';
import { GpaTrendChart } from './GpaTrendChart';
import { ProfileSubpageLayout } from './ProfileGallery';
import profileStyles from './ProfilePage.module.css';
import { SchoolDataNotice } from './SchoolDataNotice';
import styles from './GradesPage.module.css';

/**
 * Trang Điểm của mình.
 * @returns  trang: nút quay lại, thẻ Điểm
 */
export function MyGradesPage() {
  return <GradesPage profilePath={PAGE_PATH.profile} profileLabel={PAGE_LABEL.profile} />;
}

/**
 * Trang Điểm của người trong đường dẫn.
 * @returns  trang: nút quay lại, thẻ Điểm
 */
export function PersonGradesPage() {
  const { userId = '' } = useParams();
  return <GradesPage userId={userId} profilePath={personProfilePath(userId)} profileLabel={PERSON_PROFILE_LABEL} />;
}

/**
 * Trang Điểm: tải điểm, gom theo học kỳ rồi hiện.
 * @param userId        id người đang xem; bỏ trống = của mình
 * @param profilePath   đường dẫn trang thông tin để quay lại
 * @param profileLabel  tên trang thông tin trên nút quay lại
 * @returns             trang
 */
function GradesPage({ userId, profilePath, profileLabel }: { userId?: string; profilePath: string; profileLabel: string }) {
  const gradesQuery = useGradesOf(userId);
  const grades = gradesQuery.data;
  const terms = useMemo(() => (grades ? groupGradesByTerm(grades) : []), [grades]);
  const loadError = loadErrorMessage(gradesQuery);
  const title = 'Điểm từng học kỳ';

  return (
    <ProfileSubpageLayout profilePath={profilePath} profileLabel={profileLabel}>
      {grades && <GpaStatsCard overall={grades.overall} terms={terms} />}
      <section className={`${profileStyles.card} ${profileStyles.tableCard}`} aria-labelledby="grades-title">
        <div className={profileStyles.sectionHead}>
          <div className={profileStyles.titleGroup}>
            <h1 id="grades-title">{title}</h1>
            <RefreshButton query={gradesQuery} label={title} size="small" />
          </div>
          <GpaScaleSwitch name="gpa-scale-page" />
        </div>
        {/* câu nhắc điểm có thể thay đổi, như trang Lịch học, Lịch thi */}
        <div className={profileStyles.pageNotice}>
          <SchoolDataNotice text={GRADES_NOTICE} />
        </div>
        {grades ? (
          <div className={styles.body}>
            {terms.length ? <TermGroups terms={terms} /> : <p className={profileStyles.muted}>Chưa có điểm môn nào.</p>}
          </div>
        ) : (
          <div className={styles.body}>{loadError ? <LoadError message={loadError} /> : <p className={profileStyles.muted}>Đang tải điểm…</p>}</div>
        )}
      </section>
    </ProfileSubpageLayout>
  );
}

/**
 * Thẻ Thống kê GPA, thẻ riêng nằm trên thẻ Điểm từng học kỳ: GPA tích lũy theo thang đang chọn (nút Thang 4 / Thang 10 ở đầu thẻ), tín chỉ tích lũy,
 * ngày trường tính lại; bên phải (điện thoại: bên dưới) là biểu đồ đường GPA từng học kỳ.
 * @param overall  GPA tích lũy; null = trường chưa tính
 * @param terms    các học kỳ, mới trước (vẽ biểu đồ)
 * @returns        thẻ thống kê
 */
function GpaStatsCard({ overall, terms }: { overall: OverallGpa | null; terms: GradeTerm[] }) {
  const [scale] = useGpaScale();
  const gpa = overall ? (scale === '10' ? overall.gpa10 : overall.gpa4) : null;
  return (
    <section className={`${profileStyles.card} ${styles.statsCard}`} aria-labelledby="gpa-stats-title">
      {/* tiêu đề + nút Thang 4 / Thang 10 (cùng lựa chọn với nút ở thẻ Điểm từng học kỳ: đổi một nút là đổi cả trang) */}
      <div className={styles.statsHead}>
        <h2 id="gpa-stats-title" className={styles.statsTitle}>
          Thống kê GPA
        </h2>
        <GpaScaleSwitch name="gpa-scale-stats" />
      </div>

      {/* số liệu tích lũy */}
      {overall && gpa !== null ? (
        <div className={styles.overall}>
          <div className={styles.overallStat}>
            <span>GPA tích lũy</span>
            <b>
              {markLabel(gpa)} <small>/ {scale}</small>
            </b>
          </div>
          <div className={styles.overallStat}>
            <span>Tín chỉ tích lũy</span>
            <b>{overall.credits ?? '–'}</b>
          </div>
          {overall.updatedAt && <p className={styles.updated}>Trường cập nhật ngày {formatDate(overall.updatedAt)}</p>}
        </div>
      ) : (
        <p className={profileStyles.muted}>Chưa có GPA tích lũy.</p>
      )}

      {/* biểu đồ GPA từng học kỳ */}
      <GpaTrendChart terms={terms} scale={scale} variant="page" />
    </section>
  );
}

/**
 * Các học kỳ, mỗi học kỳ một nhóm đóng / mở. Mở trang thì chỉ học kỳ mới nhất đã có điểm mở.
 * @param terms  các học kỳ, mới trước
 * @returns      khung các nhóm
 */
function TermGroups({ terms }: { terms: GradeTerm[] }) {
  // Mở sẵn học kỳ mới nhất đã có điểm (học kỳ đang học chưa có điểm thì bỏ qua); chưa có học kỳ nào có điểm thì học kỳ mới nhất
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(() => {
    const firstGraded = terms.find((term) => term.subjects.some((subject) => subjectGradeKind(subject) !== 'pending')) ?? terms[0];
    return new Set(firstGraded ? [firstGraded.key] : []);
  });

  /**
   * Mở / đóng một học kỳ.
   * @param key     khóa học kỳ
   * @param isOpen  trạng thái mới
   */
  function toggleTerm(key: string, isOpen: boolean) {
    setOpenKeys((current) => {
      const next = new Set(current);
      if (isOpen) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  const [scale] = useGpaScale();

  return (
    <CollapsibleGroupBox>
      {terms.map((term) => {
        const open = openKeys.has(term.key);
        return (
          <CollapsibleGroup
            key={term.key}
            open={open}
            onToggle={(isOpen) => toggleTerm(term.key, isOpen)}
            title={term.label}
            count={`${term.subjects.length} môn`}
            // đang mở thì GPA học kỳ nằm ở dòng cuối bảng, không hiện trên hàng tên
            aside={open && term.subjects.length ? undefined : <TermGpaLabel gpa={term.gpa} scale={scale} />}
            muted={!term.subjects.length}
            listLabel={`Điểm ${term.label}`}
          >
            {term.subjects.length ? <TermTable term={term} scale={scale} /> : undefined}
          </CollapsibleGroup>
        );
      })}
    </CollapsibleGroupBox>
  );
}

/**
 * Điểm theo thang đang chọn.
 * @param scale  thang đang chọn
 * @param mark4  điểm thang 4
 * @param mark10 điểm thang 10
 * @returns      điểm của thang đó
 */
function markOfScale(scale: GpaScale, mark4: number | null, mark10: number | null): number | null {
  return scale === '10' ? mark10 : mark4;
}

/**
 * GPA học kỳ bên phải hàng tên nhóm, theo thang đang chọn.
 * @param gpa    GPA học kỳ; null = trường chưa tính (thường là học kỳ đang học)
 * @param scale  thang đang chọn
 * @returns      vd "GPA 3.2"; chưa tính thì "Chưa có GPA"
 */
function TermGpaLabel({ gpa, scale }: { gpa: TermGpa | null; scale: GpaScale }) {
  const termGpa = gpa && markOfScale(scale, gpa.gpa4, gpa.gpa10);
  if (termGpa === null) return <span className={styles.termGpaEmpty}>Chưa có GPA</span>;
  return (
    <span className={styles.termGpa}>
      GPA <b>{markLabel(termGpa)}</b>
    </span>
  );
}

/** Ô số của bảng điểm: canh phải theo lõi bảng (numeric), cột hẹp vừa chữ */
const NUMBER_CELL = `${tableStyles.numeric} ${styles.number}`;

/**
 * Bảng điểm một học kỳ: mỗi môn một dòng, dòng cuối là GPA học kỳ; cột điểm số theo thang đang chọn.
 * @param term   học kỳ (có ít nhất một môn)
 * @param scale  thang đang chọn
 * @returns      khung cuộn ngang (hẹp thì cuộn, cột Môn học đứng yên) chứa <table>
 */
function TermTable({ term, scale }: { term: GradeTerm; scale: GpaScale }) {
  return (
    <div className={`${tableStyles.tableScroll} ${styles.tableFrame}`}>
      <table className={`${styles.table} ${tableStyles.stickyFirst}`}>
        <thead>
          <tr>
            <th>Môn học</th>
            <th className={NUMBER_CELL}>Tín chỉ</th>
            <th className={NUMBER_CELL}>Thang {scale}</th>
            <th className={NUMBER_CELL}>Điểm chữ</th>
          </tr>
        </thead>
        <tbody>
          {term.subjects.map((subject) => (
            <SubjectRow key={subject.id} subject={subject} scale={scale} />
          ))}
        </tbody>
        <tfoot>
          <TermGpaRow gpa={term.gpa} scale={scale} />
        </tfoot>
      </table>
    </div>
  );
}

/**
 * Một dòng môn, kết quả theo subjectGradeKind.
 * @param subject  điểm một môn
 * @param scale    thang đang chọn
 * @returns        <tr>: tên + mã môn, tín chỉ, rồi ·
 *                 có điểm: điểm theo thang, chữ (rớt thì đỏ) · chưa có điểm: "Chưa có điểm" ·
 *                 Đạt / Không đạt: "Không tính GPA" và chữ đó · điểm đặc biệt (I, R, M, T…): "–" và điểm chữ
 */
function SubjectRow({ subject, scale }: { subject: SubjectGrade; scale: GpaScale }) {
  const kind = subjectGradeKind(subject);
  const failed = subject.passed === false;

  // Hai ô điểm (điểm số, điểm chữ) theo loại kết quả
  let markCells: ReactNode;
  if (kind === 'pending') {
    markCells = (
      <td colSpan={2} className={`${NUMBER_CELL} ${styles.note}`}>
        Chưa có điểm
      </td>
    );
  } else if (kind === 'passFail') {
    markCells = (
      <>
        <td className={`${NUMBER_CELL} ${styles.note}`}>Không tính GPA</td>
        <td className={`${NUMBER_CELL} ${failed ? styles.failed : styles.passed}`}>{failed ? 'Không đạt' : 'Đạt'}</td>
      </>
    );
  } else {
    markCells = (
      <>
        <td className={NUMBER_CELL}>{markLabel(markOfScale(scale, subject.mark4, subject.mark10))}</td>
        <td className={`${NUMBER_CELL} ${styles.letter}`}>{subject.letter ?? '–'}</td>
      </>
    );
  }

  return (
    <tr className={failed ? styles.failed : undefined}>
      <td>
        <span className={styles.subjectName}>{subject.subjectName}</span>
        <span className={styles.subjectCode}>{subject.subjectId}</span>
      </td>
      <td className={NUMBER_CELL}>{subject.credits ?? '–'}</td>
      {markCells}
    </tr>
  );
}

/**
 * Dòng cuối bảng: GPA học kỳ theo thang đang chọn.
 * @param gpa    GPA học kỳ; null = trường chưa tính (thường là học kỳ đang học)
 * @param scale  thang đang chọn
 * @returns      <tr>: "GPA học kỳ", tín chỉ tính GPA, GPA; chưa tính thì "Chưa có GPA"
 */
function TermGpaRow({ gpa, scale }: { gpa: TermGpa | null; scale: GpaScale }) {
  const termGpa = gpa && markOfScale(scale, gpa.gpa4, gpa.gpa10);
  if (termGpa === null) {
    return (
      <tr className={tableStyles.totalRow}>
        <th scope="row">GPA học kỳ</th>
        <td colSpan={3} className={`${NUMBER_CELL} ${styles.note}`}>
          Chưa có GPA
        </td>
      </tr>
    );
  }
  return (
    <tr className={tableStyles.totalRow}>
      <th scope="row">GPA học kỳ</th>
      <td className={NUMBER_CELL}>{gpa?.credits ?? '–'}</td>
      <td className={NUMBER_CELL}>{markLabel(termGpa)}</td>
      <td />
    </tr>
  );
}
