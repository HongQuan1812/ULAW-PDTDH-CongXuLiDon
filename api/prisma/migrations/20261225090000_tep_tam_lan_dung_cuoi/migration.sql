-- Tệp tạm: hạn xóa tính từ lần dùng cuối (tải lên, đo, đọc khung, gửi form), không tính từ lúc tải lên
ALTER TABLE "TempUpload" RENAME COLUMN "uploadedAt" TO "lastUsedAt";

ALTER INDEX "TempUpload_uploadedAt_idx" RENAME TO "TempUpload_lastUsedAt_idx";
