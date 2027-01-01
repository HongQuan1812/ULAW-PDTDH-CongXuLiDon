#!/bin/sh
# Thử bảng không kẻ trên bản 12 alpha, không OCR lại: sh text-columns.sh [TEXT | trống: không thêm, để so] → out/text-columns/<TEXT|BASE>. Chấm rồi so với out/final/alpha.
cd "$(dirname "$0")"; WAY=${1:-BASE}; export OUT="$PWD/out/text-columns/$WAY" LABELS="$PWD/out/joined-labels" READ="$PWD/out/final/alpha/pages/app" CLEAN="$PWD/../table-grid/out/clean-v12"
mkdir -p "$OUT"
FIX=$([ "$WAY" = TEXT ] && echo TEXT) sh run.sh join-pages.mts > "$OUT/join.log" 2>&1 || { tail -20 "$OUT/join.log"; exit 1; }
sh run.sh score.mts > "$OUT/score.log" 2>&1; sed -n 1,5p "$OUT/score.log"
python3 text-columns-compare.py "$OUT"
