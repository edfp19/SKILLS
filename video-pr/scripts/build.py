"""Usage: .venv/bin/python build.py <workdir> <script.json> <scenes.tpl.html> <out scenes.html>

Joins the scene wavs into <workdir>/full.wav with breath gaps and title/end cards, then fills the template:
__DATA__ gets the timeline (render.mjs loads the fonts from <workdir>/fonts itself):
{"scenes":[{"id","onscreen","start","end","s":[[sentStart,sentEnd],...]}],"total","t0","t1","title","subtitle","kicker"}
(title from script.json; subtitle and kicker optional) (seconds, scene-relative "s").
"""
import html, json, sys
import numpy as np, soundfile as sf

W, script, tpl, out_html = sys.argv[1:5]
LEAD, TAIL, T0, T1, SR = 0.25, 0.35, 2.5, 2.5, 24000
tm = json.load(open(f"{W}/timing.json"))
z = lambda s: np.zeros(int(s * SR), dtype=np.float32)
t, scenes, audio = T0, [], [z(T0)]
doc = json.load(open(script))
for sc in doc["scenes"]:
    d = tm[sc["id"]]; dur = LEAD + d["dur"] + TAIL
    scenes.append({"id": sc["id"], "onscreen": sc.get("onscreen", []), "start": t, "end": t + dur, "s": [[LEAD + a, LEAD + b] for _, a, b in d["sents"]]})
    w, _ = sf.read(f"{W}/wav/{sc['id']}.wav", dtype="float32"); audio += [z(LEAD), w, z(TAIL)]; t += dur
audio.append(z(T1)); sf.write(f"{W}/full.wav", np.concatenate(audio), SR)
data = {"scenes": scenes, "total": t + T1, "t0": T0, "t1": t,
        "title": doc["title"], "subtitle": doc.get("subtitle", ""), "kicker": doc.get("kicker", "")}

open(out_html, "w").write(open(tpl).read().replace("__DATA__", json.dumps(data)).replace("__TITLE__", html.escape(doc["title"])))
print("total", round(data["total"], 2), "s;", [(s["id"], round(s["start"], 1)) for s in scenes])
