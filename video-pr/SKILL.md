---
name: video-pr
description: Use when the user asks for a video that explains a change, e.g. "explain this PR / these commits / this feature as a video", a Vox-style explainer, an onboarding video for a new team member, a narrated walkthrough of a doc or artifact, or says "video-pr". Produces a narrated 1920x1080 mp4 with a local voice.
---

# Video PR

Make a narrated 1920x1080 explainer video (mp4, 3 to 4 minutes) that explains a change to a new team member.
The style is Vox: one question, one thread, animated diagrams on paper, a calm and deep male narrator.
The orchestrator briefs, fact-checks and reviews. Sonnet executors write the script and build the video.

`SK=~/.claude/skills/video-pr` (the folder of this file). Reference run: 552 words, 10 scenes, 4:16.

## Inputs

- Source, one of: a commit list or git range, a PR, a feature, a doc or artifact, a free requirement from the user.
- Audience: a new engineer on the team, unless the user names another.
- Slug: short kebab-case name. It names the output folder and the mp4.

Folders:

| Folder | Path | Holds |
|---|---|---|
| Workdir `$W` | `<session scratchpad>/video-pr-<slug>` | venv, models, fonts, wavs, `seg/` (scene cache), `video.mp4`. Deleted after the pass (step 6). |
| Output `$OUT` | `~/videos/<slug>/` (outside any repo), or the folder the user names | While building: `facts.md`, `respell.json`, `scenes.html`, `stills/`. After the pass: only `<slug>.mp4`, `script.md`, `script.json`. |

## Prerequisites

Machine: Linux or macOS, no GPU and no browser needed. The render needs about 1.3 GB of free RAM with its default 2 jobs (measured; `JOBS=1`: 0.6 GB). Check free memory first (`free -m`); with less than 1.5 GB, set `JOBS=1` or ask the user.
`setup.sh` is safe to run again. Measured workdir size: about 340 MB of models, 330 MB of venv, 35 MB of `node_modules`, 2 MB of fonts, plus the scene cache and `video.mp4` (about 40 MB each for 3 minutes).

| Tool | How `setup.sh` gets it |
|---|---|
| `uv`, `node`, `npm`, `curl` | Must be on the machine already |
| Python 3.11 venv | `uv venv` in `$W/.venv`, with `kokoro-onnx soundfile numpy imageio-ffmpeg` |
| Kokoro voice model | `curl` of `kokoro-v1.0.onnx` and `voices-v1.0.bin` into `$W/models` |
| ffmpeg (libx264, aac) | Symlink `$W/bin/ffmpeg` to the `imageio-ffmpeg` binary |
| `@napi-rs/canvas` | `npm i` in `$W`: Skia, the 2D engine of Chrome, with prebuilt binaries |
| Fonts | Google Fonts static TTF, one file per weight, into `$W/fonts`: Archivo 500 to 900, Literata 400 to 700 normal and italic |

## Constraints

- The voice is local only (Kokoro ONNX). Never send the script to a cloud TTS without the user's OK. It holds internal detail.
- `render.mjs` draws frame by frame in Node, with no browser. Measured on a 3:04 video (5,516 frames, 8 cores): 88 s with 2 jobs, 0.7 s when no scene changed, 14 s when one scene changed. The old Chrome capture took about 595 s for the same video.
- Do not run a second render or a test gate at the same time.
- No music unless the user supplies a licensed track.
- Model split: the orchestrator (the main session) owns the brief, the fact-check and the final review. Sonnet `executor` agents write the script and build. Use a fresh executor for each fix round.

## Pipeline

### 1. Gather source facts (orchestrator)

- Commits or PR: `git log --stat <range>`, `git show <sha>`, then read the code that the diff touches. For a PR: `gh pr view <n>` and `gh pr diff <n>`.
- Artifact or doc: read it in full.
- Write a fact sheet to `$OUT/facts.md`: the one question, the thread, each real number with its unit, date and measurement condition, real snippets, and the figures of the source.
- Collect real numbers and real snippets only. If a number is not in the source, it is not in the video.

### 2. Script (Sonnet `executor`, foreground)

Fill in and send this brief:

