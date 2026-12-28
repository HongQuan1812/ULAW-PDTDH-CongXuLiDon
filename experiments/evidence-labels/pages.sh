#!/bin/sh
# Bước 1 cho các ảnh trong out/in (Git Bash; container dev api và ai-vietocr đang bật): sh pages.sh
# Mã app chép vào container thử, mã của app không đổi. Đọc bằng dịch vụ ai-vietocr đang chạy.
cd "$(dirname "$0")"; HERE=$(pwd -W 2>/dev/null || pwd); API=ulaw-cong-xu-li-don-dev-api; export MSYS_NO_PATHCONV=1
docker run --rm --name evidence-labels --cpus 6 --memory 2g --memory-swap 2g -u 0 --volumes-from $API:ro -v "$HERE:/code:ro" -v "$HERE/out:/out" \
  -e VIETOCR_URL=http://host.docker.internal:8101 --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
  mkdir -p /w/src && cd /w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json .
  cp -r /app/api/src/ocr /app/api/src/common src/ && cp /code/pages.mts src/
  # Chạy từ mã nguồn thì ảnh vào là Buffer, .slice() không chép nên ảnh gốc bị ghi đè; app thật gửi sang luồng riêng nên không bị
  sed -i "s/eraseRulesWithGrid(gray))/eraseRulesWithGrid({ ...gray, pixels: new Uint8Array(gray.pixels) }))/" src/ocr/clean/erase-table-lines/erase-table-lines-in-worker.ts
  grep -q "new Uint8Array(gray.pixels)" src/ocr/clean/erase-table-lines/erase-table-lines-in-worker.ts || exit 1
  node_modules/.bin/tsx src/pages.mts'
