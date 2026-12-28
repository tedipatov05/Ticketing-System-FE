import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { views as reconstructionViews } from './reconstruction-views.mjs';
import { materialViews } from './material-views.mjs';
import { validateMaterialRender } from './validate-material-render.mjs';
import { planViews } from './plan-views.mjs';
import { facadeViews } from './facade-views.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const phase = process.argv.includes('--before') ? 'before' : 'after';
const materials = process.argv.includes('--materials');
const plans = process.argv.includes('--plans');
const facade = process.argv.includes('--facade');
const views = facade ? facadeViews : plans ? planViews : materials ? materialViews : reconstructionViews;
const output = process.argv.find(arg => arg.startsWith('--output='))?.slice(9);
const out = output ? path.resolve(root, output) : path.join(root, facade ? 'docs/facade' : plans ? 'docs/plans' : materials ? 'docs/materials' : 'docs/reconstruction', phase);
fs.mkdirSync(out, { recursive: true });
const chrome = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(fs.existsSync);
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage(), errors = [], missing = [];
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(e.stack || e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(r.url() + ': ' + r.failure()?.errorText));
  await page.setRequestInterception(true);
  page.on('request', r => {
    const url = new URL(r.url());
    if (url.host !== 'stadium.test') return r.continue();
    if (url.pathname === '/favicon.ico') return r.respond({ status: 204 });
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      missing.push(url.pathname); return r.respond({ status: 404 });
    }
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf' };
    return r.respond({ status: 200, contentType: mime[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  const started = Date.now();
  await page.goto('http://stadium.test/?intro=0', { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.__stadium || document.querySelector('#boot.err'), { timeout: 180000 });
  assert(await page.evaluate(() => !!window.__stadium), 'Scene failed to load: ' +
    await page.evaluate(() => document.querySelector('#boot')?.textContent || '') + '\n' + errors.join('\n'));
  const loadedMs = Date.now() - started;
  await page.evaluate(() => window.__stadium.startup.ready);
  await page.evaluate(() => window.__stadium.renderer.setAnimationLoop(null));
  await page.addStyleTag({ content: 'body > :not(canvas):not(script){display:none!important}' });
  const metrics = [];
  for (const view of views) {
    const result = await page.evaluate(async v => {
      const S = window.__stadium;
      await S.lighting.setNight(!!v.night);
      S.roof.setOpacity(v.roof); S.boards.visible = true;
      S.camera.position.set(...v.eye); S.camera.lookAt(...v.target); S.camera.fov = v.fov;
      S.camera.updateProjectionMatrix(); S.camera.updateMatrixWorld(true); S.scene.updateMatrixWorld(true);
      let camera = S.camera;
      if (v.orthoHeight) {
        const THREE = await import('three'), h = v.orthoHeight / 2, w = h * 1920 / 1080;
        camera = new THREE.OrthographicCamera(-w, w, h, -h, 0.1, 1000);
        camera.position.set(...v.eye); camera.up.set(0, 0, -1); camera.lookAt(...v.target);
        camera.updateMatrixWorld(true);
      }
      S.renderer.shadowMap.needsUpdate = true; S.renderer.render(S.scene, camera);
      const gl = S.renderer.getContext(), samples = [], pixel = new Uint8Array(4);
      for (let i = 0; i < 12; i++) {
        const t = performance.now(); S.renderer.render(S.scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        if (i > 2) samples.push(performance.now() - t);
      }
      samples.sort((a, b) => a - b);
      return { id: v.id, calls: S.renderer.info.render.calls, triangles: S.renderer.info.render.triangles,
        geometries: S.renderer.info.memory.geometries, textures: S.renderer.info.memory.textures, programs: S.renderer.info.programs.length,
        readbackFrameMedianMs: +samples[Math.floor(samples.length / 2)].toFixed(2), readbackFrameMaxMs: +samples.at(-1).toFixed(2) };
    }, view);
    await page.screenshot({ path: path.join(out, view.id + '.jpg'), type: 'jpeg', quality: 93 });
    metrics.push(result); console.log(JSON.stringify(result));
  }
  const model = await page.evaluate(() => {
    const S = window.__stadium, gl = S.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info');
    return { seats: S.L.seats.length, blocks: S.L.blocks.length, away: S.L.blocks.filter(b => b.away).reduce((n, b) => n + b.seats.length, 0),
      hospitalityChairs: S.sky.chairs.length, gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'Unavailable' };
  });
  fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify({ capturedAt: new Date().toISOString(), viewport: [1920, 1080], loadedMs, model, metrics, errors, missing }, null, 2) + '\n');
  if (materials && phase === 'after') await validateMaterialRender(page, out);
  if (plans && phase === 'after') {
    await page.goto('http://stadium.test/docs/plans/index.html', { waitUntil: 'networkidle0' });
    assert(await page.evaluate(() => [...document.images].every(i => i.complete && i.naturalWidth > 0)), 'Broken comparison image');
    await page.select('#drawing', 'floor');
    await page.waitForFunction(() => document.querySelector('#reference').complete && document.querySelector('#reference').src.endsWith('floor-registered.jpg'));
    await page.select('#phase', 'before');
    assert(await page.$eval('#render', i => i.src.endsWith('before/plan.jpg')));
    await page.select('#drawing', 'site'); await page.select('#phase', 'after');
    await page.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth > 0));
    await (await page.$('.stage')).screenshot({ path: path.join(root, 'docs/plans/comparison.jpg'), type: 'jpeg', quality: 93 });
    console.log('PASS: plan review images, drawing selector and before/after controls.');
  }
  assert.deepEqual(missing, [], 'Missing local assets'); assert.deepEqual(errors, [], 'Browser errors');
} finally { await browser.close(); }
