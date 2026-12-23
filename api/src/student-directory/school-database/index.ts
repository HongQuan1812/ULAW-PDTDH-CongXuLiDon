/* Cấu trúc database trường (SQL Server CoreUis, chỉ đọc): tên database, bảng, cột, ý nghĩa, chỗ thiếu / lệch.
   Mỗi mảng một file JSON trong thư mục này (mục lục: README.md); ở đây ghép lại thành một đối tượng, khóa như cũ (vd schoolDatabase.LICH_THI). */
import dangKyHocPhan from './dang-ky-hoc-phan.json';
import thongTinDanhSachThi from './thong-tin-danh-sach-thi.json';
import lichHoc from './lich-hoc.json';
import lichToanTruong from './lich-toan-truong.json';
import lichThi from './lich-thi.json';
import coiThi from './coi-thi.json';
import mauIn from './mau-in.json';
import diemThanhPhan from './diem-thanh-phan.json';
import diem from './diem.json';
import thongTinSinhVien from './thong-tin-sinh-vien.json';
import thongKe from './thong-ke.json';

const schoolDatabase = {
  DANG_KY_HOC_PHAN: dangKyHocPhan,
  THONG_TIN_DANH_SACH_THI: thongTinDanhSachThi,
  LICH_HOC: lichHoc,
  LICH_TOAN_TRUONG: lichToanTruong,
  LICH_THI: lichThi,
  COI_THI: coiThi,
  MAU_IN: mauIn,
  DIEM_THANH_PHAN: diemThanhPhan,
  DIEM: diem,
  THONG_TIN_SINH_VIEN: thongTinSinhVien,
  THONG_KE: thongKe,
};

export default schoolDatabase;