```
Write a video script. Write two files only: $OUT/script.json and $OUT/script.md. Edit nothing else.
SK=<absolute skill folder>  OUT=<absolute output folder>  (these are names, not shell variables: write the full paths)
Read first: $OUT/facts.md and <source paths>.
Topic: <one line>. Audience: <new engineer on the team | other>.
The one question the video answers: <question>.
Shape: {"title", "subtitle" (optional), "kicker" (optional, small line above the title), "scenes":[{"id":"s01","narration","onscreen":[lines of max 6 words],"visual"}]}
- 8 to 10 scenes, ids s01, s02, ... 450 to 600 spoken words in total (<target> words for <target> minutes).
- script.md: the title as H1, then "## Scene sNN" and the narration of each scene.
Vox rules:
- Open on one concrete moment. Then ask the one question. Each scene moves toward the answer.
- One thread. Cut minor points.
- Write for the ear: short sentences, spell units ("milliseconds"), say an acronym in full before its letters,
  write its letters with spaces ("S Q L"), define each term once.
- No hype words. No em dashes.
- Invent nothing: no fake screens, team names, prices or numbers. Every number comes from facts.md, with its qualifier.
- "visual" describes a diagram to draw on a canvas. Prefer the figures of the source. Name what each accent color means.
Report: the word count, the scene count, and each number you used with the line of facts.md it comes from.
```

Length rule, measured on the reference run at speed 0.93: 552 words gave 245 s of narration (about 2.25 words per second). `build.py` adds 0.6 s per scene and 5 s of title and end cards, so the video ran 4:16. At that rate 600 words gives about 4:38 (estimate). For 4:00 or less, ask for 500 words at most.

### 3. Fact-check before any audio (orchestrator)

A wrong number after TTS forces a full new render. Check each number, name and claim of `script.json` against the source.

- A number measured under a special condition keeps its qualifier (throttled CPU, test data, a given date).
- An "after" value that is still above a threshold is not called fast.
- A percentile stays explicit: "for 95 of 100 requests".
- Each date, unit and scope ("Linux only") matches the source.
- Edit `script.json` and `script.md` yourself for small fixes. Then freeze both.

### 4. Build (Sonnet `executor`, foreground)

Fill in and send this brief:

```
Build a narrated video from a frozen script. Do not change the narration text.
SK=<absolute skill folder>  W=<absolute workdir>  OUT=<absolute output folder>  SLUG=<slug>
These are names, not shell variables: write the full absolute paths in each command (no ~).
Run `free -m` first. Never run two heavy steps at once.

1. bash $SK/scripts/setup.sh $W
2. Voice test: $W/.venv/bin/python $SK/scripts/tts.py $W $OUT/script.json --test
   Then measure the pitch of each $W/wav/test_*.wav with the "Voice pitch check" command in $SK/SKILL.md.
   Use am_onyx unless another voice measures lower and still sounds clear on paper (no clipping, sane duration).
3. Write $OUT/respell.json: {"written text": "spoken text"} for acronyms, product names, dates and 3-digit numbers.
   Example: {"S Q L": "S. Q. L.", "U R L": "U. R. L.", "404": "four oh four"}.
   It changes the TTS input only. Keys match whole words only ("404" does not change "4040"), in file order.
4. $W/.venv/bin/python $SK/scripts/tts.py $W $OUT/script.json --voice <voice> --speed 0.93 --respell $OUT/respell.json
5. cp $SK/templates/scenes.tpl.html $W/scenes.tpl.html and edit the copy:
   - The template holds the helpers (txt, box, hlr, arrow, line, circ, cross, strike, headline, typed, wrap, mw,
     E, P, rnd), the title and end cards (from script.json title, subtitle, kicker) and window.seek. Do not edit those.
   - Add one SCN.sNN=u=>{...} at the `/* __SCENES__ */` mark for each scene that needs a diagram. A scene with no
     SCN entry falls back to autoScene: its onscreen lines as kinetic headlines. So the video renders before any
     diagram exists: render a draft early.
   - u is seconds from the scene start. S(i,f) is the time at fraction f of sentence i. Take the sentence count of
     each scene from $W/timing.json, not from a count by eye: a fragment like "Not a zero." is a sentence.
   - Each scene: headline(u,[{t:S(0),text,hl}]) with one cue per sentence or two, then the diagram of "visual".
   - Drawing is a pure function of t. No Math.random (use rnd(n)), no Date, no timers.
   - Colors: INK, CAR = <meaning>, BLU = <meaning>, YEL for highlighter swipes only.
   - Use only font weights that exist in $W/fonts (Archivo 500 to 900, Literata 400 to 700). render.mjs prints any other as "missing fonts".
   - Give txt a maxW so text shrinks and is never cut. Keep all text between x=50 and x=1870.
6. $W/.venv/bin/python $SK/scripts/build.py $W $OUT/script.json $W/scenes.tpl.html $OUT/scenes.html
7. Draft: node $SK/scripts/render.mjs $W $OUT/scenes.html --stills
   It writes $OUT/stills/sNN-30.png, -60 and -90 (that % of each scene) in about 20 s. View them, fix the template
   copy, run step 6 and this step again until they are right.
   Then the video: node $SK/scripts/render.mjs $W $OUT/scenes.html, in the foreground with a 600000 ms timeout
   (about 90 s for 3 minutes). It renders each scene as a cached segment, so a later run renders only the scenes
   that changed. Read the "done" line: "missing fonts" must be [], "layout warnings" read and resolved, no "ERR" line.
8. bash $SK/scripts/mux.sh $W $OUT/scenes.html $OUT/$SLUG.mp4
   It fails if video and audio differ by more than 0.2 s. The Video stream line must say yuv420p, not yuvj420p.
9. View every $OUT/stills/sNN.png with the Read tool. Check: fallback fonts (serif or system sans in place of Archivo
   and Literata), cut text, overlaps, empty frames, a diagram that does not match the sentence spoken at that time.
   Fix the template copy, then run steps 6 to 9 again: only the changed scenes render again. Audio stays as it is.
Report: voice and its measured pitch, the respell map, duration of video/audio/out, layout warnings, what you fixed
after the stills, and every deviation from this brief.
```

