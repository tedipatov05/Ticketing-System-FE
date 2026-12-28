// Exercise real HTTP requests held beyond the first usable frame, and recovery.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(os.tmpdir(), 'stadium-progressive-qa'); fs.mkdirSync(out, { recursive: true });
let mode = 'hold', held = [], missingPreview = false;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
  const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
  const fail = () => { res.writeHead(404); res.end('Missing test texture'); };
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return fail();
  if (missingPreview && url.pathname === '/assets/textures/preview/concrete.webp') return fail();
  if (mode === 'fail' && url.pathname === '/assets/textures/concrete.webp') return fail();
  const send = () => {
    if (res.destroyed) return;
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.mp4': 'video/mp4' };
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    let content = fs.readFileSync(file);
    if (url.pathname === '/src/surfaces.js') content = content.toString().replace('textures.set(name, texture);',
      'textures.set(name, texture); (window.__surfaceTextures ||= new Map()).set(name, texture);');
    res.end(content);
  };
  if (mode === 'hold' && /^\/assets\/textures\/[^/]+\.webp$/.test(url.pathname)) held.push(send);
  else send();
});
await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
const chrome = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(fs.existsSync);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage(), errors = [], consoleErrors = [];
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const load = async (query = '') => {
    await page.goto(base + query, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__stadium || document.querySelector('#boot.err'), { timeout: 90000 });
    assert(await page.evaluate(() => !!window.__stadium), 'Preview stadium did not start');
  };
  const release = () => { mode = 'normal'; const requests = held; held = []; requests.forEach(send => send()); };
  const textureState = () => page.evaluate(() => [...window.__surfaceTextures].map(([name, t]) => ({ name, id: t.uuid, width: t.image.width, version: t.version })));
  await load();
  await page.waitForFunction(() => window.__surfaceTextures.size === 7);
  const first = await textureState();
  assert(first.every(t => t.width === 128));
  assert.equal(await page.evaluate(() => window.__stadium.startup.state), 'loading');
  assert(await page.evaluate(() => document.body.classList.contains('intro')), 'Automatic opening flight did not start');
  assert(await page.$eval('#boot', e => e.classList.contains('done')));
  // Select a seat through the actual UI while every full-resolution image is held.
  await page.evaluate(() => window.__stadium.renderer.setAnimationLoop(null));
  const settle = async () => page.evaluate(() => {
    const S = window.__stadium; for (let i = 0; i < 160; i++) S.ctl.update(.1);
    S.renderer.render(S.scene, S.camera);
  });
  await page.keyboard.press('Escape'); await settle();
  assert(!await page.evaluate(() => document.body.classList.contains('intro')), 'Opening flight could not be skipped');
  const id = await page.evaluate(async () => {
    const S = window.__stadium, { camStand } = await import('/src/layout.js');
    const block = S.L.blocks.find(b => b.num === 'Г3'), view = camStand(S.L, block.stand);
    S.camera.position.set(...view.eye); S.camera.lookAt(...view.target); S.camera.fov = view.fov; S.camera.updateProjectionMatrix();
    S.renderer.render(S.scene, S.camera);
    return block.rows[13].find(i => !S.L.seats[i].sold);
  });
  for (let i = 0; i < 3; i++) {
    const point = await page.evaluate(async id => {
      const S = window.__stadium, THREE = await import('three'), s = S.L.seats[id];
      const p = new THREE.Vector3(s.x, s.y + .6, s.z).project(S.camera);
      return [(p.x + 1) * innerWidth / 2, (1 - p.y) * innerHeight / 2];
    }, id);
    await page.mouse.click(...point); await settle();
  }
  assert.equal(await page.$$eval('#cart .ci', nodes => nodes.length), 1, 'Seat selection blocked by detail downloads');
  const cart = await page.$eval('#cart', e => e.textContent);
  await page.waitForFunction(() => !document.querySelector('#boot'));
  await page.screenshot({ path: path.join(out, 'usable-preview.jpg'), type: 'jpeg', quality: 90 });
  await page.mouse.move(2, 2);
  await page.setViewport({ width: 390, height: 844 });
  // The harness pauses the render loop. Let the native resize finish before
  // repainting, otherwise a later resize clears the already-rendered canvas.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await settle();
  const mobile = await page.evaluate(() => {
    const status = document.querySelector('#detail-status').getBoundingClientRect();
    const cart = document.querySelector('#cart').getBoundingClientRect();
    const hud = document.querySelector('#hud').getBoundingClientRect();
    return { left: status.left, right: status.right, top: status.top, bottom: status.bottom, hudBottom: hud.bottom, cartTop: cart.top, width: innerWidth };
  });
  assert(mobile.left >= 0 && mobile.right <= mobile.width && mobile.bottom < mobile.cartTop && mobile.top >= mobile.hudBottom, 'Detail status obscures mobile controls');
  await page.screenshot({ path: path.join(out, 'mobile-preview.jpg'), type: 'jpeg', quality: 90 });
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await settle();
  await page.evaluate(() => document.querySelector('#night-btn').click());
  assert(await page.$eval('#lighting-loader', e => !e.hidden), 'No feedback when night is requested during download');
  assert(await page.evaluate(() => window.__stadium.lighting.ready), 'Night mode waited for the held detail downloads');
  assert(await page.evaluate(() => window.__stadium.lighting.night));
  await page.evaluate(() => {
    const S = window.__stadium, original = S.sky.bakeReflection;
    window.__seatColours = S.scene.getObjectByName('Spectator seats').userData.meshes.map(m => m.instanceColor.array.slice());
    S.sky.bakeReflection = (...args) => {
      const result = original(...args);
      // Simulate input between the two deferred captures. Temporary capture
      // state must already have been restored before this callback runs.
      queueMicrotask(() => { S.roof.setOpacity(.35); S.boards.visible = false; S.sky.lightIntensity = 1.1; });
      return result;
    };
  });
  release();
  assert(await page.evaluate(() => window.__stadium.startup.ready));
  await page.evaluate(() => window.__stadium.lighting.ready);
  assert(await page.evaluate(() => window.__stadium.lighting.night));
  assert.equal(await page.$eval('#cart', e => e.textContent), cart, 'Upgrade changed selected seats');
  assert(await page.evaluate(() => {
    const S = window.__stadium, meshes = S.scene.getObjectByName('Spectator seats').userData.meshes;
    return S.roof.opacity === .35 && !S.boards.visible && S.sky.lightIntensity === 1.1
      && meshes.every((m, i) => m.instanceColor.array.every((v, j) => v === window.__seatColours[i][j]));
  }), 'Reflection capture overwrote view changes or selection colours');
  const final = await textureState();
  assert(final.every((t, i) => t.id === first[i].id && t.width >= 512), 'Full images did not upgrade the same textures');
  assert(await page.$eval('#detail-status', e => e.hidden));
  assert.deepEqual(errors, []); assert.deepEqual(consoleErrors, []);
  await page.screenshot({ path: path.join(out, 'full-detail-night.jpg'), type: 'jpeg', quality: 90 });

  mode = 'fail'; await load('?night=1');
  assert.equal(await page.evaluate(() => window.__stadium.startup.ready), false);
  assert.equal(await page.evaluate(() => window.__stadium.startup.state), 'partial');
  assert(!await page.$eval('#detail-retry', e => e.hidden));
  assert.equal((await textureState()).find(t => t.name === 'concrete').width, 128);
  assert(await page.evaluate(() => window.__stadium.lighting.night));
  mode = 'normal'; await page.click('#detail-retry');
  assert(await page.evaluate(() => window.__stadium.startup.ready));
  assert.equal((await textureState()).find(t => t.name === 'concrete').width, 1024);
  assert(!await page.evaluate(() => !!document.querySelector('#boot.err')));

  missingPreview = true; await load();
  assert(await page.evaluate(() => window.__stadium.startup.ready));
  assert.equal((await textureState()).find(t => t.name === 'concrete').width, 1024);
  missingPreview = false;

  mode = 'hold'; await load();
  const beforeDispose = await textureState();
  await page.evaluate(() => { const S = window.__stadium; window.__detailReady = S.startup.ready; S.dispose(); });
  release();
  assert.equal(await page.evaluate(() => window.__detailReady), false);
  assert.deepEqual(await textureState(), beforeDispose, 'Late response updated disposed GPU textures');
  assert(await page.$eval('#detail-status', e => e.hidden));

  await load('?intro=live');
  assert(await page.evaluate(() => document.body.classList.contains('intro')), 'Explicit live flight was removed');
  assert(await page.evaluate(() => window.__stadium.startup.ready));
  await load('?intro=0');
  assert(!await page.evaluate(() => document.body.classList.contains('intro')), '?intro=0 did not skip the flight');
  assert(await page.evaluate(() => window.__stadium.startup.ready));
  assert.deepEqual(errors, []);
  assert.deepEqual(consoleErrors.filter(e => !e.includes('Failed to load resource')), []);
  fs.writeFileSync(path.join(out, 'checks.json'), JSON.stringify({ first, final, seatId: id, errors }, null, 2));
  console.log('PASS: automatic intro and skipping; selectable preview before full textures; same texture identities; night during download; unchanged cart; full detail; partial failure/retry; preview fallback; initial night; disposal; explicit intro options.');
  console.log('Artifacts: ' + out);
} finally { if (browser) await browser.close(); server.closeAllConnections(); await new Promise(r => server.close(r)); }
