// Compare time to a usable rendered view and to completed detail over real HTTP.
// Example: node tools/profile-startup.mjs --baseline=cecc0fe --runs=3
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const option = (name, fallback) => process.argv.find(a => a.startsWith('--' + name + '='))?.split('=').slice(1).join('=') || fallback;
const baseline = option('baseline', 'cecc0fe'), runs = Number(option('runs', '3'));
const output = option('output', path.join(os.tmpdir(), 'stadium-startup-benchmark.json'));
assert(Number.isInteger(runs) && runs > 0 && runs <= 10);
const before = new Map();
// Read baseline code before timing; shared full-resolution assets are unchanged.
for (const file of ['index.html', ...fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.js')).map(f => 'src/' + f)])
  before.set(file, execFileSync('git', ['show', baseline + ':' + file], { cwd: root }));
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost'), match = url.pathname.match(/^\/(before|after)\/(.*)$/);
  if (url.pathname.endsWith('/favicon.ico')) { res.writeHead(204); return res.end(); }
  if (!match) { res.writeHead(404); return res.end(); }
  const relative = decodeURIComponent(match[2] || 'index.html'), file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.mp4': 'video/mp4' };
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(match[1] === 'before' && before.has(relative) ? before.get(relative) : fs.readFileSync(file));
});
await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
const chrome = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(fs.existsSync);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  const results = [];
  for (const scenario of ['local', '10Mbps-80ms-4xCPU']) for (let run = 0; run < runs; run++) {
    // Alternate ordering to avoid always giving the updated code a warmer GPU.
    for (const phase of run % 2 ? ['after', 'before'] : ['before', 'after']) {
      const page = await browser.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setViewport({ width: 1280, height: 800 });
      await page.evaluateOnNewDocument(() => {
        let stadium;
        Object.defineProperty(window, '__stadium', {
          configurable: true, get: () => stadium,
          set(value) {
            stadium = value;
            // Same synchronization for both revisions: require actual GPU pixels,
            // rather than counting only JS completion or network-idle heuristics.
            value.renderer.render(value.scene, value.camera);
            const gl = value.renderer.getContext();
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
            window.__firstViewMs = performance.now();
            window.__firstViewBytes = performance.getEntriesByType('resource').reduce((n, e) => n + e.transferSize, 0);
            (value.startup?.ready || Promise.resolve(true)).then(ok => { window.__fullDetailMs = performance.now(); window.__detailOK = ok; });
          }
        });
      });
      const cdp = await page.createCDPSession();
      await cdp.send('Network.enable'); await cdp.send('Network.clearBrowserCache');
      if (scenario !== 'local') {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: 10e6 / 8, uploadThroughput: 5e6 / 8 });
      }
      await page.goto('http://127.0.0.1:' + server.address().port + '/' + phase + '/?intro=0', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__fullDetailMs || document.querySelector('#boot.err'), { timeout: 120000 });
      const result = await page.evaluate(() => {
        if (!window.__stadium) throw Error(document.querySelector('#boot')?.textContent);
        const gl = window.__stadium.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
        return { firstViewMs: Math.round(window.__firstViewMs), fullDetailMs: Math.round(window.__fullDetailMs), firstViewBytes: window.__firstViewBytes,
          detailOK: window.__detailOK, gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'Unavailable' };
      });
      assert(result.detailOK); assert.deepEqual(errors, []);
      const entry = { scenario, run: run + 1, phase, ...result }; results.push(entry); console.log(JSON.stringify(entry));
      await page.close();
    }
  }
  fs.writeFileSync(output, JSON.stringify({ baseline, capturedAt: new Date().toISOString(), viewport: [1280, 800], runs, results }, null, 2) + '\n');
  console.log('Results: ' + output);
} finally { if (browser) await browser.close(); server.closeAllConnections(); await new Promise(r => server.close(r)); }
