/* Hộp "Bổ sung thông tin" tự hiện ở mọi trang khi hồ sơ của mình còn thiếu ô bắt buộc (họ tên, ngày sinh, số điện thoại),
   vd tài khoản đã bổ sung thông tin trước khi các ô này thành bắt buộc. Dùng lại hộp sửa tài khoản của mình, không đóng được
   cho tới khi lưu xong. Đặt một lần ở khung ứng dụng. */
import { UpdateProfileRequestSchema, type Account, type Profile } from '@ulaw/shared';
import { useMyProfile } from '../../api/profile';
import { useAuth } from '../auth/useAuth';
import { useKeptFormCount } from '../undo/keptForms';
import { AccountDialog } from './AccountDialog';

/** Không cho đóng: bấm Esc, nền mờ không làm gì. */
const KEEP_OPEN = () => {};

/**
 * Hộp bổ sung thông tin bắt buộc.
 * @returns  hộp thoại khi hồ sơ còn thiếu; không thì không vẽ gì
 */
export function RequiredProfilePrompt() {
  const { user } = useAuth();
  const profileQuery = useMyProfile();
  // Vẽ lại khi hộp bị bỏ (vd bấm Hoàn tác sau khi lưu) để hộp hiện lại nếu vẫn còn thiếu
  useKeptFormCount();

  const profile = profileQuery.data;
  if (!profile || !isProfileMissingRequired(profile)) return null;
  return <AccountDialog open onClose={KEEP_OPEN} account={myAccount(user.id, profile)} required />;
}

/**
 * Hồ sơ còn thiếu (hoặc sai) ô bắt buộc không, theo đúng luật của PUT /profile/me.
 * @param profile  hồ sơ của mình
 * @returns        true nếu họ tên, ngày sinh hoặc số điện thoại chưa hợp lệ
 */
function isProfileMissingRequired({ name, birthDate, phone }: Profile): boolean {
  return !UpdateProfileRequestSchema.safeParse({ name, birthDate: birthDate ?? '', cccd: '', phone: phone ?? '' }).success;
}

/**
 * Đổi hồ sơ của mình sang dạng tài khoản mà hộp sửa tài khoản cần.
 * @param userId   id của mình
 * @param profile  hồ sơ của mình (CCCD che)
 * @returns        tài khoản
 */
export function myAccount(userId: string, profile: Profile): Account {
  const { name, email, role, birthDate, phone, maskedCccd } = profile;
  return { id: userId, name, email, role, birthDate, phone, maskedCccd };
}