Voice pitch check (run in `$W`, lower is deeper; reference: `am_onyx` 87 Hz, `am_michael` 120, `bm_fable` 132, `bm_george` 143):

```bash
for f in wav/test_*.wav; do .venv/bin/python -c "
import sys,numpy as np,soundfile as sf
x,sr=sf.read(sys.argv[1]);n=2048;f0=[]
for i in range(0,len(x)-n,n):
    w=x[i:i+n]
    if np.abs(w).mean()<0.02: continue
    w=w-w.mean();a=np.correlate(w,w,'full')[n-1:];lo,hi=sr//250,sr//60;k=lo+a[lo:hi].argmax()
    if a[k]>0.5*a[0]: f0.append(sr/k)
print(sys.argv[1],round(float(np.median(f0))),'Hz')" $f; done
```

### 5. Verify and report (orchestrator)

- View 3 key stills yourself: the opening scene, the densest diagram, the scene with the key number.
- Confirm the durations in the executor report, or run `$W/bin/ffmpeg -hide_banner -i $OUT/<slug>.mp4 2>&1 | grep -E 'Duration|Stream'`.
- Report to the user:
  - the video, embedded by absolute path with markdown image syntax: `![<title>](<absolute $OUT>/<slug>.mp4)`;
  - the script path, the duration, the voice and its pitch, the respelled words;
  - "No music: none licensed.";
  - "Nobody listened to the audio." Then list the words to listen for: each respelled word, each acronym, each date and each number of 3 digits or more.

### 6. Clean up after the pass (orchestrator)

When the user accepts the video, or no fix round is left, delete everything the build made except the deliverables:

```bash
pgrep -af "$W" && echo "STOP: a process still uses the workdir"   # another run can use this ffmpeg or venv
rm -rf "$W"
rm -rf "$OUT/stills" "$OUT/scenes.html" "$OUT/facts.md" "$OUT/respell.json" "$OUT"/draft.mp4
ls "$OUT"   # expect: <slug>.mp4 script.md script.json
```

- Delete only this run's `$W` and `$OUT`. Never touch another slug's folder or another session's scratchpad.
- The next video runs `setup.sh` again (about 360 MB download, a few minutes).

## Script rules

- One concrete moment first, then one question. The last scene answers it and says what is not solved.
- One thread. A point that does not serve the question goes out.
- 450 to 600 spoken words, 8 to 10 scenes. The reference run had 37 to 77 words per scene. 500 words at most for 4:00.
- For the ear: one idea per sentence, units in words, an acronym in full before its letters, each term defined once.
- `onscreen` lines have 6 words at most. They are labels, not the narration again.
- No hype. No invented screen, name, price or number. A number keeps its unit, date and condition.

