// ─── Local server: static files + the Higgsfield "photoreal" proxy ──────────────────
// The API key must never reach the browser (this repo is public, the app is front-end only), so the
// "✨ Realistic" button talks to THIS server, and this server talks to Higgsfield.
//
//   npm start            → http://127.0.0.1:8000
//
// Config (environment or a .env file next to this script, see .env.example):
//   HF_API_KEY_ID / HF_API_KEY_SECRET   from https://console.higgsfield.ai  (without them the app works, minus ✨)
//   PORT (8000) · HOST (127.0.0.1)      keep HOST on localhost: the ✨ endpoint spends your credits
//   HF_API_BASE                         default https://api.higgsfield.ai (tests point it at a fake)
//
// Flow of one ✨ click: browser sends a JPEG of the canvas → we upload it to Higgsfield storage →
// start an image edit (Qwen Image 3) → the browser polls us → we stream the finished picture back.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// tiny .env reader (no dependencies); real environment variables win
try {
  for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch { /* no .env: fine */ }

const PORT = +process.env.PORT || 8000, HOST = process.env.HOST || '127.0.0.1';
const BASE = (process.env.HF_API_BASE || 'https://api.higgsfield.ai').replace(/\/$/, '');
const KEY = process.env.HF_API_KEY_ID && process.env.HF_API_KEY_SECRET ? `Key ${process.env.HF_API_KEY_ID}:${process.env.HF_API_KEY_SECRET}` : null;
const MODEL_PATH = '/alibaba/qwen-image-3/edit';      // image + prompt → edited image (docs.higgsfield.ai/docs/models/qwen-image-3/edit)
const RATIOS = { '1:1': 1, '2:3': 2 / 3, '3:2': 1.5, '3:4': 0.75, '4:3': 4 / 3, '7:9': 7 / 9, '9:7': 9 / 7, '9:16': 9 / 16, '16:9': 16 / 9, '21:9': 21 / 9 };
const MAX_JOBS = 2, jobs = new Map();                 // request_id → { statusUrl, imageUrl, t }

// ─── what we ask Higgsfield for ──────────────────────────────────────────────────
const SCENE = {
  stadium: 'an aerial drone photograph of the whole stadium and the green park around it',
  stand: 'a photograph taken from inside the stadium, looking across the stand and its rows of red seats',
  block: 'a photograph of one block of red stadium seats with the concrete stairs, entrances and railings around it',
  seat: 'a close-up photograph of red stadium seats, row after row',
  pov: 'the view from a seat in the stands across the football pitch',
  viprow: 'a row of glazed VIP hospitality boxes with padded leather armchairs on an outdoor terrace',
  skybox: 'padded leather armchairs on the outdoor terrace of a VIP hospitality box overlooking the stadium',
  boxview: 'the view from a VIP armchair across the stadium bowl and pitch',
};
function buildPrompt({ level, night }) {
  return [
    `Turn this 3D render into a real photograph: ${SCENE[level] || SCENE.stadium}, of a brand-new modern football stadium (Stadion "Bulgarska armiya", CSKA Sofia, red and white).`,
    'Keep the EXACT camera angle, framing, proportions, number and arrangement of seats, stairs, roof, facade and every structure of the input; do not add, remove or move anything and do not redraw any text.',
    'Make every surface real: weathered concrete, brushed steel, reflective glass, glossy red plastic seats, real mown grass with stripes, individual trees, soft natural shadows.',
    night ? 'Evening, floodlit stadium, warm red glow from the facade, deep blue sky.' : 'Bright natural daylight, light atmospheric haze, a few soft clouds.',
    'Shot on a full-frame DSLR, high dynamic range, ultra-detailed, photorealistic, no CGI look.',
  ].join(' ');
}
const NEGATIVE = 'cartoon, 3D render, CGI, low-poly, flat shading, blurry, warped seats, extra stands, changed layout, watermark, distorted text';

// ─── Higgsfield calls ───────────────────────────────────────────────────────────
async function hf(pathname, init = {}) {
  const r = await fetch(pathname.startsWith('http') ? pathname : BASE + pathname, { ...init, headers: { Authorization: KEY, ...init.headers } });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 300) }; }
  if (!r.ok) {
    const why = String(body.detail || body.message || body.error || '');
    const nice = /not_enough_credits/i.test(why) ? 'Your Higgsfield account has no credits left for the API: add credits in the Higgsfield console'
      : r.status === 401 ? 'Higgsfield rejected the API key: check HF_API_KEY_ID and HF_API_KEY_SECRET in .env (the ID is the UUID, the secret the 64-character part)'
      : why || `Higgsfield answered ${r.status}`;
    throw Object.assign(new Error(nice), { status: r.status === 401 || r.status === 403 ? 402 : r.status });
  }
  return body;
}
async function startJob({ image, level, night, width, height }) {
  const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(image || '');
  if (!m) throw Object.assign(new Error('Send the picture as a JPEG or PNG data URL'), { status: 400 });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 6e6) throw Object.assign(new Error('Picture is too large'), { status: 413 });
  const ar = +width / +height, aspect = Object.keys(RATIOS).reduce((a, k) => (Math.abs(RATIOS[k] - ar) < Math.abs(RATIOS[a] - ar) ? k : a), '16:9');
  // 1) upload the screenshot to Higgsfield storage (the presigned URL gets NO Higgsfield credentials)
  const up = await hf('/files/generate-upload-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content_type: m[1] }) });
  const put = await fetch(up.upload_url, { method: 'PUT', headers: up.upload_headers || { 'Content-Type': m[1] }, body: buf });
  if (!put.ok) throw new Error(`Upload failed (${put.status})`);
  // 2) start the edit
  const job = await hf(MODEL_PATH, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ prompt: buildPrompt({ level, night }), negative_prompt: NEGATIVE, image_urls: [up.public_url], resolution: '2k', aspect_ratio: aspect }),
  });
  jobs.set(job.request_id, { statusUrl: job.status_url, imageUrl: null, t: Date.now() });
  return job.request_id;
}
async function jobStatus(id) {
  const j = jobs.get(id); if (!j) throw Object.assign(new Error('Unknown job'), { status: 404 });
  const s = await hf(j.statusUrl);                                  // only URLs Higgsfield itself gave us are ever fetched
  if (s.status === 'completed') { j.imageUrl = s.images?.[0]?.url || null; return { status: j.imageUrl ? 'completed' : 'failed', error: j.imageUrl ? undefined : 'No picture came back' }; }
  if (['failed', 'nsfw', 'canceled'].includes(s.status)) return { status: s.status, error: s.status === 'nsfw' ? 'Rejected by Higgsfield content moderation' : s.error || 'Generation failed' };
  return { status: s.status };
}

