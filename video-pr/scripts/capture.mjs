// Usage: node capture.mjs <workdir> <scenes.html> [fps=30]
// Frame-exact capture: seek(t) + screenshot per frame, piped to ffmpeg. Writes <workdir>/video.mp4 (no audio).
// playwright-core resolves from <workdir>/node_modules. Never record in real time: it drops frames.
import { createRequire } from 'module';
import { spawn } from 'child_process';
import { existsSync } from 'fs';
const [W, html, fps = '30'] = process.argv.slice(2);
const { chromium } = createRequire(W + '/')('playwright-core');
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
if (!chrome) { console.error('No Chrome found: set CHROME=/path/to/chrome'); process.exit(1); }
const b = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none'] });
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + html);
  await p.waitForFunction('window.READY===true');
  const N = Math.round((await p.evaluate('TOTAL')) * +fps);
  const ff = spawn(`${W}/bin/ffmpeg`, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', fps, '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=out_range=tv', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-crf', '20', '-preset', 'medium', `${W}/video.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  const warns = new Set();
  for (let i = 0; i < N; i++) {
    (await p.evaluate(t => seek(t), i / +fps)).forEach(x => warns.add(x));
    const buf = await p.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 300 === 0) console.log(i, '/', N);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  console.log('done', N, 'frames; layout warnings:', [...warns].slice(0, 20));
} finally { await b.close(); }
