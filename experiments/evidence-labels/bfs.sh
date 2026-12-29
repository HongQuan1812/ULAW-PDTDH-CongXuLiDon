#!/bin/sh
# Thử cách so khớp trên out/rounds/pieces (chạy pieces.mts trước): sh bfs.sh [bfs.mts | spare.mts]
cd "$(dirname "$0")"; HERE=$(pwd -W 2>/dev/null || pwd); API=ulaw-cong-xu-li-don-dev-api; export MSYS_NO_PATHCONV=1
docker run --rm --name evidence-bfs --cpus 4 --memory 1000m -u 0 --volumes-from $API:ro -v "$HERE:/code:ro" -v "$HERE/out:/out" \
  -e SCRIPT="${1:-bfs.mts}" --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
  mkdir -p /w/src && cd /w && ln -s /app/api/node_modules node_modules && cp /app/api/package.json /app/api/tsconfig.json . && cp -r /app/shared/src src/shared && ln -s /app/shared/node_modules src/shared/node_modules && cp /code/$SCRIPT src/ && node_modules/.bin/tsx src/$SCRIPT'
