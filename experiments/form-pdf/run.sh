#!/bin/sh
# Điền 32 mẫu rồi đổi sang PDF bằng LibreOffice, trong container riêng (không đụng dịch vụ đang bật).
# Cần image tạm (README, mục Chạy lại). FONTS=<thư mục font> để thử với Times New Roman thật, kết quả ở out/pdf-real.
cd "$(dirname "$0")"; ROOT="$(cd ../.. && pwd)"; OUT=pdf; [ -n "$FONTS" ] && OUT=pdf-real
mkdir -p out/$OUT
docker run --rm --cpus 6 --memory 2g -u "$(id -u):$(id -g)" --volumes-from ulaw-cong-xu-li-don-dev-api:ro -v "$PWD:/code:ro" -v "$PWD/out:/out" ${FONTS:+-v "$FONTS:/usr/share/fonts/real:ro"} \
  -e HOME=/tmp -e OUT=$OUT --entrypoint sh cxld-lo-test -c '
  cd /app/api && { [ "$OUT" = pdf ] && node_modules/.bin/tsx /code/fill.mts; }
  ls /out/docx/*.docx | xargs -P 4 -n 16 sh -c "soffice -env:UserInstallation=file:///tmp/lo-\$\$ --headless --convert-to pdf --outdir /out/$OUT \"\$@\" >/dev/null 2>&1" _
  for f in /out/$OUT/*.pdf; do echo "$(basename $f .pdf) $(pdfinfo $f | sed -n "s/^Pages: *//p")"; done > /out/$OUT/pages.txt'
