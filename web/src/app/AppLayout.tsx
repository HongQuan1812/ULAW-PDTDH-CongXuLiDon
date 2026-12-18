/* Khung ứng dụng sau khi đăng nhập: thanh menu + vùng nội dung của từng trang.
   Đủ chỗ: menu nằm ngang trên cùng; thiếu chỗ thì ẩn tên tài khoản và nhãn ô vai trò trước;
   vẫn không đủ: thanh trên cùng + menu trượt ra từ bên trái; thanh trên cùng thiếu chỗ thì ẩn dải icon, rồi ẩn tên ứng dụng.
   Chỉ xét theo chỗ trống, không theo bề rộng màn hình cố định, nên vai trò nào (nhiều hay ít mục) cũng thu gọn theo cùng một luật.
   Mục Cấu hình chỉ nằm trong menu trượt: menu ngang và dải icon không có; menu ngang có nút ☰ ở đầu để mở menu trượt. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { PAGES, SETTINGS_PAGES, canSeePage, type Page } from '@ulaw/shared';
import { useSession } from '../api/auth';
import { Avatar } from '../components/Avatar';
import { CloseIcon } from '../components/CloseIcon';
import { LoadError } from '../components/LoadError';
import { RefreshButton } from '../components/RefreshButton';
import { ScrollToTopButton } from '../components/ScrollToTopButton';
import { PullToRefresh } from '../components/PullToRefresh';
import { AccountMenu } from './AccountMenu';
import { DemoRoleSwitch } from '../features/auth/DemoRoleSwitch';
import { useLogoutAction } from '../features/auth/useLogoutAction';
import { RequiredProfilePrompt } from '../features/accounts/RequiredProfilePrompt';
import { FormModalHost } from '../features/undo/FormModal';
import { APP_NAME, UNIT_NAME } from './appName';
import { SHOW_DEMO } from '../lib/env';
import { useCloseOnEscape } from '../lib/useCloseOnEscape';
import { Icon, PAGE_ICON } from './pageIcons';
import { LOGIN_PATH, ONBOARDING_PATH, PAGE_LABEL, PAGE_PATH, type ReturnPathState } from './paths';
import styles from './AppLayout.module.css';

/**
 * Khung ứng dụng. Chưa đăng nhập thì chuyển về trang Đăng nhập, nhớ trang đang mở để quay lại sau.
 * @returns  thanh menu + trang hiện tại (Outlet)
 */
