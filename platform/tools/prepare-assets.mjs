// Build-only copies: edit the original stadium, never a generated public file.
import { cp, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = new URL('../../', import.meta.url);
const output = new URL('../public/', import.meta.url);
execFileSync(process.execPath, [fileURLToPath(new URL('tools/update-module-map.mjs', root)), '--check'], { stdio: 'inherit' });
await rm(output, { recursive: true, force: true });
await mkdir(new URL('stadium/', output), { recursive: true });
await mkdir(new URL('media/', output), { recursive: true });
for (const name of ['index.html', 'src', 'assets'])
  await cp(new URL(name, root), new URL('stadium/' + name, output), { recursive: true });
await cp(new URL('assets/cska-crest.webp', root), new URL('media/cska-crest.webp', output));
await cp(new URL('../assets/season-campaign-2026-27.webp', import.meta.url), new URL('media/season-campaign-2026-27.webp', output));
for (const name of ['02-exterior', '16-daylight-pitch', '17-night-pitch'])
  await cp(new URL('docs/screenshots/' + name + '.jpg', root), new URL('media/' + name + '.jpg', output));
console.log('Prepared the standalone stadium and local platform artwork.');
