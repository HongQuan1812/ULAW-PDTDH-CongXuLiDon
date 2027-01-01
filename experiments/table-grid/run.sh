#!/bin/sh
# Chạy một tệp trong container (Git Bash), không gọi OCR: sh run.sh <tệp .mts | .py>
# Biến (đường dẫn kiểu D:/...): IMAGES ảnh gốc · LABELS đáp án (chỉ lấy tên ảnh) · PAGES kết quả đọc của app (photo-quality/out/pages/app) · MASKS mask app đang ra (<ảnh>.grid.png) · OUT chỗ ghi
# DRAFT=1: thay các tệp mask của app bằng bản nháp trong draft/ (cờ bật từng bước đặt ở grid.mts)
# JOBS: số tiến trình, mỗi cái khoảng 0,5 GB RAM (mặc định 7) · MEMORY: RAM tối đa của container (mặc định 4500m)
# ONLY: chỉ chạy ảnh có tên chứa chữ này (cách nhau bằng dấu phẩy). Mã app chép vào container thử, mã của app không đổi.
set -e
cd "$(dirname "$0")"; HERE=$(pwd -W 2>/dev/null || pwd); export MSYS_NO_PATHCONV=1
IMAGES=${IMAGES:-$HERE/../samples/vb2-2026-batch1-transcripts}; LABELS=${LABELS:-$HERE/../ground-truth/out}; OUT=${OUT:-$HERE/out}
PAGES=${PAGES:-$HERE/../photo-quality/out/pages/app}; MASKS=${MASKS:-$HERE/../vietocr/out/do-tu-tin/clean}
SCRIPT=$1; mkdir -p "$OUT"

case $SCRIPT in
*.py)
  docker run --rm --cpus 6 --memory 2500m -v "$HERE:/code:ro" -v "$OUT:/out" -v "$IMAGES:/images:ro" -v "$PAGES:/pages:ro" -v "$MASKS:/masks:ro" \
    -e ONLY="$ONLY" -e PYTHONDONTWRITEBYTECODE=1 --entrypoint python ai-vietocr:cpu "/code/$SCRIPT" ;;