// ─── HTTP ───────────────────────────────────────────────────────────────────────
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
const body = req => new Promise((ok, no) => { const c = []; let n = 0; req.on('data', d => { n += d.length; if (n > 9e6) { no(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c).toString())); req.on('error', no); });

export async function handle(req, res) {
  const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname);
  try {
    if (p === '/api/config') return json(res, 200, { realistic: !!KEY });
    if (p === '/api/realistic' && req.method === 'POST') {
      if (!KEY) return json(res, 501, { error: 'Photoreal mode needs HF_API_KEY_ID and HF_API_KEY_SECRET (see .env.example)' });
      if ([...jobs.values()].filter(j => !j.imageUrl && Date.now() - j.t < 240000).length >= MAX_JOBS) return json(res, 429, { error: 'Two pictures are already being made, wait a moment' });
      return json(res, 202, { id: await startJob(JSON.parse(await body(req))) });
    }
    let m = /^\/api\/realistic\/([\w-]+)(\/image)?$/.exec(p);
    if (m && req.method === 'GET') {
      if (!KEY) return json(res, 501, { error: 'Not configured' });
      if (!m[2]) return json(res, 200, await jobStatus(m[1]));
      const j = jobs.get(m[1]); if (!j?.imageUrl) return json(res, 404, { error: 'No picture yet' });
      const r = await fetch(j.imageUrl);                              // streamed through us: no CORS, saved under our name
      if (!r.ok) return json(res, 502, { error: 'Could not fetch the picture' });
      res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'image/png', 'Cache-Control': 'private, max-age=3600' });
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    // static files: only the app itself (never .env, server.mjs, .git …)
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed' });
    const rel = p === '/' ? 'index.html' : p.slice(1);
    if (!(rel === 'index.html' || /^(src|docs)\//.test(rel))) return json(res, 404, { error: 'Not found' });
    const f = path.resolve(ROOT, rel);
    if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return json(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    return res.end(fs.readFileSync(f));
  } catch (e) {
    if (!(e.status < 500)) console.error('[server]', e.message);
    return json(res, e.status || 500, { error: e.message || 'Server error' });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  http.createServer(handle).listen(PORT, HOST, () => {
    console.log(`Stadium on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    console.log(KEY ? '✨ Photoreal mode: on (Higgsfield key found)' : '✨ Photoreal mode: off (add HF_API_KEY_ID / HF_API_KEY_SECRET to .env)');
  });
}
