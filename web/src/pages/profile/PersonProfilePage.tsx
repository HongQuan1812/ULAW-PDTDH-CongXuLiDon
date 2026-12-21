/* Trang thông tin một người khác.
   Mở từ "Xem hồ sơ ›" ở trang đơn, hoặc bấm dòng ở trang Quản lí tài khoản; có nút "‹ Quay lại …" ở đầu trang.
   Đầu trang chỉ có ảnh đại diện và họ tên; khung "Thông tin" (màn hình rộng: thẻ bên phải; hẹp: bấm nút Thông tin) gồm thông tin tài khoản và thông tin sinh viên
   (dùng chung với trang của mình; thông tin sinh viên tải riêng, database trường lỗi thì chỉ phần đó báo lỗi).
   Có quyền editApplicant (Admin) thì có nút "Sửa thông tin" (cùng hộp với nút Sửa ở Quản lí tài khoản)
   và chọn được MSSV chính trong khung "Thông tin".
   Dưới họ tên là hồ sơ đang dùng của người đó (MSSV / "Không dùng thông tin sinh viên"), như trang của mình.
   Dưới là lưới thẻ dẫn tới trang con "Đơn đã nộp" (Admin có nút "Nộp đơn mới" để nộp thay cho người đó),
   "Đơn phụ trách" khi người đó là cán bộ (vai trò có quyền decide) và người xem có quyền viewAll,
   và "Điểm", "Lịch học", "Lịch thi" khi người đó đang dùng một MSSV (như trang của mình). */
import { useMemo, useState } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router';
import { can, type Account, type Profile } from '@ulaw/shared';
import { personFormsSource, personHandledFormsSource, usePersonProfile, usePersonStudents, useSetPersonMainStudent } from '../../api/profile';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { RefreshButton } from '../../components/RefreshButton';
import { PERSON_PROFILE_LABEL, personProfilePath, readPreviousPageLabel } from '../../app/paths';
import { useCan } from '../../features/auth/useAuth';
import { AccountDialog } from '../../features/accounts/AccountDialog';
import { DEADLINE_STATE_PARTS, FORM_STATUS_PARTS, FormBreakdown, FormTotal, ProfileGallery } from './ProfileGallery';
import { NewFormButton } from './NewFormButton';
import { IdentityHeader, ProfileColumns, ProfileInfoPanel, showsScheduleTile, useProfileInfoPanel } from './ProfilePage';
import { ExamsUpcomingBody, ExamsUpcomingTotal } from './ExamsUpcoming';
import { GradesSummaryBody } from './GradesSummary';
import { GpaScaleSwitch } from './GpaScale';
import { ScheduleTodayBody, ScheduleTodayTotal } from './ScheduleToday';
import styles from './ProfilePage.module.css';
import { BackButton } from '../../components/BackButton';

/** Câu báo khi không tải được hồ sơ mà máy chủ không gửi kèm câu báo lỗi (vd mất mạng). */
const LOAD_FAILED_TEXT = 'Không tải được thông tin người nộp đơn.';

/**
 * Tải hồ sơ và các đơn đã nộp của người trong đường dẫn rồi vẽ trang (sửa, chọn MSSV chính, nộp thay: theo quyền).
 * @returns  phần đầu trang (đang tải / lỗi / ảnh, họ tên), lưới thẻ dẫn tới trang con, khung "Thông tin" (màn hình rộng: thẻ bên phải)
 */
