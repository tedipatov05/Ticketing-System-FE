import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Read the actual shader output, including anti-aliasing, to catch misplaced or
// missing markings when changing the pitch material. No duplicate paint formula.
export async function validateMaterialRender(page, out) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const baselinePark = execFileSync('git', ['show', '9551d66:src/park.js'], { cwd: root, encoding: 'utf8' });
  const park = await page.evaluate(async source => {
    const THREE = await import('three');
    const code = source.replaceAll("from './", "from '" + location.origin + '/src/');
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const parent = new THREE.Group();
    try { const module = await import(url); module.buildPark(parent); } finally { URL.revokeObjectURL(url); }
    const signature = group => {
      let hash = 2166136261, meshes = 0, instances = 0, vertices = 0;
      const add = array => {
        for (const byte of new Uint8Array(array.buffer, array.byteOffset, array.byteLength)) hash = Math.imul(hash ^ byte, 16777619) >>> 0;
      };
      group.updateMatrixWorld(true);
      group.traverse(object => {
        if (!object.isMesh) return;
        meshes++; vertices += object.geometry.attributes.position.count;
        add(object.geometry.attributes.position.array); add(new Float32Array(object.matrixWorld.elements));
        if (object.geometry.index) add(object.geometry.index.array);
        if (object.isInstancedMesh) { instances += object.count; add(object.instanceMatrix.array); }
      });
      return { hash, meshes, instances, vertices };
    };
    return { before: signature(parent), after: signature(window.__stadium.scene.getObjectByName('Park context — approximate layout')) };
  }, baselinePark);
  assert.deepEqual(park.after, park.before, 'Changing surface maps must not change park geometry or placements');
  const result = await page.evaluate(() => {
    const S = window.__stadium, pitch = S.scene.getObjectByName('Playing surface');
    if (S._reviewNight) { document.querySelector('#night-btn').click(); S._reviewNight = false; }
    const visibility = S.scene.children.map(object => [object, object.visible]);
    S.scene.children.forEach(object => { object.visible = object === pitch || object.isLight; });
    S.camera.position.set(0, 85, .001); S.camera.lookAt(0, 0, 0); S.camera.fov = 60;
    S.camera.updateProjectionMatrix(); S.camera.updateMatrixWorld(true);
    S.renderer.shadowMap.needsUpdate = true; S.renderer.render(S.scene, S.camera);
    const gl = S.renderer.getContext();
    const cases = [
      ['centre spot', 0, 0, true], ['halfway', 0, 22, true], ['centre circle', 9.15, 0, true],
      ['touchline', 23, 34, true], ['goal line', 52.5, 14, true],
      ['penalty area', 36, 0, true], ['goal area', 47, 0, true],
      ['penalty spot', 41.5, 0, true], ['opposite spot', -41.5, 0, true],
      ['penalty arc', 32.35, 0, true], ['corner arc', 52.5-Math.SQRT1_2, 34-Math.SQRT1_2, true],
      ['plain turf', 13, 10, false], ['no arc inside penalty box', 50.65, 0, false],
      ['no halfway beyond touchline', 0, 35, false], ['no corner outside field', 52.5+Math.SQRT1_2, 34+Math.SQRT1_2, false],
    ];
    const samples = cases.map(([label, x, z, painted]) => {
      const point = S.camera.position.clone().set(x, .02, z).project(S.camera);
      const px = Math.round((point.x*.5+.5)*gl.drawingBufferWidth), py = Math.round((point.y*.5+.5)*gl.drawingBufferHeight);
      const data = new Uint8Array(36); gl.readPixels(px-1, py-1, 3, 3, gl.RGBA, gl.UNSIGNED_BYTE, data);
      let neutral = 0;
      for (let i=0;i<data.length;i+=4) neutral = Math.max(neutral, Math.min(data[i],data[i+2])/Math.max(1,data[i+1]));
      return { label, x, z, painted, neutral: +neutral.toFixed(3), pass: painted ? neutral > .82 : neutral < .8 };
    });
    visibility.forEach(([object, visible]) => { object.visible = visible; });
    const kinds = new Set(), glazing = [];
    S.scene.traverse(object => {
      for (const material of [].concat(object.material || [])) {
        if (material.userData.surface) kinds.add(material.userData.surface.name);
        if (material.userData.glazing) glazing.push({ name: object.name, metalness: material.metalness, roughness: material.roughness });
      }
    });
    return { samples, surfaceKinds: [...kinds].sort(), glazing };
  });
  result.parkGeometry = park;
  fs.writeFileSync(path.join(out, 'material-checks.json'), JSON.stringify(result, null, 2) + '\n');
  assert(result.samples.every(sample => sample.pass), 'Pitch paint readback failed: ' + JSON.stringify(result.samples.filter(s => !s.pass)));
  assert.equal(result.surfaceKinds.length, 7, 'A surface family was not applied');
  assert(result.glazing.every(material => material.metalness === 0), 'Glazing must be dielectric');
  console.log('PASS: unchanged park geometry; 15 rendered pitch-marking probes, all 7 surface families and dielectric glazing.');
}
