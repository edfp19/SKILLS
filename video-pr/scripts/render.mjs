// Usage: node render.mjs <workdir> <scenes.html> [fps=30] [--stills]
// Renders the scene canvas in Node (Skia through @napi-rs/canvas, no browser). Each scene is one segment, rendered by a
// pool of workers (JOBS=n to force), each piping raw RGBA to its own ffmpeg. A segment is cached in <workdir>/seg by
// a hash of its code and timing, so a fix round renders only the scenes that changed. Writes <workdir>/video.mp4.
// --stills: no video; writes <html dir>/stills/<id>-30|60|90.png (that % of each scene) in seconds.
import { createRequire } from 'module';
import { spawn } from 'child_process';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync, renameSync } from 'fs';
import { createHash } from 'crypto';
import { dirname } from 'path';
import { fileURLToPath } from 'url';
import os from 'os';
import vm from 'vm';

const VERSION = 1;  // bump when this file changes how a frame looks or is encoded: it invalidates the cache

function load(W, html) {
  const { createCanvas, GlobalFonts } = createRequire(W + '/')('@napi-rs/canvas');
  const fonts = {}, missing = new Set();
  for (const f of readdirSync(`${W}/fonts`)) {  // Family-weight-style.ttf, one alias each: Skia ignores weight inside one family
    const m = f.match(/^(\w+)-(\d+)-(normal|italic)\.ttf$/);
    if (m) { GlobalFonts.registerFromPath(`${W}/fonts/${f}`, f.slice(0, -4)); (fonts[`${m[1]}|${m[3]}`] ||= []).push(+m[2]); }
  }
  const cv = createCanvas(1920, 1080), g = cv.getContext('2d'), proto = Object.getPrototypeOf(g);
  const fd = Object.getOwnPropertyDescriptor(proto, 'font');
  Object.defineProperty(proto, 'font', { configurable: true, get() { return fd.get.call(this) }, set(v) {
    const m = v.match(/^(italic )?(?:(\d+) )?([\d.]+)px ['"]?([^'",]+)/), st = m?.[1] ? 'italic' : 'normal', ws = m && fonts[`${m[4]}|${st}`];
    if (!ws) { if (m) missing.add(`${m[4]} ${st}`); return fd.set.call(this, v); }
    const w = +(m[2] || 400), best = ws.reduce((a, b) => Math.abs(b - w) < Math.abs(a - w) ? b : a);
    if (best !== w) missing.add(`${m[4]} ${st} ${w} (drew ${best})`);
    fd.set.call(this, `${m[3]}px "${m[4]}-${best}-${st}"`);
  } });
  const code = readFileSync(html, 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
  const ctx = vm.createContext({ document: { getElementById: () => cv, createElement: () => createCanvas(1, 1),
    fonts: { ready: Promise.resolve(), load: async () => [] } } });
  ctx.window = ctx;
  vm.runInContext(code, ctx, { filename: html });
  return { cv, ctx, code, missing, DATA: vm.runInContext('DATA', ctx), SCN: vm.runInContext('SCN', ctx) };
}

function units({ DATA, SCN, code }, fps) {
  const f = t => Math.ceil(t * fps - 1e-6), N = Math.round(DATA.total * fps);
  let shared = code.replace(/const DATA=\{.*?\};\n/, '');
  for (const fn of Object.values(SCN)) shared = shared.replace(fn.toString(), '');
  const meta = JSON.stringify([DATA.title, DATA.subtitle, DATA.kicker, DATA.t0, DATA.t1, DATA.total]);
  const list = [{ id: 'intro', a: 0, b: f(DATA.t0) },
    ...DATA.scenes.map((s, i) => ({ id: s.id, a: f(s.start), b: f(s.end), sc: s, i })), { id: 'outro', a: f(DATA.t1), b: N }];
  for (const u of list) u.key = createHash('sha1').update(JSON.stringify([VERSION, fps, shared, SCN[u.id]?.toString() ?? '',
    u.sc ?? null, (u.i ?? 0) % 2, meta, u.a, u.b])).digest('hex').slice(0, 16);
  return { list, N };
}

function ffmpeg(W, fps, out) {
  return spawn(`${W}/bin/ffmpeg`, ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080',
    '-framerate', String(fps), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264',
    '-preset', 'veryfast', '-tune', 'animation', '-crf', '20', '-pix_fmt', 'yuv420p', '-color_range', 'tv',
    '-colorspace', 'bt709', out], { stdio: ['pipe', 'inherit', 'inherit'] });
}

if (!isMainThread) {
  const { W, html, fps } = workerData, L = load(W, html);
  parentPort.on('message', async u => {
    const warns = new Set(), tmp = `${W}/seg/${u.key}.tmp.mp4`, ff = ffmpeg(W, fps, tmp);
    try {
      for (let i = u.a; i < u.b; i++) {
        L.ctx.seek(i / fps).forEach(x => warns.add(x));
        if (!ff.stdin.write(L.cv.data())) await new Promise(r => ff.stdin.once('drain', r));
      }
    } catch (e) { console.log('ERR', u.id, e.message); }
    ff.stdin.end();
    const rc = await new Promise(r => ff.on('close', r));
    if (rc === 0) renameSync(tmp, `${W}/seg/${u.key}.mp4`);
    parentPort.postMessage({ id: u.id, rc, warns: [...warns], missing: [...L.missing] });
  });
} else {
  const args = process.argv.slice(2), stills = args.includes('--stills'), [W, html, fpsArg = '30'] = args.filter(a => a !== '--stills');
  const fps = +fpsArg, t0 = Date.now(), L = load(W, html);
  if (stills) {
    const dir = `${dirname(html)}/stills`; mkdirSync(dir, { recursive: true });
    for (const s of L.DATA.scenes) for (const p of [30, 60, 90]) {
      L.ctx.seek(s.start + p / 100 * (s.end - s.start)); writeFileSync(`${dir}/${s.id}-${p}.png`, L.cv.encodeSync('png'));
    }
    console.log('stills:', dir, ((Date.now() - t0) / 1000).toFixed(1), 's; missing fonts:', [...L.missing]);
    process.exit(0);
  }
  mkdirSync(`${W}/seg`, { recursive: true });
  const { list, N } = units(L, fps), todo = list.filter(u => !existsSync(`${W}/seg/${u.key}.mp4`));
  // measured on a 3:04 video, 8 cores: 1 job 117 s / 0.61 GB, 2 jobs 88 s / 1.24 GB, 4 jobs 80 s / 2.48 GB. Default 2, 1 if tight.
  const jobs = +process.env.JOBS || Math.max(1, Math.min(todo.length, 2, Math.floor((os.freemem() - 1e9) / 650e6)));
  const warns = new Set(), missing = new Set(L.missing); let failed = 0;
  const queue = [...todo];
  await Promise.all(Array.from({ length: Math.min(jobs, todo.length) }, () => new Promise((res, rej) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { W, html, fps } });
    const next = () => { const u = queue.shift(); u ? w.postMessage(u) : w.terminate().then(res); };
    w.on('message', m => { if (m.rc) { failed++; console.log('ERR ffmpeg', m.id, 'exit', m.rc); }
      m.warns.forEach(x => warns.add(x)); m.missing.forEach(x => missing.add(x)); console.log('segment', m.id); next(); });
    w.on('error', rej); next();
  })));
  if (failed) process.exit(1);
  writeFileSync(`${W}/seg/list.txt`, list.map(u => `file '${W}/seg/${u.key}.mp4'`).join('\n') + '\n');
  const cat = spawn(`${W}/bin/ffmpeg`, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${W}/seg/list.txt`,
    '-c', 'copy', `${W}/video.mp4`], { stdio: 'inherit' });
  if (await new Promise(r => cat.on('close', r))) process.exit(1);
  console.log('done', N, 'frames;', todo.length, 'of', list.length, 'segments rendered with', jobs, 'jobs in',
    ((Date.now() - t0) / 1000).toFixed(1), 's; missing fonts:', [...missing], '; layout warnings:', [...warns].slice(0, 20));
}
