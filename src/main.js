// ─── MAIN ───────────────────────────────────────────────────────────────────
// Renderer, scene, all modules, resize and the render loop.
//
// Made to run on old phones too (quality.js picks a tier; ?quality=low|mid|high overrides):
//   · the page shows a loading screen first and builds the stadium in steps, so it never looks frozen
//   · the picture is drawn only when something changed (camera, colours, buttons), not 60 times a second for nothing
//   · the render resolution adapts: slow frames → fewer pixels, fast frames → sharper again
//   · seats are drawn in chunks, only those in view, near ones detailed (seats.js); the park is hidden while you are inside
//   · shadows, the reflection map and tree detail follow the tier; the night reflection map is built only when you ask for night

import * as THREE from 'three';
import { Q, nextTier, rememberTier } from './quality.js';
import { generateLayout } from './layout.js';
import { buildBowl } from './geometry.js';
import { buildSeatMesh, makePainter } from './seats.js';
import { buildSky, addLights } from './lighting.js';
import { buildPitch, buildFacade, buildRoof, buildSkyboxes, buildScoreboard, buildPark, buildConcourseSigns } from './stadium.js';
import { initInteraction } from './interaction.js';
import { createUI } from './ticket.js';
import { lin } from './materials.js';

const bootEl = document.getElementById('boot');
const bootText = t => { const e = bootEl && bootEl.querySelector('.bs'); if (e) bootText.last = e.textContent = t; };
// let the browser paint the loading screen between the heavy steps
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const step = async t => { bootText(t); await frame(); };

