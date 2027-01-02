#!/bin/sh
# So hai bản code gắn nhãn trên cùng một lần đọc (mục 19): sh label-rules.sh read | label <bản> | score <bản>
# RULES: thư mục chứa src/ocr/labels của bản cần thử; bỏ trống thì lấy code đang có. JOBS tiến trình, mỗi cái khoảng 0,6 GB lúc đọc.
cd "$(dirname "$0")"; HERE=$PWD; API=ulaw-cong-xu-li-don-dev-api; OUT=$HERE/out/label-rules; mkdir -p "$OUT"
[ "$1" = score ] && SCRIPT=score.mts || SCRIPT=label-rules.mts
[ "$1" = score ] && SCORED=$OUT/$2 || SCORED=$OUT
docker run --rm --name "label-rules-$1-$2" --cpus "${CPUS:-6}" --memory "${MEMORY:-3g}" --memory-swap "${MEMORY:-3g}" -u 0 --volumes-from $API:ro -v "$HERE:/code:ro" -v "$SCORED:/out" \
  -v "$HERE/../samples/vb2-2026-batch1-transcripts:/images:ro" -v "${LABELS:-$HERE/out/joined-labels}:/labels:ro" ${RULES:+-v "$RULES:/rules:ro"} \
  -e MODE="$1" -e VERSION="$2" -e SCRIPT=$SCRIPT -e ONLY="$ONLY" -e JOBS="${JOBS:-4}" -e VIETOCR_URL="${VIETOCR_URL:-http://host.docker.internal:8101}" --add-host host.docker.internal:host-gateway \
  --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
  mkdir -p /w/src && cd /w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json .
  cp -r /app/api/src/. src/ && cp -r /app/shared/src src/shared && ln -s /app/shared/node_modules src/shared/node_modules && cp /code/*.mts src/
  [ -d /rules ] && cp /rules/*.ts src/ocr/labels/
  sed -i "s/eraseRulesWithGrid(gray))/eraseRulesWithGrid({ ...gray, pixels: new Uint8Array(gray.pixels) }))/" src/ocr/clean/erase-table-lines/erase-table-lines-in-worker.ts
  sed -i "s/^function isSameValue/export function isSameValue/" src/shared/business-rules/forms--evidence-match.ts
  [ "$SCRIPT" = score.mts ] && exec node_modules/.bin/tsx src/score.mts
  seq 0 $((JOBS - 1)) | xargs -P "$JOBS" -I{} sh -c "turn=0; while [ \$turn -lt 40 ]; do turn=\$((turn + 1)); PART={} node_modules/.bin/tsx src/$SCRIPT; code=\$?; [ \$code = 9 ] || [ \$code = 137 ] || break; [ \$code = 137 ] && echo HẾT-RAM; done"'
