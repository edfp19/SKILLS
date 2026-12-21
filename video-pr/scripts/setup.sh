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
[ -d node_modules/@napi-rs/canvas ] || { npm init -y >/dev/null; npm i -s @napi-rs/canvas; }   # Skia canvas for render.mjs, no browser
# Fonts: static TTF per weight from Google Fonts (Skia does not pick weights from a variable font), named
# Family-weight-style.ttf. A browser UA would get variable woff2; curl's default UA gets static TTF.
[ -s fonts/Literata-700-italic.ttf ] || curl -fsSL "https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700;800;900&family=Literata:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700" |
  awk '/font-family/{match($0,/\x27[^\x27]+\x27/);fam=substr($0,RSTART+1,RLENGTH-2)} /font-style/{st=$2;sub(";","",st)}
       /font-weight/{wt=$2;sub(";","",wt)} /src:/{match($0,/https:[^)]+/);print fam"-"wt"-"st".ttf "substr($0,RSTART,RLENGTH)}' |
  while read -r f u; do curl -fsSL -o "fonts/$f" "$u"; done
[ "$(ls fonts/*.ttf | wc -l)" -eq 13 ] || { echo "expected 13 font files in $W/fonts"; exit 1; }
echo "ready: $W"; free -m | head -2
