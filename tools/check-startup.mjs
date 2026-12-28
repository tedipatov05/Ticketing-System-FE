// Exercise actual HTTP module/asset loading, including a nested deployment path.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const offline = process.argv.includes('--offline');
const onlyCase = process.argv.find(arg => arg.startsWith('--case='))?.slice(7);
const chrome = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(fs.existsSync);
if (!chrome) throw Error('Chrome not found. Set CHROME to its executable path.');
let seedStaleMaterial = false, materialRequests = 0;
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname.endsWith('/favicon.ico')) { response.writeHead(204); return response.end(); }
  if (url.pathname === '/stadium/cache-primer') {
    response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
    return response.end('<!doctype html><title>Module cache regression</title>');
  }
  const route = url.pathname.replace(/^[/]stadium[/]/, '/');
  const file = path.resolve(root, '.' + decodeURIComponent(route === '/' ? '/index.html' : route));
  if (!url.pathname.startsWith('/stadium/') || !file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404); return response.end('Not found'); }
  if (route === '/src/materials.js' && !url.search) {
    materialRequests++;
    response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'public, max-age=86400' });
    const source = fs.readFileSync(file, 'utf8');
    return response.end(seedStaleMaterial ? source.replace('export function concrete', 'function concrete') : source);
  }
  const mime = { '.html':'text/html', '.js':'text/javascript', '.webp':'image/webp', '.jpg':'image/jpeg', '.mp4':'video/mp4' };
  response.writeHead(200, { 'Content-Type':mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store' });
  fs.createReadStream(file).pipe(response);
});
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
let browser;
try {
  browser = await puppeteer.launch({ executablePath:chrome, headless:true });
  const base = 'http://127.0.0.1:' + server.address().port + '/stadium/';
  const cases = [
    { name: 'startup' },
    { name: 'stale-module-cache', cache: true },
    { name: 'webgl2-only', context: 'webgl2' },
    { name: 'webgl1-only', context: 'webgl' },
    // Exercise local helper loading/SRI; this does not emulate an old browser.
    { name: 'compatibility-helper', shim: true },
    { name: 'missing-module', missing: '/assets/vendor/three-r128.module.js', expected: /Loading stadium code/, retry: true },
    { name: 'missing-texture', missing: '/assets/textures/preview/concrete.webp', missingAlso: '/assets/textures/concrete.webp', expected: /Could not load surface texture:.*concrete.webp/ },
    { name: 'missing-crest', missing: '/assets/cska-crest.webp', expected: /Could not load club crest:.*cska-crest.webp/ },
    { name: 'no-webgl', context: 'none', expected: /WebGL graphics context/ },
    { name: 'file-url', file: true, expected: /Open the stadium through a local web server/ },
  ];
  if (onlyCase) assert(cases.some(c => c.name === onlyCase), 'Unknown test case: ' + onlyCase);
  for (const scenario of cases) {
    if (onlyCase && scenario.name !== onlyCase) continue;
    const page = await browser.newPage(), errors = [], failures = [], remote = [], requests = [];
    let missing = scenario.missing;
    await page.setViewport({width:1280,height:800});
    await page.evaluateOnNewDocument(({context, shim}) => {
      if (context) {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          if (/^(webgl2?|experimental-webgl)$/.test(type) && type !== context) return null;
          return getContext.call(this, type, ...args);
        };
      }
      if (shim) {
        const supports = HTMLScriptElement.supports.bind(HTMLScriptElement);
        HTMLScriptElement.supports = type => type === 'importmap' ? false : supports(type);
      }
    }, scenario);
    page.on('pageerror', error => errors.push(error.stack || error.message));
    page.on('console', async message => {
      if (message.type() === 'error') {
        const detail = await Promise.all(message.args().map(arg => arg.evaluate(value => value?.stack || value?.message || String(value)).catch(() => '')));
        errors.push(detail.join(' ') || message.text());
      }
    });
    page.on('requestfailed', request => failures.push({url:request.url(),error:request.failure()?.errorText}));
    // Request interception disables Chrome's HTTP cache; keep it on for other cases only.
    await page.setRequestInterception(!scenario.cache);
    page.on('request', request => {
      const url = new URL(request.url());
      requests.push(url.pathname + url.search);
      if ((missing && url.pathname.endsWith(missing)) || (scenario.missingAlso && url.pathname.endsWith(scenario.missingAlso)))
        return request.respond({status:404, body:'Missing test asset'});
      if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1') {
        remote.push(request.url()); if (offline && !scenario.cache) return request.abort('internetdisconnected');
      }
      if (!scenario.cache) return request.continue();
    });
    if (scenario.cache) {
      seedStaleMaterial = true;
      await page.goto(base + 'cache-primer');
      const cached = await page.evaluate(async () => (await fetch('./src/materials.js')).text());
      assert(!cached.includes('export function concrete'), 'Seed the old module without the export');
      seedStaleMaterial = false;
      const before = materialRequests;
      const again = await page.evaluate(async () => (await fetch('./src/materials.js')).text());
      assert.equal(again, cached);
      assert.equal(materialRequests, before, 'Confirm the stale response is actually in the HTTP cache');
      requests.length = 0;
    }
    await page.goto(scenario.file ? pathToFileURL(path.join(root, 'index.html')).href : base + '?intro=0', {waitUntil:'load'});
    await page.waitForFunction(() => window.__stadium || document.querySelector('#boot.err'), {timeout:90000});
    const state = await page.evaluate(() => ({
      ready:!!window.__stadium, message:document.querySelector('#boot')?.textContent,
      retries:document.querySelectorAll('#boot button').length,
      visible:document.querySelector('#boot') && getComputedStyle(document.querySelector('#boot')).opacity === '1',
      webgl2:window.__stadium?.renderer.capabilities.isWebGL2,
    }));
    assert.deepEqual(remote, [], 'Unexpected external dependency');
    if (scenario.expected) {
      assert(!state.ready, 'Failure injection did not prevent startup');
      assert.match(state.message, scenario.expected);
      assert.equal(state.retries, 1, 'Show only one error/retry action');
      assert(state.visible, 'Loading error must be visible');
      assert(!state.message.includes('Please update it, or try Chrome or Safari'));
      if (scenario.retry) {
        missing = null; errors.length = 0; failures.length = 0;
        await Promise.all([page.waitForNavigation({waitUntil:'load'}), page.click('#boot button')]);
        await page.waitForFunction(() => window.__stadium?.renderer.info.render.frame > 0, {timeout:90000});
        assert.deepEqual(errors, []); assert.deepEqual(failures, []);
      }
    } else {
      assert(state.ready, 'Startup failed: ' + state.message);
      await page.waitForFunction(() => window.__stadium.renderer.info.render.frame > 0);
      if (scenario.cache) {
        const modules = requests.filter(url => url.startsWith('/stadium/src/'));
        assert(modules.length >= 16, 'Load the entire application module graph');
        assert(modules.every(url => url.includes('?v=')), 'Every application module must bypass old unversioned cache entries');
        assert.equal(new Set(modules.map(url => new URL(url, base).search)).size, 1, 'Use one application revision');
      }
      if (scenario.context) assert.equal(state.webgl2, scenario.context === 'webgl2');
      if (scenario.shim) {
        assert(requests.some(p => p.endsWith('/es-module-shims-1.10.0.js')));
        assert(await page.evaluate(() => typeof window.importShim === 'function'));
      }
      assert.deepEqual(errors, []); assert.deepEqual(failures, []);
    }
    console.log('PASS: ' + scenario.name + (scenario.retry ? ' and reload recovery' : '') + ' (external requests: ' + remote.length + ')');
    await page.close();
  }
} finally { if (browser) await browser.close(); await new Promise(resolve => server.close(resolve)); }
