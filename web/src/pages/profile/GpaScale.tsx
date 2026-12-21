/* Thang của GPA tích lũy (Thang 4 / Thang 10), chọn bằng nút liền nhau như nút Danh sách / Lịch của app Quản lý công việc.
   Thẻ Điểm (trang thông tin) và trang Điểm dùng chung một lựa chọn: đổi một chỗ thì chỗ kia cũng đổi.
   Nhớ khi đi trang khác rồi quay lại; tải lại trang thì về thang 4. */
import { Segmented } from '../../components/Segmented';
import { createKeyStore } from '../../lib/keyStore';
import styles from './ProfilePage.module.css';

/** Thang của GPA. */
export type GpaScale = '4' | '10';

/** Các lựa chọn của nút chuyển thang. */
const GPA_SCALE_OPTIONS = [
  ['4', 'Thang 4'],
  ['10', 'Thang 10'],
] as const;

/** Thang đang chọn: có khóa SCALE_10_KEY là thang 10, không có là thang 4 (mặc định). */
const gpaScaleStore = createKeyStore();
const SCALE_10_KEY = 'thang-10';

/**
 * Thang GPA đang chọn.
 * @returns  [thang đang chọn, hàm đổi thang]
 */
export function useGpaScale(): [GpaScale, (nextScale: GpaScale) => void] {
  const scale: GpaScale = gpaScaleStore.useHas(SCALE_10_KEY) ? '10' : '4';
  const setScale = (nextScale: GpaScale) => (nextScale === '10' ? gpaScaleStore.add([SCALE_10_KEY]) : gpaScaleStore.remove([SCALE_10_KEY]));
  return [scale, setScale];
}

/**
 * Nút chuyển Thang 4 / Thang 10.
 * @param name  tên nhóm nút tròn, riêng cho từng chỗ đặt (vd 'gpa-scale-tile', 'gpa-scale-page')
 * @returns     nút chọn liền nhau
 */
export function GpaScaleSwitch({ name }: { name: string }) {
  const [scale, setScale] = useGpaScale();
  return (
    <span className={styles.gpaScaleSwitch}>
      <Segmented name={name} label="Thang điểm của GPA" options={GPA_SCALE_OPTIONS} value={scale} onChange={setScale} />
    </span>
  );
}
