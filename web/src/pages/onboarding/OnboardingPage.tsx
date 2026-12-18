/* Màn Bổ sung thông tin lần đầu: xác nhận họ tên, nhập ngày sinh, số điện thoại (bắt buộc); CCCD không bắt buộc. */
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Navigate, useLocation } from 'react-router';
import { PROFILE_MESSAGES, UpdateProfileRequestSchema, type Session, type UpdateProfileRequest } from '@ulaw/shared';
import { useSession } from '../../api/auth';
import { ApiError } from '../../api/client';
import { useUpdateProfile } from '../../api/profile';
import { LOGIN_PATH, homePath, readReturnPath, type ReturnPathState } from '../../app/paths';
import { Button } from '../../components/Button';
import { DateInput } from '../../components/DateInput';
import { Field } from '../../components/Field';
import { useLogoutAction } from '../../features/auth/useLogoutAction';
import { useToast } from '../../components/Toast';
import { APP_NAME, UNIT_NAME } from '../../app/appName';
import styles from './OnboardingPage.module.css';

/**
 * Chặn theo phiên: chưa đăng nhập thì về Đăng nhập; đã bổ sung thông tin rồi thì vào trang chính.
 * @returns  form bổ sung thông tin, hoặc chuyển trang
 */
export function OnboardingPage() {
  const session = useSession();
  // Trang trong link đang mở trước khi phải bổ sung thông tin (vd link nộp đơn); AppLayout gửi kèm
  const from = readReturnPath(useLocation().state);

  // Đang kiểm tra phiên: chưa vẽ gì
  if (session.isPending) return null;

  if (!session.data) return <Navigate to={LOGIN_PATH} replace state={from ? ({ from } satisfies ReturnPathState) : null} />;
  // Đã bổ sung xong: mở trang trong link nếu có, không thì trang chính của vai trò
  if (session.data.profileCompleted) return <Navigate to={from ?? homePath(session.data.role)} replace />;
  return <OnboardingForm session={session.data} />;
}

/**
 * Form bổ sung thông tin. Họ tên, ngày sinh, SĐT bắt buộc; CCCD có nhập thì phải đúng định dạng.
 * @param session  phiên đăng nhập hiện tại (lấy email và họ tên gợi ý)
 * @returns        giao diện màn hình
 */
function OnboardingForm({ session }: { session: Session }) {
  const { user } = session;
  const toast = useToast();
  const logout = useLogoutAction();
  const updateProfile = useUpdateProfile();
  const {
    register,
    handleSubmit,
    control,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<UpdateProfileRequest>({
    resolver: zodResolver(UpdateProfileRequestSchema),
    defaultValues: { name: user.name, birthDate: '', cccd: '', phone: '' },
  });

  // Ô CCCD và SĐT chỉ nhận chữ số: bỏ ký tự khác ngay khi gõ hoặc dán
  const digitsOnly = (event: { target: { value: string } }) => {
    event.target.value = event.target.value.replace(/\D/g, '');
  };

  // Gửi lên máy chủ; thành công thì phiên đổi sang "đã bổ sung" và trang tự chuyển vào ứng dụng
  const onSubmit = handleSubmit(async (profileInput) => {
    try {
      await updateProfile.mutateAsync(profileInput);
      toast(PROFILE_MESSAGES[200], 'success');
    } catch (error) {
      // CCCD trùng: báo ngay dưới ô CCCD; lỗi khác: hiện toast
      if (error instanceof ApiError && error.status === 409) {
        setError('cccd', { message: error.message });
        setFocus('cccd');
        return;
      }
      toast(error instanceof Error ? error.message : PROFILE_MESSAGES[422], 'error');
    }
  });

  return (
    <div className={styles.screen}>
      <header className={styles.top}>
        <img src="/assets/logo.png" alt="" />
        <div>
          <p className={styles.school}>{UNIT_NAME}</p>
          <p className={styles.appName}>{APP_NAME}</p>
        </div>
      </header>

      <form className={styles.onb} onSubmit={onSubmit} noValidate>
        <ol className={styles.steps} aria-label="Các bước">
          <li className={styles.done}>Đăng nhập</li>
          <li className={styles.current} aria-current="step">
            Bổ sung thông tin
          </li>
          <li>Bắt đầu sử dụng</li>
        </ol>

        <section className={styles.card}>
          <h2>Bổ sung thông tin</h2>
          <p className={styles.muted}>
            Lần đầu đăng nhập, bạn cần xác nhận họ và tên, nhập ngày sinh và số điện thoại. CCCD có thể bổ sung sau ở trang Thông tin cá nhân.
          </p>

          <Field label="Email" required hint="Lấy từ tài khoản Google, không sửa được">
            <input value={user.email} readOnly aria-required="true" />
          </Field>

          <Field label="Họ và tên" required hint="Ghi đầy đủ, có dấu, đúng như trên CCCD" error={errors.name?.message}>
            <input autoComplete="name" aria-required="true" aria-invalid={!!errors.name} {...register('name')} />
          </Field>

          <Field label="Ngày sinh" required error={errors.birthDate?.message}>
            <Controller
              control={control}
              name="birthDate"
              render={({ field }) => (
                <DateInput aria-required="true" aria-invalid={!!errors.birthDate} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} />
              )}
            />
          </Field>

          <div className={styles.grid2}>
            <Field label="Số CCCD" error={errors.cccd?.message}>
              <input
                inputMode="numeric"
                maxLength={12}
                autoComplete="off"
                placeholder="VD: 079206001234"
                aria-invalid={!!errors.cccd}
                {...register('cccd', { onChange: digitsOnly })}
              />
            </Field>
            <Field label="Số điện thoại" required error={errors.phone?.message}>
              <input
                inputMode="tel"
                maxLength={10}
                autoComplete="tel"
                placeholder="VD: 0901234567"
                aria-required="true"
                aria-invalid={!!errors.phone}
                {...register('phone', { onChange: digitsOnly })}
              />
            </Field>
          </div>

          <div className={styles.actions}>
            <Button variant="ghost" disabled={logout.isPending} onClick={logout.logOut}>
              Đăng xuất
            </Button>
            <Button variant="primary" type="submit" disabled={updateProfile.isPending}>
              {updateProfile.isPending ? 'Đang lưu…' : 'Lưu và tiếp tục'}
            </Button>
          </div>
        </section>
      </form>
    </div>
  );
}
