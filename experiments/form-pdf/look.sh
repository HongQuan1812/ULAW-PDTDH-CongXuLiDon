#!/bin/sh
# Xem bằng mắt: trang PDF của out/$1 thành các tấm 6 trang ở out/sheets-$1.
cd "$(dirname "$0")"; mkdir -p "out/sheets-$1"
docker run --rm --cpus 6 --memory 2g -u "$(id -u):$(id -g)" --volumes-from ulaw-cong-xu-li-don-dev-api:ro -v "$PWD:/code:ro" -v "$PWD/out/$1:/pdf:ro" -v "$PWD/out/sheets-$1:/out/sheets" -e HOME=/tmp --entrypoint sh cxld-lo-test -c '
mkdir /tmp/p; ls /pdf/*.pdf | xargs -P 6 -I{} sh -c "pdftoppm -r 100 -png {} /tmp/p/\$(basename {} .pdf)"
cd /app/api; for k in ngan dai; do KIND=$k node_modules/.bin/tsx /code/sheet.mts & done; wait'