## Visual rules

- Ground: off-white paper `#f5f1e8` with grain and a soft vignette. Ink `#10131a`.
- Two accent colors, each with one meaning for the whole video. Template colors: `CAR` carmine `#c1121f`, `BLU` prussian blue `#0b4f8a` (for example client vs server).
- Yellow highlighter swipes (`hlr`) on the one word that matters in a headline or on a key number.
- Fonts: Archivo for headlines and labels, Literata for captions and quotes. Both are embedded as base64 by `build.py`.
- A kinetic headline per sentence (`headline`), synced with `S(i,f)`. A slow camera drift comes from `window.seek`.
- Draw the figures of the source as animated diagrams: flows, timelines, bars with real values. No stock pictures, no fake UI.
- Text is never cut, never overlaps, never leaves the frame.

## Verification checklist

- [ ] `free -m` checked before setup and before the render.
- [ ] Every number in `script.json` traced to the source, with its qualifier, before TTS.
- [ ] Narration between 450 and 600 words. Video between 3:00 and 4:00, or the report states the real length.
- [ ] `timing.json` has one entry per scene. Every scene that needs a diagram has its `SCN[id]`.
- [ ] Render ended with "done N frames". No "ERR" line. "missing fonts" is []. Layout warnings read and resolved.
- [ ] Durations of video, audio and output match within 0.2 s. Streams: h264 yuv420p 1920x1080 30 fps, aac.
- [ ] Every still viewed by the executor. 3 key stills viewed by the orchestrator.
- [ ] After the pass: `$W` deleted, `$OUT` holds only `<slug>.mp4`, `script.md`, `script.json`. Nothing written in a repo.
- [ ] Report says that nobody listened to the audio, and lists the words to listen for.

## Common mistakes

| Mistake | Fix |
|---|---|
| A number loses its measurement condition (a throttled benchmark quoted as normal speed) | Keep the qualifier in the narration and on screen |
| An "after" value above the threshold is called fast | Say "down to", and say it is still above the line |
| A percentile becomes a plain value ("took 400 ms") | Keep "for 95 of 100 requests" |
| Fact-check after TTS | Fact-check and freeze the script before step 4. A late fix costs a full render. |
| Voice picked by name | Run `--test`, measure pitch, pick the lowest clear voice |
| TTS reads "SQL" as a word, or a date or "404" badly | Add it to `respell.json`. The script text stays as written. |
| Script sent to a cloud TTS | Local Kokoro only, unless the user agrees |
| Render in a foreground call with the default 2-minute timeout | Give the call a 600000 ms timeout |
| Real-time screen recording, or a browser capture | Frame by frame in Node only, through `render.mjs` and `window.seek(t)` |
| Output stream says `yuvj420p` (washed colors in some players) | `render.mjs` sets `scale=out_range=tv`; keep it. For an old file: `$W/bin/ffmpeg -i in.mp4 -vf scale=out_range=tv -pix_fmt yuv420p -color_range tv -c:v libx264 -crf 20 -c:a copy out.mp4` |
| Template uses a weight outside the fetched ranges (Archivo 500 to 900, Literata 400 to 700) | render.mjs draws the nearest weight and lists it under "missing fonts". Stay inside the ranges. |
| Variable woff2 fonts in `$W/fonts` | Skia draws every weight of a variable font the same. `setup.sh` fetches one static TTF per weight, named `Family-weight-style.ttf`. |
| Render runs out of memory beside another job | `JOBS=1` (0.6 GB, 117 s for 3 minutes) |
| `S(3)` in a scene with 3 sentences | Read the sentence count in `timing.json`. An index out of range prints "ERR" for that scene. |
| Title card edited in the template | Set `title`, `subtitle`, `kicker` in script.json; build.py fills them in |
| `Math.random` or time-based animation | Draw from `u` only, use `rnd(n)` for noise |
| Text cut at the edge | Give `txt` a `maxW`. Read the "layout warnings" of the render. |
| Music added from the web | No music unless the user gives a licensed file |
| Workdir inside a repo, or build files left after the pass | `$W` in the scratchpad, deleted in step 6; `$OUT` keeps the three deliverables only |
| The same executor fixes its own build for many rounds | Fresh executor per fix round, with the still that shows the defect |
