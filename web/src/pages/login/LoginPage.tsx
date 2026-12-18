/* Trang Đăng nhập. */
import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router';
import {
  AUTH_MESSAGES,
  GOOGLE_LOGIN_EMAIL_PARAM,
  GOOGLE_LOGIN_ERRORS,
  GOOGLE_LOGIN_ERROR_PARAM,
  ROLES,
  ROLE_IDS,
  SCHOOL_EMAIL_DOMAINS,
  type GoogleLoginError,
  type RoleId,
} from '@ulaw/shared';
import { useLogin, useSession } from '../../api/auth';
import { APP_NAME, UNIT_NAME } from '../../app/appName';
import { homePath, readReturnPath } from '../../app/paths';
import { useToast } from '../../components/Toast';
import { SHOW_DEMO } from '../../lib/env';
import styles from './LoginPage.module.css';

/* JUST FOR DEMO: START · email ngoài trường để thử câu báo khi đăng nhập sai tài khoản */
const PERSONAL_DEMO_EMAIL = 'minhanh.nguyen@gmail.com';
/* JUST FOR DEMO: END */

const POINTS = [
  'Nộp đơn trực tuyến, không cần đến phòng Đào tạo',
  'Theo dõi trạng thái đơn mọi lúc',
  'Nhận yêu cầu bổ sung và kết quả ngay trên cổng',
];

/**
 * Câu báo cho một lần đăng nhập Google không thành công (máy chủ chuyển về trang này kèm mã lỗi).
 * @param error  mã lỗi trên đường dẫn
 * @param email  email bị từ chối (chỉ có khi notSchoolEmail)
 * @returns      câu báo hiện trong toast đỏ
 */
function googleLoginErrorMessage(error: GoogleLoginError, email: string | null): string {
  if (error === 'notSchoolEmail') return AUTH_MESSAGES[403](email ?? '');
  if (error === 'notConfigured') return AUTH_MESSAGES.googleNotConfigured;
  return AUTH_MESSAGES.googleFailed;
}

/**
 * Trang Đăng nhập: một nút Đăng nhập bằng email trường. Đăng nhập cách nào là do máy chủ quyết định (bản giả hay bản thật):
 * bản giả thì đăng nhập thử luôn, bản thật thì sang Google.
 * VITE_APP_ENV = "dev" chỉ hiện thêm khung chọn vai trò (gửi kèm khi bấm nút).
 * @returns  giao diện trang; đã đăng nhập thì chuyển vào ứng dụng
 */
export function LoginPage() {
  const session = useSession();
  const login = useLogin();
  const location = useLocation();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [role, setRole] = useState<RoleId>('nguoiNopDon');
  const googleErrorShown = useRef(false);

  // Trang cần mở sau khi đăng nhập (AppLayout gửi kèm khi chuyển về đây)
  const from = readReturnPath(location.state);

  // Máy chủ chuyển về kèm mã lỗi đăng nhập Google: báo một lần rồi xóa khỏi đường dẫn
  useEffect(() => {
    const error = searchParams.get(GOOGLE_LOGIN_ERROR_PARAM);
    if (!error || googleErrorShown.current) return;
    googleErrorShown.current = true;
    const knownError = (GOOGLE_LOGIN_ERRORS as readonly string[]).includes(error) ? (error as GoogleLoginError) : 'failed';
    toast(googleLoginErrorMessage(knownError, searchParams.get(GOOGLE_LOGIN_EMAIL_PARAM)), 'error');
    setSearchParams({}, { replace: true, state: location.state });
  }, [searchParams, setSearchParams, toast, location.state]);

  /**
   * Bấm đăng nhập; không đăng nhập được (vd email ngoài trường, chưa bật Google, máy chủ lỗi) thì báo bằng toast đỏ.
   * @param email  JUST FOR DEMO: email muốn thử; bỏ trống = email trường của vai trò đang chọn
   */
  const logIn = (email?: string) =>
    login.mutate(
      {
        from,
        /* JUST FOR DEMO: START · vai trò, email thử chỉ gửi khi hiện khung thử nghiệm; máy chủ chỉ dùng ở bản giả */
        ...(SHOW_DEMO ? { role, email } : {}),
        /* JUST FOR DEMO: END */
      },
      { onError: (error) => toast(error.message, 'error') },
    );

  // Đang chuyển sang Google, hoặc đang đăng nhập thử
  const loggingIn = login.isPending || login.data?.kind === 'redirect';

  // Đang kiểm tra phiên: chưa vẽ gì, tránh nháy trang đăng nhập
  if (session.isPending) return null;

  // Đã đăng nhập: mở trang trong link nếu có (AppLayout gửi kèm), không thì trang chính của vai trò
  if (session.data) {
    return <Navigate to={from ?? homePath(session.data.role)} replace />;
  }

  return (
    <main className={styles.login}>
      <section className={styles.signin}>
        <img className={styles.logo} src="/assets/logo.png" alt="Logo Trường Đại học Luật TP. Hồ Chí Minh" />
        <p className={styles.school}>{UNIT_NAME}</p>
        <h1>{APP_NAME}</h1>
        <p className={styles.lead}>Đăng nhập để đăng ký xét miễn môn học và theo dõi trạng thái đơn của bạn.</p>

        <button
          type="button"
          className={styles.googleButton}
          disabled={loggingIn}
          onClick={() => logIn()}
        >
          <GoogleIcon />
          {loggingIn ? 'Đang đăng nhập…' : 'Đăng nhập bằng email trường'}
        </button>
        <p className={styles.hint}>Dùng tài khoản Google do trường cấp (@{SCHOOL_EMAIL_DOMAINS[0]}).</p>

        <ul className={styles.points}>
          {POINTS.map((point) => (
            <li key={point}>
              <CheckIcon />
              {point}
            </li>
          ))}
        </ul>

        {/* JUST FOR DEMO: START · chọn vai trò (mỗi vai trò một tài khoản mẫu) gửi kèm nút Đăng nhập ở trên,
            chỉ hiện khi VITE_APP_ENV = "dev". Máy chủ chỉ dùng ở bản giả; bản thật thì vai trò theo tài khoản Google. */}
        {SHOW_DEMO && (
          <fieldset className={styles.rolePick}>
            <legend>Bản thử nghiệm · chọn vai trò rồi bấm Đăng nhập ở trên</legend>
            {ROLE_IDS.map((id) => (
              <label key={id}>
                <input
                  type="radio"
                  name="loginRole"
                  value={id}
                  checked={role === id}
                  onChange={() => setRole(id)}
                />
                <span>{ROLES[id].name}</span>
              </label>
            ))}
            <button
              type="button"
              className={styles.personalEmailButton}
              disabled={loggingIn}
              onClick={() => logIn(PERSONAL_DEMO_EMAIL)}
            >
              Thử đăng nhập bằng email cá nhân ({PERSONAL_DEMO_EMAIL})
            </button>
          </fieldset>
        )}
        {/* JUST FOR DEMO: END */}
      </section>
    </main>
  );
}

/** Logo Google trên nút đăng nhập. */
function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
      <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/** Dấu tích trước mỗi ý trong danh sách lợi ích. */
function CheckIcon() {
  return (
    <span className={styles.check} aria-hidden="true">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="m6 12 4 4 8-8" />
      </svg>
    </span>
  );
}
