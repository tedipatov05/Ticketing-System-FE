// Records the opening flight (the same camera path the live page flies) frame by frame from this very scene,
// and encodes it for weak devices: ../assets/intro-l.mp4 (wide) and ../assets/intro-p.mp4 (phone held upright).
//
//   cd tools && npm install        (once: puppeteer-core + ffmpeg-static; it uses the Chrome you already have)
//   node record-intro.mjs                  both
//   node record-intro.mjs --variant p      only the tall one
//   options: --fps 24  --crf 24  --width 960 (wide size; tall is the same size turned upright)
//
// Env: CHROME=/path/to/chrome   SOFTWARE_GL=1 (software renderer when the machine has no usable GPU)
// Record again whenever the stadium or the opening flight changes.

import puppeteer from 'puppeteer-core';
import ffmpegPath from 'ffmpeg-static';
import { spawnSync } from 'child_process';
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const FPS = +arg('fps', 24), CRF = +arg('crf', 24), W = +arg('width', 960), H = Math.round(W * 9 / 16 / 2) * 2;
const variants = arg('variant', 'l,p').split(',');
const SIZE = { l: [W, H], p: [H, W] };

const chrome = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(p => fs.existsSync(p));
if (!chrome) { console.error('No Chrome found: set CHROME=/path/to/chrome'); process.exit(1); }
const args = ['--enable-webgl', '--ignore-gpu-blocklist'];
if (process.env.SOFTWARE_GL) args.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader');
const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mp4': 'video/mp4', '.webp': 'image/webp' };
fs.mkdirSync(path.join(ROOT, 'assets'), { recursive: true });

for (const v of variants) {
  const [w, h] = SIZE[v];
  const page = await browser.newPage(); await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.setRequestInterception(true);                       // the project folder is served at a made-up host: no server to start
  page.on('request', r => {
    const u = new URL(r.url()); if (u.host !== 'stadium.test') return r.continue();
    const f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.respond({ status: 404, body: '' });
    r.respond({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto('http://stadium.test/index.html?intro=live', { waitUntil: 'load' });   // the live opening flight, at the best quality
  await page.waitForFunction(() => window.__stadium, { timeout: 300000 });
  await page.evaluate(() => window.__stadium.startup.ready);
  // the real top bar stays live above the video, so it is not part of the picture
  await page.addStyleTag({ content: '#bar{display:none!important}' });
  const dur = await page.evaluate(() => { const S = window.__stadium; S.ctl.update = () => {}; return S.ctl.introLength(); });   // we step time ourselves
  const n = Math.round(dur * FPS), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-'));
  console.log(`${v}: ${w}x${h}, ${n + 1} frames of ${dur}s at ${FPS} fps → ${dir}`);
  for (let f = 0; f <= n; f++) {
    const t = f / FPS;
    await page.evaluate(t => {
      const S = window.__stadium; S.ctl.introSeek(t);
      // CSS transitions (the letterbox bars, the title) run on the clock of the intro, not of the wall
      const t0 = (window.__t0 ||= new WeakMap());
      for (const a of document.getAnimations()) { if (!(a instanceof CSSTransition)) continue; if (!t0.has(a)) t0.set(a, t); a.pause(); a.currentTime = (t - t0.get(a)) * 1000; }
      return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, t);
    await page.screenshot({ path: path.join(dir, String(f).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 93 });
    if (f % 24 === 0) console.log(`  ${f}/${n}`);
  }
  await page.close();
  const out = path.join(ROOT, 'assets', `intro-${v}.mp4`);
  const r = spawnSync(ffmpegPath, ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'),
    '-c:v', 'libx264', '-profile:v', 'main', '-level', '3.1', '-pix_fmt', 'yuv420p', '-crf', String(CRF), '-preset', 'slow',
    '-movflags', '+faststart', '-an', out], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('ffmpeg failed'); process.exit(1); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`  → ${out}  ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
}
await browser.close();
