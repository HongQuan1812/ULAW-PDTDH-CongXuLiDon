/* Trang nộp đơn mới của một loại đơn, mở sau khi chọn trong hộp "Chọn loại đơn":
   - đơn của mình: #/nop-don/<mã loại đơn>, mở từ trang Thông tin cá nhân;
   - nộp thay (Admin): #/ho-so/<id người nộp đơn>/nop-don/<mã loại đơn>, mở từ trang thông tin người đó.
   Chỉ mở được từ trong app (hộp Chọn loại đơn) hoặc qua link nộp đơn ngẫu nhiên (#/link-nop-don/<mã>);
   dán thẳng đường dẫn trên (link cũ) thì báo link không còn dùng.
   Gồm: nội dung đơn theo cấu trúc loại đơn, khung "Thông tin đơn" bên phải, hàng nút dính đáy có ô cam đoan.
   Gửi đơn: gửi câu trả lời và mọi tệp trong một lần; xong thì về trang "Đơn đã nộp" của người nộp đơn. */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useParams } from 'react-router';
import { FORM_MESSAGES, SUBMIT_LINK_MESSAGES, type FormTypeForSubmit } from '@ulaw/shared';
import { useFormType } from '../../api/form-types';
import { ApiError } from '../../api/client';
import { useMyProfile, usePersonProfile, useStudentsOf } from '../../api/profile';
import { PAGE_PATH, PROFILE_SUBPAGE_LABEL, isNewFormOpenedInApp, personProfilePath, profileSubpagePath, type ReturnState } from '../../app/paths';
import { Button } from '../../components/Button';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { RefreshButton } from '../../components/RefreshButton';
import { StickyHead } from '../../components/StickyHead';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../features/auth/useAuth';
import { FormSections } from '../../features/form-renderer/FormSections';
import { localFilesIn } from '../../features/form-renderer/localFiles';
import { discardNewFormDraft, keepNewFormDraft, readNewFormDraft } from '../../features/form-renderer/newFormDrafts';
import { useFormAnswers } from '../../features/form-renderer/useFormAnswers';
import { useSubmitNewForm } from '../../features/form-renderer/useSubmitNewForm';
import { useUndoable } from '../../features/undo/UndoProvider';
import { startUploads, useFormUploads } from '../../features/uploads/tempUploads';
import { useMountedRef } from '../../lib/useMountedRef';
import { SHOW_DEMO } from '../../lib/env';
import { FormInfoPanel, FormInfoPanelToggle, FormInfoSection, INFO_SECTION_STORAGE_KEY, useFormInfoPanel } from './FormInfoPanel';
import { ManualStudentDialog } from './ManualStudentDialog';
import styles from './FormPage.module.css';
import { SubmitBar, checkBeforeSending, useCommitment } from './SubmitBar';
import { useLeavePage } from './useLeavePage';
import { BackButton } from '../../components/BackButton';

/** Câu báo khi không tải được loại đơn mà máy chủ không gửi kèm câu báo lỗi (vd mất mạng). */
const LOAD_FAILED_TEXT = 'Không tải được loại đơn.';

/**
 * Tải cấu trúc loại đơn rồi vẽ trang nộp đơn. Đường dẫn có id người dùng thì là nộp thay cho người đó.
 * @returns  giao diện trang: đang tải / câu báo lỗi kèm nút ↻ / lá đơn
 */
