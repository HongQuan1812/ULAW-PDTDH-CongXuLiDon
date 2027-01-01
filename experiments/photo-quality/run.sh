#!/bin/sh
# Chạy một tệp trong container (Git Bash; ai-vietocr đang bật): sh run.sh <tệp .mts | .py> [tham số]
# Biến: IMAGES thư mục ảnh gốc · LABELS thư mục đáp án · OUT chỗ ghi kết quả (đường dẫn kiểu D:/...) · MODE, ONLY cho pages.mts
# Mã app chép vào container thử, mã của app không đổi. .mts mượn image, node_modules của container dev api (đang tắt cũng được).
set -e
cd "$(dirname "$0")"; HERE=$(pwd -W 2>/dev/null || pwd); export MSYS_NO_PATHCONV=1
IMAGES=${IMAGES:-$HERE/../samples/vb2-2026-batch1-transcripts}; LABELS=${LABELS:-$HERE/../ground-truth/out}; OUT=${OUT:-$HERE/out}
SCRIPT=$1; shift; mkdir -p "$OUT"

case $SCRIPT in
*.py)
  docker run --rm --cpus 6 --memory 2500m -v "$HERE:/code:ro" -v "$OUT:/out" -v "$LABELS:/labels:ro" -v "$IMAGES:/images:ro" -v "${CLEAN:-$OUT}:/clean:ro" -v "${READ:-$OUT}:/read:ro" -e PAR="${PAR:-4}" -e FIX="$FIX" \
    -e PYTHONDONTWRITEBYTECODE=1 -e VIETOCR_URL=http://host.docker.internal:8101 --entrypoint python ai-vietocr:cpu "/code/$SCRIPT" "$@" ;;
*)
  API=ulaw-cong-xu-li-don-dev-api
  docker run --rm --cpus 6 --memory 2500m --memory-swap 2500m -u 0 --volumes-from $API:ro -v "$HERE:/code:ro" -v "$OUT:/out" -v "$LABELS:/labels:ro" -v "$IMAGES:/images:ro" -v "${CLEAN:-$OUT}:/clean:ro" -v "${READ:-$OUT}:/read:ro" -e PAR="${PAR:-4}" -e FIX="$FIX" \
    -e SHARD="$SHARD" -e LABELLED="$LABELLED" -e SCRIPT="$SCRIPT" -e MODE="${MODE:-app}" -e ONLY="${ONLY:-0}" -e VIETOCR_URL=http://host.docker.internal:8101 --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
    mkdir -p /w/src && cd /w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json .
    cp -r /app/api/src/ocr /app/api/src/common src/ && cp -r /app/shared/src src/shared && ln -s /app/shared/node_modules src/shared/node_modules && cp /code/*.mts src/
    # Chạy từ mã nguồn thì ảnh vào là Buffer, .slice() không chép nên ảnh gốc bị ghi đè; app thật gửi sang luồng riêng nên không bị
    sed -i "s/eraseRulesWithGrid(gray))/eraseRulesWithGrid({ ...gray, pixels: new Uint8Array(gray.pixels) }))/" src/ocr/clean/erase-table-lines/erase-table-lines-in-worker.ts
    # Hàm so giá trị của app không export
    sed -i "s/^function isSameValue/export function isSameValue/" src/shared/business-rules/forms--evidence-match.ts
    # pages.mts hết bộ nhớ hoặc rớt mạng giữa chừng thì chạy tiếp, ảnh đã có kết quả thì bỏ qua
    [ "$SCRIPT" = pages.mts ] || exec node_modules/.bin/tsx "src/$SCRIPT"
    for turn in 1 2 3 4; do node_modules/.bin/tsx src/pages.mts && break; echo "Chạy lại lần $turn"; done' ;;
esac
