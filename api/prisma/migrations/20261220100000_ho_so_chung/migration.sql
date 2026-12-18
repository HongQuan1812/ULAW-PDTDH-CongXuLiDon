-- Đang dùng hồ sơ chung (không dùng MSSV): Đơn đã nộp hiện đơn không kèm MSSV, đơn mới nộp không kèm MSSV
ALTER TABLE "User" ADD COLUMN "usesCommonProfile" BOOLEAN NOT NULL DEFAULT false;