export function NewFormPage() {
  const { formTypeId = '', userId: applicantId } = useParams();
  const openedInApp = isNewFormOpenedInApp(useLocation().state);
  const formTypeQuery = useFormType(formTypeId);
  const navigate = useNavigate();
  const { backLabel, goBack, previousPageLabel } = useLeavePage();

  // Gửi đơn xong: về trang "Đơn đã nộp" của người nộp đơn (của mình: trong Thông tin cá nhân; nộp thay: trong trang người đó).
  // Trang trước chính là trang đó thì lùi lại như nút Back, không thì thay trang nộp đơn trong lịch sử,
  // để bấm Back không mở lại lá đơn đã gửi
  const ownerPagePath = profileSubpagePath(applicantId ? personProfilePath(applicantId) : PAGE_PATH.profile, 'submitted');
  const leaveAfterSubmit = () =>
    previousPageLabel === PROFILE_SUBPAGE_LABEL.submitted ? navigate(-1) : navigate(ownerPagePath, { replace: true });

  return (
    <div className={styles.page}>
      <BackButton label={backLabel} onClick={goBack} />
      {!openedInApp ? (
        <section className={styles.errorCard}>
          <LoadError message={SUBMIT_LINK_MESSAGES.oldLink} />
        </section>
      ) : formTypeQuery.isPending ? (
        <p className={styles.muted}>Đang tải loại đơn…</p>
      ) : formTypeQuery.data ? (
        <NewForm
          key={`${formTypeQuery.data.id}@${applicantId ?? ''}`}
          formType={formTypeQuery.data}
          applicantId={applicantId}
          onCancel={goBack}
          onSubmitted={leaveAfterSubmit}
        />
      ) : (
        <section className={styles.errorCard}>
          <LoadError message={loadErrorMessage(formTypeQuery) ?? LOAD_FAILED_TEXT} />
          <RefreshButton query={formTypeQuery} label="loại đơn" />
        </section>
      )}
    </div>
  );
}

/**
 * Lá đơn mới: tiêu đề, các phần câu hỏi, khung "Thông tin đơn", hàng nút có ô cam đoan.
 * Bấm Gửi đơn: kiểm tra mọi câu và ô cam đoan; lỗi thì báo dưới từng câu và bằng toast, đưa con trỏ tới chỗ lỗi đầu tiên.
 * Không đọc được database trường (không biết MSSV đang dùng của người nộp đơn) thì hỏi MSSV nhập tay hoặc không dùng thông tin sinh viên trước.
 * Hợp lệ thì chờ 10 giây (Hoàn tác được, hai nút khóa) rồi gửi lên máy chủ; xong thì bỏ nháp, báo mã đơn mới và rời trang
 * (đã sang trang khác trong lúc chờ thì chỉ báo).
 * Quay lại trang này bằng nút Quay lại / Back (vd từ "Xem hồ sơ ›") thì giữ câu đã điền; mở bằng "Nộp đơn mới" thì đơn trống.
 * Nháp giữ riêng theo loại đơn và người nộp đơn (nộp thay cho hai người khác nhau không lẫn nháp).
 * @param formType     loại đơn đủ cấu trúc
 * @param applicantId  nộp thay: id người nộp đơn; bỏ trống = đơn của mình
 * @param onCancel     bấm Hủy: rời trang
 * @param onSubmitted  gửi đơn xong: rời trang
 * @returns            thẻ <form>
 */
