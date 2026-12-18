-- Xóa tài khoản: giữ dòng (đơn, lịch sử đơn còn trỏ tới), ghi lúc xóa; null = chưa xóa
ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMPTZ(3);
