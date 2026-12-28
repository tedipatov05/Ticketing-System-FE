// ─── MAIN ───────────────────────────────────────────────────────────────────
// Renderer, scene, all modules, resize and the render loop.
//
// Every device uses the same layout; distant seats use a lighter shell. Runtime optimizations:
//   · the page shows a loading screen first and builds the stadium in steps, so it never looks frozen
//   · the picture is drawn only when something changed (camera, colours, buttons), not 60 times a second for nothing
//   · small texture previews make the first view usable before detail and local reflections finish
//   · the opening flight plays automatically, using a recording on weaker devices

import * as THREE from 'three';
import { Q } from './quality.js';
import { generateLayout } from './layout.js';
import { buildBowl } from './geometry.js';
import { buildSeatMesh, makePainter } from './seats.js';
import { buildSky, addLights, LIGHTING } from './lighting.js';
import { buildPitch, buildFacade, buildRoof, buildSkyboxes, buildScoreboard, buildPark, buildConcourseSigns } from './stadium.js';
import { initInteraction } from './interaction.js';
import { createUI } from './ticket.js';
import { lin, addRoofOcclusion } from './materials.js';
import { createIntroVideo } from './introvideo.js';
import { loadBranding } from './branding.js';
import { loadSurfaceTextures, disposeSurfaceTextures } from './surfaces.js';
import { createPlatformBridge } from './platform-bridge.js';

const bootEl = document.getElementById('boot');
const bootText = t => {
  if (window.stadiumStartup) window.stadiumStartup.stage = t;
  const e = bootEl && bootEl.querySelector('.bs'); if (e) bootText.last = e.textContent = t;
};
// let the browser paint the loading screen between the heavy steps
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const step = async t => { bootText(t); await frame(); };

