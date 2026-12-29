-- Minh chứng đi theo câu trả lời: id câu hỏi → các tệp kèm đoạn trích, tách khỏi câu trả lời; đơn cũ không có thì trống
ALTER TABLE "Form" ADD COLUMN "evidence" JSONB NOT NULL DEFAULT '{}';
