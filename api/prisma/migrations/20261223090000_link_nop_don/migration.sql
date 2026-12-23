-- Link nộp đơn ngẫu nhiên của loại đơn: mỗi loại đơn nhiều nhất một link, có hạn hoặc không, tắt được
CREATE TABLE "FormTypeSubmitLink" (
    "formTypeId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FormTypeSubmitLink_pkey" PRIMARY KEY ("formTypeId")
);

CREATE UNIQUE INDEX "FormTypeSubmitLink_code_key" ON "FormTypeSubmitLink"("code");

ALTER TABLE "FormTypeSubmitLink" ADD CONSTRAINT "FormTypeSubmitLink_formTypeId_fkey" FOREIGN KEY ("formTypeId") REFERENCES "FormType"("id") ON DELETE CASCADE ON UPDATE CASCADE;