export function PersonProfilePage() {
  const { userId = '' } = useParams();
  const profileQuery = usePersonProfile(userId);
  const studentsQuery = usePersonStudents(userId);
  const formsSource = useMemo(() => personFormsSource(userId), [userId]);
  const navigate = useNavigate();
  const previousPageLabel = readPreviousPageLabel(useLocation().state);
  const profile = profileQuery.data;
  const canEdit = useCan('editApplicant');
  const canViewAll = useCan('viewAll');
  const canSubmitForApplicant = useCan('submitForApplicant');
  const [editOpen, setEditOpen] = useState(false);
  const infoPanel = useProfileInfoPanel();
  const setMainStudent = useSetPersonMainStudent(userId);
  const handledFormsSource = useMemo(() => personHandledFormsSource(userId), [userId]);
  // Thẻ "Đơn phụ trách": người đó là cán bộ và người xem được xem mọi đơn
  const showHandledForms = !!profile && can(profile.role, 'decide') && canViewAll;

  return (
    <div className={styles.page}>
      {previousPageLabel && (
        <BackButton label={previousPageLabel} onClick={() => navigate(-1)} />
      )}
      <h1 className="sr-only">{PERSON_PROFILE_LABEL}</h1>

      {profileQuery.isPending ? (
        <section className={styles.idCard}>
          <p className={styles.muted}>Đang tải thông tin…</p>
        </section>
      ) : profile ? (
        <IdentityHeader profile={profile} studentsResponse={studentsQuery.data} panel={infoPanel} onEdit={canEdit ? () => setEditOpen(true) : undefined} />
      ) : (
        <section className={`${styles.idCard} ${styles.errorCard}`}>
          <LoadError message={loadErrorMessage(profileQuery) ?? LOAD_FAILED_TEXT} />
          <RefreshButton query={profileQuery} label="thông tin người nộp đơn" />
        </section>
      )}

      <ProfileColumns
        panel={infoPanel}
        side={profile && (
          // Admin (editApplicant) chọn được MSSV chính, người khác chỉ xem
          <ProfileInfoPanel
            panel={infoPanel}
            profile={profile}
            userId={userId}
            studentsQuery={studentsQuery}
            setMainStudent={canEdit ? setMainStudent : null}
            onEdit={canEdit ? () => setEditOpen(true) : undefined}
            refreshButton={<RefreshButton query={profileQuery} label="thông tin người nộp đơn" size="small" onRefresh={() => studentsQuery.refetch()} />}
          />
        )}
      >
        <ProfileGallery
          profilePath={personProfilePath(userId)}
          profileLabel={PERSON_PROFILE_LABEL}
          tiles={[
            {
              subpage: 'submitted',
              total: <FormTotal source={formsSource} parts={FORM_STATUS_PARTS} />,
              body: <FormBreakdown source={formsSource} parts={FORM_STATUS_PARTS} />,
              action: canSubmitForApplicant && <NewFormButton applicantId={userId} previousPageLabel={PERSON_PROFILE_LABEL} iconOnly />,
            },
            ...(showHandledForms
              ? [
                  {
                    subpage: 'handled' as const,
                    total: <FormTotal source={handledFormsSource} parts={DEADLINE_STATE_PARTS} />,
                    body: <FormBreakdown source={handledFormsSource} parts={DEADLINE_STATE_PARTS} />,
                  },
                ]
              : []),
            ...(showsScheduleTile(studentsQuery)
              ? [
                  { subpage: 'grades' as const, total: null, body: <GradesSummaryBody userId={userId} />, action: <GpaScaleSwitch name="gpa-scale-tile" /> },
                  { subpage: 'schedule' as const, total: <ScheduleTodayTotal userId={userId} />, body: <ScheduleTodayBody userId={userId} /> },
                  { subpage: 'exams' as const, total: <ExamsUpcomingTotal userId={userId} />, body: <ExamsUpcomingBody userId={userId} /> },
                ]
              : []),
          ]}
        />
      </ProfileColumns>

      {canEdit && profile && (
        <AccountDialog open={editOpen} account={toAccount(userId, profile)} onClose={() => setEditOpen(false)} />
      )}
    </div>
  );
}

/**
 * Đổi hồ sơ người khác sang dạng tài khoản mà hộp sửa tài khoản cần.
 * @param userId   id người đó
 * @param profile  hồ sơ đã tải (CCCD che)
 * @returns        tài khoản
 */
function toAccount(userId: string, profile: Profile): Account {
  const { name, email, role, birthDate, phone, maskedCccd } = profile;
  return { id: userId, name, email, role, birthDate, phone, maskedCccd };
}

