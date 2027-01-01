#!/bin/sh
# Chạy code thật của app (không sửa gì) trên bộ ảnh: sh app-check.sh <tệp .mts>. JOBS tiến trình, mỗi cái khoảng 0,5 GB. Không đụng dịch vụ đang bật.
cd "$(dirname "$0")"; HERE=$PWD; API=ulaw-cong-xu-li-don-dev-api
mkdir -p "${OUT:=$HERE/out/app}"
docker run --rm --cpus 13 --memory "${MEMORY:-4500m}" -u 0 --volumes-from $API:ro -v "$HERE:/code:ro" -v "$OUT:/out" -v "$HERE/../samples/vb2-2026-batch1-transcripts:/images:ro" \
  -v "$HERE/out/joined-labels:/labels:ro" -v "$HERE/../table-grid/out/clean-v12:/clean:ro" -v "$HERE/out/final/alpha/pages/app:/read:ro" \
  -e SCRIPT="$1" -e MODE="$MODE" -e EVERY="${EVERY:-30}" ${ONLY:+-e ONLY="$ONLY"} -e JOBS="${JOBS:-7}" -e VIETOCR_URL="$VIETOCR_URL" --add-host host.docker.internal:host-gateway --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
  mkdir -p /w/src && cd /w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json .
  cp -r /app/api/src/ocr /app/api/src/common src/ && cp -r /app/shared/src src/shared && ln -s /app/shared/node_modules src/shared/node_modules && cp /code/*.mts src/
  sed -i "s/^function isSameValue/export function isSameValue/" src/shared/business-rules/forms--evidence-match.ts
  seq 0 $((JOBS - 1)) | xargs -P "$JOBS" -I{} env PART={} node_modules/.bin/tsx "src/$SCRIPT"'
