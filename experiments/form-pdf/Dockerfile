# Ảnh tạm để thử: image dev của api + LibreOffice (chỉ Writer, không giao diện).
# fonts-liberation2 (2.1.5): cùng độ rộng chữ với Times New Roman, Arial, đủ chữ tiếng Việt. Bản fonts-liberation (1.07) thiếu chữ có dấu.
FROM ulaw-cong-xu-li-don-api:dev
USER root
RUN apt-get update && apt-get install -y --no-install-recommends libreoffice-writer-nogui fonts-liberation2 fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