async function main() {
  const platform = createPlatformBridge();
  await step('Starting…');
  // weak devices: the opening flight is a recording that plays right away while the stadium is built behind it
  let introVideo = null;
  if (Q.video && !/[?&]intro=0/.test(location.search) && !/[?&](s|seg|mask)=/.test(location.search)) {
    introVideo = createIntroVideo();
    if (await introVideo.start()) { document.body.classList.add('intro'); if (bootEl) bootEl.classList.add('done'); } else { introVideo.remove(); introVideo = null; }
  }
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // the stadium is static: draw the shadow map only when something that casts changes
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LIGHTING.day.exposure;
  // Start the small initial assets before doing CPU/GPU construction work.
  const initialAssets = Promise.all([loadBranding(), loadSurfaceTextures(renderer)]);
  initialAssets.catch(() => {}); // rethrow at the awaited loading stage below

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(lin(LIGHTING.day.fog), 210, 1050);
  const daySky = buildSky(), nightSky = buildSky(true);
  nightSky.visible = false;
  scene.add(daySky, nightSky);
  const lights = addLights(scene);

  // image-based reflections: the glass, the louvres and the steel mirror a real sky + ground.
  // Built when first needed (night only when you switch to night).
  const environmentTargets = [];
  const buildEnv = night => {
    const env = new THREE.Scene(), sk = buildSky(night);
    sk.scale.setScalar(0.04); env.add(sk);                                      // fits inside the cube camera's range
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: lin(night ? 0x0d100f : 0x62685c) }));
    ground.position.y = -3; env.add(ground);
    const pm = new THREE.PMREMGenerator(renderer), target = pm.fromScene(env, 0.025, 0.1, 200);
    pm.dispose();
    environmentTargets.push(target);
    env.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    return target.texture;
  };
  let envDay = null, envNight = null;
  await step('Lighting…'); envDay = buildEnv(false); scene.environment = envDay;

  // layout: every seat with its stand, block, row and number
  await step('Laying out the seats…');
  const L = generateLayout();
  await step('Loading club identity and surface materials…');
  const [, surfaceLoader] = await initialAssets;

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
  buildPark(scene);

  await step('Placing ' + L.seats.length.toLocaleString() + ' seats…');
  const { mesh: seatMesh, base, updateDetail } = buildSeatMesh(L);
  scene.add(seatMesh);
  // Runs before projection for every camera, including ticket photos and cube probes.
  scene.onBeforeRender = (renderer, scene, camera) => updateDetail(camera);
  const paint = makePainter(seatMesh, base);
  const reflectionColours = [...seatMesh.userData.meshes, sky.chairMesh].map(mesh =>
    ({ attribute: mesh.instanceColor, base: mesh.instanceColor.array.slice() }));

  // Instanced meshes are culled by the bounding sphere of ONE instance at the origin in three r128, so aisles, tunnels,
  // armchairs, trusses, fins … vanished whenever the pitch centre left the view (every close camera). Draw them always.
  const environmentMaterials = new Map();
  scene.traverse(o => {
    if (o.isInstancedMesh) o.frustumCulled = false;
    for (const material of [].concat(o.material || [])) if (material.isMeshStandardMaterial) {
      if (!environmentMaterials.has(material)) {
        environmentMaterials.set(material, material.envMapIntensity);
        material.envMapIntensity *= LIGHTING.day.environment; material.dithering = true;
        addRoofOcclusion(material);
      }
    }
  });
  // The first frame uses the sky environment. Local reflections are prepared
  // after the full surface maps arrive, with the stadium already visible.
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 4000);

  // legend
  document.getElementById('leg').innerHTML =
    '<span><i style="background:#c8102e"></i>Free</span>' +
    '<span><i style="background:#c3c7cc"></i>Away Б6–Б7 (mesh fence)</span>' +
    '<span><i style="background:#a50d26"></i>Press desks А3–А4</span>' +
    '<span><i style="background:#9c9a97"></i>Taken</span>' +
    '<span><i style="background:#ff7a1a"></i>Your choice</span>' +
    `<span style="opacity:.6">${L.seats.length.toLocaleString()} seats · ${L.blocks.length} blocks · sectors А Б В Г</span>`;

  // Render the view from an arbitrary camera and return a data URL (ticket image).
  function snapshot(eye, target, fov) {
    const pos = camera.position.clone(), q = camera.quaternion.clone(), f = camera.fov;
    camera.position.copy(eye); camera.lookAt(target); camera.fov = fov; camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;          // roof is switched on for the shot
    renderer.render(scene, camera);
    renderer.shadowMap.needsUpdate = true;          // and back for the next frame
    const url = canvas.toDataURL('image/jpeg', 0.85);
    camera.position.copy(pos); camera.quaternion.copy(q); camera.fov = f; camera.updateProjectionMatrix();
    ctl.markDirty();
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
  ctl = initInteraction({ camera, canvas, L, paint, roof, boards, sky, ui, snapshot,
    onSelection: platform?.selectionChanged, onCheckout: platform?.checkout, onDirectVip: platform?.directVip,
    noIntro: !!introVideo || !Q.intro });

  let forced = true;                                // something outside the controller changed: draw once
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); forced = true;
  }
  addEventListener('resize', resize); resize();

  // ─── day / night (IPA evening visualization: the louvre band glows ЦСКА red) ───────────
  let night = false, lightingTask = null, disposed = false;
  let detailDownload = Promise.resolve(false), detailTask = null, detailComplete = false, detailState = 'loading';
  const reflectedModes = new Set();
  const detailStatus = document.getElementById('detail-status'), detailText = document.getElementById('detail-text');
  const detailRetry = document.getElementById('detail-retry');
  const nightButton = document.getElementById('night-btn');
  const lightingLoader = document.getElementById('lighting-loader');
  function applyLighting(on) {
    daySky.visible = !on; nightSky.visible = on;
    scene.environment = on ? envNight : envDay;
    const preset = LIGHTING[on ? 'night' : 'day'];
    scene.fog.color.copy(lin(preset.fog));
    lights.setNight(on);
    environmentMaterials.forEach((base, material) => { material.envMapIntensity = base * preset.environment; });
    facade.setNight(on);
    renderer.toneMappingExposure = preset.exposure;
    roof.group.getObjectByName('Roof LED lens arrays').material.emissiveIntensity = on ? 2.0 : 0.04;
  }
  function bakeReflection(bake, on) {
    if (reflectedModes.has(on)) { bake(renderer, on); return; }
    const restoreRoof = roof.opacity, restoreBoards = boards.visible, restoreLight = sky.lightIntensity;
    const colours = reflectionColours.map(({ attribute }) => attribute.array.slice());
    try {
      // Capture the physical stadium, without selection tints or a hidden roof.
      roof.setOpacity(1); boards.visible = true; sky.lightIntensity = 0;
      reflectionColours.forEach(({ attribute, base }) => { attribute.array.set(base); attribute.needsUpdate = true; });
      bake(renderer, on);
    } finally {
      // Restore synchronously before yielding: input may change the view during
      // the next paint boundary, and must not be overwritten by a stale snapshot.
      roof.setOpacity(restoreRoof); boards.visible = restoreBoards; sky.lightIntensity = restoreLight;
      reflectionColours.forEach(({ attribute }, i) => { attribute.array.set(colours[i]); attribute.needsUpdate = true; });
    }
  }
  async function switchLighting(on, background = false) {
    lightingLoader.hidden = background;
    document.getElementById('lighting-status').textContent = on ? 'Switching to night…' : 'Switching to daylight…';
    nightButton.disabled = true; nightButton.setAttribute('aria-busy', 'true');
    canvas.setAttribute('aria-busy', 'true');
    try {
      // Paint the loader before submitting expensive GPU work. Yield between
      // the cached reflection passes, and suppress ordinary renders until ready.
      await frame(); if (disposed) return false;
      if (on && !envNight) { envNight = buildEnv(true); await frame(); }
      if (disposed) return false;
      applyLighting(on);
      if (detailComplete) {
        bakeReflection(sky.bakeReflection, on);
        await frame(); if (disposed) return false;
        bakeReflection(facade.bakeReflection, on);
        reflectedModes.add(on);
      }
      await frame(); if (disposed) return false;
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
      // Keep feedback visible through presentation of the first updated view.
      await frame(); if (disposed) return false;
      night = on;
      return true;
    } catch (error) {
      console.error('Could not switch stadium lighting', error);
      if (!disposed) {
        // Restore the last completed mode; its environment/reflections are cached.
        try {
          applyLighting(night);
          if (detailComplete) {
            bakeReflection(sky.bakeReflection, night); bakeReflection(facade.bakeReflection, night); reflectedModes.add(night);
          }
        }
        catch (restoreError) { console.error('Could not restore stadium lighting', restoreError); }
        ui.toast('Could not change the lighting. Please try again.', 5000);
      }
      return false;
    } finally {
      lightingLoader.hidden = true; nightButton.disabled = disposed;
      nightButton.removeAttribute('aria-busy'); canvas.removeAttribute('aria-busy');
      nightButton.textContent = night ? '☀ Day' : '☾ Night';
      lightingTask = null;
      if (!disposed) { renderer.shadowMap.needsUpdate = true; forced = true; }
    }
  }
  function setNight(on) {
    if (disposed) return Promise.resolve(false);
    if (lightingTask) return lightingTask; // ignore repeat clicks while the switch is in flight
    if (on === night) return Promise.resolve(true);
    lightingTask = switchLighting(on);
    return lightingTask;
  }
  const toggleNight = () => setNight(!night);
  nightButton.addEventListener('click', toggleNight);
  if (/[?&]night=1/.test(location.search)) {
    await step('Preparing the night view…');
    envNight = buildEnv(true); applyLighting(true); night = true; nightButton.textContent = '☀ Day';
  }

  function finishDetails() {
    if (disposed) return Promise.resolve(false);
    if (detailTask) return detailTask;
    detailState = 'loading'; detailStatus.hidden = false; detailRetry.hidden = true;
    detailText.textContent = 'Loading surface detail…';
    detailDownload = (async () => {
      // Present the first frame before requesting the full-resolution maps.
      await frame(); if (disposed) return false;
      return surfaceLoader.upgrade(() => { forced = true; }, frame);
    })();
    detailTask = (async () => {
      detailComplete = await detailDownload;
      if (disposed) return false;
      if (lightingTask) await lightingTask;
      if (disposed) return false;
      if (!detailComplete) throw new Error('Surface detail unavailable');
      if (!reflectedModes.has(night)) {
        detailText.textContent = 'Finishing lighting…';
        lightingTask = switchLighting(night, true);
        if (!await lightingTask) throw new Error('Reflections unavailable');
      }
      if (disposed) return false;
      detailState = 'ready'; detailStatus.hidden = true; return true;
    })().catch(() => {
      if (!disposed) {
        detailState = 'partial'; detailText.textContent = 'Some detail could not load.'; detailRetry.hidden = false;
      }
      return false;
    }).finally(() => { detailTask = null; });
    return detailTask;
  }
  detailRetry.addEventListener('click', finishDetails);

  // ─── the loop: draw only when something changed (the picture is identical, the device just rests in between) ─────
  await step('Drawing the stadium…');
  let last = performance.now(), lastDraw = 0;
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (lightingTask) return;
    ctl.update(dt);
    if (!(ctl.takeDirty() || forced || now - lastDraw > 1000)) return;           // nothing new (and a refresh once a second as a safety net)
    forced = false; lastDraw = now;
    if (roof.consumeShadowChange()) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  });

  // for debugging in the console
  function dispose() {
    if (disposed) return; disposed = true; detailState = 'disposed';
    platform?.dispose();
    renderer.setAnimationLoop(null); removeEventListener('resize', resize);
    nightButton.removeEventListener('click', toggleNight);
    detailRetry.removeEventListener('click', finishDetails); detailStatus.hidden = true; surfaceLoader.dispose();
    const geometries = new Set(seatMesh.userData.lodGeometries), materials = new Set(), textures = new Set();
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      for (const material of [].concat(object.material || [])) materials.add(material);
      if (object.shadow?.map) object.shadow.map.dispose();
    });
    for (const material of materials) for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    textures.forEach(texture => texture.dispose()); materials.forEach(material => material.dispose());
    geometries.forEach(geometry => geometry.dispose());
    sky.dispose(); facade.dispose(); disposeSurfaceTextures(); environmentTargets.forEach(target => target.dispose()); renderer.dispose();
  }
  addEventListener('pagehide', event => { if (!event.persisted) dispose(); });
  const lighting = { setNight, get night() { return night; }, get busy() { return !!lightingTask; },
    get ready() { return lightingTask || Promise.resolve(true); } };
  const startup = { retry: finishDetails, get state() { return detailState; },
    get ready() { return detailTask || Promise.resolve(detailState === 'ready'); } };
  ctl.update(0); renderer.render(scene, camera);
  finishDetails();
  Object.assign(window, { __stadium: { L, scene, camera, renderer, ctl, roof, boards, sky, lighting, startup, dispose } });
  platform?.attach(ctl, L, dispose);
  if (bootEl) { bootEl.classList.add('done'); setTimeout(() => bootEl.remove(), 250); }
  // the recording plays to its end (or until it is skipped), then the live stadium shows through
  if (introVideo) { await introVideo.ended; ctl.markDirty(); await frame(); document.body.classList.remove('intro'); introVideo.finish(); }
}

main().catch(error => {
  console.error(error);
  window.stadiumStartup.fail(error);
});
