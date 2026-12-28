// Refresh the README gallery from the live app, including its real booking UI.
// Run from tools: npm run screenshots -- --software (or set CHROME to a browser path).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = process.argv.find(arg => arg.startsWith('--output='))?.slice(9);
const OUT = output ? path.resolve(ROOT, output) : path.join(ROOT, process.argv.includes('--plans') ? 'docs/plans/qa' : process.argv.includes('--materials') ? 'docs/materials/qa' : 'docs/reconstruction/qa');
const chrome = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(file => fs.existsSync(file));
if (!chrome) throw Error('Chrome not found. Set CHROME to its executable path.');
const args = ['--enable-webgl', '--ignore-gpu-blocklist'];
if (process.env.SOFTWARE_GL || process.argv.includes('--software'))
  args.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader');
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args });
try {
  fs.mkdirSync(OUT, { recursive: true });
  const page = await browser.newPage(), errors = [];
  await page.setViewport({ width: 1500, height: 950, deviceScaleFactor: 1 });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(r.url() + ': ' + r.failure()?.errorText));
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.host !== 'stadium.test') return request.continue();
    if (url.pathname === '/favicon.ico') return request.respond({ status: 204 });
    const file = path.resolve(ROOT, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
      return request.respond({ status: 404, body: '' });
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4' };
    return request.respond({ status: 200, contentType: mime[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  await page.goto('http://stadium.test/index.html?intro=0', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__stadium || document.querySelector('#boot.err'), { timeout: 180000 });
  assert(await page.evaluate(() => !!window.__stadium), 'Stadium failed to load');
  await page.addStyleTag({ content: '*{transition:none!important;animation:none!important} #boot{display:none!important}' });
  // Advance the existing camera controller explicitly; do not wait for hundreds of GPU frames.
  await page.evaluate(() => window.__stadium.startup.ready);
  await page.evaluate(() => window.__stadium.renderer.setAnimationLoop(null));
  const settle = async () => {
    await page.evaluate(async () => {
      const S = window.__stadium;
      await S.lighting.ready;
      for (let i = 0; i < 160; i++) { S.ctl.update(0.1); await Promise.resolve(); }
      if (S.ctl.busy()) throw Error('Camera did not settle');
      S.scene.updateMatrixWorld(true); S.renderer.shadowMap.needsUpdate = true; S.renderer.render(S.scene, S.camera);
    });
  };
  const capture = async name => {
    await page.mouse.move(2, 2);
    await settle();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 88 });
    console.log('Captured ' + name);
  };
  const click = async selector => { await page.click(selector); await settle(); };

  for (const number of ['Г3', 'Г6', 'А2']) {
    const seatId = await page.evaluate(async number => {
      const S = window.__stadium, { camStand } = await import('/src/layout.js');
      const block = S.L.blocks.find(b => b.num === number);
      const seats = block.rows[13].map(i => S.L.seats[i]).filter(s => !s.sold);
      const view = camStand(S.L, block.stand);
      S.camera.position.set(...view.eye); S.camera.lookAt(...view.target);
      S.camera.fov = view.fov; S.camera.updateProjectionMatrix();
      S.renderer.render(S.scene, S.camera);
      return seats[Math.floor(seats.length / 2)].i;
    }, number);
    const pick = async () => {
      const point = await page.evaluate(async id => {
        const THREE = await import('three'), S = window.__stadium, seat = S.L.seats[id];
        const p = new THREE.Vector3(seat.x, seat.y + 0.6, seat.z).project(S.camera);
        return { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
      }, seatId);
      await page.mouse.click(point.x, point.y); await settle();
    };
    await pick();
    assert.equal(await page.$eval('#hint', e => e.textContent), 'Pick a block');
    await pick();
    assert.match(await page.$eval('#hint', e => e.textContent), /Click seats/);
    await pick();
    assert.equal(await page.$$eval('#cart .ci', n => n.length), 1);
    assert((await page.$eval('#cart .ci', n => n.textContent)).includes(number));
    await click('#cart .ci');
    await page.waitForSelector('#ticket.in:not([hidden])');
    assert(await page.$eval('#ticket .front .view img', img => img.complete && img.naturalWidth > 0));
    await click('#ticket .front .view');
    assert.match(await page.$eval('#hint', e => e.textContent), /The view from your seat/);
    const position = await page.evaluate(async id => {
      const S = window.__stadium, { seatEye } = await import('/src/layout.js');
      return { actual: S.camera.position.toArray(), expected: seatEye(S.L, id).eye };
    }, seatId);
    assert(Math.hypot(...position.actual.map((v, i) => v - position.expected[i])) < 0.01);
    await capture(number + '-seat-view');
    const before = await page.evaluate(() => window.__stadium.camera.quaternion.toArray());
    await page.mouse.move(650, 350); await page.mouse.down();
    await page.mouse.move(720, 375, { steps: 6 }); await page.mouse.up(); await settle();
    assert.notDeepEqual(await page.evaluate(() => window.__stadium.camera.quaternion.toArray()), before);
    await click('#back-btn');
    await page.waitForSelector('#ticket.in:not([hidden])');
    await click('#crumbs [data-l=block]');
    await click('#cart [data-a=clear]');
    await click('#crumbs [data-l=stadium]');
    console.log(number + ': stand, block, seat, ticket preview, Sit here, look around and return passed.');
  }
  const checks = await page.evaluate(async () => {
    const S = window.__stadium, malformed = [], invalid = [], seen = new Set();
    S.scene.traverse(o => {
      if (!o.isMesh || seen.has(o.geometry)) return;
      const g = o.geometry; seen.add(g);
      if (g.attributes.position && (g.index?.count ?? g.attributes.position.count) % 3) malformed.push(o.name || o.id);
      if (g.attributes.position && [...g.attributes.position.array].some(v => !Number.isFinite(v))) invalid.push(o.name || o.id);
    });
    const mesh = S.scene.getObjectByName('Rounded spectator seats');
    const originalColours = [...mesh.instanceColor.array], ids = [...mesh.instanceMatrix.array];
    S.camera.position.set(0, 300, 0.1); S.camera.lookAt(0, 0, 0); S.renderer.render(S.scene, S.camera);
    const farCount = mesh.geometry.attributes.position.count;
    S.camera.position.set(0, 5, 43); S.camera.lookAt(0, 4, 45); S.renderer.render(S.scene, S.camera);
    const nearCount = mesh.geometry.attributes.position.count;
    const stable = originalColours.every((v, i) => v === mesh.instanceColor.array[i]) && ids.every((v, i) => v === mesh.instanceMatrix.array[i]);
    // Warm both cached environments, then ensure repeated switches add no GPU resources.
    await S.lighting.setNight(true); await S.lighting.setNight(false);
    S.renderer.render(S.scene, S.camera);
    const memory = {...S.renderer.info.memory};
    for (let i=0; i<6; i++) await S.lighting.setNight(!S.lighting.night);
    S.renderer.render(S.scene, S.camera);
    return { malformed, invalid, farCount, nearCount, stable, memory, after: {...S.renderer.info.memory} };
  });
  assert.deepEqual(checks.malformed, [], 'Malformed triangle topology');
  assert.deepEqual(checks.invalid, [], 'Non-finite vertices');
  assert(checks.farCount < checks.nearCount && checks.stable, 'LOD changed selection data or did not reduce geometry');
  assert.deepEqual(checks.memory, checks.after, 'Repeated day/night switches leaked GPU resources');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await settle(); await capture('portrait-overview');
  const portrait = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth,
    canvas: document.querySelector('canvas').getBoundingClientRect().width }));
  assert.equal(portrait.width, portrait.canvas); assert(portrait.scroll <= portrait.width + 1, 'Portrait page overflows');
  fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify({ checks, portrait, errors }, null, 2));
  assert.deepEqual(errors, [], 'Browser errors');
  console.log('PASS: Г3, Г6 and А2 selection/POV; mesh topology; LOD identity; day/night resource stability; portrait viewport.');
} finally {
  await browser.close();
}
