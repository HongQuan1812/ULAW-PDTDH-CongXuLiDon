#!/bin/sh
# Đo bằng code app (Kết quả 6): sh app.sh [rounds | unseen]
cd "$(dirname "$0")"; HERE=$(pwd -W 2>/dev/null || pwd); API=ulaw-cong-xu-li-don-dev-api; export MSYS_NO_PATHCONV=1
docker run --rm --name "evidence-app-${1:-rounds}" --cpus 4 --memory 1000m -u 0 --volumes-from $API:ro -v "$HERE:/code:ro" -v "$HERE/out:/out" -v "$HERE/../vietocr/out/do-tu-tin:/read:ro" \
  -e SET="${1:-rounds}" --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
  mkdir -p /w/src && cd /w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json . && cp -r /app/api/src/ocr /app/api/src/common src/ && cp -r /app/shared/src src/shared && ln -s /app/shared/node_modules src/shared/node_modules && cp /code/app.mts src/ && node_modules/.bin/tsx src/app.mts'
