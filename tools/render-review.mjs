import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const materials = process.argv.includes('--materials');
const review = materials ? 'docs/materials' : 'docs/reconstruction';
const chrome = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(fs.existsSync);
const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 1600, height: 1150 });
  await page.goto(pathToFileURL(path.join(root, review, 'index.html')).href);
  const ids = await page.$$eval('#view option', options => options.map(o => o.value));
  assert.equal(ids.length, materials ? 7 : 11);
  for (const id of ids) {
    await page.select('#view', id);
    await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
    assert(await page.$$eval('img', images => images.every(image => image.naturalWidth > 0)));
  }
  await page.select('#view', materials ? 'seats' : 'corner-v-b');
  await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
  await page.$eval('#blend', slider => { slider.value = 50; slider.dispatchEvent(new Event('input')); });
  assert.equal(await page.$eval('#after', image => image.style.clipPath), 'inset(0px 50% 0px 0px)');
  await page.$eval('#blend', slider => { slider.value = 100; slider.dispatchEvent(new Event('input')); });
  await page.screenshot({ path: path.join(root, review, 'review.jpg'), type: 'jpeg', quality: 90, fullPage: true });
  assert.deepEqual(errors, []);
  console.log('PASS: all ' + ids.length + ' review views load, images decode, before/after slider works; review.jpg captured.');
} finally { await browser.close(); }