export function AppLayout() {
  const session = useSession();
  const logout = useLogoutAction();
  const location = useLocation();

  // Menu ngang đang mở menu trượt bằng nút ☰ ở đầu: tạm dùng kiểu menu trượt, đóng thì trả lại menu ngang
  const [drawerForced, setDrawerForced] = useState(false);

  // Không đủ chỗ thì thu gọn dần: ẩn tên tài khoản và nhãn ô vai trò → menu trượt → ẩn dải icon → ẩn tên ứng dụng
  const { navRef, iconNavRef, appNameRef, stage: measuredStage } = useMenuStage(session.data?.role, drawerForced);
  const stage = drawerForced && !DRAWER_STAGES.includes(measuredStage) ? 'drawer' : measuredStage;
  const narrow = DRAWER_STAGES.includes(stage);
  const menuMode = narrow ? 'drawer' : stage === 'compact' ? 'compact' : 'bar';
  const topbarMode = stage === 'drawerNoIcons' ? 'noIcons' : stage === 'drawerMinimal' ? 'minimal' : 'full';
  const [open, setOpen] = useState(false);
  const drawerOpen = narrow && open;
  // Menu tài khoản: giữ mở / đóng ở đây để đổi kiểu menu (ngang ↔ trượt) thì menu đang mở vẫn mở
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const barMenuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const unforceTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(unforceTimerRef.current), []);

  // Mở menu: đưa con trỏ bàn phím vào cả khung menu (không vẽ viền như khi vào một mục; Tab một lần là tới mục đầu tiên); bấm Esc thì đóng
  useEffect(() => {
    if (!drawerOpen) return;
    drawerRef.current?.focus();
  }, [drawerOpen]);
  useCloseOnEscape(drawerOpen, () => closeDrawer());

  // Đang kiểm tra phiên, hoặc lỗi khi gọi API
  if (session.isPending) return null;
  if (session.isError) {
    return (
      <div className={styles.error}>
        <LoadError message={`Không tải được phiên đăng nhập. ${session.error.message}`} />
        <RefreshButton query={session} label="phiên đăng nhập" />
      </div>
    );
  }

  // Chưa đăng nhập: về trang Đăng nhập, gửi kèm trang đang mở (vừa bấm Đăng xuất thì không nhớ trang cũ)
  if (!session.data) {
    const from = logout.isIdle ? location.pathname : undefined;
    return <Navigate to={LOGIN_PATH} replace state={from ? ({ from } satisfies ReturnPathState) : null} />;
  }
  // Lần đầu đăng nhập, chưa xác nhận họ tên: sang màn Bổ sung thông tin
  // (gửi kèm trang đang mở, vd link nộp đơn, để xác nhận xong thì mở đúng trang đó)
  if (!session.data.profileCompleted) {
    return <Navigate to={ONBOARDING_PATH} replace state={{ from: location.pathname } satisfies ReturnPathState} />;
  }
  const { user, role } = session.data;
  // Các trang trong Cấu hình không có mục riêng, mở từ trang Cấu hình; chính mục Cấu hình chỉ có trong menu trượt
  const settingsPages: readonly Page[] = SETTINGS_PAGES;
  const visiblePages = PAGES.filter((page) => canSeePage(role, page) && !settingsPages.includes(page));
  const barPages = visiblePages.filter((page) => page !== 'settings');
  const menuPages = narrow ? visiblePages : barPages;

  /**
   * Đóng menu trượt; mở bằng nút ☰ của menu ngang thì trả lại menu ngang.
   * @param returnFocus  true thì trả con trỏ bàn phím về nút đã mở menu (bấm chọn trang thì không)
   */
  function closeDrawer(returnFocus = true) {
    setOpen(false);
    if (!drawerForced) {
      if (returnFocus) menuButtonRef.current?.focus();
      return;
    }
    // Chờ menu trượt vào hết rồi mới trả lại menu ngang
    unforceTimerRef.current = window.setTimeout(() => {
      setDrawerForced(false);
      if (returnFocus) requestAnimationFrame(() => barMenuButtonRef.current?.focus());
    }, DRAWER_SLIDE_MS);
  }

  /** Nút ☰ ở đầu menu ngang: chuyển sang kiểu menu trượt (đang đóng) rồi mới mở, để menu trượt ra như ở màn hình hẹp. */
  function openDrawerFromBar() {
    window.clearTimeout(unforceTimerRef.current);
    flushSync(() => setDrawerForced(true));
    drawerRef.current?.getBoundingClientRect();
    setOpen(true);
  }

  return (
    <div className={styles.shell} data-menu={menuMode} data-topbar={topbarMode}>
      {/* Thanh trên cùng: chỉ hiện khi dùng menu trượt. ☰ · logo · tên · icon các trang · menu tài khoản */}
      <header className={styles.topbar}>
        <button
          ref={menuButtonRef}
          type="button"
          className={styles.menuButton}
          aria-label="Mở menu"
          aria-controls="drawer"
          aria-expanded={drawerOpen}
          onClick={() => setOpen(true)}
        >
          <MenuIcon />
        </button>
        <img src="/assets/logo.png" alt="" />
        <div ref={appNameRef} className={styles.title}>
          <p className={styles.school}>{UNIT_NAME}</p>
          <p className={styles.appName}>{APP_NAME}</p>
        </div>

        {/* Các trang dạng icon (rê chuột hiện tên trang), để chuyển trang nhanh mà không cần mở menu trượt */}
        <nav ref={iconNavRef} className={styles.iconNav} aria-label="Chuyển trang nhanh">
          {barPages.map((page) => (
            <NavLink key={page} to={PAGE_PATH[page]} aria-label={PAGE_LABEL[page]} title={PAGE_LABEL[page]}>
              {PAGE_ICON[page]}
            </NavLink>
          ))}
        </nav>

        {/* chỉ một menu tài khoản tại một lúc: ở đây khi dùng menu trượt, ở cuối menu ngang khi không */}
        {narrow && (
          <AccountMenu
            user={user}
            onLogout={logout.logOut}
            logoutPending={logout.isPending}
            open={accountMenuOpen}
            setOpen={setAccountMenuOpen}
          />
        )}
      </header>
      {drawerOpen && <div className={styles.backdrop} onClick={() => closeDrawer()} />}

      {/* Menu: các trang theo vai trò + tài khoản và nút đăng xuất */}
      <aside
        ref={drawerRef}
        id="drawer"
        className={`${styles.drawer} ${drawerOpen ? styles.open : ''}`}
        aria-label="Menu"
        tabIndex={-1}
        inert={narrow && !open}
      >
        {/* Chỉ hiện ở menu ngang: mở menu trượt (có thêm mục Cấu hình) */}
        <button
          ref={barMenuButtonRef}
          type="button"
          className={styles.barMenuButton}
          aria-label="Mở menu"
          aria-controls="drawer"
          aria-expanded={false}
          onClick={openDrawerFromBar}
        >
          <MenuIcon />
        </button>
        <div className={styles.brand}>
          <img src="/assets/logo.png" alt="Logo Trường Đại học Luật TP. Hồ Chí Minh" />
          <div>
            <p className={styles.school}>{UNIT_NAME}</p>
            <p className={styles.appName}>{APP_NAME}</p>
          </div>
          <button type="button" className={`${styles.iconButton} ${styles.close}`} aria-label="Đóng menu" onClick={() => closeDrawer()}>
            <CloseIcon />
          </button>
        </div>

        <nav ref={navRef} className={styles.nav} aria-label="Điều hướng">
          {menuPages.map((page) => (
            <NavLink key={page} to={PAGE_PATH[page]} onClick={() => closeDrawer(false)}>
              {PAGE_ICON[page]}
              <span>{PAGE_LABEL[page]}</span>
            </NavLink>
          ))}
        </nav>

        <div className={styles.spacer} />

        {/* JUST FOR DEMO: START · đổi vai trò để thử, chỉ hiện khi VITE_APP_ENV = "dev" */}
        {SHOW_DEMO && <DemoRoleSwitch />}
        {/* JUST FOR DEMO: END */}

        <div className={styles.foot}>
          {/* Màn hình rộng: bấm avatar thì thả đúng menu như màn hình hẹp. Màn hình hẹp: chỉ hiện hình (thanh trên cùng đã có menu) */}
          {narrow ? (
            <Avatar name={user.name} />
          ) : (
            <AccountMenu
              user={user}
              onLogout={logout.logOut}
              logoutPending={logout.isPending}
              open={accountMenuOpen}
              setOpen={setAccountMenuOpen}
            />
          )}
          <div className={styles.account}>
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          {/* Chỉ hiện trong menu trượt (màn hình hẹp): hàng riêng, rộng hết chiều ngang, nằm dưới avatar + tên + email */}
          <button
            type="button"
            className={styles.logoutText}
            disabled={logout.isPending}
            onClick={logout.logOut}
          >
            {logout.isPending ? 'Đang đăng xuất…' : 'Đăng xuất'}
          </button>
          <button
            type="button"
            className={`${styles.iconButton} ${styles.logoutIcon}`}
            aria-label="Đăng xuất"
            title="Đăng xuất"
            disabled={logout.isPending}
            onClick={logout.logOut}
          >
            <LogoutIcon />
          </button>
        </div>
      </aside>

      <div className={styles.main}>
        <Outlet />
      </div>
      {/* cuộn xuống sâu thì hiện nút lên đầu trang, mọi trang */}
      <ScrollToTopButton />
      <PullToRefresh />
      <FormModalHost />
      {/* hồ sơ còn thiếu ô bắt buộc: hộp Bổ sung thông tin tự hiện ở mọi trang */}
      <RequiredProfilePrompt />

    </div>
  );
}

