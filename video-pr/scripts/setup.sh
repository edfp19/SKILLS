#!/usr/bin/env bash
# Usage: setup.sh <workdir>   Installs the local toolchain once per workdir (~340 MB models + ~330 MB venv).
set -euo pipefail
W=${1:?workdir}; mkdir -p "$W"/{bin,models,fonts,wav}; cd "$W"
[ -d .venv ] || uv venv -q --python 3.11 .venv
uv pip install -q --python .venv/bin/python kokoro-onnx soundfile numpy imageio-ffmpeg
R=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
[ -s models/kokoro.onnx ] || curl -fsSL -o models/kokoro.onnx $R/kokoro-v1.0.onnx
[ -s models/voices.bin ]  || curl -fsSL -o models/voices.bin  $R/voices-v1.0.bin
ln -sf "$(.venv/bin/python -c 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())')" bin/ffmpeg
enc=$(bin/ffmpeg -hide_banner -encoders 2>/dev/null)   # not piped into grep -q: SIGPIPE + pipefail fails the check
[[ $enc == *libx264* && $enc == *" aac "* ]] || { echo "ffmpeg lacks libx264/aac"; exit 1; }
[ -d node_modules/playwright-core ] || { npm init -y >/dev/null; npm i -s playwright-core; }
# Fonts: variable Archivo + Literata (latin) from Google Fonts, one file per style, named Family-wmin_wmax-style.woff2.
UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36'
fetch_font() { # family wmin wmax style
  local f="fonts/$1-$2_$3-$4.woff2"; [ -s "$f" ] && return
  local q; [ "$4" = italic ] && q="ital,wght@1,$2..$3" || q="wght@$2..$3"
  local url; url=$(curl -fsSL -A "$UA" "https://fonts.googleapis.com/css2?family=$1:$q&display=swap" |
    awk '/\/\* latin \*\//{f=1} f&&/src:/{match($0,/https:[^)]+/);print substr($0,RSTART,RLENGTH);exit}')
  curl -fsSL -o "$f" "$url"
}
fetch_font Archivo 500 900 normal
fetch_font Literata 400 700 normal
fetch_font Literata 400 700 italic
echo "ready: $W"; free -m | head -2
