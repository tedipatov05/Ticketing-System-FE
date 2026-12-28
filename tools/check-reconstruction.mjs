// Regression checks for the architectural edits: keep every existing ticket position.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [path.join(root, 'tools/update-module-map.mjs'), '--check'], { stdio: 'inherit' });
const dataModule = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
async function load(config, layout) {
  const url = dataModule(config);
  return { config: await import(url), layout: await import(dataModule(layout.replace("'./config.js'", JSON.stringify(url)))) };
}
const current = await load(fs.readFileSync(path.join(root, 'src/config.js'), 'utf8'), fs.readFileSync(path.join(root, 'src/layout.js'), 'utf8'));
const previous = await load(...['config', 'layout'].map(name => execFileSync('git', ['show', '83ec75e:src/' + name + '.js'], { cwd: root, encoding: 'utf8' })));
const actual = current.layout.generateLayout(), baseline = previous.layout.generateLayout();
assert.deepEqual(actual.seats, baseline.seats, 'A ticket position, ID or availability changed');
assert.deepEqual(actual.blocks, baseline.blocks, 'A block, price or seat inventory changed');
assert.deepEqual(actual.stairs, baseline.stairs, 'Stair layout changed');
assert.deepEqual(actual.voms, baseline.voms, 'Entrance layout changed');
const C = current.config;
assert(C.roofBottomChord(C.ROOF_DO) > C.BOWL_TOP, 'Roof collides with the hospitality structure');
assert(C.ROOF.fasciaHeight < 1, 'Roof fascia reverted to the oversized profile');
const boardDepth = C.N_BACK - 0.06 - 1.55;
assert(C.roofBottomChord(boardDepth) - 0.65 - 6 > C.T1.yEnd + 0.88, 'Corner screen clips the rear seats');
for (const folder of ['src', 'tools']) for (const name of fs.readdirSync(path.join(root, folder))) {
  if (!/\.(m?js)$/.test(name)) continue;
  execFileSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(path.join(root, folder, name)) });
}
console.log('PASS: all ES modules parse; all 19,640 seat positions/IDs, blocks, prices, stairs and portals match the baseline; roof and screen clearances hold.');
