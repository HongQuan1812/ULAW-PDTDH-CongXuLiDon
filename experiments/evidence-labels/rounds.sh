#!/bin/sh
# 5 lượt × 30 ảnh (Git Bash; container dev api và ai-vietocr đang bật): sh rounds.sh; 30 ảnh chưa dùng: SET=unseen sh rounds.sh
cd "$(dirname "$0")"; HERE=$(pwd -W 2>/dev/null || pwd); API=ulaw-cong-xu-li-don-dev-api; export MSYS_NO_PATHCONV=1
SET=${SET:-rounds}; [ "$SET" = unseen ] && PICK=unseen_pick.py || PICK=rounds_pick.py
${PYTHON:-python} $PICK && docker run --rm --name "evidence-$SET" --cpus 4 --memory 1500m -u 0 --volumes-from $API:ro -v "$HERE:/code:ro" -v "$HERE/out:/out" -v "$HERE/../vietocr/out/do-tu-tin:/read:ro" \
  -e SET="$SET" -e VIETOCR_URL=http://host.docker.internal:8101 --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
  mkdir -p /w/src && cd /w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json . && cp -r /app/api/src/ocr /app/api/src/common src/ && cp /code/rounds.mts src/ && node_modules/.bin/tsx src/rounds.mts'
