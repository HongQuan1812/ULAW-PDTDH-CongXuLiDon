#!/bin/sh
# Chạy một tệp .mts với code thật của app trong container riêng: MODE=words sh run.sh read.mts. Không đụng dịch vụ đang bật. MODE=ocr cần VIETOCR_URL.
cd "$(dirname "$0")"; API=ulaw-cong-xu-li-don-dev-api
docker run --rm --cpus 8 --memory 3g -u "$(id -u):$(id -g)" --volumes-from $API:ro -v "$PWD:/code:ro" -v "$PWD/${DATA:-out}:/out" -v "$PWD/../photo-quality/out/tilt/pdf:/real:ro" -e HOME=/tmp -e SCRIPT="$1" -e MODE="$MODE" -e JOBS="${JOBS:-4}" -e VIETOCR_URL="${VIETOCR_URL:-http://host.docker.internal:8101}" \
  --add-host host.docker.internal:host-gateway --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
  mkdir -p /tmp/w/src && cd /tmp/w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json .
  cp -r /app/api/src/ocr /app/api/src/common /app/api/src/config /app/api/src/files src/ && cp /code/*.mts /code/*.ts src/
  seq 0 $((JOBS - 1)) | xargs -P "$JOBS" -I{} env PART={} node_modules/.bin/tsx "src/$SCRIPT"'
