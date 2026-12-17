/* Trang Thông tin cá nhân (bước 3): ảnh đại diện + họ tên (thông tin khác trong khung "Thông tin": màn hình rộng là thẻ bên phải),
   dưới là lưới thẻ dẫn tới trang con "Đơn đã nộp" và "Đơn phụ trách" (chỉ vai trò được xử lí đơn). */
import { useCallback, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import {
  MAIN_STUDENT_MESSAGES,
  STUDENT_INFO_LABELS,
  type Account,
  type Profile,
  type SetMainStudentRequest,
  type StudentInfo,
  type StudentsResponse,
} from '@ulaw/shared';
import { useMyFullCccd, useMyProfile, useMyStudents, usePersonFullCccd, useSetMainStudent } from '../../api/profile';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { useToast } from '../../components/Toast';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { RefreshButton } from '../../components/RefreshButton';
import { EMPTY_TEXT, formatPhone } from '../../lib/format';
import { AccountDialog } from '../../features/accounts/AccountDialog';
import { useAuth, useCan } from '../../features/auth/useAuth';
import { PAGE_LABEL, PAGE_PATH, readPreviousPageLabel } from '../../app/paths';
import { HANDLED_FORMS_SOURCE, MY_FORMS_SOURCE } from '../../api/forms';
import { FormInfoPanel, FormInfoSection, PANEL_TOGGLE_ICON, PanelSection, canOpenPanel, useFormInfoPanel, type FormInfoPanelState } from '../form/FormInfoPanel';
import { DEADLINE_STATE_PARTS, FORM_STATUS_PARTS, FormBreakdown, FormTotal, ProfileGallery } from './ProfileGallery';
import { NewFormButton } from './NewFormButton';
import styles from './ProfilePage.module.css';
import { BackButton } from '../../components/BackButton';

/** Câu báo khi không tải được hồ sơ mà máy chủ không gửi kèm câu báo lỗi (vd mất mạng). */
const LOAD_FAILED_TEXT = 'Không tải được thông tin cá nhân.';

/**
 * Tải hồ sơ của mình rồi vẽ trang. Các bảng đơn tải riêng, không chờ hồ sơ.
 * Đã có hồ sơ thì luôn hiện hồ sơ, kể cả khi lần tải lại sau đó bị lỗi (lỗi đó báo bằng toast).
 * @returns  giao diện trang: thẻ thông tin (đang tải / lỗi / thông tin), lưới thẻ: Đơn đã nộp,
 *           và Đơn phụ trách nếu vai trò có quyền decide;
 *           mở từ trang đơn ("Xem hồ sơ ›") thì có thêm nút "‹ Quay lại đơn đang soạn" ở đầu trang
 */
export function ProfilePage() {
  const profileQuery = useMyProfile();
  const studentsQuery = useMyStudents();
  const setMainStudent = useSetMainStudent();
  const { user } = useAuth();
  const infoPanel = useProfileInfoPanel();
  const [editOpen, setEditOpen] = useState(false);
  const closeEdit = useCallback(() => setEditOpen(false), []);
  const canHandleForms = useCan('decide');
  const canSubmit = useCan('submit');
  const navigate = useNavigate();
  const previousPageLabel = readPreviousPageLabel(useLocation().state);
  const profile = profileQuery.data;

  return (
    <div className={styles.page}>
      {previousPageLabel && (
        <BackButton label={previousPageLabel} onClick={() => navigate(-1)} />
      )}
      <h1 className="sr-only">Thông tin cá nhân</h1>
      {profileQuery.isPending ? (
        <section className={styles.card}>
          <p className={styles.muted}>Đang tải thông tin…</p>
        </section>
      ) : profile ? (
        <IdentityHeader profile={profile} panel={infoPanel} onEdit={() => setEditOpen(true)} />
      ) : (
        <section className={`${styles.card} ${styles.errorCard}`}>
          <LoadError message={loadErrorMessage(profileQuery) ?? LOAD_FAILED_TEXT} />
          <RefreshButton query={profileQuery} label="thông tin cá nhân" />
        </section>
      )}

      <ProfileColumns
        panel={infoPanel}
        side={profile && (
          <ProfileInfoPanel
            panel={infoPanel}
            profile={profile}
            studentsQuery={studentsQuery}
            setMainStudent={setMainStudent}
            onEdit={() => setEditOpen(true)}
            refreshButton={<RefreshButton query={profileQuery} label="thông tin cá nhân" size="small" onRefresh={() => studentsQuery.refetch()} />}
          />
        )}
      >
        <ProfileGallery
          profilePath={PAGE_PATH.profile}
          profileLabel={PAGE_LABEL.profile}
          tiles={[
            {
              subpage: 'submitted',
              total: <FormTotal source={MY_FORMS_SOURCE} parts={FORM_STATUS_PARTS} />,
              body: <FormBreakdown source={MY_FORMS_SOURCE} parts={FORM_STATUS_PARTS} />,
              action: canSubmit && <NewFormButton previousPageLabel={PAGE_LABEL.profile} iconOnly />,
            },
            ...(canHandleForms
              ? [
                  {
                    subpage: 'handled' as const,
                    total: <FormTotal source={HANDLED_FORMS_SOURCE} parts={DEADLINE_STATE_PARTS} />,
                    body: <FormBreakdown source={HANDLED_FORMS_SOURCE} parts={DEADLINE_STATE_PARTS} />,
                  },
                ]
              : []),
          ]}
        />
      </ProfileColumns>

      {profile && <AccountDialog open={editOpen} onClose={closeEdit} account={myAccount(user.id, profile)} />}
    </div>
  );
}

/** Khóa localStorage nhớ việc người dùng đã ẩn thẻ "Thông tin" (màn hình rộng); trang của mình và trang người khác dùng chung. */
const PROFILE_PANEL_STORAGE_KEY = 'profileInfoPanel.hidden';

/**
 * Trạng thái ẩn / hiện khung "Thông tin" của trang thông tin (của mình hoặc người khác), cùng kiểu khung "Thông tin đơn".
 * @returns  trạng thái và lệnh ẩn / hiện khung
 */
export function useProfileInfoPanel(): FormInfoPanelState {
  return useFormInfoPanel(PROFILE_PANEL_STORAGE_KEY);
}

/**
 * Bố cục dưới phần ảnh + họ tên: màn hình rộng có thẻ "Thông tin" ở cột bên phải (đang hiện); còn lại một cột.
 * @param panel     trạng thái khung "Thông tin" (useFormInfoPanel)
 * @param side      khung "Thông tin" (ProfileInfoPanel); chưa có hồ sơ thì bỏ trống
 * @param children  nội dung cột chính: lưới thẻ
 * @returns         khối hai cột (hoặc một cột)
 */
export function ProfileColumns({ panel, side, children }: { panel: FormInfoPanelState; side: ReactNode; children: ReactNode }) {
  const withSide = !!side && !panel.isNarrow && panel.isOpen;
  return (
    <div className={`${styles.columns} ${withSide ? styles.withSide : ''}`}>
      {children}
      {side}
    </div>
  );
}

/**
 * Phần đầu trang thông tin: ảnh đại diện, họ tên, cạnh tên là nút "Thông tin" (chỉ khi khung đang ẩn hoặc màn hình hẹp)
 * và nút "Sửa thông tin" (mở hộp sửa tài khoản dùng chung: họ tên, CCCD, SĐT; Admin thấy thêm Vai trò, bị khóa).
 * @param profile  hồ sơ đang xem
 * @param panel    trạng thái khung "Thông tin" (useFormInfoPanel)
 * @param onEdit   mở hộp sửa; bỏ trống = không được sửa, không có nút
 * @returns        phần đầu trang
 */
export function IdentityHeader({ profile, panel, onEdit }: { profile: Profile; panel: FormInfoPanelState; onEdit?: () => void }) {
  return (
    <section className={styles.idCard}>
      <div className={styles.idHead}>
        <div className={styles.idIdentity}>
          <Avatar name={profile.name} size="xl" />
          <div className={styles.titleGroup}>
            <p className={styles.idName}>{profile.name}</p>
            {canOpenPanel(panel) && <InfoButton panel={panel} />}
            {onEdit && <EditInfoButton onClick={onEdit} />}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Đổi hồ sơ của mình sang dạng tài khoản mà hộp sửa tài khoản cần.
 * @param userId   id của mình
 * @param profile  hồ sơ của mình (CCCD che)
 * @returns        tài khoản
 */
function myAccount(userId: string, profile: Profile): Account {
  const { name, email, role, phone, maskedCccd } = profile;
  return { id: userId, name, email, role, phone, maskedCccd };
}

/**
 * Số CCCD: mặc định hiện dạng che. Bấm "Hiện" thì mới gọi API lấy số đầy đủ; bấm "Ẩn" thì che lại.
 * @param maskedCccd  CCCD đã che; null = chưa có CCCD (hiện "—", không có nút Hiện)
 * @param userId      id người được xem; bỏ trống = CCCD của chính mình
 * @returns           số CCCD và nút Hiện / Ẩn
 */
export function CccdValue({ maskedCccd, userId }: { maskedCccd: string | null; userId?: string }) {
  const [revealed, setRevealed] = useState(false);
  const myCccdQuery = useMyFullCccd(revealed && !userId);
  const personCccdQuery = usePersonFullCccd(userId ?? '', revealed && !!userId);
  const fullCccdQuery = userId ? personCccdQuery : myCccdQuery;
  const fullCccdError = loadErrorMessage(fullCccdQuery);

  if (!maskedCccd) return <>{EMPTY_TEXT}</>;

  // Đang hiện và đã có số đầy đủ thì hiện số đầy đủ; còn lại hiện dạng che.
  // "Đang tải…" chỉ khi chưa có số nào (lần đầu bấm Hiện); lấy lại ngầm sau khi sửa thông tin thì không hiện
  const fullCccd = revealed ? fullCccdQuery.data?.cccd : undefined;
  const loading = revealed && fullCccdQuery.isPending;

  return (
    <>
      <span>{fullCccd ?? maskedCccd}</span>
      <button type="button" className={styles.reveal} disabled={loading} onClick={() => setRevealed((value) => !value)}>
        {loading ? 'Đang tải…' : revealed ? 'Ẩn' : 'Hiện'}
      </button>
      {revealed && fullCccdError && <LoadError message={fullCccdError} compact />}
    </>
  );
}

/** Khóa localStorage nhớ việc thu gọn các mục của khung "Thông tin"; trang của mình và trang người khác dùng chung. */
const PROFILE_SECTION_STORAGE_KEY = {
  account: 'profileInfoSheet.account.collapsed',
  students: 'profileInfoSheet.students.collapsed',
} as const;

/**
 * Khung "Thông tin", cùng kiểu khung "Thông tin đơn" (FormInfoPanel): màn hình rộng là thẻ cột bên phải (› để ẩn, nút Thông tin
 * cạnh họ tên để hiện lại); màn hình hẹp trượt ra khi bấm nút Thông tin. Gồm các mục thu gọn được:
 * Thông tin tài khoản (email, SĐT, CCCD che, bấm Hiện để xem đủ) và Thông tin sinh viên (các MSSV, chọn MSSV chính; dài thì cuộn riêng).
 * Thông tin sinh viên tải riêng: database trường lỗi thì chỉ mục đó báo lỗi (tải lại bằng nút ↻ cạnh tiêu đề khung);
 * tải xong mà không có MSSV nào (vd cán bộ) thì không có mục này.
 * @param panel           trạng thái khung (useFormInfoPanel)
 * @param profile         hồ sơ đang xem: của mình hoặc của người khác
 * @param userId          id người được xem; bỏ trống = của chính mình (để lấy CCCD đầy đủ đúng người)
 * @param studentsQuery   kết quả useMyStudents / usePersonStudents
 * @param setMainStudent  lệnh lưu MSSV chính; null = chỉ xem
 * @param onEdit          mở hộp "Sửa thông tin" (nút Sửa ở mục Thông tin tài khoản); bỏ trống = không được sửa, không có nút
 * @param refreshButton   nút ↻ tải lại cả hồ sơ lẫn thông tin sinh viên, ngay bên phải tiêu đề khung
 * @returns               khung (thẻ bên phải hoặc khung trượt), hoặc không gì khi đang ẩn ở màn hình rộng
 */
export function ProfileInfoPanel({
  panel,
  profile,
  userId,
  studentsQuery,
  setMainStudent,
  onEdit,
  refreshButton,
}: {
  panel: FormInfoPanelState;
  profile: Profile;
  userId?: string;
  studentsQuery: UseQueryResult<StudentsResponse>;
  setMainStudent: UseMutationResult<StudentsResponse, Error, SetMainStudentRequest> | null;
  onEdit?: () => void;
  refreshButton: ReactNode;
}) {
  const studentCount = studentsQuery.data?.students.length;

  return (
    <FormInfoPanel panel={panel} title="Thông tin" titleAction={refreshButton}>
      <FormInfoSection
        title="Thông tin tài khoản"
        action={onEdit && (
          <button type="button" aria-haspopup="dialog" onClick={onEdit}>
            Sửa
          </button>
        )}
        storageKey={PROFILE_SECTION_STORAGE_KEY.account}
        rows={[
          ['Email', profile.email],
          ['Số điện thoại', formatPhone(profile.phone)],
          ['Số CCCD', <CccdValue key="cccd" maskedCccd={profile.maskedCccd} userId={userId} />],
        ]}
      />

      {/* chưa tải xong / lỗi thì vẫn có mục này để báo; tải xong mà không có MSSV thì bỏ */}
      {studentCount !== 0 && (
        <PanelSection title="Thông tin sinh viên" count={studentCount} storageKey={PROFILE_SECTION_STORAGE_KEY.students} limitHeight>
          <StudentsLoadState studentsQuery={studentsQuery} />
          {studentsQuery.data && (
            // màn hình hẹp: chọn xong thì đóng khung trượt; màn hình rộng: thẻ giữ nguyên
            <StudentPicker studentsResponse={studentsQuery.data} setMainStudent={setMainStudent} onPicked={panel.isNarrow ? panel.closePanel : undefined} />
          )}
        </PanelSection>
      )}
    </FormInfoPanel>
  );
}

/**
 * Chỗ thông tin sinh viên khi chưa có dữ liệu: đang tải thì câu chờ; lỗi (vd database trường không kết nối được)
 * thì câu báo lỗi (tải lại bằng nút ↻ cạnh tiêu đề khung). Đã có dữ liệu thì không hiện gì.
 * @param studentsQuery  kết quả useMyStudents / usePersonStudents
 * @returns              câu chờ, câu báo lỗi, hoặc null
 */
function StudentsLoadState({ studentsQuery }: { studentsQuery: UseQueryResult<StudentsResponse> }) {
  if (studentsQuery.isFetching && !studentsQuery.data) return <p className={styles.muted}>Đang tải thông tin sinh viên…</p>;
  const errorMessage = loadErrorMessage(studentsQuery);
  return errorMessage ? <LoadError message={errorMessage} compact /> : null;
}

/**
 * Lấy giá trị một mục của MSSV để hiện; mục trống thì "—".
 * @param student  thông tin một MSSV
 * @param key      tên mục, vd 'className'
 * @returns        giá trị đã cắt khoảng trắng, hoặc "—"
 */
function studentValue(student: StudentInfo, key: keyof StudentInfo): string {
  return student[key]?.trim() || EMPTY_TEXT;
}

/**
 * Nút "Thông tin" (chỉ icon) cạnh họ tên: hiện khung thông tin tài khoản và thông tin sinh viên
 * (màn hình rộng: hiện lại thẻ bên phải đã ẩn; màn hình hẹp: trượt khung ra).
 * @param panel  trạng thái khung (useFormInfoPanel)
 * @returns      nút
 */
function InfoButton({ panel }: { panel: FormInfoPanelState }) {
  return (
    <Button
      className={styles.idIconButton}
      aria-haspopup={panel.isNarrow ? 'dialog' : undefined}
      aria-label="Thông tin"
      title="Thông tin"
      onClick={panel.openPanel}
    >
      {PANEL_TOGGLE_ICON}
    </Button>
  );
}

/**
 * Nút "Sửa thông tin" (chỉ icon) cạnh họ tên, mở hộp sửa tài khoản.
 * @param onClick  mở hộp sửa
 * @returns        nút
 */
function EditInfoButton({ onClick }: { onClick: () => void }) {
  return (
    <Button className={styles.idIconButton} aria-haspopup="dialog" aria-label="Sửa thông tin" title="Sửa thông tin" onClick={onClick}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 20h4L19 9l-4-4L4 16z" />
      </svg>
    </Button>
  );
}

/**
 * Danh sách mọi MSSV trong phần "Thông tin sinh viên" của khung Thông tin. MSSV chính có nhãn "Đang dùng";
 * bấm MSSV khác thì lưu làm MSSV chính, báo thành công rồi đóng khung (khung trượt ở màn hình hẹp).
 * Không có lệnh lưu (người xem không được đổi MSSV chính của người khác) thì chỉ xem, các thẻ không bấm được.
 * @param studentsResponse  thông tin sinh viên đang xem (các MSSV và MSSV chính): của mình hoặc của người khác
 * @param setMainStudent    lệnh lưu MSSV chính (useSetMainStudent / useSetPersonMainStudent); null = chỉ xem
 * @param onPicked        gọi sau khi đã chọn xong (để đóng khung trượt); bỏ trống = không làm gì
 * @returns               đoạn giới thiệu + danh sách MSSV
 */
function StudentPicker({
  studentsResponse,
  setMainStudent,
  onPicked,
}: {
  studentsResponse: StudentsResponse;
  setMainStudent: UseMutationResult<StudentsResponse, Error, SetMainStudentRequest> | null;
  onPicked?: () => void;
}) {
  const toast = useToast();
  const savingStudentId = setMainStudent?.isPending ? setMainStudent.variables?.studentId : undefined;

  // Bấm MSSV đang dùng thì chỉ đóng khung (khung trượt); MSSV khác thì lưu lên máy chủ
  const pick = async (studentId: string) => {
    if (!setMainStudent) return;
    if (studentId === studentsResponse.mainStudentId) {
      onPicked?.();
      return;
    }
    try {
      await setMainStudent.mutateAsync({ studentId });
      toast(MAIN_STUDENT_MESSAGES[200](studentId), 'success');
      onPicked?.();
    } catch (error) {
      toast(error instanceof Error ? error.message : MAIN_STUDENT_MESSAGES[422], 'error');
    }
  };

  return (
    <>
      <p className={styles.sheetIntro}>
        {setMainStudent
          ? 'Chọn MSSV dùng làm thông tin chính. MSSV này được điền vào file Word khi xuất đơn.'
          : 'MSSV “Đang dùng” là thông tin chính khi xuất file. Chỉ người nộp đơn hoặc Admin mới đổi được.'}
      </p>
      <div className={styles.studentList} role="radiogroup" aria-label={setMainStudent ? 'Chọn MSSV chính' : 'Các MSSV'}>
        {studentsResponse.students.map((student) => {
          const isMain = student.studentId === studentsResponse.mainStudentId;
          const isSaving = student.studentId === savingStudentId;
          return (
            <button
              key={student.studentId}
              type="button"
              role="radio"
              aria-checked={isMain}
              className={`${styles.studentOption} ${setMainStudent ? '' : styles.viewOnly}`}
              disabled={!setMainStudent || setMainStudent.isPending}
              onClick={() => pick(student.studentId)}
            >
              <span className={styles.optionTop}>
                <span className={styles.optionId}>{student.studentId}</span>
                {isMain && <span className={styles.optionTag}>Đang dùng</span>}
                {isSaving && <span className={styles.optionSaving}>Đang lưu…</span>}
              </span>
              <span className={styles.optionGrid}>
                {STUDENT_INFO_LABELS.filter(({ key }) => key !== 'studentId').map(({ key, label }) => (
                  <span key={key}>
                    <span className={styles.optionLabel}>{label}</span>
                    <span className={styles.optionValue}>{studentValue(student, key)}</span>
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
