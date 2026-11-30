/* Trang Giao diện (#/cau-hinh/giao-dien): chọn nền sáng / tối / theo máy. Mọi vai trò đều vào được.
   Lưu trên trình duyệt này (không lưu ở máy chủ), áp ngay khi chọn. */
import { THEME_CHOICES, useThemeChoice, type ThemeChoice } from '../../lib/theme';
import profileStyles from '../profile/ProfilePage.module.css';
import { BackToSettings } from '../settings/BackToSettings';
import styles from './AppearancePage.module.css';

/** Tên, mô tả của từng lựa chọn. */
const THEME_CHOICE_TEXT: Record<ThemeChoice, { label: string; description: string }> = {
  system: { label: 'Theo máy', description: 'Đổi theo cài đặt sáng / tối của máy' },
  light: { label: 'Nền sáng', description: 'Luôn dùng nền sáng' },
  dark: { label: 'Nền tối', description: 'Luôn dùng nền tối' },
};

/**
 * Hình thu nhỏ của một giao diện: thanh màu nhấn và hai dòng chữ giả. Theo máy thì nửa sáng, nửa tối.
 * @param choice  lựa chọn cần vẽ
 * @returns       khung xem trước (trình đọc màn hình bỏ qua)
 */
function ThemePreview({ choice }: { choice: ThemeChoice }) {
  const halves: readonly ('light' | 'dark')[] = choice === 'system' ? ['light', 'dark'] : [choice];
  return (
    <span className={styles.preview} aria-hidden="true">
      {halves.map((half) => (
        <span key={half} className={`${styles.previewHalf} ${half === 'dark' ? styles.previewDark : styles.previewLight}`}>
          <span className={styles.previewAccent} />
          <span className={styles.previewLine} />
          <span className={styles.previewLine} />
        </span>
      ))}
    </span>
  );
}

/**
 * Trang Giao diện: ba thẻ chọn (Theo máy, Nền sáng, Nền tối).
 * @returns  trang chọn giao diện
 */
export function AppearancePage() {
  const [themeChoice, changeThemeChoice] = useThemeChoice();

  return (
    <div className={profileStyles.page}>
      <BackToSettings />

      {/* Khung chọn: tiêu đề, mô tả, ba thẻ (nhóm radio) */}
      <section className={profileStyles.card} aria-labelledby="appearance-title">
        <div className={styles.titleBlock}>
          <h1 id="appearance-title" className={styles.title}>Giao diện</h1>
          <p className={styles.subtitle}>Chọn nền cho trang. Áp dụng ngay, lưu trên trình duyệt này.</p>
        </div>
        <div className={styles.choices} role="radiogroup" aria-labelledby="appearance-title">
          {THEME_CHOICES.map((choice) => (
            <label key={choice} className={styles.choice}>
              <ThemePreview choice={choice} />
              <span className={styles.choiceLabel}>
                <input
                  type="radio"
                  name="theme"
                  value={choice}
                  checked={themeChoice === choice}
                  onChange={() => changeThemeChoice(choice)}
                />
                <strong>{THEME_CHOICE_TEXT[choice].label}</strong>
              </span>
              <span className={styles.choiceDescription}>{THEME_CHOICE_TEXT[choice].description}</span>
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}
