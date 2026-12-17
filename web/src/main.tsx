import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { applyThemeChoice, readThemeChoice } from './lib/theme';
import { installWheelPassThrough } from './lib/wheelPassThrough';
import './styles/tokens.css';
import './styles/global.css';

// Áp giao diện sáng / tối đã chọn trên trình duyệt này ngay, trước khi vẽ trang
applyThemeChoice(readThemeChoice());

// Mọi khung cuộn: lăn tới đáy / đỉnh thì cuộn tiếp ra ngoài, không kẹt
installWheelPassThrough();

// Vẽ ứng dụng vào <div id="root">
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
