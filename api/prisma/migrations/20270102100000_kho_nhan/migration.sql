-- Kho nhãn câu hỏi để gợi ý: giữ nhãn đã dùng cả khi loại đơn bị xóa
CREATE TABLE "SavedKeyLabels" (
    "id" TEXT NOT NULL,
    "labels" TEXT[],
    "lastUsedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SavedKeyLabels_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SavedKeyLabels_lastUsedAt_idx" ON "SavedKeyLabels"("lastUsedAt");
