#!/bin/sh
# POSIX wrapper forwarding to cross-platform laptop_reel.py
HERE=$(cd "$(dirname "$0")" && pwd)
PHOTO=$1; FILM=$2; SX=$3; SY=$4; SW=$5; SH=$6; OUT=$7; MOTION=$8; OVER=$9
python3 "$HERE/laptop_reel.py" --photo "$PHOTO" --film "$FILM" --rect "$SX,$SY,$SW,$SH" --out "$OUT" ${MOTION:+--motion "$MOTION"} ${OVER:+--overlay "$OVER"}
