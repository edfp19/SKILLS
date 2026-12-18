"""Usage: .venv/bin/python tts.py <workdir> <script.json> [--voice am_onyx] [--speed 0.93] [--respell respell.json] [--test]

Local narration with Kokoro (nothing leaves the machine). One wav per scene in <workdir>/wav, sentence
timings in <workdir>/timing.json. --test renders the first sentence of scene 1 with each deep male voice into wav/test_*.wav.
respell.json maps written text to spoken text, applied to the TTS input only: {"S Q L": "S. Q. L."}.
"""
import argparse, json, re
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

ap = argparse.ArgumentParser()
ap.add_argument("workdir"); ap.add_argument("script")
ap.add_argument("--voice", default="am_onyx"); ap.add_argument("--speed", type=float, default=0.93)
ap.add_argument("--respell"); ap.add_argument("--test", action="store_true")
a = ap.parse_args()
W = a.workdir
k = Kokoro(f"{W}/models/kokoro.onnx", f"{W}/models/voices.bin")
SR, GAP = 24000, int(0.18 * 24000)
respell = list(json.load(open(a.respell)).items()) if a.respell else []
lang = lambda v: "en-gb" if v.startswith("b") else "en-us"

if a.test:
    first = re.split(r"(?<=[.?!])\s+", json.load(open(a.script))["scenes"][0]["narration"].strip())[0]
    for v in ["am_onyx", "am_michael", "bm_george", "bm_fable"]:
        if v in k.get_voices():
            s, _ = k.create(first, voice=v, speed=a.speed, lang=lang(v))
            sf.write(f"{W}/wav/test_{v}.wav", s, SR); print(v, round(len(s) / SR, 2), "s")
    raise SystemExit

out = {}
for sc in json.load(open(a.script))["scenes"]:
    t, parts, sents = 0, [], []
    for x in re.split(r"(?<=[.?!])\s+", sc["narration"].strip()):
        y = x
        for w, s in respell: y = re.sub(rf"(?<!\w){re.escape(w)}(?!\w)", s, y)
        audio, _ = k.create(y, voice=a.voice, speed=a.speed, lang=lang(a.voice))
        sents.append([x, round(t / SR, 3), round((t + len(audio)) / SR, 3)])
        parts += [audio, np.zeros(GAP, dtype=np.float32)]; t += len(audio) + GAP
    w = np.concatenate(parts); sf.write(f"{W}/wav/{sc['id']}.wav", w, SR)
    out[sc["id"]] = {"dur": len(w) / SR, "sents": sents}; print(sc["id"], round(len(w) / SR, 2), "s")
json.dump(out, open(f"{W}/timing.json", "w"), indent=1)
print("total", round(sum(v["dur"] for v in out.values()), 1), "s")
