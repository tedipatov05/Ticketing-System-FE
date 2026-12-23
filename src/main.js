// ─── MAIN ───────────────────────────────────────────────────────────────────
// Renderer, scene, all modules, resize and the render loop.

import * as THREE from 'three';
import { generateLayout } from './layout.js';
import { buildBowl } from './geometry.js';
import { buildSeatMesh, makePainter } from './seats.js';
import { buildSky, addLights } from './lighting.js';
import { buildPitch, buildFacade, buildRoof, buildSkyboxes, buildScoreboard, buildPark, buildConcourseSigns } from './stadium.js';
import { initInteraction } from './interaction.js';
import { createUI } from './ticket.js';
import { initRealistic } from './realistic.js';
import { lin } from './materials.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
const lights = addLights(scene);

// image-based reflections: the glass, the louvres and the steel mirror a real sky + ground
{
  const env = new THREE.Scene(), sky = buildSky();
  sky.scale.setScalar(0.04); env.add(sky);                                    // fits inside the cube camera's range
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: lin(0x6b8452) }));
  ground.position.y = -3; env.add(ground);
  const pm = new THREE.PMREMGenerator(renderer);
  var envDay = pm.fromScene(env, 0.02, 0.1, 200).texture;
  sky.visible = false; const ns = buildSky(true); ns.scale.setScalar(0.04); env.add(ns); ground.material.color = lin(0x10140e);
  var envNight = pm.fromScene(env, 0.02, 0.1, 200).texture;
  scene.environment = envDay;
  pm.dispose();
}

// layout: every seat with its stand, block, row and number
const L = generateLayout();

// structure
scene.add(buildBowl(L));
buildPitch(scene);
const facade = buildFacade(scene);
const roof = buildRoof(scene);
const boards = buildScoreboard(roof.group);   // the screens hang from the roof and hide with it
buildPark(scene);
buildConcourseSigns(scene, L);
const sky = buildSkyboxes(scene);

// seats
const { mesh: seatMesh, base } = buildSeatMesh(L);
scene.add(seatMesh);
const paint = makePainter(seatMesh, base);

// Instanced meshes are culled by the bounding sphere of ONE instance at the origin in
// three r128, so aisles, tunnels, armchairs, trusses, fins … vanished whenever the pitch
// centre left the view (every close camera). Draw them always.
scene.traverse(o => { if (o.isInstancedMesh) o.frustumCulled = false; });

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
  const pos = camera.position.clone(), q = camera.quaternion.clone(), f = camera.fov;
  camera.position.copy(eye); camera.lookAt(target); camera.fov = fov; camera.updateProjectionMatrix();
  renderer.shadowMap.needsUpdate = true;          // roof is switched on for the shot
  renderer.render(scene, camera);
  renderer.shadowMap.needsUpdate = true;          // and back for the next frame
  const url = canvas.toDataURL('image/jpeg', 0.85);
  camera.position.copy(pos); camera.quaternion.copy(q); camera.fov = f; camera.updateProjectionMatrix();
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
ctl = initInteraction({ camera, canvas, L, paint, roof, boards, sky, ui, snapshot });

// ✨ photoreal view through Higgsfield (only shown when server.mjs has an API key)
initRealistic({
  canvas, toast: msg => ui.toast(msg),
  context: () => {
    const level = ctl.level(), dir = camera.getWorldDirection(new THREE.Vector3());
    return { level, night, view: level === 'stadium' ? (dir.y < -0.93 ? 'nadir' : 'exterior') : level,    // straight down vs. seen from outside
      clean: fn => ctl.clean(() => { renderer.render(scene, camera); return fn(); }) };
  },
});

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ─── day / night (IPA evening visualization: the louvre band glows ЦСКА red) ───────────
let night = false;
function setNight(on) {
  night = on;
  daySky.visible = !on; nightSky.visible = on;
  scene.environment = on ? envNight : envDay;
  scene.fog.color.copy(lin(on ? 0x141629 : 0xdfe7ee));
  lights.sun.intensity = on ? 0.12 : 3.1;
  lights.hemi.intensity = on ? 0.12 : 0.45;
  lights.flood.intensity = on ? 1.9 : 0;
  facade.bandMat.emissive = lin(on ? 0xd0142e : 0x000000);
  facade.bandMat.emissiveIntensity = on ? 0.85 : 0;
  renderer.toneMappingExposure = on ? 1.15 : 0.92;
  renderer.shadowMap.needsUpdate = true;
  document.getElementById('night-btn').textContent = on ? '☀ Day' : '☾ Night';
}
document.getElementById('night-btn').addEventListener('click', () => setNight(!night));
if (/[?&]night=1/.test(location.search)) setNight(true);

let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  ctl.update(dt);
  if (roof.consumeShadowChange()) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
});

// for debugging in the console
Object.assign(window, { __stadium: { L, scene, camera, renderer, ctl, roof, boards, sky } });
