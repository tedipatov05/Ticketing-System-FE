// Browser regression: feedback must precede GPU work and survive failure/re-entry.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(os.tmpdir(), 'stadium-lighting-qa'); fs.mkdirSync(out, { recursive: true });
const chrome = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(fs.existsSync);
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage(), errors = [], missing = [];
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(r.url() + ': ' + r.failure()?.errorText));
  await page.setRequestInterception(true);
  page.on('request', r => {
    const url = new URL(r.url());
    if (url.pathname === '/favicon.ico') return r.respond({ status: 204 });
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (url.host !== 'stadium.test' || !file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      missing.push(url.pathname); return r.respond({ status: 404 });
    }
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
    return r.respond({ status: 200, contentType: mime[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  const load = async (night = false) => {
    await page.goto('http://stadium.test/?intro=0' + (night ? '&night=1' : ''), { waitUntil: 'load' });
    await page.waitForFunction(() => window.__stadium || document.querySelector('#boot.err'), { timeout: 180000 });
    assert(await page.evaluate(() => !!window.__stadium), 'Stadium did not start');
    assert(await page.evaluate(() => window.__stadium.startup.ready), 'Surface detail did not finish');
    await page.evaluate(() => {
      const S = window.__stadium;
      S.renderer.setAnimationLoop(null);
      document.querySelector('#boot')?.remove();
      for (let i = 0; i < 160; i++) S.ctl.update(.1);
      S.renderer.render(S.scene, S.camera);
      const originalBake = S.sky.bakeReflection;
      window.__bakes = [];
      S.sky.bakeReflection = (...args) => {
        window.__bakes.push({ visible: getComputedStyle(document.querySelector('#lighting-loader')).display !== 'none',
          disabled: document.querySelector('#night-btn').disabled, mode: args[1] });
        return originalBake(...args);
      };
    });
  };
  const state = () => page.evaluate(() => {
    const S = window.__stadium;
    return { night: S.lighting.night, busy: S.lighting.busy, loader: !document.querySelector('#lighting-loader').hidden,
      disabled: document.querySelector('#night-btn').disabled, label: document.querySelector('#night-btn').textContent,
      sun: S.scene.getObjectByName('Sun').visible, exposure: S.renderer.toneMappingExposure, fog: S.scene.fog.color.toArray(),
      environment: S.scene.environment.uuid, memory: {...S.renderer.info.memory} };
  });
  await load();
  const day = await state();
  // Hold only the first scheduled paint boundary so the real loading UI can be
  // captured deterministically, then resume all production rendering unchanged.
  const start = await page.evaluate(() => {
    const S = window.__stadium, raf = window.requestAnimationFrame;
    window.requestAnimationFrame = cb => {
      window.requestAnimationFrame = raf;
      window.__resumeLighting = () => raf(cb);
      return 0;
    };
    const button = document.querySelector('#night-btn'); button.click();
    const promise = S.lighting.ready;
    button.click(); button.click();
    return { busy: S.lighting.busy, disabled: button.disabled, sameTask: promise === S.lighting.ready,
      message: document.querySelector('#lighting-status').textContent, loader: !document.querySelector('#lighting-loader').hidden,
      sun: S.scene.getObjectByName('Sun').visible, bakes: window.__bakes.length };
  });
  assert(start.busy && start.disabled && start.sameTask && start.loader && start.sun && start.bakes === 0);
  assert.match(start.message, /Switching to night/);
  await page.screenshot({ path: path.join(out, 'loading-night.png') });
  assert(await page.evaluate(async () => { window.__resumeLighting(); return await window.__stadium.lighting.ready; }));
  const night = await state();
  assert(night.night && !night.sun && !night.busy && !night.loader && !night.disabled);
  assert.equal(night.label, '☀ Day');
  const reverse = await page.evaluate(() => {
    document.querySelector('#night-btn').click();
    return { message: document.querySelector('#lighting-status').textContent, loader: !document.querySelector('#lighting-loader').hidden };
  });
  assert(reverse.loader); assert.match(reverse.message, /Switching to daylight/);
  await page.evaluate(() => window.__stadium.lighting.ready);
  const restored = await state();
  for (const key of ['night', 'sun', 'exposure', 'fog', 'environment', 'busy', 'loader', 'disabled', 'label']) assert.deepEqual(restored[key], day[key], key);
  await page.evaluate(async () => {
    const S = window.__stadium;
    for (let i = 0; i < 6; i++) await S.lighting.setNight(!S.lighting.night);
  });
  assert.deepEqual((await state()).memory, restored.memory, 'Repeated switches leaked GPU resources');
  assert(await page.evaluate(() => window.__bakes.every(b => b.visible && b.disabled)), 'Reflection work started without visible feedback');
  assert.deepEqual(errors, [], 'Errors during normal switching');

  const failed = await page.evaluate(async () => {
    const S = window.__stadium, original = S.sky.bakeReflection;
    let once = true;
    S.sky.bakeReflection = (...args) => { if (once) { once = false; throw Error('Injected lighting failure'); } return original(...args); };
    try { return await S.lighting.setNight(true); } finally { S.sky.bakeReflection = original; }
  });
  assert.equal(failed, false);
  const recovery = await state();
  for (const key of ['night', 'sun', 'exposure', 'fog', 'environment', 'busy', 'loader', 'disabled', 'label']) assert.deepEqual(recovery[key], day[key], 'Failure cleanup: ' + key);
  assert.match(await page.$eval('#toast', e => e.textContent), /Could not change the lighting/);
  assert.equal(errors.length, 1); assert.match(errors[0], /Could not switch stadium lighting/); errors.length = 0;
  assert(await page.evaluate(() => window.__stadium.lighting.setNight(true)), 'Retry failed');
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  assert.equal(await page.$eval('#lighting-loader .sp', e => getComputedStyle(e).animationName), 'none');
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluate(() => {
    // This harness pauses the ordinary render loop. Repaint after resize and
    // remove the already-asserted injected-error toast from the review image.
    dispatchEvent(new Event('resize'));
    const S = window.__stadium; S.renderer.render(S.scene, S.camera);
    document.querySelector('#toast').classList.remove('on');
  });
  const portrait = await page.evaluate(() => {
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = cb => { window.requestAnimationFrame = raf; window.__resumeLighting = () => raf(cb); return 0; };
    document.querySelector('#night-btn').click();
    const r = document.querySelector('.loading-card').getBoundingClientRect();
    return { left: r.left, right: r.right, width: innerWidth };
  });
  assert(portrait.left >= 0 && portrait.right <= portrait.width, 'Mobile loader overflows');
  await page.screenshot({ path: path.join(out, 'loading-day-mobile.png') });
  await page.evaluate(async () => { window.__resumeLighting(); await window.__stadium.lighting.ready; });

  const disposed = await page.evaluate(async () => {
    const S = window.__stadium, pending = S.lighting.setNight(true); S.dispose();
    const result = await pending;
    return { result, busy: S.lighting.busy, hidden: document.querySelector('#lighting-loader').hidden };
  });
  assert(!disposed.result && !disposed.busy && disposed.hidden, 'Disposal left a pending loader');
  await load(true);
  const initialNight = await state();
  assert(initialNight.night && !initialNight.sun && !initialNight.loader && !initialNight.busy, '?night=1 failed');
  assert.deepEqual(errors, []); assert.deepEqual(missing, []);
  fs.writeFileSync(path.join(out, 'checks.json'), JSON.stringify({ day, night, restored, recovery, initialNight, portrait, disposed, errors, missing }, null, 2));
  console.log('PASS: loader before GPU work; repeat-click guard; both directions; cached resource stability; failure recovery/retry; reduced motion; mobile; disposal; initial night mode.');
  console.log('Screenshots: ' + out);
} finally { await browser.close(); }