/* Các mức thu gọn, theo thứ tự: menu ngang đủ cả · menu ngang gọn (ẩn tên tài khoản, nhãn ô vai trò) ·
   menu trượt (thanh trên cùng đủ cả) · menu trượt, thanh trên cùng ẩn dải icon · menu trượt, thanh trên cùng ẩn cả tên ứng dụng */
const MENU_STAGES = ['full', 'compact', 'drawer', 'drawerNoIcons', 'drawerMinimal'] as const;
type MenuStage = (typeof MENU_STAGES)[number];
/** Thời gian menu trượt vào / ra (ms), như transition của .drawer trong AppLayout.module.css */
const DRAWER_SLIDE_MS = 220;
/** Các mức dùng menu trượt */
const DRAWER_STAGES: readonly MenuStage[] = ['drawer', 'drawerNoIcons', 'drawerMinimal'];

/**
 * Chọn mức thu gọn của menu theo chỗ trống, thu gọn theo một chiều qua MENU_STAGES.
 * Ở mỗi mức, đo phần sẽ bị ẩn ở mức sau (menu ngang: nav các trang; menu trượt: dải icon, rồi tên ứng dụng trên thanh trên cùng);
 * phần đó bị bóp (nội dung tràn ra ngoài khung) thì xuống mức tiếp theo.
 * Đây là luật duy nhất, không có mốc bề rộng màn hình cố định: màn hình điện thoại cũng ra menu trượt vì đo thấy hết chỗ.
 * Đổi bề ngang cửa sổ hoặc đổi vai trò (số mục đổi) thì thử lại từ mức "đủ cả" rồi đo;
 * việc thử chạy trước khi vẽ nên không nháy.
 * @param role          vai trò hiện tại; đổi thì đo lại
 * @param drawerForced  menu ngang đang tạm dùng kiểu menu trượt (mở bằng nút ☰): không đo, đóng lại thì đo tiếp
 * @returns             navRef gắn vào nav các trang; iconNavRef, appNameRef gắn vào dải icon và tên ứng dụng trên thanh trên cùng;
 *                      stage = mức thu gọn hiện tại
 */
