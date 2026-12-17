/* Cấu hình email mẫu. */
import type { EmailSettings } from '../api-contract';
import { plainTextToRichText } from '../aux-schema/rich-text';

/* Cấu hình ban đầu. Chỉ giữ trong bộ nhớ: tải lại trang là về ban đầu. */
export const EMAIL_SETTINGS_SEED: EmailSettings = {
  sender: {
    name: 'Phòng Đào tạo Đại học - ULAW',
    signature: 'Phòng Đào tạo Đại học, Trường Đại học Luật TP.HCM',
  },
  events: [
    {
      kind: 'nop',
      enabled: true,
      subject: '[{ma_don}] Đã nhận đơn {loai_don} của bạn',
      body: plainTextToRichText(`Chào {ho_ten},

Phòng Đào tạo đã nhận đơn {loai_don} bạn nộp ngày {ngay_nop}. Mã đơn của bạn là {ma_don}.

Chúng tôi sẽ tiếp nhận và xử lí trong thời gian sớm nhất. Bạn xem tiến độ xử lí tại:
{link_don}

Trân trọng,
{chu_ki}`),
    },
    {
      kind: 'bs',
      enabled: true,
      subject: '[{ma_don}] Đơn của bạn cần bổ sung',
      body: plainTextToRichText(`Chào {ho_ten},

Đơn {loai_don} mã {ma_don} cần bổ sung thông tin:

{ly_do}

Bạn vào đơn để sửa và nộp lại:
{link_don}

Trân trọng,
{nguoi_xu_li}
{chu_ki}`),
    },
    {
      kind: 'tc',
      enabled: true,
      subject: '[{ma_don}] Đơn của bạn không được duyệt',
      body: plainTextToRichText(`Chào {ho_ten},

Rất tiếc, đơn {loai_don} mã {ma_don} không được duyệt.

Lí do: {ly_do}

Bạn xem chi tiết tại:
{link_don}

Trân trọng,
{nguoi_xu_li}
{chu_ki}`),
    },
    {
      kind: 'duyet',
      enabled: true,
      subject: '[{ma_don}] Đơn của bạn đã được duyệt',
      body: plainTextToRichText(`Chào {ho_ten},

Đơn {loai_don} mã {ma_don} đã được duyệt.

Bạn xem kết quả và tải file tại:
{link_don}

Trân trọng,
{nguoi_xu_li}
{chu_ki}`),
    },
    {
      kind: 'dueSoon',
      enabled: true,
      subject: '[{ma_don}] Đơn sắp tới hạn xử lí',
      body: plainTextToRichText(`Kính gửi Thầy/Cô,

Đơn {loai_don} mã {ma_don} của {ho_ten} sắp tới hạn xử lí.

Hạn xử lí: {han_xu_li}

Thầy/Cô vui lòng xử lí đơn tại:
{link_don}

Trân trọng,
{chu_ki}`),
    },
    {
      kind: 'overdue',
      enabled: true,
      subject: '[{ma_don}] Đơn đã quá hạn xử lí',
      body: plainTextToRichText(`Kính gửi Thầy/Cô,

Đơn {loai_don} mã {ma_don} của {ho_ten} đã quá hạn xử lí.

Hạn xử lí: {han_xu_li}

Thầy/Cô vui lòng xử lí đơn sớm tại:
{link_don}

Trân trọng,
{chu_ki}`),
    },
    {
      kind: 'transferred',
      enabled: true,
      subject: '[{ma_don}] Thầy/Cô được chuyển giao một đơn',
      body: plainTextToRichText(`Kính gửi {nguoi_xu_li},

{nguoi_chuyen_giao} đã chuyển giao cho Thầy/Cô đơn {loai_don} mã {ma_don} của {ho_ten}.

Hạn xử lí: {han_xu_li}

Thầy/Cô xem và xử lí đơn tại:
{link_don}

Trân trọng,
{chu_ki}`),
    },
  ],
};

/** Lần lưu cấu hình email ban đầu: lúc nào (giờ Việt Nam), cán bộ nào. */
export const EMAIL_SETTINGS_SEED_UPDATE = { updatedAt: '2026-11-03T14:20', updatedById: 'cb-1' };