function NewForm({
  formType,
  applicantId,
  onCancel,
  onSubmitted,
}: {
  formType: FormTypeForSubmit;
  applicantId?: string;
  onCancel: () => void;
  onSubmitted: () => void;
}) {
  const toast = useToast();
  const submitNewForm = useSubmitNewForm(formType, applicantId);
  const undoable = useUndoable();
  const applicantQuery = usePersonProfile(applicantId ?? '', !!applicantId);
  const studentsQuery = useStudentsOf(applicantId);
  const { user } = useAuth();
  const profileQuery = useMyProfile();
  // Hồ sơ để so định danh trên giấy, như máy chủ ghi vào đơn: họ tên và MSSV đang dùng của người nộp đơn
  const applicant = {
    name: (applicantId ? applicantQuery.data?.name : (profileQuery.data?.name ?? user.name)) ?? '',
    studentId: studentsQuery.data?.mainStudentId ?? null,
  };
  const schoolDown = studentsQuery.error instanceof ApiError && studentsQuery.error.status === 503;
  const [askingStudent, setAskingStudent] = useState(false);
  const infoPanel = useFormInfoPanel();
  const navigationType = useNavigationType();
  const draftKey = applicantId ? `${formType.id}@${applicantId}` : formType.id;
  const [savedDraft] = useState(() => (navigationType === 'POP' ? readNewFormDraft(draftKey) : undefined));
  const { content, setAnswer, setEvidence, questionErrors, evidenceErrors, validate } = useFormAnswers(formType.sections, applicant, savedDraft);
  const commitment = useCommitment(savedDraft?.committed ?? false);
  const { committed } = commitment;
  const [previewReadOnly, setPreviewReadOnly] = useState(false);
  const undoKey = `nop-don:${draftKey}`;
  const busy = submitNewForm.isPending || undoable.isPending(undoKey);
  const mountedRef = useMountedRef();
  const localFiles = useMemo(() => localFilesIn(formType.sections, content), [formType.sections, content]);

  // Chọn tệp là tải lên chỗ tạm ngay, gỡ tệp thì máy chủ xóa. Rời trang thì giữ, vì nháp còn tệp (quay lại bằng Back gửi tiếp được)
  useFormUploads(localFiles, busy, false);

  // Giữ nháp mỗi khi đổi câu trả lời, minh chứng hoặc ô cam đoan, để rời trang rồi quay lại vẫn còn
  useEffect(() => keepNewFormDraft(draftKey, { ...content, committed }), [draftKey, content, committed]);

  /**
   * Bấm Gửi đơn. Còn lỗi thì báo (xem checkBeforeSending); hợp lệ thì gửi (đang chờ / đang gửi thì bỏ qua lần bấm thêm);
   * không đọc được database trường thì mở hộp hỏi MSSV, chọn xong mới gửi.
   * @param event  sự kiện gửi form (chặn để trang không tải lại)
   */
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !checkBeforeSending(validate, commitment, toast)) return;
    if (schoolDown) setAskingStudent(true);
    else send(undefined);
  };

  /**
   * Chờ 10 giây rồi gửi đơn.
   * @param manualStudentId  MSSV nhập tay, null = không dùng thông tin sinh viên, undefined = MSSV đang dùng (đọc được database trường)
   */
  const send = (manualStudentId: string | null | undefined) => {
    setAskingStudent(false);

    // Hợp lệ: hết 10 giây chờ thì gửi đơn (tệp chưa tải xong thì đợi), xong thì bỏ nháp, rời trang, báo mã đơn (nộp thay thì kèm tên người nộp đơn).
    // Hoàn tác: giữ nguyên tệp tạm. Tệp tải lỗi từ lúc chọn thì tải lại ngay trong lúc chờ
    const applicantName = applicantQuery.data?.name;
    undoable.run({
      key: undoKey,
      message: `Gửi đơn ${formType.name}`,
      perform: async () => {
        const newForm = await submitNewForm.mutateAsync({ ...content, committed, manualStudentId });
        discardNewFormDraft(draftKey);
        if (mountedRef.current) onSubmitted();
        toast(applicantName ? FORM_MESSAGES.submittedFor(newForm.code, applicantName) : FORM_MESSAGES.submitted(newForm.code), 'success');
      },
    });
    startUploads(localFiles);
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <StickyHead kind="form" className={styles.head}>
        <div className={styles.headText}>
          <h1 className={styles.title}>{formType.name}</h1>
          {formType.description && <p className={styles.muted}>{formType.description}</p>}
        </div>
        <div className={styles.headActions}>
          <FormInfoPanelToggle panel={infoPanel} />
        </div>
      </StickyHead>

      {/* JUST FOR DEMO: START · xem thử dạng chỉ xem của lá đơn (như ở trang chi tiết đơn đã khóa), chỉ hiện khi VITE_APP_ENV = "dev" */}
      {SHOW_DEMO && (
        <label className={styles.demoToggle}>
          <input type="checkbox" checked={previewReadOnly} onChange={(event) => setPreviewReadOnly(event.target.checked)} />
          Xem thử dạng chỉ xem
        </label>
      )}
      {/* JUST FOR DEMO: END */}

      <div className={`${styles.grid} ${!infoPanel.isNarrow && infoPanel.isOpen ? styles.withSide : ''}`}>
        {/* cột nội dung đơn: hàng nút nằm trong cột này nên rộng bằng lá đơn, không chạy sang dưới khung Thông tin đơn */}
        <div className={styles.main}>
          <FormSections
            sections={formType.sections}
            answers={content.answers}
            onAnswerChange={setAnswer}
            questionErrors={questionErrors}
            evidenceView={{ evidence: content.evidence, onEvidenceChange: setEvidence, evidenceErrors, applicant }}
            readOnly={previewReadOnly}
            optionUsage={formType.optionUsage}
          />

          {!previewReadOnly && (
            <SubmitBar commitment={commitment}>
              <Button variant="ghost" onClick={onCancel} disabled={busy}>
                Hủy
              </Button>
              <Button variant="primary" type="submit" disabled={busy}>
                {busy ? 'Đang gửi…' : 'Gửi đơn'}
              </Button>
            </SubmitBar>
          )}
        </div>
        <FormInfoPanel panel={infoPanel}>
          {applicantId ? (
            <OtherApplicantInfo applicantId={applicantId} name={applicantQuery.data?.name} email={applicantQuery.data?.email} />
          ) : (
            <ApplicantInfo />
          )}
        </FormInfoPanel>
      </div>

      <ManualStudentDialog open={askingStudent} onClose={() => setAskingStudent(false)} onConfirm={send} />
    </form>
  );
}

