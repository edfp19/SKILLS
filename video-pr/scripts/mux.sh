#!/usr/bin/env bash
# Usage: mux.sh <workdir> <scenes.html> <out.mp4>   Adds full.wav as AAC, fails if durations differ by >0.2 s,
# writes one still per scene (at 90% of the scene) to <out dir>/stills/.
set -euo pipefail
W=${1:?workdir}; HTML=${2:?scenes.html}; OUT=${3:?out.mp4}; FF="$W/bin/ffmpeg"
"$FF" -y -loglevel error -i "$W/video.mp4" -i "$W/full.wav" -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$OUT"
"$FF" -hide_banner -i "$OUT" 2>&1 | grep -E 'Stream.*(Video|Audio)' || true   # ffmpeg -i alone exits 1
"$W/.venv/bin/python" - "$W" "$HTML" "$OUT" <<'PY'
import json, os, re, subprocess, sys
W, HTML, OUT = sys.argv[1:4]; FF = f"{W}/bin/ffmpeg"
def dur(f):
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", subprocess.run([FF, "-hide_banner", "-i", f], capture_output=True, text=True).stderr)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])
v, a = dur(f"{W}/video.mp4"), dur(f"{W}/full.wav")
print(f"video {v:.2f} s, audio {a:.2f} s")
if abs(v - a) > 0.2: sys.exit("FAIL: video and audio differ by more than 0.2 s")
d = json.loads(re.search(r"const DATA=(\{.*?\});\n", open(HTML).read())[1])
st = os.path.join(os.path.dirname(os.path.abspath(OUT)), "stills"); os.makedirs(st, exist_ok=True)
for s in d["scenes"]:
    t = s["start"] + 0.9 * (s["end"] - s["start"])
    subprocess.run([FF, "-y", "-loglevel", "error", "-ss", f"{t:.2f}", "-i", OUT, "-frames:v", "1", f"{st}/{s['id']}.png"], check=True)
print("stills:", st)
PY