async function main() {
  await step('Starting…');
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: Q.name === 'high' ? 'high-performance' : 'default', preserveDrawingBuffer: false });
  const basePR = Math.min(window.devicePixelRatio || 1, Q.ratio);
  let scale = 1;                                                    // adaptive resolution factor, 0.5 … 1
  renderer.setPixelRatio(basePR * scale);
  renderer.shadowMap.enabled = Q.shadow > 0;
  renderer.shadowMap.type = Q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  // the stadium is static: draw the shadow map only when something that casts changes
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(lin(0xdfe7ee), 700, 1900);
  const daySky = buildSky(), nightSky = buildSky(true);
  nightSky.visible = false;
  scene.add(daySky, nightSky);
  const lights = addLights(scene, Q);

  // image-based reflections: the glass, the louvres and the steel mirror a real sky + ground.
  // Built when first needed (night only when you switch to night); the low tier has none.
  const buildEnv = night => {
    const env = new THREE.Scene(), sk = buildSky(night);
    sk.scale.setScalar(0.04); env.add(sk);                                      // fits inside the cube camera's range
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: lin(night ? 0x10140e : 0x6b8452) }));
    ground.position.y = -3; env.add(ground);
    const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(env, 0.02, 0.1, 200).texture;
    pm.dispose(); return tex;
  };
  let envDay = null, envNight = null;
  if (Q.env) { await step('Lighting…'); envDay = buildEnv(false); scene.environment = envDay; }

  // layout: every seat with its stand, block, row and number
  await step('Laying out the seats…');
  const L = generateLayout();

  // structure
  await step('Building the stands…');
  scene.add(buildBowl(L));
  buildPitch(scene);
  const facade = buildFacade(scene);
  const roof = buildRoof(scene);
  const boards = buildScoreboard(roof.group);   // the screens hang from the roof and hide with it
  buildConcourseSigns(scene, L);
  const sky = buildSkyboxes(scene);

  await step('Planting the park…');
  const park = new THREE.Group(); scene.add(park);
  buildPark(park, Q.park);                      // a group of its own: hidden while you are inside the stadium

  // seats: chunks in view, near ones detailed
  await step('Placing 18,000 seats…');
  const seatView = buildSeatMesh(L, Q.seatLod);
  scene.add(seatView.mesh);
  const paint = makePainter(seatView);

  // Instanced meshes are culled by the bounding sphere of ONE instance at the origin in three r128, so aisles, tunnels,
  // armchairs, trusses, fins … vanished whenever the pitch centre left the view (every close camera). Draw them always
  // (the seats do their own culling in seatView.update).
  scene.traverse(o => { if (o.isInstancedMesh) o.frustumCulled = false; });
  // textures: sharpness by tier
  { const maxA = Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy()), seen = new Set();
    scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const k in m) { const t = m[k]; if (t && t.isTexture && !seen.has(t)) { seen.add(t); t.anisotropy = maxA; } } }); }

  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 4000);

  // legend
  document.getElementById('leg').innerHTML =
    '<span><i style="background:#c8102e"></i>Free</span>' +
    '<span><i style="background:#cfe2f0"></i>Away Б6–Б7 (glass fence)</span>' +
    '<span><i style="background:#a50d26"></i>Press desks А3–А4</span>' +
    '<span><i style="background:#9c9a97"></i>Taken</span>' +
    '<span><i style="background:#ff7a1a"></i>Your choice</span>' +
    `<span style="opacity:.6">${L.seats.length.toLocaleString()} seats · ${L.blocks.length} blocks · sectors А Б В Г</span>`;

  // Render the view from an arbitrary camera and return a data URL (ticket image).
  function snapshot(eye, target, fov) {
    const pos = camera.position.clone(), q = camera.quaternion.clone(), f = camera.fov, pv = park.visible;
    camera.position.copy(eye); camera.lookAt(target); camera.fov = fov; camera.updateProjectionMatrix();
    seatView.update(camera); park.visible = true;  // what THIS camera sees, not what the live one does
    renderer.shadowMap.needsUpdate = true;          // roof is switched on for the shot
    renderer.render(scene, camera);
    renderer.shadowMap.needsUpdate = true;          // and back for the next frame
    const url = canvas.toDataURL('image/jpeg', 0.85);
    camera.position.copy(pos); camera.quaternion.copy(q); camera.fov = f; camera.updateProjectionMatrix();
    park.visible = pv; seatView.update(camera); ctl.markDirty();
    return url;
  }

  let ctl = null;
  const ui = createUI({
    onBack: () => ctl.back(),
    onUpgrade: () => ctl.upgrade(),
    onBackToSeat: () => ctl.backToSeat(),
    onVipGo: () => ctl.vipGo(),
    onAnotherView: () => ctl.anotherView(),
    onConfirm: () => ctl.confirm(),
    onRepick: () => ctl.repick(),
    onKeep: () => ctl.keep(),
    onVipDirect: () => ctl.vipDirect(),
    onShift: d => ctl.shiftBox(d),
    onClose: () => ctl.close(),
    onView: () => ctl.pov(),
    onCartRemove: i => ctl.cartRemove(i),
    onCartInspect: i => ctl.cartInspect(i),
    onCartClear: () => ctl.cartClear(),
    onCartBook: () => ctl.cartBook(),
    onTogether: n => ctl.together(n),
  });
  ctl = initInteraction({ camera, canvas, L, paint, roof, boards, park, sky, ui, snapshot });

  let forced = true;                                // something outside the controller changed: draw once
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setPixelRatio(basePR * scale); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); forced = true;
  }
  addEventListener('resize', resize); resize();

  // ─── day / night (IPA evening visualization: the louvre band glows ЦСКА red) ───────────
  let night = false;
  function setNight(on) {
    night = on;
    daySky.visible = !on; nightSky.visible = on;
    if (Q.env) { if (on && !envNight) envNight = buildEnv(true); scene.environment = on ? envNight : envDay; }
    scene.fog.color.copy(lin(on ? 0x141629 : 0xdfe7ee));
    lights.sun.intensity = on ? 0.12 : 3.1;
    lights.hemi.intensity = on ? 0.12 : Q.hemi;
    lights.flood.intensity = on ? 1.9 : 0;
    facade.bandMat.emissive = lin(on ? 0xd0142e : 0x000000);
    facade.bandMat.emissiveIntensity = on ? 0.85 : 0;
    renderer.toneMappingExposure = on ? 1.15 : 0.92;
    renderer.shadowMap.needsUpdate = true; forced = true;
    document.getElementById('night-btn').textContent = on ? '☀ Day' : '☾ Night';
  }
  document.getElementById('night-btn').addEventListener('click', () => setNight(!night));
  if (/[?&]night=1/.test(location.search)) setNight(true);

  // graphics quality button: low → mid → high (remembered, reloads the page)
  const qBtn = document.getElementById('q-btn');
  qBtn.textContent = `⚙ ${Q.name}`;
  qBtn.title = `Graphics quality: ${Q.name} (chosen for ${Q.why}). Tap to try ${nextTier(Q.name)}: the page reloads.`;
  qBtn.addEventListener('click', () => {
    rememberTier(nextTier(Q.name));
    const u = new URL(location.href); u.searchParams.delete('quality'); u.searchParams.set('intro', '0'); location.href = u.toString();
  });

  // ─── the loop: draw only when something changed ────────────────────────────────
  const target = Q.fps ? 1000 / Q.fps : 1000 / 60;
  let last = performance.now(), lastDraw = 0, ema = target, lastAdapt = 0, slowSince = 0, hinted = false, parkWas = park.visible;
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    ctl.update(dt);
    const moving = ctl.busy();
    if (!(ctl.takeDirty() || forced || now - lastDraw > 1000)) return;           // nothing new (and a refresh once a second as a safety net)
    if (Q.fps && moving && now - lastDraw < target - 3) { ctl.markDirty(); return; }   // cap the frame rate on weak devices
    forced = false;
    if (roof.consumeShadowChange() || park.visible !== parkWas) { renderer.shadowMap.needsUpdate = true; parkWas = park.visible; }
    seatView.update(camera);
    renderer.render(scene, camera);

    // adaptive resolution: while the camera moves, watch the time between frames
    const gap = now - lastDraw; lastDraw = now;
    if (moving && gap < 250) {
      ema += (gap - ema) * 0.12;
      if (now - lastAdapt > 700) {
        lastAdapt = now;
        if (ema > target * 1.6 && scale > 0.5) { scale = Math.max(0.5, scale * 0.85); resize(); }
        else if (ema < target * 1.15 && scale < 1) { scale = Math.min(1, scale * 1.08); resize(); }
        slowSince = ema > target * 2 && scale <= 0.55 ? (slowSince || now) : 0;
        if (slowSince && now - slowSince > 3000 && !hinted && Q.name !== 'low') { hinted = true; ui.toast('Running slowly on this device: tap ⚙ at the top for lighter graphics', 6000); }
      }
    }
  });
  window.__fps = () => ({ tier: Q.name, scale, emaMs: Math.round(ema), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles });

  // for debugging in the console
  Object.assign(window, { __stadium: { L, scene, camera, renderer, ctl, roof, boards, sky, park, seatView, Q } });
  if (bootEl) { bootEl.classList.add('done'); setTimeout(() => bootEl.remove(), 700); }
}

main().catch(e => {
  console.error(e);
  const e2 = bootEl && bootEl.querySelector('.bs');
  if (bootEl) bootEl.classList.add('err');
  if (e2) e2.textContent = /webgl/i.test(String(e && e.message)) ? 'This device could not start 3D graphics (WebGL). Try another browser or turn on hardware acceleration.' : 'Could not start the 3D view on this device. Try again with ?quality=low, or update your browser.';
});
