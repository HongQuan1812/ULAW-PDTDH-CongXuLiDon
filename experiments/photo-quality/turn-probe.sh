#!/bin/sh
# MODE=probe|read|alpha|official sh turn-probe.sh: VietOCR chạy container riêng (mỗi tiến trình khoảng 0,7 GB), không đụng dịch vụ đang bật
cd "$(dirname "$0")"; HERE=$PWD
docker run --rm --cpus 13 --memory 6500m -e MODE="$MODE" -e PROCESSES="${PROCESSES:-8}" -e VIETOCR_THREADS=1 -e OMP_NUM_THREADS=1 -v "$HERE:/code:ro" -v "$HERE/out/turn:/out" \
  -v "$HERE/out/v12/pages/app:/read:ro" -v "$HERE/../table-grid/out/clean-v12:/clean:ro" -v "$(docker inspect ai-vietocr -f '{{range .Mounts}}{{if eq .Destination "/models"}}{{.Source}}{{end}}{{end}}'):/models" \
  --entrypoint python ai-vietocr:cpu "/code/$([ "$MODE" = official ] && echo official || echo turn-probe).py"
