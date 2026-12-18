import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { applyThemeChoice, readThemeChoice } from './lib/theme';
import { installWheelPassThrough } from './lib/wheelPassThrough';
import { lockPageZoom } from './lib/lockPageZoom';
import { installTapPeek } from './lib/tapPeek';
import './styles/tokens.css';
import './styles/global.css';

// Áp giao diện sáng / tối đã chọn trên trình duyệt này ngay, trước khi vẽ trang
applyThemeChoice(readThemeChoice());

// Mọi khung cuộn: lăn tới đáy / đỉnh thì cuộn tiếp ra ngoài, không kẹt
installWheelPassThrough();

// Màn hình cảm ứng: chạm một lần để xem đủ khối bị cắt (khối buổi học của Lịch học)
installTapPeek();

// Điện thoại: không phóng to cả trang (chụm hai ngón, chạm hai lần, chạm ô nhập)
lockPageZoom();

// Vẽ ứng dụng vào <div id="root">
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
