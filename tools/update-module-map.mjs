// Keep a static entry page while invalidating the whole module graph after edits.
// Versioning only main.js leaves its relative imports stale.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = fs.readdirSync(path.join(root, 'src')).filter(name => name.endsWith('.js')).sort();
const hash = createHash('sha256');
for (const file of files) {
  hash.update(file + ':');
  hash.update(fs.readFileSync(path.join(root, 'src', file)));
}
const revision = hash.digest('hex').slice(0, 16);
const entry = path.join(root, 'index.html'), html = fs.readFileSync(entry, 'utf8');
const opening = '<script type="importmap" id="stadium-modules">';
const start = html.indexOf(opening), end = html.indexOf('</script>', start);
if (start < 0 || end < 0) throw Error('Cannot find the stadium module import map');
const imports = { three: './assets/vendor/three-r128.module.js' };
for (const file of files) imports['./src/' + file] = './src/' + file + '?v=' + revision;
const newline = String.fromCharCode(10);
const updated = html.slice(0, start + opening.length) + newline
  + JSON.stringify({ imports }, null, 2) + newline + html.slice(end);
if (process.argv.includes('--check')) {
  if (html !== updated) throw Error('Application module URLs are stale. Run node tools/update-module-map.mjs and include index.html.');
  console.log('PASS: all ' + files.length + ' application modules use revision ' + revision);
} else {
  if (html !== updated) fs.writeFileSync(entry, updated);
  console.log('Application module revision: ' + revision);
}
