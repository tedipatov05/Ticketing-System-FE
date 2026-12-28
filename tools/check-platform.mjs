// Production build integration: real HTTP, real Angular and the real WebGL seat picker.
// npm run build --prefix platform && node tools/check-platform.mjs
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'platform/dist/platform/browser');
const out = path.join(root, 'docs/platform');
assert(fs.existsSync(path.join(dist, 'index.html')), 'Build platform first.');
fs.mkdirSync(out, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const relative = decodeURIComponent(u.pathname).replace(/^[/]+/, '') || 'index.html';
  const file = path.resolve(dist, relative);
  if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let browser;
try {
  browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', ...(process.argv.includes('--software') ? ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] : [])] });
  const page = await browser.newPage(), errors = [], requests = [], missing = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => requests.push(r.url()));
  page.on('response', r => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });
  await page.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 1 });
  await page.goto(origin, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.event-card');
  assert(!requests.some(u => /stadium[/](src|assets)/.test(u)), 'Landing must not load the 3D model');
  await page.screenshot({ path: path.join(out, '01-platform-home.jpg'), fullPage: true, type: 'jpeg', quality: 88 });
  console.log('PASS: lazy landing, event loaded, local hero and crest.');
  await page.click('.event-action .button');
  await page.waitForSelector('iframe');
  let frame = await (await page.$('iframe')).contentFrame();
  await frame.waitForFunction(() => window.__stadium, { timeout: 180000 });
  const intro = await frame.evaluate(() => document.body.classList.contains('intro') || !!document.querySelector('#intro:not(.gone)'));
  assert(intro, 'Automatic intro must remain enabled inside the platform');
  await page.waitForFunction(() => document.querySelectorAll('#block-select option').length === 31);
  // Step the genuine controller to avoid making this test wait on GPU speed.
  const settle = async () => {
    await frame.evaluate(async () => {
      const s = window.__stadium; s.renderer.setAnimationLoop(null);
      for (let i = 0; i < 180; i++) { s.ctl.update(.1); await Promise.resolve(); }
      s.renderer.render(s.scene,s.camera);
    });
    await page.waitForFunction(() => !document.querySelector('#block-select').disabled);
  };
  await settle();
  await frame.evaluate(() => window.__stadium.startup.ready);
  // The ticket flips with CSS; remove its transition for deterministic hit testing.
  await frame.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
  const block = await frame.evaluate(() => window.__stadium.L.blocks.findIndex(b => b.num === 'Г3'));
  await page.select('#block-select', String(block)); await settle();
  await page.click('.block-tools button');
  await page.waitForFunction(() => document.querySelectorAll('.selected-seats li').length === 2);
  const items = await frame.evaluate(() => window.__stadium.ctl.selection());
  assert.equal(items.length,2); assert.equal(items[0].sector,'Г');
  assert.equal(Math.abs(items[0].seat - items[1].seat),1,'Together seats adjacent');
  assert(items.every(s => s.priceMinor === 2500));
  const summary = await page.$eval('.summary-total', e => e.textContent);
  assert(summary.includes('50,00'));
  // Fake message from the host window is rejected: only this iframe may publish selections.
  await page.evaluate(() => { const u = new URL(document.querySelector('iframe').src); window.postMessage({source:'cska-stadium',version:1,channel:u.searchParams.get('channel'),type:'selection',payload:{items:[],busy:false,level:'block',block:0}},location.origin); });
  await new Promise(r => setTimeout(r,100));
  assert.equal(await page.$$eval('.selected-seats li', n => n.length),2);
  await page.click('.seat-actions button');
  await frame.waitForFunction(() => window.__stadium.ctl.busy());
  await settle();
  await frame.waitForSelector('#ticket.in:not([hidden])');
  await frame.click('#ticket .front .view'); await settle();
  assert.match(await frame.$eval('#hint',e=>e.textContent),/The view from your seat/);
  await frame.click('#back-btn'); await settle();
  await frame.click('#back-btn'); await settle();
  await page.screenshot({ path: path.join(out,'02-platform-seat-selection.jpg'),fullPage:true,type:'jpeg',quality:88 });
  // Upgrade an actual selected seat through the existing skybox controls.
  await page.click('.seat-actions button'); await frame.waitForFunction(() => window.__stadium.ctl.busy()); await settle();
  await frame.click('#ticket .up');
  await frame.click('#ticket [data-a=go]'); await settle();
  const chooseVisibleChair = async () => {
  const chairPoint = await frame.evaluate(async () => {
    const THREE = await import('three'), s = window.__stadium;
    const boxId = Number(document.querySelector('#ticket .bid')?.textContent || 0);
    const matrix = new THREE.Matrix4(), ray = new THREE.Raycaster();
    s.scene.updateMatrixWorld(true);
    for (const [i, chair] of s.sky.chairs.entries()) {
      if (boxId && chair.box !== boxId || chair.taken) continue;
      s.sky.chairMesh.getMatrixAt(i, matrix);
      const p = new THREE.Vector3(0, .6, 0).applyMatrix4(matrix).project(s.camera);
      const x = (p.x + 1) * innerWidth / 2, y = (1 - p.y) * innerHeight / 2;
      if (x < 10 || x > innerWidth - 10 || y < 70 || y > innerHeight - 12 || document.elementFromPoint(x,y)?.id !== 'c') continue;
      ray.setFromCamera(new THREE.Vector2(p.x, p.y), s.camera);
      if (ray.intersectObject(s.sky.chairMesh)[0]?.instanceId === i) return { x, y };
    }
    throw Error('No selectable VIP chair visible: ' + JSON.stringify({boxId,hint:document.querySelector('#hint').textContent,
      chairs:s.sky.chairs.filter(c=>c.box===boxId).slice(0,3),
      camera:s.camera.position.toArray(),size:[innerWidth,innerHeight]}));
  });
  await page.$eval('iframe', e => e.scrollIntoView({block:'center'}));
  const frameBounds = await (await page.$('iframe')).boundingBox();
  await page.mouse.click(frameBounds.x + chairPoint.x, frameBounds.y + chairPoint.y); await settle();
  await frame.waitForSelector('#ticket [data-a=ok]');
  };
  await chooseVisibleChair();
  await frame.click('#ticket [data-a=ok]'); await settle();
  await page.waitForFunction(() => document.querySelector('.selected-seats').textContent.includes('VIP ложа'));
  assert((await page.$eval('.summary-total',e=>e.textContent)).includes('275,00'));
  console.log('PASS: VIP upgrade synchronized into the Angular cart.');
  // Removal goes back into the model; adding together again reaches the same IDs.
  await page.click('.seat-actions button:last-child');
  await page.waitForFunction(() => document.querySelectorAll('.selected-seats li').length===1);
  assert.equal(await frame.evaluate(() => window.__stadium.ctl.selection().length),1);
  await page.click('.seat-actions button:last-child');
  await page.waitForFunction(() => !document.querySelector('.selected-seats li'));
  await page.click('.block-tools button');
  await page.waitForFunction(() => document.querySelectorAll('.selected-seats li').length===2);
  const modelBefore = await frame.evaluate(() => window.__stadium.ctl.selection().map(s=>s.id));
  await page.click('.order-summary .button');
  await page.waitForSelector('.review-panel');
  assert(await page.$eval('form button[type=submit]',b=>b.disabled),'Invalid form cannot submit');
  assert.equal(await page.$$eval('.fan-card-fields',n=>n.length),2,'A fan card is required for each ticket');
  const setField = async (selector,value) => page.$eval(selector,(input,value)=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));},value);
  await page.type('#fan-card-0','card-0001'); await page.type('#fan-id-0','fan-0001');
  await page.type('#fan-card-1','CARD-0002'); await page.type('#fan-id-1',' FAN-0001 ');
  await page.waitForFunction(()=>document.querySelector('#fan-error').textContent.includes('фен вече е добавен'));
  await setField('#fan-id-1','FAN-0002'); await setField('#fan-card-1',' CARD-0001 ');
  await page.waitForFunction(()=>document.querySelector('#fan-error').textContent.includes('карта вече е използвана'));
  await setField('#fan-card-1','CARD-0002');
  // Returning to the model retains the selection and the WebGL context.
  await page.click('.review-panel>.text-link');
  await page.waitForSelector('.viewer-panel:not([hidden])');
  assert.deepEqual(await frame.evaluate(() => window.__stadium.ctl.selection().map(s=>s.id)),modelBefore);
  await page.click('.order-summary .button');
  await page.waitForSelector('.review-panel');
  assert.equal(await page.$eval('#fan-card-0',e=>e.value),'card-0001','Fan assignments survive review/back');
  assert.deepEqual(await page.$$eval('.fan-card-fields',n=>n.map(e=>e.dataset.seatId)),modelBefore,'Fan cards stay attached to the exact seats');
  await page.type('#buyer-name','Demo Supporter'); await page.type('#buyer-email','fan@example.com');
  await page.click('input[type=checkbox]');
  await setField('#fan-card-1','   ');
  await page.waitForFunction(()=>document.querySelector('form button[type=submit]').disabled);
  await setField('#fan-card-1','CARD-0002');
  await page.waitForFunction(()=>!document.querySelector('form button[type=submit]').disabled);
  // Capture at the top so fixed/sticky controls retain their visible positions.
  await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0);});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.screenshot({path:path.join(out,'03-platform-review.jpg'),fullPage:true,type:'jpeg',quality:88});
  // Expiry is enforced; no order is issued with a stale quote.
  await page.evaluate(() => { window.__testNow = Date.now; const now=Date.now(); Date.now=()=>now+11*60*1000; });
  await page.click('form button[type=submit]');
  await page.waitForFunction(() => document.querySelector('[role=alert]')?.textContent.includes('изтекъл'));
  assert(!await page.$('.confirmation'));
  await page.evaluate(() => { Date.now=window.__testNow; delete window.__testNow; });
  await page.click('.review-panel>.text-link');
  await page.waitForSelector('.order-summary .button');
  await page.click('.order-summary .button');
  await page.waitForSelector('.review-panel'); await page.click('input[type=checkbox]');
  await page.click('form button[type=submit]');
  await page.waitForSelector('.confirmation');
  assert.equal(await page.$$('iframe').then(n=>n.length),0,'Viewer released after confirmation');
  const storage = await page.evaluate(() => sessionStorage.getItem('cska-demo-orders-v1'));
  assert(!storage.includes('fan@example.com')&&!storage.includes('Demo Supporter'),'Contact details must not be persisted');
  assert.equal(JSON.parse(storage).length,1);
  assert.equal(JSON.parse(storage)[0].totalMinor,5000);
  assert.deepEqual(JSON.parse(storage)[0].items.map(s=>s.fanCard),[
    {cardId:'CARD-0001',fanId:'FAN-0001'},{cardId:'CARD-0002',fanId:'FAN-0002'},
  ]);
  assert((await page.$eval('.receipt',e=>e.textContent)).includes('FAN-0001'));
  await page.screenshot({path:path.join(out,'04-platform-confirmation.jpg'),fullPage:true,type:'jpeg',quality:88});
  console.log('PASS: real Г3 seats, together, seat POV, remove, bridge validation, review/back, form validation, expiry, demo order and disposal.');
  await page.click('.confirmation-actions .button');
  await page.waitForSelector('.history-card');
  await page.reload({waitUntil:'networkidle0'}); await page.waitForSelector('.history-card');
  assert.equal(await page.$$eval('.history-card',n=>n.length),1);
  assert((await page.$eval('.history-card',e=>e.textContent)).includes('CARD-0002'));
  await page.goto(origin+'/#/tickets/army-demo',{waitUntil:'load'});
  await page.waitForSelector('iframe'); frame = await (await page.$('iframe')).contentFrame();
  await frame.waitForFunction(()=>window.__stadium,{timeout:180000}); await settle();
  await frame.waitForFunction(ids=>ids.every(id=>window.__stadium.L.seats[Number(id.split(':')[1])].sold),{},modelBefore);
  console.log('PASS: history survives refresh, completed seats unavailable on return.');
  await frame.evaluate(() => window.__stadium.startup.ready);
  await frame.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
  await frame.click('#vip-btn'); await settle();
  await chooseVisibleChair();
  await frame.click('#ticket [data-a=ok]');
  await page.waitForSelector('.review-panel');
  assert((await page.$eval('.summary-total',e=>e.textContent)).includes('250,00'));
  await page.type('#buyer-name','Demo VIP'); await page.type('#buyer-email','vip@example.com');
  await page.click('input[type=checkbox]');
  await page.type('#fan-card-0','NEW-CARD'); await page.type('#fan-id-0','fan-0001');
  await page.waitForFunction(()=>document.querySelector('#fan-error').textContent.includes('фен вече има билет'));
  assert(await page.$eval('form button[type=submit]',b=>b.disabled));
  await setField('#fan-id-0','FAN-VIP-0003'); await setField('#fan-card-0','card-0002');
  await page.waitForFunction(()=>document.querySelector('#fan-error').textContent.includes('карта вече е използвана'));
  await setField('#fan-card-0','CARD-VIP-0003');
  // Repeated submission must not issue a second order.
  await page.waitForFunction(() => !document.querySelector('form button[type=submit]').disabled);
  await page.$eval('form button[type=submit]', b => { b.click(); b.click(); });
  await page.waitForSelector('.confirmation');
  const vipOrders = await page.evaluate(() => JSON.parse(sessionStorage.getItem('cska-demo-orders-v1')));
  assert.equal(vipOrders.length,2);
  assert.equal(vipOrders[0].items[0].modelSeatId,null,'Direct hospitality must not reserve a phantom regular seat');
  assert(vipOrders[0].items[0].id.startsWith('vip:'));
  assert.equal(vipOrders[0].items[0].fanCard.fanId,'FAN-VIP-0003');
  console.log('PASS: direct skybox order and duplicate-submit protection.');
  console.log('PASS: per-ticket fan cards, normalized duplicates, same-match history/VIP checks, persistence and seat associations.');
  await page.goto(origin+'/#/tickets/does-not-exist',{waitUntil:'networkidle0'});
  await page.waitForFunction(()=>document.body.innerText.includes('Събитието не е достъпно.'));
  assert.equal((await page.$$('iframe')).length,0);
  await page.goto(origin+'/#/information',{waitUntil:'networkidle0'});
  await page.waitForSelector('.info-page');
  const mobile = await browser.newPage();
  await mobile.setViewport({width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await mobile.goto(origin,{waitUntil:'networkidle0'}); await mobile.waitForSelector('.event-card');
  assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile landing horizontal overflow');
  await mobile.screenshot({path:path.join(out,'05-platform-mobile.jpg'),fullPage:true,type:'jpeg',quality:88});
  await mobile.click('.hero .button'); await mobile.waitForSelector('iframe');
  const mf = await (await mobile.$('iframe')).contentFrame();
  await mf.waitForFunction(()=>window.__stadium,{timeout:180000});
  await mf.evaluate(async()=>{const s=window.__stadium;s.renderer.setAnimationLoop(null);for(let i=0;i<180;i++){s.ctl.update(.1);await Promise.resolve();}s.renderer.render(s.scene,s.camera);});
  await mobile.waitForFunction(()=>!document.querySelector('#block-select').disabled);
  await mf.evaluate(() => window.__stadium.startup.ready);
  await mf.evaluate(() => { const s = window.__stadium; s.renderer.render(s.scene, s.camera); });
  assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile booking horizontal overflow');
  await mobile.screenshot({path:path.join(out,'06-platform-mobile-stadium.jpg'),fullPage:true,type:'jpeg',quality:88});
  await mobile.select('#block-select',String(block));
  await mf.waitForFunction(()=>window.__stadium.ctl.busy());
  await mf.evaluate(async()=>{const s=window.__stadium;for(let i=0;i<180;i++){s.ctl.update(.1);await Promise.resolve();}s.renderer.render(s.scene,s.camera);});
  await mobile.waitForFunction(()=>!document.querySelector('#block-select').disabled);
  await mobile.click('.block-tools button');
  await mobile.waitForFunction(()=>document.querySelectorAll('.selected-seats li').length===2);
  await mobile.click('.order-summary .button'); await mobile.waitForSelector('.review-panel');
  await mobile.type('#fan-card-0','CARD-MOBILE-1'); await mobile.type('#fan-id-0','FAN-MOBILE-1');
  await mobile.type('#fan-card-1','CARD-MOBILE-2'); await mobile.type('#fan-id-1','FAN-MOBILE-2');
  assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile fan-card fields overflow');
  await mobile.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0);});
  await mobile.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await mobile.screenshot({path:path.join(out,'07-platform-mobile-fan-cards.jpg'),fullPage:true,type:'jpeg',quality:88});
  assert.deepEqual(missing,[],'Missing resources'); assert.deepEqual(errors,[],'Browser errors');
  console.log('PASS: production desktop/mobile, unknown event, information page, no missing resources or browser errors.');
} finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
