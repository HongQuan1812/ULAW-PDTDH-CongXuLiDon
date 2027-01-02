-- Tìm chữ gần giống (word_similarity) cho gợi ý nhãn câu hỏi. Có sẵn trong image postgres, chủ database tự bật được
CREATE EXTENSION IF NOT EXISTS pg_trgm;