*)
  API=ulaw-cong-xu-li-don-dev-api
  docker run --rm --cpus 14 --memory "${MEMORY:-4500m}" -u 0 --volumes-from $API:ro -v "$HERE:/code:ro" -v "$OUT:/out" -v "$IMAGES:/images:ro" -v "$LABELS:/labels:ro" \
    -e SCRIPT="$SCRIPT" -e DRAFT="$DRAFT" -e ONLY="$ONLY" -e WAYS="${WAYS:-app,draft}" -e JOBS="${JOBS:-7}" --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
    mkdir -p /w/src && cd /w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json .
    cp -r /app/api/src/ocr /app/api/src/common src/ && cp /code/*.mts src/
    CLEAN=src/ocr/clean; RULES=$CLEAN/erase-table-lines
    if [ "$DRAFT" = 1 ]; then
      for name in rule-bars rule-grid letter-zones; do cp /code/draft/$name.txt $RULES/$name.ts; done
      cp /code/draft/letter-size.txt $CLEAN/letter-size.ts
      sed -i "s/^  const longBars = findBars/  (globalThis as any).LETTERS = (globalThis as any).USE_LETTERS ? letters : undefined;\n  const longBars = findBars/" $RULES/erase-table-lines.ts
      sed -i "s/ink: inkOnTraces(both,/ink: inkOnTraces((globalThis as any).LONG_ONLY ? long : both,/" $RULES/erase-table-lines.ts
      # Bản 12: tìm kẻ trên bản sao đã làm mịn nền chấm, xóa kẻ trên ảnh gốc
      cp /code/draft/smooth-dots.txt $RULES/smooth-dots.ts
      sed -i "s/^export function findInkComponents({ pixels, width, height }: Plane)/export function findInkComponents({ pixels, width, height }: Plane, corner = 1)/; s/runTo\[above\]! < from - 1/runTo[above]! < from - corner/; s/runFrom\[other\]! <= x + 1/runFrom[other]! <= x + corner/" $RULES/ink-components.ts
      sed -i "s/^export function eraseRulesWithMasks(gray: Plane): ErasedWithMasks {/import { smoothDots } from \".\/smooth-dots\";\nexport function eraseRulesWithMasks(page: Plane): ErasedWithMasks {\n  const gray = (globalThis as any).SMOOTH_DOTS ? smoothDots(page) : page;/; s/{ \.\.\.gray, pixels: gray\.pixels\.slice() }/{ ...page, pixels: page.pixels.slice() }/" $RULES/erase-table-lines.ts
      [ "$(grep -c corner $RULES/ink-components.ts)$(grep -c "SMOOTH_DOTS\|page.pixels.slice" $RULES/erase-table-lines.ts)" = 33 ] || { echo "Code app đã đổi, sửa lại phần làm mịn nền chấm trong run.sh"; exit 1; }
      [ "$(grep -c USE_LETTERS $RULES/erase-table-lines.ts)$(grep -c LONG_ONLY $RULES/erase-table-lines.ts)" = 11 ] || { echo "Code app đã đổi, sửa lại phần bản nháp trong run.sh"; exit 1; }
    fi
    # clean-pages.mts gọi thẳng prepareImage của app: đo viền trơn trước khi làm phẳng nền; chép điểm ảnh để tìm kẻ không ghi đè ảnh gốc
    sed -i "s/^  await flattenBackground({ pixels, raw });/  (globalThis as any).BLANK = (globalThis as any).BLANK_OF?.(new Uint8Array(pixels), raw.width, raw.height);\n  await flattenBackground({ pixels, raw });/" $CLEAN/clean-page.ts
    sed -i "s/eraseRulesWithGrid(gray)/eraseRulesWithGrid({ ...gray, pixels: new Uint8Array(gray.pixels) })/" $RULES/erase-table-lines-in-worker.ts
    [ "$(grep -c BLANK_OF $CLEAN/clean-page.ts)$(grep -c "new Uint8Array(gray.pixels)" $RULES/erase-table-lines-in-worker.ts)" = 11 ] || { echo "Code app đã đổi, sửa lại phần clean-pages.mts trong run.sh"; exit 1; }
    # Mở các hàm app không export
    sed -i "s/^async function \(grayPixels\|flattenBackground\)/export async function \1/" $CLEAN/clean-page.ts
    sed -i "s/^function \(traceDirection\|findGridBars\)/export function \1/" $RULES/erase-table-lines.ts
    # Cho đặt cỡ chữ từ ngoài (masks.mts), và ghi lại điểm nhấp nhô từng đoạn (trace.mts)
    sed -i "s/letterSize: letterSides.length ? median(letterSides) : DEFAULT_LETTER/letterSize: (globalThis as any).LETTER_SIZE ?? (letterSides.length ? median(letterSides) : DEFAULT_LETTER)/" $RULES/letter-zones.ts
    sed -i "s/if (waveScore(bar, scoreStart, scoreEnd, letterSize) <= MAX_WAVE)/const wave = waveScore(bar, scoreStart, scoreEnd, letterSize); (globalThis as any).WAVES?.push({ bar, start: scoreStart, end: scoreEnd, wave }); if (wave <= MAX_WAVE)/" $RULES/rule-grid.ts
    [ "$(grep -c LETTER_SIZE $RULES/letter-zones.ts)$(grep -c WAVES $RULES/rule-grid.ts)" = 11 ] || { echo "Code app đã đổi, sửa lại các dòng sed trong run.sh"; exit 1; }
    seq 0 $((JOBS - 1)) | xargs -n 1 -P "$JOBS" sh -c "PART=\$0 node_modules/.bin/tsx src/$SCRIPT"' ;;
esac
