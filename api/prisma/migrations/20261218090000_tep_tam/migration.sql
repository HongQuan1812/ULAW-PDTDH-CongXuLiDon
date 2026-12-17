-- Tệp tạm: tải lên ngay lúc bấm gửi, chưa gắn vào đơn / mẫu xuất; quá 1 giờ chưa gắn thì máy chủ xóa
CREATE TABLE "TempUpload" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "uploadedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TempUpload_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TempUpload_userId_idx" ON "TempUpload"("userId");

CREATE INDEX "TempUpload_uploadedAt_idx" ON "TempUpload"("uploadedAt");

ALTER TABLE "TempUpload" ADD CONSTRAINT "TempUpload_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
