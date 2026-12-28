#!/bin/sh
# Bước 2 và vẽ hình để xem (vài giây): sh label.sh
cd "$(dirname "$0")"; HERE=$(pwd -W 2>/dev/null || pwd); API=ulaw-cong-xu-li-don-dev-api
MSYS_NO_PATHCONV=1 docker run --rm --name evidence-labels-2 --cpus 4 --memory 1500m -u 0 --volumes-from $API:ro -v "$HERE:/code:ro" -v "$HERE/out:/out" --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
  mkdir -p /w/src && cd /w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json . && cp /code/label.mts /code/labels.ts src/ && node_modules/.bin/tsx src/label.mts' && ${PYTHON:-python} view.py