/**
 * Mục "Người nộp đơn" trong khung Thông tin đơn: họ tên, email và liên kết sang trang Thông tin cá nhân
 * (ở đó có nút "‹ Quay lại đơn đang soạn", quay về vẫn còn câu đã điền).
 * Họ tên lấy từ hồ sơ (vừa sửa ở trang Thông tin cá nhân thì thấy ngay), chưa tải xong thì lấy từ phiên đăng nhập.
 * @returns  khối mục
 */
function ApplicantInfo() {
  const { user } = useAuth();
  const profileQuery = useMyProfile();
  return (
    <FormInfoSection
      title="Người nộp đơn"
      storageKey={INFO_SECTION_STORAGE_KEY.applicant}
      action={
        <Link to={PAGE_PATH.profile} state={{ previousPageLabel: 'đơn đang soạn' } satisfies ReturnState}>
          Xem hồ sơ ›
        </Link>
      }
      rows={[
        ['Họ và tên', profileQuery.data?.name ?? user.name],
        ['Email', user.email],
      ]}
    />
  );
}

/**
 * Mục "Người nộp đơn" khi nộp thay: họ tên, email của người đó và liên kết sang trang thông tin của họ
 * (ở đó có nút "‹ Quay lại đơn đang soạn", quay về vẫn còn câu đã điền).
 * @param applicantId  id người nộp đơn
 * @param name         họ tên (chưa tải xong thì "Đang tải…")
 * @param email        email (chưa tải xong thì "Đang tải…")
 * @returns            khối mục
 */
function OtherApplicantInfo({ applicantId, name, email }: { applicantId: string; name?: string; email?: string }) {
  return (
    <FormInfoSection
      title="Người nộp đơn"
      storageKey={INFO_SECTION_STORAGE_KEY.applicant}
      action={
        <Link to={personProfilePath(applicantId)} state={{ previousPageLabel: 'đơn đang soạn' } satisfies ReturnState}>
          Xem hồ sơ ›
        </Link>
      }
      rows={[
        ['Họ và tên', name ?? 'Đang tải…'],
        ['Email', email ?? 'Đang tải…'],
      ]}
    />
  );
}
