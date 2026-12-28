/* Các trang con của trang thông tin, mở từ lưới thẻ (ProfileGallery):
   - của mình: #/thong-tin-ca-nhan/don-da-nop, #/thong-tin-ca-nhan/don-phu-trach (vai trò có quyền decide), #/thong-tin-ca-nhan/lich-hoc (SchedulePage.tsx)
   - của người khác: #/ho-so/<id>/don-da-nop, #/ho-so/<id>/don-phu-trach (người xem có quyền viewAll) */
import { useMemo } from 'react';
import { useParams } from 'react-router';
import { MY_FORMS_SOURCE } from '../../api/forms';
import { personFormsSource } from '../../api/profile';
import { PAGE_LABEL, PAGE_PATH, PERSON_PROFILE_LABEL, PROFILE_SUBPAGE_LABEL, personProfilePath } from '../../app/paths';
import { useCan } from '../../features/auth/useAuth';
import { HandledForms, PersonHandledForms } from './HandledForms';
import { NewFormButton } from './NewFormButton';
import { ProfileSubpageLayout } from './ProfileGallery';
import { SubmittedFormsSection } from './SubmittedForms';
import { useMovedToCommonNotice } from './useMovedToCommonNotice';

/**
 * Trang "Đơn đã nộp" của mình: bảng đơn và nút Nộp đơn mới (nếu có quyền nộp).
 * Có đơn vừa về hồ sơ chung thì báo, chuyển sang "Không dùng thông tin sinh viên" và chớp dòng các đơn đó (useMovedToCommonNotice).
 * @returns  trang
 */
export function MySubmittedFormsPage() {
  const canSubmit = useCan('submit');
  useMovedToCommonNotice();
  return (
    <ProfileSubpageLayout profilePath={PAGE_PATH.profile} profileLabel={PAGE_LABEL.profile}>
      <SubmittedFormsSection
        source={MY_FORMS_SOURCE}
        isMine
        tableId="profile.submittedForms"
        newFormButton={canSubmit && <NewFormButton previousPageLabel={PROFILE_SUBPAGE_LABEL.submitted} />}
        emptyText={canSubmit ? 'Chưa có đơn nào. Bấm “Nộp đơn mới” để tạo đơn.' : 'Chưa có đơn nào.'}
      />
    </ProfileSubpageLayout>
  );
}

/**
 * Trang "Đơn phụ trách" của mình.
 * @returns  trang
 */
export function MyHandledFormsPage() {
  return (
    <ProfileSubpageLayout profilePath={PAGE_PATH.profile} profileLabel={PAGE_LABEL.profile}>
      <HandledForms />
    </ProfileSubpageLayout>
  );
}

/**
 * Trang "Đơn đã nộp" của người trong đường dẫn; Admin (submitForApplicant) có nút Nộp đơn mới để nộp thay.
 * @returns  trang
 */
export function PersonSubmittedFormsPage() {
  const { userId = '' } = useParams();
  const source = useMemo(() => personFormsSource(userId), [userId]);
  const canSubmitForApplicant = useCan('submitForApplicant');
  return (
    <ProfileSubpageLayout profilePath={personProfilePath(userId)} profileLabel={PERSON_PROFILE_LABEL}>
      <SubmittedFormsSection
        source={source}
        tableId="person.submittedForms"
        newFormButton={canSubmitForApplicant && <NewFormButton applicantId={userId} previousPageLabel={PROFILE_SUBPAGE_LABEL.submitted} />}
        emptyText={canSubmitForApplicant ? 'Chưa có đơn nào. Bấm “Nộp đơn mới” để nộp đơn thay cho người này.' : 'Chưa có đơn nào.'}
      />
    </ProfileSubpageLayout>
  );
}

/**
 * Trang "Đơn phụ trách" của cán bộ trong đường dẫn.
 * @returns  trang
 */
export function PersonHandledFormsPage() {
  const { userId = '' } = useParams();
  return (
    <ProfileSubpageLayout profilePath={personProfilePath(userId)} profileLabel={PERSON_PROFILE_LABEL}>
      <PersonHandledForms userId={userId} />
    </ProfileSubpageLayout>
  );
}