function useMenuStage(role: string | undefined, drawerForced: boolean) {
  const navRef = useRef<HTMLElement>(null);
  const iconNavRef = useRef<HTMLElement>(null);
  const appNameRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<MenuStage>('full');
  const measuredWidthRef = useRef(window.innerWidth);

  // Đổi vai trò: thử lại từ mức đủ cả rồi đo
  useLayoutEffect(() => setStage('full'), [role]);

  // Đo khi mới vẽ, khi đổi bề ngang cửa sổ và khi font tải xong (chữ rộng ra)
  useLayoutEffect(() => {
    // Phần đang đo bị tràn: xuống mức tiếp theo (mức cuối thì thôi, không còn gì để ẩn)
    const check = () => {
      if (drawerForced) return;
      const measuredElement = { full: navRef, compact: navRef, drawer: iconNavRef, drawerNoIcons: appNameRef, drawerMinimal: null }[stage]?.current;
      const nextStage = MENU_STAGES[MENU_STAGES.indexOf(stage) + 1];
      if (nextStage && measuredElement && measuredElement.scrollWidth > measuredElement.clientWidth) setStage(nextStage);
    };

    // Đổi bề ngang: đang thu gọn thì thử lại mức đủ cả (lần vẽ sau đo lại); đang đủ cả thì đo luôn.
    // Chỉ đổi chiều cao (điện thoại ẩn / hiện thanh địa chỉ khi cuộn) thì bỏ qua
    const retry = () => {
      if (window.innerWidth === measuredWidthRef.current) return;
      measuredWidthRef.current = window.innerWidth;
      if (stage === 'full') check();
      else setStage('full');
    };

    check();
    window.addEventListener('resize', retry);
    document.fonts?.ready.then(check);
    return () => window.removeEventListener('resize', retry);
  }, [stage, role, drawerForced]);

  return { navRef, iconNavRef, appNameRef, stage };
}

/* ---------- biểu tượng ---------- */

function MenuIcon() {
  return (
    <Icon size={22} strokeWidth={2}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Icon>
  );
}


function LogoutIcon() {
  return (
    <Icon>
      <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
      <path d="M10 17l-5-5 5-5M5 12h11" />
    </Icon>
  );
}
