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
// start an image edit (see MODELS) → the browser polls us → we stream the finished picture back.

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
// Image-edit models on Higgsfield (docs.higgsfield.ai/docs/models/...). Choose with HF_MODEL, or point HF_MODEL_PATH at any
// other edit endpoint from your console (e.g. Seedream, which the Omnya Lab guide uses but the public docs do not list):
// such a custom path gets the plain body { prompt, image_urls, resolution, aspect_ratio }.
const MODELS = {
  qwen: { label: 'Qwen Image 3', path: '/alibaba/qwen-image-3/edit', extra: { negative_prompt: 'cartoon, 3D render, CGI, low-poly, flat shading, blurry, warped seats, extra stands, changed layout, watermark' } },
  muse: { label: 'Muse Image 2.0', path: '/meta/muse-image-2.0/edit', extra: {} },
};
const CUSTOM = process.env.HF_MODEL_PATH ? { label: process.env.HF_MODEL_LABEL || 'custom model', path: process.env.HF_MODEL_PATH, extra: {} } : null;
const MODEL = CUSTOM || MODELS[process.env.HF_MODEL || 'qwen'] || MODELS.qwen;
const MAX_JOBS = 2, jobs = new Map();                 // request_id → { statusUrl, imageUrl, t }

// ─── what we ask Higgsfield for ──────────────────────────────────────────────────
// The method of the Omnya Lab guide (full-stadium-blueprint.pdf, ch. 04): the 3D frame is the ONLY reference; the prompt
// says what is in the frame, "same camera, same framing, same geometry", "change only materials, light and realism, add
// nothing", and ends with what must not appear (people, text, orange highlighted seats).
const VIEWS = {
  nadir: { kind: 'vivid aerial drone photograph taken straight down from above (top-down nadir view)',
    has: 'the open-air oval stadium in the centre with the full ring of red seats, the white seats that spell the club name on the long stand, the staircases between the blocks, the green pitch, the paved plaza around the stadium, the ring road, the footpaths and the clusters of trees in the green park. No roof in this view',
    cam: 'drone, nadir, 35mm lens, f/8, crisp detail' },
  exterior: { kind: 'aerial drone photograph of the stadium seen from outside',
    has: 'the whole stadium from outside at an angle: the curved louvre band round the facade, the glass entrance with the round crest, the white steel-truss roof with its translucent panels, the plaza, the road and footpaths, the trees and lawns of the park',
    cam: 'drone, 35mm lens, f/8, crisp detail' },
  stand: { kind: 'aerial photograph from inside the stadium, above the pitch',
    has: 'one stand seen from above at an angle with all its rows of red seats, the staircases and the entrances with their red sign boxes between the blocks, the white pitch-side wall and the green pitch at the bottom of the frame. No roof in this view',
    cam: 'drone, 35mm lens, f/8, crisp detail' },
  block: { kind: 'photograph of one block of the stand',
    has: 'one block of red seats between two concrete staircases, row after row, the steel handrails, the entrance portals with their red sign boxes, the white pitch-side wall and the green pitch at the bottom of the frame, the roof edge at the top',
    cam: '35mm lens, f/5.6, crisp detail' },
  seat: { kind: 'close-up photograph of stadium seats',
    has: 'three rows of individual red seats close to the camera and the grey concrete steps',
    cam: '50mm lens, f/4, shallow but sharp detail' },
  pov: { kind: 'photograph taken from a seat in the stand, looking across the pitch',
    has: 'the green pitch with its white lines in front, the stand on the opposite side with its red seats, the roof edge and the hanging video screen',
    cam: '24mm lens, f/8, crisp detail' },
  viprow: { kind: 'photograph of the VIP hospitality floors of the main stand',
    has: 'two floors of glazed lounges with a terrace of padded leather armchairs in front of each box, white slab edges with glass railings, and the red seats of the stand below',
    cam: '35mm lens, f/5.6, crisp detail' },
  skybox: { kind: 'photograph of one VIP skybox terrace',
    has: 'a row of padded leather armchairs on the outdoor terrace in front of the clear glass of one VIP box, the slab railing, and the stadium bowl beyond',
    cam: '35mm lens, f/4, crisp detail' },
  boxview: { kind: 'photograph from a VIP armchair across the stadium',
    has: 'the stadium bowl and the green pitch seen from a raised VIP terrace, with the red seats of the stands and the roof',
    cam: '24mm lens, f/8, crisp detail' },
};
function buildPrompt({ view, night }) {
  const v = VIEWS[view] || VIEWS.exterior;
  return [
    `Turn this 3D render into an ultra-photorealistic ${v.kind}, same camera, same framing and same geometry.`,
    `Keep every element exactly where it is and at the same size: ${v.has}.`,
    'Change only materials, light and realism, add nothing. The stadium is completely empty, no people.',
    'Seats: real individual molded polypropylene stadium seats, glossy deep red with a real plastic sheen, with exactly the same colour pattern as in the render (white seats stay white). Concrete: real precast concrete with fine grain and light grey steps. Pitch and lawns: real natural grass, sharp mowing stripes on the pitch. Glass and steel: real reflections, brushed metal.',
    night ? 'Light: evening, floodlit stadium, warm red glow from the facade, deep blue sky, high dynamic range.'
      : 'Light: bright clear natural afternoon sun, crisp defined shadows, clean air, vivid saturated colours, high dynamic range, physically correct exposure.',
    `Camera: ${v.cam}, true photograph.`,
    'No CGI look, no plastic toy look, no cartoon, no added text or logos, no people, no orange or highlighted seats.',
  ].join(' ');
}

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
async function startJob({ image, view, night }) {
  const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(image || '');
  if (!m) throw Object.assign(new Error('Send the picture as a JPEG or PNG data URL'), { status: 400 });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 6e6) throw Object.assign(new Error('Picture is too large'), { status: 413 });
  // 1) upload the screenshot to Higgsfield storage (the presigned URL gets NO Higgsfield credentials)
  const up = await hf('/files/generate-upload-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content_type: m[1] }) });
  const put = await fetch(up.upload_url, { method: 'PUT', headers: up.upload_headers || { 'Content-Type': m[1] }, body: buf });
  if (!put.ok) throw new Error(`Upload failed (${put.status})`);
  // 2) start the edit
  const job = await hf(MODEL.path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ prompt: buildPrompt({ view, night }), image_urls: [up.public_url], resolution: '2k', aspect_ratio: '16:9', ...MODEL.extra }),   // the browser sends a 16:9 frame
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
    if (p === '/api/config') return json(res, 200, { realistic: !!KEY, model: MODEL.label });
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
