/* Mã vai trò, quyền và trang của tài khoản.
   Vai trò nào có quyền gì, thấy trang nào: xem ROLES trong business-rules/accounts--permissions.ts. */

export const PERMISSIONS = [
  'submit', //             nộp đơn mới
  'editOwn', //            sửa đơn của mình khi còn sửa được
  'deleteOwn', //          xóa đơn của mình khi chưa được tiếp nhận
  'viewAll', //            xem tất cả đơn ở trang Quản lí đơn
  'receive', //            bấm "Tiếp nhận" đơn
  'viewApplicant', //      xem trang thông tin của người nộp đơn
  'editApplicant', //      sửa thông tin của người nộp đơn
  'submitForApplicant', // nộp đơn mới thay cho người nộp đơn
  'decide', //             Yêu cầu bổ sung / Duyệt / Từ chối đơn Đang xét mà mình là người xử lí
  'decideAny', //          làm việc đó trên đơn người khác phụ trách
  'transfer', //           chuyển giao đơn cho người xử lí khác
  'editAnyForm', //        sửa nội dung đơn của người khác (cùng điều kiện EDITABLE)
  'deleteForm', //         xóa đơn đã có kết quả (Đã duyệt / Từ chối) mà mình là người xử lí
  'deleteAnyForm', //      xóa đơn chưa tiếp nhận của người khác, đơn đã có kết quả của người khác phụ trách
  'internalNotes', //      xem, viết ghi chú nội bộ trên lá đơn (người nộp đơn không thấy); sửa, xóa ghi chú của mình
  'manageAccounts', //     trang Quản lí tài khoản
  'manageFormTypes', //    trang Quản lí loại đơn
  'manageEmail', //        trang Cấu hình email: người gửi, bật / tắt và nội dung email báo khi đơn đổi trạng thái
  'manageDataSources', //  trang Nguồn dữ liệu: xem cấu hình và tình trạng kết nối tới database trường
  'manageBackups', //      trang Sao lưu: nơi lưu, sao lưu ngay, lịch định kì, lịch sử
  'manageHolidays', //     trang Ngày nghỉ: thêm, sửa, xóa ngày nghỉ (lễ, Tết, nghỉ bù) mà hạn xử lí đơn không tính
  'viewStats', //          trang Thống kê: số liệu theo năm học của sinh viên, học tập, học phí, đơn từ
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/* Các trang có trong menu. Tên trùng với thư mục trang trong web/src/pages/. */
export const PAGES = [
  'profile', //    Trang thông tin (hồ sơ cá nhân, đơn của mình)
  'schoolSchedule', // Lịch học toàn trường: lịch mọi lớp học phần của một học kỳ, mọi vai trò
  'stats', //      Thống kê: số liệu theo năm học (Người quản lí, Admin)
  'forms', //      Quản lí đơn (tất cả đơn)
  'formTypes', // Quản lí loại đơn
  'accounts', //   Quản lí tài khoản
  'settings', //   Cấu hình: thẻ dẫn tới các trang trong SETTINGS_PAGES
  'emailSettings', // Cấu hình email
  'dataSources', //  Nguồn dữ liệu
  'backups', //      Sao lưu
  'holidays', //     Ngày nghỉ
  'appearance', //   Giao diện: nền sáng / tối / theo máy, lưu trên trình duyệt, mọi vai trò
] as const;
export type Page = (typeof PAGES)[number];

/* Các trang nằm trong trang Cấu hình: không hiện riêng trên menu, mở từ thẻ trong trang Cấu hình.
   Vai trò thấy trang nào trong này thì phải thấy cả 'settings'. */
export const SETTINGS_PAGES = ['accounts', 'appearance', 'emailSettings', 'dataSources', 'backups', 'holidays'] as const satisfies readonly Page[];

export const ROLE_IDS = ['nguoiNopDon', 'nguoiXuLiDon', 'nguoiQuanLi', 'admin'] as const;
export type RoleId = (typeof ROLE_IDS)[number];
