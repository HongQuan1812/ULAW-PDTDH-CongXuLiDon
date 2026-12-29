#!/bin/sh
# Chấm mắt, sau SET=eye sh rounds.sh: sh eye.sh, ra out/eye/sheet-<lượt>-<tấm>.jpg
cd "$(dirname "$0")"; HERE=$(pwd -W 2>/dev/null || pwd); API=ulaw-cong-xu-li-don-dev-api
mkdir -p out/old && (cd ../.. && git archive 24d5e1e api/src/ocr api/src/common shared/src) | tar -x -C out/old
export MSYS_NO_PATHCONV=1
docker run --rm --name evidence-eye --cpus 4 --memory 1000m -u 0 --volumes-from $API:ro -v "$HERE:/code:ro" -v "$HERE/out:/out" -v "$HERE/../vietocr/out/do-tu-tin:/read:ro" \
  --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
  mkdir -p /w/src && cd /w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json . && cp -r /app/api/src/ocr /app/api/src/common src/ && cp -r /app/shared/src src/shared && ln -s /app/shared/node_modules src/shared/node_modules && cp -r /out/old old && ln -s /app/shared/node_modules old/shared/node_modules && cp /code/eye.mts src/ && node_modules/.bin/tsx src/eye.mts' && ${PYTHON:-python} eye_view.py
