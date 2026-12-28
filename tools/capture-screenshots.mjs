// Refresh the README gallery from the live app, including its real booking UI.
// Run from tools: npm run screenshots -- --software (or set CHROME to a browser path).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs/screenshots');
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
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.host !== 'stadium.test') return request.continue();
    if (url.pathname === '/favicon.ico') return request.respond({ status: 204 });
    const file = path.resolve(ROOT, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
      return request.respond({ status: 404, body: '' });
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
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
  const clickSeat = async () => {
    const point = await page.evaluate(async () => {
      const THREE = await import('three'), S = window.__stadium;
      const block = S.L.blocks.find(b => b.stand === 2 && b.nth === 3);
      const row = block.rows[13], seat = S.L.seats[row[Math.floor(row.length / 2)]];
      const p = new THREE.Vector3(seat.x, seat.y + 0.6, seat.z).project(S.camera);
      return { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
    });
    await page.mouse.click(point.x, point.y); await settle();
  };
  const drag = async (x, y, dx, dy) => {
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 12 }); await page.mouse.up(); await settle();
  };

  await capture('01-overview');
  await drag(750, 680, 50, -310);
  await capture('02-exterior');
  const lightingState = () => page.evaluate(() => {
    const S = window.__stadium, lights = [], materials = new Map();
    S.scene.traverse(o => {
      if (o.isLight) lights.push([o.id, o.visible, o.intensity]);
      for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial) materials.set(m.id, m.envMapIntensity);
    });
    return { lights, materials: [...materials], exposure: S.renderer.toneMappingExposure, fog: S.scene.fog.color.toArray() };
  });
  const dayLighting = await lightingState();
  await click('#night-btn');
  assert(await page.evaluate(() => {
    const S = window.__stadium, banks = []; S.scene.traverse(o => { if (o.name === 'Roof floodlight') banks.push(o); });
    return !S.scene.getObjectByName('Sun').visible && banks.length === 4 && banks.every(b => b.intensity > 0);
  }), 'Night floodlights failed to switch on');
  await capture('03-night');
  await click('#night-btn');
  assert.deepEqual(await lightingState(), dayLighting, 'Day lighting did not restore after night mode');
  await drag(800, 370, -50, 310);
  await clickSeat();
  assert.equal(await page.$eval('#hint', e => e.textContent), 'Pick a block');
  await capture('04-stand');
  await clickSeat();
  assert.match(await page.$eval('#hint', e => e.textContent), /Click seats/);
  await capture('05-block');
  await click('#cart [data-a="p"]');
  await click('#cart [data-a="find"]');
  assert.equal(await page.$$eval('#cart .ci', nodes => nodes.length), 3);
  await capture('06-multi-select');
  await click('#cart .ci');
  await page.waitForSelector('#ticket.in:not([hidden])');
  await capture('07-seat-ticket');
  await click('#ticket .up');
  await click('#ticket [data-a="go"]');
  const chairPoint = await page.evaluate(async () => {
    const THREE = await import('three'), S = window.__stadium;
    const boxId = +document.querySelector('#ticket .bid').textContent;
    const candidates = S.sky.chairs.map((chair, i) => ({ chair, i })).filter(({ chair }) => chair.box === boxId && !chair.taken);
    const matrix = new THREE.Matrix4(), ray = new THREE.Raycaster();
    S.scene.updateMatrixWorld(true);
    for (const { i } of candidates) {
      S.sky.chairMesh.getMatrixAt(i, matrix);
      const p = new THREE.Vector3(0, 0.6, 0).applyMatrix4(matrix).project(S.camera);
      const x = (p.x + 1) * innerWidth / 2, y = (1 - p.y) * innerHeight / 2;
      if (x < 10 || x > innerWidth - 10 || y < 130 || y > innerHeight - 200) continue;
      ray.setFromCamera(new THREE.Vector2(p.x, p.y), S.camera);
      if (ray.intersectObject(S.sky.chairMesh)[0]?.instanceId === i) return { x, y };
    }
    throw Error('No selectable VIP chair is visible');
  });
  await page.mouse.click(chairPoint.x, chairPoint.y); await settle();
  await page.waitForSelector('#ticket [data-a="ok"]');
  await capture('08-vip-skybox');
  await click('#ticket [data-a="ok"]');
  assert.equal(await page.$$eval('#cart .ci.vip', nodes => nodes.length), 1);
  await click('#cart [data-a="book"]');
  await page.waitForSelector('#order.on');
  assert.equal(await page.$$eval('#order .oc', nodes => nodes.length), 3);
  await capture('09-order');
  const bookedBefore = await page.evaluate(() => ({ regular: window.__stadium.L.seats.filter(s => s.sold).length, vip: window.__stadium.sky.chairs.filter(s => s.taken).length }));
  await click('#order [data-a="ok"]');
  await page.waitForSelector('#order.done');
  const bookedAfter = await page.evaluate(() => ({ regular: window.__stadium.L.seats.filter(s => s.sold).length, vip: window.__stadium.sky.chairs.filter(s => s.taken).length }));
  assert.equal(bookedAfter.regular - bookedBefore.regular, 3, 'Order did not reserve its seats');
  assert.equal(bookedAfter.vip - bookedBefore.vip, 1, 'Order did not reserve its VIP chair');
  await page.waitForFunction(() => !document.querySelector('#order').classList.contains('on'));
  await settle();

  // Exercise both resized away blocks through the real picker, including the corner fan.
  await page.evaluate(async () => {
    const { camStand } = await import('/src/layout.js'), S = window.__stadium, view = camStand(S.L, 4);
    S.camera.position.set(...view.eye); S.camera.lookAt(...view.target); S.camera.fov = view.fov; S.camera.updateProjectionMatrix();
    S.renderer.render(S.scene, S.camera);
  });
  const clickAway = async number => {
    const point = await page.evaluate(async number => {
      const THREE = await import('three'), S = window.__stadium, b = S.L.blocks.find(b => b.num === number);
      const row = b.rows[13].map(i => S.L.seats[i]).filter(s => !s.sold), seat = row[Math.floor(row.length / 2)];
      const p = new THREE.Vector3(seat.x, seat.y + 0.6, seat.z).project(S.camera);
      return { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
    }, number);
    assert(point.x > 0 && point.x < 1500 && point.y > 0 && point.y < 950, 'Away seat outside camera');
    await page.mouse.click(point.x, point.y); await settle();
  };
  await clickAway('Б6'); // stand
  await clickAway('Б6'); // block
  await clickAway('Б6'); // seat
  assert.equal(await page.$$eval('#cart .ci', nodes => nodes.length), 1);
  await click('#crumbs [data-l="stand"]');
  await clickAway('Б7');
  await clickAway('Б7');
  const awayItems = await page.$$eval('#cart .ci', nodes => nodes.map(n => n.textContent));
  assert.equal(awayItems.length, 2);
  assert(awayItems.some(t => t.includes('Б6')) && awayItems.some(t => t.includes('Б7')), 'Away blocks selected incorrectly');
  await click('#cart [data-a="clear"]');
  await click('#crumbs [data-l="stadium"]');

  // Clean detail views of the current geometry, after restoring the normal seat colours.
  await page.addStyleTag({ content: 'body > :not(canvas):not(script){display:none!important}' });
  for (const view of [
    { name: '10-corner-g-v', eye: [34,14,19], target: [67,7,46], fov: 58 },
    { name: '11-corner-v-b', eye: [-34,14,19], target: [-67,7,46], fov: 58 },
    { name: '12-dugouts', eye: [25,2.5,-35.5], target: [16,0.15,-42], fov: 60 },
    { name: '13-away-corner', eye: [-32,14,-47], target: [-73,8,-35], fov: 43 },
    { name: '14-sector-a-skyboxes', eye: [0,30,1], target: [0,6.5,-48], fov: 46 },
    { name: '15-premium-skybox-seats', eye: [19.5,10.25,-51], target: [17.55,9.16,-55.6], fov: 43 },
    { name: '16-daylight-pitch', eye: [67,9,0], target: [0,6,0], fov: 66 },
    { name: '17-night-pitch', eye: [67,9,0], target: [0,6,0], fov: 66, night: true },
  ]) {
    await page.evaluate(async view => {
      const S = window.__stadium; S.roof.setOpacity(1); S.boards.visible = true;
      await S.lighting.setNight(!!view.night);
      S.camera.position.set(...view.eye); S.camera.lookAt(...view.target); S.camera.fov = view.fov; S.camera.updateProjectionMatrix();
      S.renderer.shadowMap.needsUpdate = true; S.renderer.render(S.scene, S.camera);
    }, view);
    await page.screenshot({ path: path.join(OUT, view.name + '.jpg'), type: 'jpeg', quality: 88 });
    console.log('Captured ' + view.name);
  }
  assert.deepEqual(errors, [], 'Browser errors');
  console.log('17 screenshots refreshed; day/night restoration, regular and away seat selection, VIP upgrade and confirmed demo order checked.');
} finally {
  await browser.close();
}
