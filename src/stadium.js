// ─── STADIUM ASSEMBLY ──────────────────────────────────────────────────────
// Everything that is not seats or bowl concrete, for the new „Българска армия", after the
// November 2026 photos: a continuous band of graphite horizontal louvres with rounded
// corners over a glass curtain wall (main stand: restaurant, fan shop, museum, the crest)
// or an open colonnade with steel bracing (the other sides), the big LED screen on the
// louvres outside sector Г, a profiled-metal roof on dark trusses with a red lattice
// along its back edge, the LED ribbon at the top of the stands, the 20 skyboxes, two
// corner video boards, dugouts, and Borisova Gradina park around it.

import * as THREE from 'three';
import {
  PL, PW, BHL, BHW, BCR, T1, BOWL_TOP, BOWL_DEPTH, COL, DUGOUT, DUGOUT_FRONT_Z, PLAYER_TUNNEL,
  SKY_SEG, VIP_TAKEN, N_BACK, A_SEG, CATER, VIP_LEVELS, VIP_SEAT_ROWS, VIP_CENTRAL, SKY_PER_LEVEL, isOpenSeg, STANDS,
  ROOF_DO, ROOF_DI, ROOF_YO, ROOF_YI, ROOF_LIFT, OPEN_BACK_N, AWAY_SECTION,
} from './config.js';
import { ovalPt, segLen, skyboxes, skyboxSeats } from './layout.js';
import { sweep, path, rrS, ring, beamMatrix, uSamples } from './geometry.js';
import { lin, lam, std, basic } from './materials.js';

const D = BOWL_DEPTH;
const UPV = new THREE.Vector3(0, 1, 0);
const V3 = (u, d, y) => { const p = ovalPt(u, d); return new THREE.Vector3(p.x, y, p.z); };

// the main entrance: the stepped arch in the louvre band with the crest, in the middle of the
// main stand (aerial photo, Dec 2026: the approach avenue runs straight to it)
export const ARCH_U = 6.5;
// u samples of the standard sweep strictly between a and b (b > a, may run past 8), plus both ends
function usBetween(a, b) {
  const all = uSamples(); const out = [a];
  for (let off = 0; off <= 8; off += 8) for (const u of all) { const v = u + off; if (v > a + 1e-6 && v < b - 1e-6) out.push(v); }
  out.sort((p, q) => p - q); out.push(b);
  return out;
}
// merge sweep geometries (position / normal / colour / uv / index) into one draw call
function mergeGeos(list) {
  const g = new THREE.BufferGeometry(), A = { position: [], normal: [], color: [] }, I = [];
  let base = 0;
  for (const s of list) {
    for (const k of Object.keys(A)) A[k].push(...s.attributes[k].array);
    for (const i of s.index.array) I.push(i + base);
    base += s.attributes.position.count;
  }
  for (const k of Object.keys(A)) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k], 3));
  g.setIndex(I);
  return g;
}

// u positions spaced about `spacing` metres apart along the oval at depth d
function evenUs(d, spacing) {
  const us = [];
  for (let seg = 0; seg < 8; seg++) {
    const n = Math.max(1, Math.round(segLen(seg, d) / spacing));
    for (let k = 0; k < n; k++) us.push(seg + (k + 0.5) / n);
  }
  return us;
}
function orient(M, u, d, y, sx, sy, sz, extra) {
  const p = ovalPt(u, d), q = new THREE.Quaternion().setFromAxisAngle(UPV, Math.atan2(p.nx, p.nz));
  if (extra) q.multiply(extra);
  return M.compose(new THREE.Vector3(p.x, y, p.z), q, new THREE.Vector3(sx, sy, sz));
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
  return t;
}

// Match-day artwork from the reference, displayed on physical LED cabinets.
const RIBBON_ASPECT = 8;
const RIBBON = { d: N_BACK - 0.06, bottom: BOWL_TOP - 1.5, height: 2.45, depth: 0.32 };
function matchDisplayMaterial(scoreboard = false) {
  const crest = crestTex().image;
  const texture = canvasTex(scoreboard ? 1600 : 2048, scoreboard ? 1000 : 256, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#970a24'); bg.addColorStop(0.5, '#e22136'); bg.addColorStop(1, '#950b22');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let i = -1; i < 7; i++) {
      g.fillStyle = i % 2 ? 'rgba(55,0,15,.13)' : 'rgba(255,120,130,.07)';
      g.beginPath(); g.moveTo(i * w / 5, 0); g.lineTo((i + 1) * w / 5, 0);
      g.lineTo((i + 0.2) * w / 5, h); g.lineTo((i - 0.8) * w / 5, h); g.closePath(); g.fill();
    }
    if (scoreboard) {
      g.drawImage(crest, 55, 165, 415, 415); g.drawImage(crest, w - 470, 165, 415, 415);
      // Two separate dark number panels and the white full-time clock, as photographed.
      for (const [x, digit] of [[w / 2 - 294, '3'], [w / 2 + 36, '0']]) {
        g.fillStyle = '#b09877'; g.fillRect(x - 6, 267, 264, 353);
        g.fillStyle = '#24262a'; g.fillRect(x, 273, 252, 341);
        g.fillStyle = '#f7f7f3'; g.font = '900 318px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(digit, x + 126, 461);
      }
      g.fillStyle = '#e1c093'; g.fillRect(w / 2 - 10, 405, 20, 24); g.fillRect(w / 2 - 10, 458, 20, 24);
      g.fillStyle = '#b69353'; g.fillRect(w / 2 - 202, 677, 404, 32);
      g.fillStyle = '#f8f4ef'; g.fillRect(w / 2 - 223, 724, 446, 154);
      g.fillStyle = '#a50d29'; g.font = '900 135px Arial, sans-serif'; g.fillText('90:00', w / 2, 808);
      g.fillStyle = '#d4b24e'; g.beginPath(); g.moveTo(w / 2 - 49, 64); g.lineTo(w / 2 + 49, 64);
      g.lineTo(w / 2 + 45, 154); g.lineTo(w / 2, 181); g.lineTo(w / 2 - 45, 154); g.closePath(); g.fill();
      g.fillStyle = '#20272b'; g.fillRect(w / 2 - 40, 72, 80, 65);
      g.fillStyle = '#f1d171'; g.font = 'bold 22px Arial'; g.fillText('ЛИГА', w / 2, 105);
    } else {
      g.fillStyle = 'rgba(255,237,239,.85)'; g.fillRect(0, 13, w, 4); g.fillRect(0, h - 17, w, 4);
      g.drawImage(crest, 110, 13, 230, 230);
      g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = '900 148px Arial, sans-serif';
      g.fillStyle = '#60071c'; g.fillText('ЦСКА СОФИЯ', 391, 145, 1210);
      g.fillStyle = '#ffffff'; g.fillText('ЦСКА СОФИЯ', 384, 137, 1210);
      for (const [x, y, length] of [[1650, 60, 350], [1730, 75, 318], [1600, 182, 340], [1700, 198, 348], [0, 85, 88]]) {
        g.fillStyle = 'rgba(255,232,235,.7)'; g.fillRect(x, y, length, 4);
      }
    }
    // Subtle diode pattern: the graphics remain legible once the texture is mipmapped.
    g.fillStyle = 'rgba(0,0,0,.045)';
    for (let y = 1; y < h; y += 4) for (let x = 1; x < w; x += 4) g.fillRect(x, y, 1, 1);
  });
  texture.name = scoreboard ? 'CSKA 3:0 at 90:00' : 'ЦСКА СОФИЯ ribbon artwork';
  texture.wrapS = scoreboard ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  return new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
}
function buildLedRibbon() {
  const group = new THREE.Group(); group.name = 'Stadium LED ribbon';
  const face = matchDisplayMaterial(), casing = std(0x202328, 0.76, 0.2);
  const aluminium = std(0xa9afb5, 0.42, 0.7), c = lin(0xffffff), M = new THREE.Matrix4();
  const runs = [
    { d: RIBBON.d, bottom: RIBBON.bottom, height: RIBBON.height, us: uSamples(64, A_SEG + 1, 7) },
    // Sector А has plain pale balcony fascias in the central-stand reference.
  ];
  for (const run of runs) {
    const { d, bottom: y0, height, us } = run, y1 = y0 + height, depth = RIBBON.depth;
    const shell = new THREE.Mesh(sweep(path([[d, y1], [d + depth, y1], [d + depth, y0], [d, y0]], c), { us }), casing);
    shell.name = 'Ribbon cabinet'; shell.castShadow = shell.receiveShadow = true; group.add(shell);
    const faceD = d - 0.012;
    const geo = sweep(path([[faceD, y0 + 0.04], [faceD, y1 - 0.04]], c), { us, uv: true });
    // Measure UVs on the actual outer curve. Inner-bowl lengths stretched the old graphics at every corner.
    const uv = geo.attributes.uv, repeatWidth = (height - 0.08) * RIBBON_ASPECT; let length = 0;
    for (let k = 0; k < us.length; k++) {
      if (k) { const a = ovalPt(us[k - 1], faceD), b = ovalPt(us[k], faceD); length += Math.hypot(b.x - a.x, b.z - a.z); }
      uv.setXY(k * 2, length / repeatWidth, 0); uv.setXY(k * 2 + 1, length / repeatWidth, 1);
    }
    const screen = new THREE.Mesh(geo, face); screen.name = 'Ribbon LED face'; screen.receiveShadow = true;
    screen.userData = { depth: d, height, length, repeatWidth }; group.add(screen);
    for (const y of [y0, y1]) {
      const trim = new THREE.Mesh(sweep(path([[d - 0.035, y - 0.035], [d - 0.035, y + 0.035], [d + depth, y + 0.035]], c), { us }), aluminium);
      trim.name = 'Ribbon aluminium trim'; group.add(trim);
    }
    for (const u of [us[0], us[us.length - 1]]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.065, height + 0.07, depth + 0.035), aluminium);
      orient(M, u, d + depth / 2 - 0.0175, y0 + height / 2, 1, 1, 1).decompose(cap.position, cap.quaternion, cap.scale); group.add(cap);
    }
    // Cabinet joints and short rear brackets follow the curve, without large frames across the display face.
    const joints = [], supports = [];
    for (let seg = Math.floor(us[0]); seg < us[us.length - 1]; seg++) {
      const count = Math.max(1, Math.round(segLen(seg % 8, d) / 1.28));
      for (let k = 0; k < count; k++) {
        const u = seg + k / count; joints.push(u);
        if (k % 4 === 0) supports.push(u);
      }
    }
    const seams = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, height - 0.08, 0.008), casing, joints.length);
    seams.name = 'Ribbon cabinet joints';
    joints.forEach((u, i) => seams.setMatrixAt(i, orient(M, u, d - 0.018, y0 + height / 2, 1, 1, 1)));
    const brackets = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.12, 1.45), aluminium, supports.length * 2);
    brackets.name = 'Ribbon mounting brackets';
    supports.forEach((u, i) => [y0 + 0.24, y1 - 0.24].forEach((y, j) => brackets.setMatrixAt(i * 2 + j, orient(M, u, d + depth + 0.7, y, 1, 1, 1))));
    // The brackets bolt to continuous rear rails, which meet the facade columns.
    const rearD = d + depth + 1.4;
    for (const y of [y0 + 0.24, y1 - 0.24]) {
      const rail = new THREE.Mesh(sweep(path([[rearD - 0.08, y - 0.06], [rearD - 0.08, y + 0.06],
        [rearD + 0.08, y + 0.06], [rearD + 0.08, y - 0.06], [rearD - 0.08, y - 0.06]], c), { us }), casing);
      rail.name = 'Ribbon rear mounting rail'; rail.castShadow = true; group.add(rail);
    }
    seams.instanceMatrix.needsUpdate = brackets.instanceMatrix.needsUpdate = true;
    brackets.castShadow = true; group.add(seams, brackets);
  }
  return group;
}

// The substitutes sit in a sunken bay under row one, not under a tall pitch-side canopy.
function buildDugouts() {
  const group = new THREE.Group(); group.name = 'Recessed reserve benches';
  const { bays, seatRuns, floorY, slabTop, slabThickness, backZ, coverFrontZ, floorFrontZ, stepDepth, steps } = DUGOUT;
  const concrete = std(0xd2d2ce, 0.88), fascia = std(0xbfc2c4, 0.65, 0.15);
  const soffit = std(0x64212a, 0.86), silver = std(0xb8bec1, 0.42, 0.65);
  const red = std(0xb50824, 0.65), cushion = std(0xce1230, 0.78);
  const turfTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#347039'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14000; i++) {
      const x = (i * 73.31) % w, y = (i * 29.73) % h;
      g.fillStyle = i % 2 ? 'rgba(132,157,81,.18)' : 'rgba(13,44,22,.17)';
      g.fillRect(x, y, 1, 2);
    }
  });
  turfTex.wrapS = turfTex.wrapT = THREE.RepeatWrapping;
  const turf = std(0xffffff, 1, 0, { map: turfTex });
  const box = (parent, name, x, y, z, w, h, d, material) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (material === turf) {
      // Metre-based mapping keeps the turf grain the same size on floors and stair risers.
      const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + x) * 2,
        (Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) + z : p.getY(i) + y) * 2);
    }
    const mesh = new THREE.Mesh(geo, material); mesh.name = name; mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  // Rounded racing-seat silhouette, with a separate padded centre and raised side bolsters.
  const outline = new THREE.Shape();
  outline.moveTo(-0.22, 0.38); outline.lineTo(-0.25, 0.81);
  outline.quadraticCurveTo(-0.35, 1.08, -0.28, 1.15); outline.lineTo(-0.19, 1.2);
  outline.lineTo(-0.17, 1.36); outline.quadraticCurveTo(0, 1.46, 0.17, 1.36);
  outline.lineTo(0.19, 1.2); outline.lineTo(0.28, 1.15);
  outline.quadraticCurveTo(0.35, 1.08, 0.25, 0.81); outline.lineTo(0.22, 0.38); outline.closePath();
  const back = new THREE.ExtrudeGeometry(outline, { depth: 0.11, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 2, curveSegments: 5 })
    .rotateX(-0.1).translate(0, 0, -0.16);
  const padded = (w, h, d) => new THREE.ExtrudeGeometry(rrS(w / 2, h / 2, Math.min(0.06, w / 2 - 0.003, h / 2 - 0.003)),
    { depth: d, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 2, curveSegments: 4 });
  const pan = padded(0.51, 0.54, 0.085).rotateX(-Math.PI / 2).translate(0, 0.36, 0.1);
  const centre = padded(0.32, 0.59, 0.045).translate(0, 0.79, 0.116).rotateX(-0.1).translate(0, 0, -0.16);
  const bolsters = [-1, 1].map(s => padded(0.08, 0.62, 0.09)
    .rotateZ(s * 0.09).translate(s * 0.225, 0.77, 0.1).rotateX(-0.1).translate(0, 0, -0.16));
  const armrests = [-1, 1].map(s => padded(0.065, 0.4, 0.065)
    .rotateX(-Math.PI / 2).translate(s * 0.29, 0.57, 0.06));
  const bases = [-1, 1].flatMap(s => [
    new THREE.BoxGeometry(0.045, 0.32, 0.06).translate(s * 0.19, 0.18, -0.03),
    new THREE.BoxGeometry(0.055, 0.04, 0.52).translate(s * 0.19, 0.04, 0.06),
  ]);
  const merged = parts => {
    const attributes = { position: [], normal: [] };
    for (const original of parts) {
      const geo = original.index ? original.toNonIndexed() : original;
      for (const key of Object.keys(attributes)) attributes[key].push(...geo.attributes[key].array);
    }
    const geo = new THREE.BufferGeometry();
    for (const key of Object.keys(attributes)) geo.setAttribute(key, new THREE.Float32BufferAttribute(attributes[key], 3));
    return geo;
  };
  const crest = new THREE.PlaneGeometry(0.105, 0.105).translate(0, 1.28, 0.133).rotateX(-0.1).translate(0, 0, -0.16);
  const chairParts = [
    ['Reserve bucket shells', merged([back, ...armrests]), red],
    ['Reserve seat cushions', merged([pan, centre, ...bolsters]), cushion],
    ['Reserve seat mounting frames', merged(bases), silver],
    ['Reserve seat crests', crest, std(0xffffff, 0.9, 0, { map: crestTex(), transparent: true, depthWrite: false })],
  ];
  const count = seatRuns.reduce((n, run) => n + run.count, 0), M = new THREE.Matrix4();
  for (const [name, geo, material] of chairParts) {
    const mesh = new THREE.InstancedMesh(geo, material, count); mesh.name = name;
    let index = 0;
    for (const run of seatRuns) {
      for (let i = 0; i < run.count; i++) {
        const x = run.x0 + i * (run.x1 - run.x0) / (run.count - 1);
        mesh.setMatrixAt(index++, M.makeTranslation(x, floorY, backZ + 0.43));
      }
    }
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  }
  for (const [x0, x1] of bays) {
    const bay = new THREE.Group(); bay.name = 'Sunken bench bay'; group.add(bay);
    const x = (x0 + x1) / 2, w = x1 - x0, underSlab = slabTop - slabThickness;
    box(bay, 'Recessed turf floor', x, floorY - 0.08, (backZ + floorFrontZ) / 2, w, 0.16, floorFrontZ - backZ, turf);
    box(bay, 'Dugout back wall', x, (floorY + underSlab) / 2, backZ - 0.06, w, underSlab - floorY, 0.12, concrete);
    box(bay, 'Low bench overhang', x, slabTop - slabThickness / 2, (backZ + coverFrontZ) / 2, w, slabThickness, coverFrontZ - backZ, fascia);
    box(bay, 'Burgundy bench soffit', x, underSlab - 0.008, (backZ + coverFrontZ) / 2, w - 0.08, 0.016, coverFrontZ - backZ - 0.06, soffit);
    // A shallow folded metal nose and panel joints give the continuous ledge its reference profile.
    box(bay, 'Bench canopy edge', x, slabTop - 0.02, coverFrontZ + 0.065, w + 0.08, 0.065, 0.16, fascia);
    for (let joint = x0 + 1.3; joint < x1; joint += 1.3)
      box(bay, 'Bench canopy panel joint', joint, slabTop + 0.002, (backZ + coverFrontZ) / 2, 0.008, 0.004, coverFrontZ - backZ, silver);
    const rise = -floorY / steps;
    for (let i = 0; i < steps; i++) {
      const top = floorY + (i + 1) * rise, height = top - floorY + 0.12;
      box(bay, 'Turf access step', x, top - height / 2, floorFrontZ + (i + 0.5) * stepDepth, w, height, stepDepth, turf);
    }
    for (const end of [x0, x1]) {
      box(bay, 'Below-grade retaining wall', end, floorY / 2 - 0.06, (backZ + DUGOUT_FRONT_Z) / 2, 0.12, -floorY + 0.12, DUGOUT_FRONT_Z - backZ, concrete);
      box(bay, 'Overhang end support', end, (floorY + underSlab) / 2, (backZ + coverFrontZ) / 2, 0.14, underSlab - floorY, coverFrontZ - backZ, concrete);
    }
    // White piers occupy the breaks between the team seats and the small staff group.
    for (const pier of (x < 0 ? [-8.1] : [5.0, 7.6]))
      box(bay, 'Bench support pier', pier, (floorY + underSlab) / 2, backZ + 0.25, 0.22, underSlab - floorY, 0.5, concrete);
    // Keep the spectator rail at the stand edge, behind the projecting ledge.
    const railZ = -(BHW + T1.d0), railTop = T1.y0 + 0.8;
    for (const y of [T1.y0 + 0.4, railTop]) box(bay, 'Front-row slim rail', x, y, railZ, w, 0.035, 0.035, silver);
    const posts = Math.ceil(w / 2);
    for (let i = 0; i <= posts; i++) box(bay, 'Front-row rail post', x0 + i * w / posts, (slabTop + railTop) / 2, railZ, 0.035, railTop - slabTop, 0.035, silver);
  }
  // Dashed technical-area outlines are painted on the apron, with a clear route from each bench.
  const markings = new THREE.Group(); markings.name = 'Technical area markings'; group.add(markings);
  const white = lam(0xf4f4ed), yPaint = 0.032;
  const dashed = (x0, z0, x1, z1) => {
    const length = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / length, dz = (z1 - z0) / length;
    for (let d = 0; d < length; d += 0.64) {
      const size = Math.min(0.32, length - d);
      const dash = box(markings, 'Technical-area painted dash', x0 + dx * (d + size / 2), yPaint, z0 + dz * (d + size / 2), 0.09, 0.005, size, white);
      dash.rotation.y = Math.atan2(dx, dz); dash.castShadow = false;
    }
  };
  for (const [x0, x1] of bays) {
    const left = x0 - DUGOUT.technicalMargin, right = x1 + DUGOUT.technicalMargin, front = DUGOUT.technicalFrontZ;
    dashed(left, coverFrontZ, left, front); dashed(left, front, right, front); dashed(right, front, right, coverFrontZ);
  }
  return group;
}

// Red retractable fabric tunnel on the halfway line; both ends remain open.
function buildPlayerTunnelCover() {
  const group = new THREE.Group(); group.name = 'Players retractable tunnel';
  const { halfWidth: w, backZ, frontZ, eaveY, ridgeY } = PLAYER_TUNNEL;
  const red = std(0xbe1029, 0.86, 0, { side: THREE.DoubleSide });
  const frame = std(0xc5c8ca, 0.48, 0.55), ribMat = std(0xdb3544, 0.76);
  const section = [[-w, 0.08], [-w, eaveY], [-w + 0.22, ridgeY - 0.08],
    [-0.7, ridgeY], [0.7, ridgeY], [w - 0.22, ridgeY - 0.08], [w, eaveY], [w, 0.08]];
  const positions = [], indices = [];
  for (const [x, y] of section) positions.push(x, y, backZ, x, y, frontZ);
  for (let i = 0; i < section.length - 1; i++) { const n = i * 2; indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const fabric = new THREE.Mesh(geometry, red); fabric.name = 'Red tunnel fabric'; fabric.castShadow = fabric.receiveShadow = true; group.add(fabric);
  const M = new THREE.Matrix4(), segments = Math.ceil((frontZ - backZ) / 0.7);
  for (let i = 0; i <= segments; i++) {
    const z = backZ + (frontZ - backZ) * i / segments;
    for (let j = 0; j < section.length - 1; j++) {
      const [x0, y0] = section[j], [x1, y1] = section[j + 1];
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), i === segments ? frame : ribMat);
      beamMatrix(new THREE.Vector3(x0, y0, z), new THREE.Vector3(x1, y1, z), 0.045, 0.045, M).decompose(rib.position, rib.quaternion, rib.scale);
      rib.name = 'Tunnel folding hoop'; rib.castShadow = true; group.add(rib);
    }
  }
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), std(0xffffff, 0.9, 0, { map: crestTex(), transparent: true, depthWrite: false }));
  logo.name = 'Tunnel roof crest'; logo.rotation.x = -Math.PI / 2; logo.position.set(0, ridgeY + 0.012, (backZ + frontZ) / 2); group.add(logo);
  const title = canvasTex(512, 96, (g, width, height) => {
    g.fillStyle = '#ba1127'; g.fillRect(0, 0, width, height);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 48px Arial'; g.fillText('ЦСКА', width / 2, height / 2);
  });
  const valance = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, 0.23), std(0xffffff, 0.86, 0, { map: title, side: THREE.DoubleSide }));
  valance.name = 'Tunnel front valance'; valance.position.set(0, eaveY - 0.08, frontZ + 0.026); group.add(valance);
  return group;
}

// ─── PITCH ───────────────────────────────────────────────────────────────────
export function buildPitch(scene) {
  // Fine turf fibres catch the light at seat height; a separate broad map carries mowing and paint.
  const grain = canvasTex(256, 256, (g, w, h) => {
    const random = makeRnd(1948), pixels = g.createImageData(w, h);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = 96 + Math.floor(random() * 64);
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value; pixels.data[i + 3] = 255;
    }
    g.putImageData(pixels, 0, 0);
  });
  grain.encoding = THREE.LinearEncoding; grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.repeat.set((PL + 6) / 2, (PW + 6) / 2);
  const apronGrain = grain.clone(); apronGrain.repeat.set(0.5, 0.5); apronGrain.needsUpdate = true;
  // grass apron from the pitch out to the lower-tier wall
  const apronEdge = BHW + T1.d0 + 0.05;
  const outline = rrS(BHL + T1.d0 + 0.05, apronEdge, BCR + T1.d0 + 0.05).getPoints(24), contour = [];
  // These recesses meet the apron boundary: notch the outline instead of leaving a strip behind a hole.
  outline.forEach((p, i) => {
    contour.push(p); const q = outline[(i + 1) % outline.length];
    if (Math.abs(p.y - apronEdge) < 1e-6 && Math.abs(q.y - apronEdge) < 1e-6 && p.x - q.x > 1) {
      for (const [x0, x1] of [...DUGOUT.bays].reverse()) contour.push(
        new THREE.Vector2(x1, apronEdge), new THREE.Vector2(x1, -DUGOUT_FRONT_Z),
        new THREE.Vector2(x0, -DUGOUT_FRONT_Z), new THREE.Vector2(x0, apronEdge));
    }
  });
  const apronShape = new THREE.Shape(contour);
  const apron = new THREE.Mesh(new THREE.ShapeGeometry(apronShape, 24).rotateX(-Math.PI / 2),
    std(COL.grassDark, 0.98, 0, { bumpMap: apronGrain, bumpScale: 0.009 }));
  apron.name = 'Grass apron';
  apron.position.y = 0.005; apron.receiveShadow = true; scene.add(apron);

  // pitch with mowing stripes drawn into one texture (no z-fighting strips)
  const tex = canvasTex(2048, 1365, (g, w, h) => {
    const random = makeRnd(1879), pixels = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fieldX = x / w * (PL + 6) - 3;
      const stripe = Math.floor(Math.max(0, Math.min(PL - 0.01, fieldX)) / (PL / 18));
      const broad = Math.sin(x * 0.013 + Math.sin(y * 0.009)) * 0.018 + Math.sin(y * 0.025 + x * 0.006) * 0.014;
      const shade = 1 + (stripe % 2 ? -0.055 : 0.055) + broad + (random() - 0.5) * 0.085;
      const i = (y * w + x) * 4;
      pixels.data[i] = 69 * shade; pixels.data[i + 1] = 108 * shade; pixels.data[i + 2] = 45 * shade; pixels.data[i + 3] = 255;
    }
    g.putImageData(pixels, 0, 0);
    const sx = w / (PL + 6), ox = 3 * sx, oy = 3 * sx, L = PL * sx, W = PW * sx;
    g.strokeStyle = '#edf0e7'; g.lineWidth = 0.12 * sx;
    g.strokeRect(ox, oy, L, W);
    g.beginPath(); g.moveTo(ox + L / 2, oy); g.lineTo(ox + L / 2, oy + W); g.stroke();
    g.beginPath(); g.arc(ox + L / 2, oy + W / 2, 9.15 * sx, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#f4f7f2'; g.beginPath(); g.arc(ox + L / 2, oy + W / 2, 0.3 * sx, 0, Math.PI * 2); g.fill();
    [0, 1].forEach(e => {
      const x = e ? ox + L : ox, s = e ? -1 : 1;
      g.strokeRect(e ? x - 16.5 * sx : x, oy + W / 2 - 20.16 * sx, 16.5 * sx, 40.32 * sx);
      g.strokeRect(e ? x - 5.5 * sx : x, oy + W / 2 - 9.16 * sx, 5.5 * sx, 18.32 * sx);
      g.beginPath(); g.arc(x + s * 11 * sx, oy + W / 2, 0.3 * sx, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + s * 11 * sx, oy + W / 2, 9.15 * sx, e ? Math.PI - 0.93 : -0.93, e ? Math.PI + 0.93 : 0.93); g.stroke();
    });
  });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(PL + 6, PW + 6).rotateX(-Math.PI / 2),
    std(0xffffff, 0.98, 0, { map: tex, bumpMap: grain, bumpScale: 0.009 }));
  pitch.name = 'Playing surface';
  pitch.position.y = 0.02; pitch.receiveShadow = true; scene.add(pitch);

  // Open woven goal nets: fine white cords, with grass visible through the cells.
  const postMat = std(0xeeefea, 0.48);
  const netTex = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1.5, h); g.fillRect(0, 0, w, 1.5);
  });
  netTex.encoding = THREE.LinearEncoding;
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  const netPanel = (width, height) => {
    const map = netTex.clone(); map.repeat.set(width / 0.12, height / 0.12); map.needsUpdate = true;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), std(0xffffff, 0.9, 0,
      { alphaMap: map, transparent: true, alphaTest: 0.06, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    mesh.name = 'Woven goal net'; mesh.receiveShadow = true; return mesh;
  };
  [-1, 1].forEach(s => {
    const gx = s * PL / 2, g = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 7.44, 16).rotateX(Math.PI / 2), postMat);
    bar.position.set(gx, 2.44, 0); bar.castShadow = true; g.add(bar);
    [-3.66, 3.66].forEach(z => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.44, 16), postMat);
      p.position.set(gx, 1.22, z); p.castShadow = true; g.add(p);
      const side = netPanel(2, 2.44); side.position.set(gx + s, 1.22, z); g.add(side);
    });
    const back = netPanel(7.32, 2.44); back.position.set(gx + s * 2, 1.22, 0); back.rotation.y = Math.PI / 2; g.add(back);
    const top = netPanel(2, 7.32); top.rotation.x = -Math.PI / 2; top.position.set(gx + s, 2.44, 0); g.add(top);
    scene.add(g);
  });

  // LED advertising boards around the pitch, ЦСКА red
  const ad = canvasTex(1024, 64, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#d0142e'); gr.addColorStop(1, '#8a0c1d');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.font = '900 40px Arial Black, Arial, sans-serif'; g.textBaseline = 'middle';
    g.fillText('★ ЦСКА СОФИЯ', 30, h / 2 + 2); g.fillText('★ ЦСКА 1948', 560, h / 2 + 2);
  });
  ad.wrapS = THREE.RepeatWrapping;
  // Sector А has open technical areas, so its advertising stops outside the benches and tunnel.
  const end = (PL + 6) / 2, clear = DUGOUT.bays[1][1] + DUGOUT.technicalMargin + 1;
  // The photographed Г / А corner has exposed white pitch walls and access stairs.
  const boards = [[-(end + clear) / 2, -(PW / 2 + 4.2), end - clear, 0],
    [0, PW / 2 + 4.2, PL + 6, Math.PI], [PL / 2 + 4.5, 21.5, 29, -Math.PI / 2], [-(PL / 2 + 4.5), 0, PW + 4, Math.PI / 2]];
  for (const [x, z, len, ry] of boards) {
    const t = ad.clone(); t.needsUpdate = true; t.repeat.set(len / 26, 1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, 0.2), [lam(0x222222), lam(0x222222), lam(0x222222), lam(0x222222), new THREE.MeshBasicMaterial({ map: t }), lam(0x222222)]);
    m.name = 'Pitch advertising board'; m.position.set(x, 0.45, z); m.rotation.y = ry; m.castShadow = true; scene.add(m);
  }

  // "ГОСТИ · AWAY" sign on the pitch wall in front of the away section (Б6–Б7)
  {
    const uA = AWAY_SECTION.seg + (AWAY_SECTION.start + 0.88) / 2;
    const t = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#2a2c33'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 40px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ГОСТИ  ·  AWAY', w / 2, h / 2 + 2); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.1), new THREE.MeshBasicMaterial({ map: t }));
    const p = ovalPt(uA, T1.d0 - 0.03), q = new THREE.Quaternion().setFromAxisAngle(UPV, Math.atan2(-p.nx, -p.nz));
    m.position.set(p.x, T1.y0 * 0.55, p.z); m.quaternion.copy(q); scene.add(m);
  }

  scene.add(buildDugouts());
  scene.add(buildPlayerTunnelCover());

  scene.add(buildLedRibbon());
}

// ─── FACADE (graphite louvre band, glass curtain wall / open colonnade) ─────────────
const LB = 6.0;                                      // underside of the louvre band (m) — aerial photo: ~¼ of the facade height
const inUs = (u, from, count) => { const k = ((u - from) % 8 + 8) % 8; return k < count; };

function crestTex(bg) {
  return canvasTex(512, 512, (g, w, h) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    const cx = w / 2, cy = h * 0.56, R = w * 0.3;
    g.fillStyle = '#d4a84a';                                           // three gold stars
    for (const [x, y] of [[cx - 60, cy - R - 45], [cx, cy - R - 62], [cx + 60, cy - R - 45]]) star(g, x, y, 22, 9);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c9a24a'; g.lineWidth = 10; g.beginPath(); g.arc(cx, cy, R - 14, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#d0142e'; star(g, cx, cy - 8, R * 0.62, R * 0.25);
    g.fillStyle = '#d0142e'; g.font = '900 44px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('ЦСКА', cx, cy + R * 0.78);
  });
}
function star(g, x, y, ro, ri) {
  g.beginPath();
  for (let k = 0; k < 10; k++) { const r = k % 2 ? ri : ro, a = -Math.PI / 2 + k * Math.PI / 5; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.closePath(); g.fill();
}

export function buildFacade(scene) {
  const M = new THREE.Matrix4();
  const dk = lin(COL.facade), cL = lin(COL.louvre), cLit = lin(COL.louvreLit);

  // the wall behind the louvres + the deck between the stand and the facade
  const wall = new THREE.Mesh(sweep([
    ...path([[D + 6.4, LB - 0.25], [N_BACK, LB - 0.25]], lin(0x55575c)),          // canopy soffit + concourse ceiling
  ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 }));
  wall.castShadow = wall.receiveShadow = true; scene.add(wall);
  // the back wall up to the roof — everywhere but sector Г, whose back is open (photo)
  scene.add(new THREE.Mesh(sweep(path([[D + 3, BOWL_TOP], [D + 3, ROOF_YO - 0.3], [D + 3.3, ROOF_YO - 0.3]], [lin(0x2f3136), dk]), { us: uSamples(28, OPEN_BACK_N, 8 - OPEN_BACK_N) }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 })));
  // the open back of Г and В: concrete columns from the concourse roof to the roof, ~7 m apart, just behind the parapet
  {
    const dC = N_BACK + 1.6, yR = ROOF_YO - 0.5 + (ROOF_YI - ROOF_YO) * (ROOF_DO - dC) / (ROOF_DO - ROOF_DI);
    const cu = evenUs(dC, 7).filter(u => u < OPEN_BACK_N);
    const cc = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, yR - LB, 0.75), std(0xb9b6ae, 0.85), cu.length);
    cu.forEach((u, i) => cc.setMatrixAt(i, orient(M, u, dC, (LB + yR) / 2, 1, 1, 1)));
    cc.instanceMatrix.needsUpdate = true; cc.castShadow = true; scene.add(cc);
    // a white edge beam along the back of the roof, carried by the columns
    scene.add(new THREE.Mesh(sweep(path([[dC - 0.5, yR - 0.9], [dC - 0.5, yR], [dC + 0.5, yR]], lin(0xe9e8e4)), { us: uSamples(28, 0, OPEN_BACK_N) }),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
  }
  // dark wall well behind the blades on the plain sides (the main stand gets glass, below)
  scene.add(new THREE.Mesh(sweep(path([[D + 3.3, ROOF_YO - 0.3], [D + 3.3, LB]], lin(0x2b2d31)), { us: uSamples(28, OPEN_BACK_N, 6 - OPEN_BACK_N) }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 })));
  // behind the glass (main stand + its corners): the lit ground-floor wall
  scene.add(new THREE.Mesh(sweep(path([[D + 1.2, LB - 0.25], [D + 1.2, 0]], lin(0xd8d2c6)), { us: uSamples(28, SKY_SEG - 1, 3) }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
  // the other sides: an open concourse under the sloping underside of the stand, seen
  // through the colonnade (photo behind sector Г) — floor, raked soffit, lit back wall
  const yU = T1.yEnd - 1.0;
  const conc = sweep([
    { a: [8, 0.03], b: [D + 3.6, 0.03], c: lin(0x9a968e) },                       // concourse floor (faces up)
    { a: [N_BACK, yU], b: [N_BACK, LB - 0.25], c: lin(0x8b8780) },              // step down to the ceiling
    { a: [N_BACK, yU], b: [8, 2.6], c: lin(0xc9c4ba) },                         // raked underside of the seating
    { a: [8, 2.6], b: [8, 0.03], c: lin(0xe4dccd) },                            // lit back wall: kiosks, toilets
  ], { us: uSamples(28, 0, 5) });
  scene.add(new THREE.Mesh(conc, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
  const lu = evenUs(15, 5).filter(u => inUs(u, 0, 5)), clamp01 = t => Math.max(0, Math.min(1, t));
  const cl = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.06, 0.3), new THREE.MeshBasicMaterial({ color: lin(0xf6f1e4) }), lu.length * 2);
  lu.forEach((u, i) => [12, 18].forEach((d, j) => cl.setMatrixAt(i * 2 + j, orient(M, u, d, 2.6 + (yU - 2.6) * clamp01((d - 8) / (N_BACK - 8)) - 0.08, 1, 1, 1))));
  cl.instanceMatrix.needsUpdate = true; scene.add(cl);

  // the louvre band (aerial photo, Dec 2026): a pixel MOSAIC of rounded blades in champagne,
  // gold, warm grey and dark bronze, in panels ~3 m wide × 2 blades tall, darker towards the
  // bottom; a section that rises almost straight from the canopy and curves back to the roof,
  // over a dark steel grid and a sloped louvred soffit — and a shallow STEPPED arch cut out of
  // it over the main-stand glass, with the crest in the middle
  const yTop = ROOF_YO + 1.4, H = yTop - LB, bandD = y => D + 6.3 - 2.6 * Math.pow(Math.max(0, (y - LB) / H), 2.2);
  const AU = ARCH_U, AH = 4.5, AW0 = 46, AW1 = 20, ASTEP = 1.0;          // arch: rise, half-width at the foot / top (m)
  const aLen = segLen(A_SEG, D + 5);
  const archM = h => h >= AH ? 0 : AW0 - (AW0 - AW1) * Math.floor(Math.max(0, h) / ASTEP) * ASTEP / (AH - ASTEP);   // stepped half-width
  const archHalf = y => archM(y - LB) / aLen;
  const inArchAt = (u, y) => { const du = Math.abs(u - AU); return Math.min(du, 8 - du) < archHalf(y); };
  const bandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.55 });
  const PAL = [0xd2c29c, 0xbba673, 0xa08a5c, 0x9a948a, 0x7a6a52, 0x54493a].map(lin);
  const shade = (c, f) => c.clone().multiplyScalar(f);
  // panel columns: fixed u boundaries so panels line up vertically all round
  const PU = []; for (let seg = 0; seg < 8; seg++) { const n = Math.max(1, Math.round(segLen(seg, D + 5) / 3)); for (let k = 0; k < n; k++) PU.push(seg + k / n); } PU.push(8);
  const rnd = (() => { let z = 4242; return () => (z = (z * 16807) % 2147483647) / 2147483647; })();
  const cellCol = new Map(), colOf = (ci, ri, t) => {                      // ri: band cell row, t: 0 bottom … 1 top
    const key = ci * 100 + ri; if (cellCol.has(key)) return cellCol.get(key);
    const wave = 0.5 + 0.5 * Math.sin(ci * 0.21 + ri * 0.9) * Math.cos(ci * 0.057);
    const v = Math.max(0, Math.min(0.999, 0.15 + 0.55 * t + 0.25 * wave + 0.45 * (rnd() - 0.5)));   // 1 = light
    const c = PAL[5 - Math.floor(v * 6)]; cellCol.set(key, c); return c;
  };
  const geos = [], bladeEdges = (dc, y, w, c, cd) => [
    { a: [dc - w, y], b: [dc, y + 0.09], c }, { a: [dc, y + 0.09], b: [dc + w, y], c },
    { a: [dc + w, y], b: [dc, y - 0.09], c: cd }, { a: [dc, y - 0.09], b: [dc - w, y], c: cd }];
  let row = 0;
  for (let y = LB + 0.3; y < yTop; y += 0.5, row++) {
    const ri = Math.floor(row / 2), t = (y - LB) / H;
    for (let ci = 0; ci + 1 < PU.length; ci++) {
      const u0 = PU[ci], u1 = PU[ci + 1];
      if (inArchAt((u0 + u1) / 2, y)) continue;
      const c = colOf(ci, ri, t);
      geos.push(sweep(bladeEdges(bandD(y) - 0.45, y, 0.45, c, shade(c, 0.55)), { us: usBetween(u0, u1) }));
    }
  }
  const s0 = [D + 3.7, LB - 0.5], s1 = [bandD(LB) - 0.45, LB + 0.35];        // sloped soffit line, meeting the glass high up
  const soffitUs = [[AU + archHalf(LB), AU + 8 - archHalf(LB)]];
  for (let k = 1; k < 7; k++) { const t = k / 7, c = lin(0x6d6050);
    for (const [a, b] of soffitUs) geos.push(sweep(bladeEdges(s0[0] + (s1[0] - s0[0]) * t, s0[1] + (s1[1] - s0[1]) * t, 0.3, c, shade(c, 0.6)), { us: usBetween(a, b) })); }
  // the stepped edge of the arch: thin dark reveals closing each step, so the cut reads clean
  const stepG = [];
  for (let h = 0; h < AH; h += ASTEP) for (const sd of [-1, 1]) {
    const u = AU + sd * archM(h) / aLen, y0 = LB + h, y1 = Math.min(LB + h + ASTEP, yTop);
    stepG.push([V3(u, bandD(y0) - 0.9, y0 + 0.05), V3(u, bandD(y1) - 0.9, y1 - 0.05)]);
  }
  const louv = new THREE.Mesh(mergeGeos(geos), bandMat);
  louv.castShadow = true; louv.receiveShadow = true; scene.add(louv);
  // steel grid behind the blades: horizontal rails following the curve + vertical posts + canopy brackets
  const RE = [];
  for (let y = LB + 1.0; y < yTop - 0.4; y += 1.6) RE.push({ a: [bandD(y) - 1.25, y + 0.08], b: [bandD(y) - 1.25, y - 0.08], c: lin(0x1d1f23) });
  scene.add(new THREE.Mesh(sweep(RE), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide })));
  const posts = evenUs(D + 4.6, 5.5), pb = [];
  for (const u of posts) {
    for (let y = LB; y < yTop - 0.5; y += 1.2) { if (inArchAt(u, y + 0.6)) continue;
      pb.push([V3(u, bandD(y) - 1.3, y), V3(u, bandD(y + 1.2) - 1.3, Math.min(yTop - 0.3, y + 1.2)), 0.22]); }
    if (inArchAt(u, LB)) continue;
    pb.push([V3(u, s0[0], s0[1]), V3(u, s1[0] + 0.2, s1[1] - 0.3), 0.18]);                 // canopy bracket
    pb.push([V3(u, D + 3.4, LB - 0.3), V3(u, s1[0] + 0.2, LB - 0.1), 0.16]);
  }
  for (const [p, q] of stepG) pb.push([p, q, 0.5]);
  const post = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0x1c1e22, 0.5, 0.5), pb.length);
  pb.forEach(([p, q, w], i) => post.setMatrixAt(i, beamMatrix(p, q, w, w, M)));
  post.instanceMatrix.needsUpdate = true; post.castShadow = true; scene.add(post);


  // ground floor of the main stand (sector А + its corners): glass curtain wall
  const grid = canvasTex(256, 256, (g, w, h) => {                   // sky-and-trees reflection tint
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#a9c8e6'); gr.addColorStop(0.6, '#6f93b6'); gr.addColorStop(1, '#46617a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  grid.wrapS = THREE.RepeatWrapping;
  const glassMat = new THREE.MeshStandardMaterial({ map: grid, color: lin(0xc6d6e6), roughness: 0.03, metalness: 0.8, envMapIntensity: 1.5, transparent: true, opacity: 0.62 });
  const glassG = sweep(path([[D + 3.6, LB - 0.25], [D + 3.6, 0]], lin(0xffffff)).map(e => ({ ...e, uvScale: 3.2 })), { us: uSamples(28, SKY_SEG - 1, 3), uv: true });
  scene.add(new THREE.Mesh(glassG, glassMat));
  const upG = sweep(path([[D + 3.35, ROOF_YO - 0.4], [D + 3.35, LB - 0.25]], lin(0xffffff)).map(e => ({ ...e, uvScale: 3.2 })), { us: uSamples(28, SKY_SEG - 1, 3), uv: true });
  scene.add(new THREE.Mesh(upG, new THREE.MeshStandardMaterial({ map: grid, color: lin(0x9fb4c8), roughness: 0.03, metalness: 0.85, envMapIntensity: 1.4 })));   // glass behind the louvres

  // inside the glass: the lit restaurant, museum and fan shop on two floors
  const inF = 4.6, inUsr = uSamples(28, SKY_SEG - 1, 3);
  scene.add(new THREE.Mesh(sweep([
    { a: [D + 1.2, 0.03], b: [D + 3.55, 0.03], c: lin(0x8c8780) },                  // ground-floor floor
    { a: [D + 3.4, inF], b: [D + 3.4, inF - 0.45], c: lin(0x2a2c30) },              // first-floor slab edge
    { a: [D + 3.4, inF - 0.45], b: [D + 1.2, inF - 0.45], c: lin(0xe9e2d4) },       // ground-floor ceiling
    { a: [D + 1.2, inF], b: [D + 3.4, inF], c: lin(0x9a948c) },                     // first-floor floor
  ], { us: inUsr }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
  const cu = evenUs(D + 2.4, 3).filter(u => inUs(u, SKY_SEG - 1, 3) && !isOpenSeg(Math.floor(u)));
  const cl2 = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.06, 0.5), new THREE.MeshBasicMaterial({ color: lin(0xffe7bf) }), cu.length * 2);
  cu.forEach((u, i) => { cl2.setMatrixAt(i * 2, orient(M, u, D + 2.4, inF - 0.5, 1, 1, 1)); cl2.setMatrixAt(i * 2 + 1, orient(M, u, D + 2.4, LB - 0.35, 1, 1, 1)); });
  cl2.instanceMatrix.needsUpdate = true; scene.add(cl2);
  // restaurant tables + chairs behind the glass (left part, under "RESTAURANT THE ARMY")
  const tbU = evenUs(D + 2.3, 2.4).filter(u => u > SKY_SEG + 0.18 && u < SKY_SEG + 0.42);
  const tb = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.45, 0.75, 10), std(0x6b4a30, 0.6), tbU.length);
  const ch = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.8, 0.5), std(0xd9cfc0, 0.7), tbU.length * 2);
  tbU.forEach((u, i) => { tb.setMatrixAt(i, orient(M, u, D + 2.3, 0.38, 1, 1, 1)); [-0.75, 0.75].forEach((o, j) => ch.setMatrixAt(i * 2 + j, orient(M, u, D + 2.3 + o, 0.4, 1, 1, 1))); });
  tb.instanceMatrix.needsUpdate = ch.instanceMatrix.needsUpdate = true; scene.add(tb, ch);
  // fan-shop shelves (right part, under "FAN SHOP | MUSEUM")
  const shU2 = evenUs(D + 1.8, 2.2).filter(u => u > SKY_SEG + 0.52 && u < SKY_SEG + 0.7);
  const shf = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 2.0, 0.5), std(0xc8102e, 0.6), shU2.length);
  shU2.forEach((u, i) => shf.setMatrixAt(i, orient(M, u, D + 1.6, 1.0, 1, 1, 1)));
  shf.instanceMatrix.needsUpdate = true; scene.add(shf);

  // mullions every 1.6 m, two transoms, and glazed double doors
  const gu = evenUs(D + 3.55, 2.4).filter(u => inUs(u, SKY_SEG - 1, 3));
  const mul = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1, 0.14), std(0x16181b, 0.4, 0.6), gu.length * 2);
  gu.forEach((u, i) => {
    mul.setMatrixAt(i * 2, orient(M, u, D + 3.53, (LB - 0.25) / 2, 1, LB - 0.25, 1));
    mul.setMatrixAt(i * 2 + 1, orient(M, u, D + 3.3, (LB + ROOF_YO) / 2, 1, ROOF_YO - LB, 1));     // continuing behind the louvres
  });
  mul.instanceMatrix.needsUpdate = true; scene.add(mul);
  const trans = [0.35, 2.95, inF - 0.2, LB - 0.3].map(y => ({ a: [D + 3.5, y + 0.1], b: [D + 3.5, y - 0.04], c: lin(0x16181b) }))
    .concat([LB + 1.6, LB + 3.4, LB + 5.2, LB + 7.0, LB + 8.8].filter(y => y < ROOF_YO - 0.5).map(y => ({ a: [D + 3.28, y + 0.08], b: [D + 3.28, y - 0.04], c: lin(0x16181b) })));
  scene.add(new THREE.Mesh(sweep(trans, { us: uSamples(28, SKY_SEG - 1, 3) }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.6 })));
  // recessed dark entrance portals with glazed double doors (photos)
  const du = [0.12, 0.31, 0.45, 0.6, 0.74, 0.9].map(f => SKY_SEG + f);
  const portal = new THREE.InstancedMesh(new THREE.BoxGeometry(2.8, 3.0, 1.0), basic(0x0c0e11), du.length);
  const dGlass = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 2.6, 0.05), new THREE.MeshStandardMaterial({ color: lin(0x6f8aa3), roughness: 0.05, metalness: 0.7 }), du.length);
  du.forEach((u, i) => { portal.setMatrixAt(i, orient(M, u, D + 3.2, 1.5, 1, 1, 1)); dGlass.setMatrixAt(i, orient(M, u, D + 3.72, 1.3, 1, 1, 1)); });
  portal.instanceMatrix.needsUpdate = dGlass.instanceMatrix.needsUpdate = true; scene.add(portal, dGlass);

  // the crest and the signs on the glass
  const crestFace = canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2, cy = h / 2, R = w * 0.48;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c9a24a'; g.lineWidth = 16; g.beginPath(); g.arc(cx, cy, R - 30, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#d0142e'; star(g, cx, cy - 14, R * 0.55, R * 0.22);
    g.font = '900 64px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('ЦСКА', cx, cy + R * 0.72);
  });
  const crest = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.6, 48).rotateX(Math.PI / 2).rotateZ(Math.PI / 2),
    [std(0xc8102e, 0.4, 0.2), new THREE.MeshBasicMaterial({ map: crestFace }), std(0xc8102e, 0.4, 0.2)]);
  orient(M, AU, D + 3.95, LB + 1.7, 1, 1, 1).decompose(crest.position, crest.quaternion, crest.scale); scene.add(crest);   // high on the glass, under the canopy (photo)
  const starShape = new THREE.Shape(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 0.22 : 0.55, a = Math.PI / 2 + k * Math.PI / 5; k ? starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.15, bevelEnabled: false }), gold = std(0xd4a84a, 0.3, 0.8);
  [-1.1, 0, 1.1].forEach((off, k) => {
    const st = new THREE.Mesh(starGeo, gold);
    orient(M, AU + off / segLen(SKY_SEG, D), D + 3.95, LB + 3.75 + (k === 1 ? 0.25 : 0), 1, 1, 1).decompose(st.position, st.quaternion, st.scale); scene.add(st);
  });
  const signs = [['RESTAURANT', 'THE ARMY', 0.3], ['FAN SHOP | ', 'MUSEUM', 0.6], ['SOUVENIR', 'SHOP', 0.74]];
  for (const [a, b, f] of signs) {
    const t = canvasTex(512, 64, (g, w, h) => { g.font = '900 40px Arial Black, Arial, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(a, 6, h / 2); const wa = g.measureText(a + ' ').width; g.fillStyle = '#e0142e'; g.fillText(b, 6 + wa, h / 2); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 1.2), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    orient(M, SKY_SEG + f, D + 3.66, 3.75, 1, 1, 1).decompose(m.position, m.quaternion, m.scale); scene.add(m);
  }

  // vehicle gates for team buses and ambulances in the two corners beside the main stand
  for (const seg of [0, 1, 2, 3, 4, 5, 6, 7].filter(isOpenSeg)) {
    const gate = new THREE.Mesh(new THREE.BoxGeometry(8, 5.4, 0.5), basic(0x0b0c10));
    orient(M, seg + 0.5, D + 3.75, 2.7, 1, 1, 1).decompose(gate.position, gate.quaternion, gate.scale); scene.add(gate);
    const head = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 0.7), std(COL.rim, 0.6));
    orient(M, seg + 0.5, D + 3.8, 5.7, 1, 1, 1).decompose(head.position, head.quaternion, head.scale); scene.add(head);
  }

  // the other sides: open colonnade — concrete columns, steel X-bracing, mesh fence
  const cols = evenUs(D + 3.9, 7.5).filter(u => inUs(u, 0, 5));
  const col = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, LB - 0.25, 0.8), std(0x8d8a84, 0.9), cols.length);
  cols.forEach((u, i) => col.setMatrixAt(i, orient(M, u, D + 3.9, (LB - 0.25) / 2, 1, 1, 1)));
  col.instanceMatrix.needsUpdate = true; col.castShadow = true; scene.add(col);
  const br = [];
  for (let i = 0; i + 1 < cols.length; i += 2) {
    const a = cols[i], b = cols[i + 1];
    if (Math.abs(b - a) > 0.5) continue;
    br.push([V3(a, D + 3.7, 0.6), V3(b, D + 3.7, LB - 0.8)], [V3(b, D + 3.7, 0.6), V3(a, D + 3.7, LB - 0.8)]);
  }
  const brace = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0x3b3d42, 0.5, 0.6), br.length);
  br.forEach(([p, q], i) => brace.setMatrixAt(i, beamMatrix(p, q, 0.22, 0.22, M)));
  brace.instanceMatrix.needsUpdate = true; scene.add(brace);
  const fpU = evenUs(D + 3.3, 2.5).filter(u => inUs(u, 0, 5));
  const fp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 3.5, 0.08), std(0xa7abb0, 0.4, 0.8), fpU.length);
  fpU.forEach((u, i) => fp.setMatrixAt(i, orient(M, u, D + 3.3, 1.75, 1, 1, 1)));
  fp.instanceMatrix.needsUpdate = true; scene.add(fp);
  scene.add(new THREE.Mesh(sweep([{ a: [D + 3.3, 3.5], b: [D + 3.3, 3.38], c: lin(0xa7abb0) }, { a: [D + 3.3, 0.12], b: [D + 3.3, 0.0], c: lin(0xa7abb0) }], { us: uSamples(28, 0, 5) }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.8, side: THREE.DoubleSide })));
  const fence = sweep(path([[D + 3.3, 3.4], [D + 3.3, 0]], lin(0xb9bcc0)), { us: uSamples(28, 0, 5) });
  scene.add(new THREE.Mesh(fence, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.35, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide, depthWrite: false })));

  // numbered entrance gates in the fence (photo: red plates "18", "19")
  const gp = evenUs(D + 3.25, 15).filter(u => inUs(u, 0, 5));
  gp.forEach((u, i) => {
    const t = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#d0142e'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 72px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), w / 2, h / 2 + 4); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: t }));
    orient(M, u, D + 3.2, 3.9, 1, 1, 1).decompose(m.position, m.quaternion, m.scale); scene.add(m);
  });

  // the large LED screen on the louvres outside sector Г (away games shown for free)
  const scr = crestTex('#e8121f');
  const frame = lam(0x111216);
  const big = new THREE.Mesh(new THREE.BoxGeometry(13, 9.5, 0.7), [frame, frame, frame, frame, new THREE.MeshBasicMaterial({ map: scr }), frame]);
  orient(M, 0.5, D + 6.6, LB + 5.2, 1, 1, 1).decompose(big.position, big.quaternion, big.scale);   // +z face points out
  big.castShadow = true; scene.add(big);
  return { bandMat };
}

// ─── ROOF (white membrane on radial steel trusses, open in the middle) ──────────
// Returns setOpacity(o): the views from the sky hide the roof like the guide's
// "noroof" cameras, the close views bring it back.
export function buildRoof(scene) {
  const grp = new THREE.Group();
  const cW = lin(COL.roof), cU = lin(COL.roofUnder);
  // the inner ~45 % of the roof is translucent panels (photo from Г18: bright from below, sky through
  // them); the outer part is the opaque deck
  const DT = ROOF_DI + 0.45 * (ROOF_DO - ROOF_DI), YT = ROOF_YI + (ROOF_YO - ROOF_YI) * (DT - ROOF_DI) / (ROOF_DO - ROOF_DI);
  const memb = sweep([
    { a: [DT, YT], b: [ROOF_DO, ROOF_YO], c: cW, uvScale: 0.5 },                      // top (normal up)
    { a: [ROOF_DO, ROOF_YO], b: [ROOF_DO, ROOF_YO - 0.5], c: cW, uvScale: 0.5 },      // outer lip
    { a: [ROOF_DO, ROOF_YO - 0.5], b: [DT, YT - 0.5], c: cU, uvScale: 0.5 },          // underside (normal down)
  ], { uv: true });
  const transl = new THREE.Mesh(sweep([{ a: [ROOF_DI, ROOF_YI - 0.25], b: [DT, YT - 0.25], c: lin(0xeef3f7) }]),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
  transl.material.userData.baseOpacity = 0.45; grp.add(transl);
  // profiled metal: fine ribs running from the facade to the inner edge
  const ribs = canvasTex(64, 8, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#b9bbbe'; g.fillRect(0, 0, w * 0.18, h); g.fillStyle = '#e3e4e6'; g.fillRect(w * 0.5, 0, w * 0.12, h); });
  ribs.wrapS = THREE.RepeatWrapping;
  const membMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: ribs, roughness: 0.68, metalness: 0.12 });
  const membrane = new THREE.Mesh(memb, membMat);
  membrane.castShadow = true; membrane.receiveShadow = true; grp.add(membrane);

  // inner tension ring + a row of lights under it
  const steelMat = std(COL.steel, 0.45, 0.6);
  const cS = lin(COL.steel);
  const innerRing = new THREE.Mesh(sweep(path([[ROOF_DI + 1.2, ROOF_YI - 1.6], [ROOF_DI - 0.3, ROOF_YI - 1.6], [ROOF_DI - 0.3, ROOF_YI + 0.3], [ROOF_DI + 0.4, ROOF_YI + 0.3]], cS)),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6 }));
  innerRing.castShadow = true; grp.add(innerRing);
  // the red trim line along the inner edge of the roof
  grp.add(new THREE.Mesh(sweep(path([[ROOF_DI - 0.32, ROOF_YI - 0.25], [ROOF_DI - 0.32, ROOF_YI + 0.05]], lin(COL.roofTruss))), new THREE.MeshBasicMaterial({ vertexColors: true })));
  // the red steel lattice along the back of the roof, seen from inside above the stands
  {
    const dL = D + 2.4, y0 = BOWL_TOP + 2.9, y1 = ROOF_YO - 0.9, cR = lin(COL.roofTruss);
    for (const y of [y0, y1]) grp.add(new THREE.Mesh(sweep(path([[dL, y - 0.2], [dL, y + 0.2], [dL + 0.3, y + 0.2]], cR), { us: uSamples(28, OPEN_BACK_N, 8 - OPEN_BACK_N) }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.4 })));
    const du = evenUs(dL, 2.6).filter(u => u >= OPEN_BACK_N), lb = [];   // not over Г / В: open back (photos)
    du.forEach((u, i) => { const n = du[(i + 1) % du.length]; if (Math.abs(n - u) > 0.5) return; lb.push([V3(u, dL, i % 2 ? y0 : y1), V3(n, dL, i % 2 ? y1 : y0)]); });
    const lat = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(COL.roofTruss, 0.45, 0.4), lb.length);
    const MM = new THREE.Matrix4(); lb.forEach(([p, q], i) => lat.setMatrixAt(i, beamMatrix(p, q, 0.16, 0.16, MM)));
    lat.instanceMatrix.needsUpdate = true; grp.add(lat);
  }
  const lu = evenUs(ROOF_DI + 0.4, 3.2), M = new THREE.Matrix4();
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.25, 0.5), new THREE.MeshBasicMaterial({ color: 0xfffbe8 }), lu.length);
  lu.forEach((u, i) => lamps.setMatrixAt(i, orient(M, u, ROOF_DI + 0.4, ROOF_YI - 1.75, 1, 1, 1)));
  lamps.instanceMatrix.needsUpdate = true; grp.add(lamps);
  // hanging speaker clusters under the roof, a little behind the inner edge (photos)
  const spU = evenUs(ROOF_DI + 5, 14);
  const spk = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 1.2, 0.7), std(0x1a1b1e, 0.7, 0.2), spU.length);
  spU.forEach((u, i) => spk.setMatrixAt(i, orient(M, u, ROOF_DI + 5, ROOF_YI - 2.9, 1, 1, 1, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.35))));
  spk.instanceMatrix.needsUpdate = true; grp.add(spk);

  // radial trusses: top chord, bottom chord and a zig-zag of diagonals
  const tu = evenUs((ROOF_DO + ROOF_DI) / 2, 8.5), beams = [];
  const yTop = d => ROOF_YI + (ROOF_YO - ROOF_YI) * (d - ROOF_DI) / (ROOF_DO - ROOF_DI) - 0.6;
  const yBot = d => yTop(d) - (0.8 + 3.6 * (d - ROOF_DI) / (ROOF_DO - ROOF_DI));
  for (const u of tu) {
    beams.push([V3(u, ROOF_DO, yTop(ROOF_DO)), V3(u, ROOF_DI, yTop(ROOF_DI)), 0.45]);
    beams.push([V3(u, ROOF_DO - 1, yBot(ROOF_DO - 1)), V3(u, ROOF_DI + 1, yBot(ROOF_DI + 1)), 0.4]);
    const NP = 7;
    for (let k = 0; k < NP; k++) {
      const da = ROOF_DO - 1 - (ROOF_DO - ROOF_DI - 2) * k / NP, db = ROOF_DO - 1 - (ROOF_DO - ROOF_DI - 2) * (k + 1) / NP;
      beams.push([V3(u, da, k % 2 ? yTop(da) : yBot(da)), V3(u, db, k % 2 ? yBot(db) : yTop(db)), 0.22]);
    }
  }
  const tr = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steelMat, beams.length);
  beams.forEach(([p, q, w], i) => tr.setMatrixAt(i, beamMatrix(p, q, w, w, M)));
  tr.instanceMatrix.needsUpdate = true; tr.castShadow = true; grp.add(tr);

  // ── the roof seen from above (aerial photo, Dec 2026) ──
  const yRoof = d => ROOF_YI + (ROOF_YO - ROOF_YI) * (d - ROOF_DI) / (ROOF_DO - ROOF_DI);
  // inner ring of grey translucent panels between white ribs (the trusses' top chords)
  {
    const dA = ROOF_DI + 0.9, dB = ROOF_DI + 0.45 * (ROOF_DO - ROOF_DI), pu = evenUs((dA + dB) / 2, 5.2), pg = [];
    const cP = lin(0x8e98a4), cP2 = lin(0x7f8995);
    pu.forEach((u, i) => {
      const half = 0.5 * (pu[(i + 1) % pu.length] - u + (i === pu.length - 1 ? 8 : 0));
      const a = u - half * 0.92, b = u + half * 0.92;   // pu are panel centres ~5 m apart; leave a white rib
      pg.push(sweep([{ a: [dA, yRoof(dA) + 0.08], b: [dB, yRoof(dB) + 0.08], c: i % 3 ? cP : cP2 }], { us: usBetween(a, b) }));
    });
    const pgm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.5, envMapIntensity: 1.2, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    pgm.userData.baseOpacity = 0.6;                     // translucent panels: grey from above, bright from below
    grp.add(new THREE.Mesh(mergeGeos(pg), pgm));
  }
  // silver lattice truss standing on the outer rim of the roof, all round (Warren truss)
  const silver = std(0xc4c8cd, 0.35, 0.8), sb = [];
  {
    const dR = ROOF_DO - 1.0, yb = yRoof(dR) + 0.1, yt = yb + 2.8, ru = evenUs(dR, 3.0);
    ru.forEach((u, i) => { const n = ru[(i + 1) % ru.length];
      sb.push([V3(u, dR, i % 2 ? yb : yt), V3(n, dR, i % 2 ? yt : yb), 0.12]);
      if (i % 2 === 0) sb.push([V3(u, dR, yb), V3(u, dR, yt), 0.14]); });
    for (const y of [yb, yt]) grp.add(new THREE.Mesh(sweep(path([[dR - 0.15, y - 0.12], [dR - 0.15, y + 0.12], [dR + 0.15, y + 0.12], [dR + 0.15, y - 0.12]], lin(0xc4c8cd))),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.8 })));
    // a second ring part-way in: raking posts with X-bracing between them
    const dP = ROOF_DO - 8.5, yp = yRoof(dP), pu2 = evenUs(dP, 8.5);
    pu2.forEach((u, i) => { const n = pu2[(i + 1) % pu2.length];
      sb.push([V3(u, dP, yp), V3(u, dP - 1.2, yp + 3.2), 0.2]);
      if (Math.abs(n - u) < 0.5 || i === pu2.length - 1) sb.push([V3(u, dP, yp), V3(n, dP - 1.2, yp + 3.2), 0.1], [V3(n, dP, yp), V3(u, dP - 1.2, yp + 3.2), 0.1]); });
    grp.add(new THREE.Mesh(sweep(path([[dP - 1.35, yp + 3.1], [dP - 1.35, yp + 3.35], [dP - 1.05, yp + 3.35]], lin(0xc4c8cd))),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.8 })));
    // and short ties from that ring out to the rim truss
    pu2.forEach(u => sb.push([V3(u, dP - 1.2, yp + 3.2), V3(u, dR, yt), 0.12]));
  }
  const sTr = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), silver, sb.length);
  sb.forEach(([p, q, w], i) => sTr.setMatrixAt(i, beamMatrix(p, q, w, w, M)));
  sTr.instanceMatrix.needsUpdate = true; sTr.castShadow = true; grp.add(sTr);
  // rooftop plant over the main stand: six pairs of air-handling units + ducts, smaller boxes at the corners
  {
    const dU = ROOF_DO - 4.2, units = [], ducts = [];
    for (let k = 0; k < 6; k++) for (const o of [-0.012, 0.012]) units.push(A_SEG + 0.2 + k * 0.12 + o);
    for (const f of [0.04, 0.09, 0.91, 0.96, 0.15, 0.85]) ducts.push(A_SEG + f);
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(2.9, 1.9, 3.2), std(0x2c3a4e, 0.4, 0.5), units.length);
    const top = new THREE.InstancedMesh(new THREE.BoxGeometry(2.7, 0.12, 3.0), std(0x6c7684, 0.4, 0.6), units.length);
    units.forEach((u, i) => { box.setMatrixAt(i, orient(M, u, dU, yRoof(dU) + 1.0, 1, 1, 1)); top.setMatrixAt(i, orient(M, u, dU, yRoof(dU) + 2.0, 1, 1, 1)); });
    const dk = new THREE.InstancedMesh(new THREE.BoxGeometry(6.5, 1.3, 2.2), std(0xd2d4d6, 0.5, 0.4), ducts.length);
    ducts.forEach((u, i) => dk.setMatrixAt(i, orient(M, u, dU + 0.6, yRoof(dU) + 0.7, 1, 1, 1)));
    // a low duct run along the whole main stand at the back
    const run = sweep(path([[ROOF_DO - 2.2, yRoof(ROOF_DO - 2.2)], [ROOF_DO - 2.2, yRoof(ROOF_DO - 2.2) + 0.9], [ROOF_DO - 1.4, yRoof(ROOF_DO - 1.4) + 0.9], [ROOF_DO - 1.4, yRoof(ROOF_DO - 1.4)]], lin(0xbfc2c5)), { us: usBetween(A_SEG + 0.03, A_SEG + 0.97) });
    box.instanceMatrix.needsUpdate = top.instanceMatrix.needsUpdate = dk.instanceMatrix.needsUpdate = true;
    box.castShadow = dk.castShadow = true;
    grp.add(box, top, dk, new THREE.Mesh(run, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 })));
  }

  // circumferential purlins between the trusses
  for (const f of [0.2, 0.45, 0.7]) {
    const d = ROOF_DI + (ROOF_DO - ROOF_DI) * f, y = yTop(d) - 0.25;
    const pr = new THREE.Mesh(sweep(path([[d - 0.15, y - 0.3], [d - 0.15, y], [d + 0.15, y]], cS)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5 }));
    grp.add(pr);
  }

  scene.add(grp);
  let mats = null, last = -1, shadowChanged = true, castState = '';
  return {
    consumeShadowChange() { const c = shadowChanged; shadowChanged = false; return c; },
    group: grp,                      // things hung from the roof (screens) go in here too
    setOpacity(o) {
      if (o === last) return; last = o;
      if (!mats) { mats = new Set(); grp.traverse(c => [].concat(c.material || []).forEach(m => mats.add(m))); }
      grp.visible = o > 0.02;
      for (const m of mats) { const b = m.userData.baseOpacity ?? 1; m.transparent = b < 1 || o < 0.999; m.opacity = o * b; m.depthWrite = b >= 1 && o > 0.6; }
      membrane.castShadow = o > 0.5;
      const cs = `${grp.visible}${membrane.castShadow}`;
      if (cs !== castState) { castState = cs; shadowChanged = true; }
    },
  };
}

// ─── SKYBOXES (sector А: two floors of open glazed lounges, 10 boxes each) ─────────
// Dark glazed bays and paired chair groups: two stepped rows on the lower balcony,
// one on the upper, interrupted by the central enclosure in the close-up reference.
export function buildSkyboxes(scene) {
  const boxes = skyboxes();
  const M = new THREE.Matrix4();
  const structure = new THREE.Group(); structure.name = 'Hospitality balcony structure';
  const dark = std(0x151f23, 0.6, 0.4), concrete = std(0xb5babd, 0.88);
  const boxMesh = (name, u, d, y, w, h, depth, material = dark) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), material); mesh.name = name;
    orient(M, u, d, y, 1, 1, 1).decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = mesh.receiveShadow = true; structure.add(mesh); return mesh;
  };
  // Black columns divide the balconies; narrow mullions divide their recessed glazing.
  // The windows stay dark in daylight, without glowing pilasters or hanging green screens.
  for (const L of [CATER, ...VIP_LEVELS]) {
    const h = L.ceil - Math.max(L.floor, L.sill), y = L.ceil - h / 2;
    for (let k = 0; k <= SKY_PER_LEVEL * 4; k++) {
      const u = A_SEG + k / (SKY_PER_LEVEL * 4), major = k % 4 === 0;
      boxMesh(major ? 'Hospitality structural column' : 'Hospitality window mullion',
        u, L.glass - (major ? 0.12 : 0), y, major ? 0.38 : 0.055, h, major ? 0.48 : 0.08);
    }
    boxMesh('Hospitality window transom', A_SEG + 0.5, L.glass - 0.03, L.ceil - 0.55,
      segLen(A_SEG, L.glass), 0.065, 0.1);
  }

  const chairs = [], rnd = makeRnd(4242);
  boxes.forEach(b => {
    const w = segLen(b.seg, b.L.front) * (b.u1 - b.u0), rows = VIP_SEAT_ROWS[b.lv];
    chairs.push(...skyboxSeats(b).map(c => ({ ...c, taken: rnd() < VIP_TAKEN })));
    const rise = rows > 1 ? 0.42 : 0.28;
    const depth = rows > 1 ? 1.14 : 1.38, d = b.L.front + (rows > 1 ? 2.05 : 1.6);
    boxMesh(rows > 1 ? 'Hospitality raised rear row' : 'Hospitality upper seating platform',
      b.u, d, b.L.floor + rise / 2, w - 1.15, rise, depth, concrete);
  });
  // Short grey flights between seat groups, with all treads supported by the balcony slab.
  for (const L of VIP_LEVELS) for (let k = 1; k < SKY_PER_LEVEL; k++) {
    if (L.k === 1 && k === SKY_PER_LEVEL / 2) continue;
    const rise = L.k === 0 ? 0.42 : 0.28, count = L.k === 0 ? 3 : 2;
    for (let j = 0; j < count; j++) {
      const h = rise * (j + 1) / count;
      boxMesh('Hospitality aisle step', A_SEG + k / SKY_PER_LEVEL, L.front + 0.9 + j * 0.38,
        L.floor + h / 2, 1.05, h, 0.38, concrete);
    }
  }
  // Central dark enclosure: it interrupts the upper row and projects below its slab edge.
  const upper = VIP_LEVELS[1], front = upper.front + VIP_CENTRAL.frontOffset;
  const bottom = upper.floor - VIP_CENTRAL.drop, top = upper.ceil, width = VIP_CENTRAL.halfWidth * 2;
  boxMesh('Upper central enclosure front', A_SEG + 0.5, front, (bottom + top) / 2, width, top - bottom, 0.2);
  boxMesh('Upper central enclosure base', A_SEG + 0.5, (front + upper.glass) / 2, bottom + 0.12,
    width, 0.24, upper.glass - front);
  const sideU = VIP_CENTRAL.halfWidth / segLen(A_SEG, front);
  for (const side of [-1, 1]) boxMesh('Upper central enclosure side', A_SEG + 0.5 + side * sideU,
    (front + upper.glass) / 2, (bottom + top) / 2, 0.18, top - bottom, upper.glass - front);
  boxMesh('Upper central enclosure glazing', A_SEG + 0.5, front - 0.115, upper.floor + 1.55,
    width - 0.65, 2.5, 0.025, std(0x0b191e, 0.15, 0.45));
  boxMesh('Upper central enclosure sill', A_SEG + 0.5, front - 0.18, bottom + 0.25, width + 0.15, 0.15, 0.4);
  scene.add(structure);
  const parts = chairGeometry();
  // Fine matte upholstery grain; the sculpted pads carry the larger highlights.
  const grain = canvasTex(128, 128, (g, w, h) => {
    const random = makeRnd(527), pixels = g.createImageData(w, h);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const shade = 172 + Math.floor(random() * 38);
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = shade; pixels.data[i + 3] = 255;
    }
    g.putImageData(pixels, 0, 0);
  });
  grain.encoding = THREE.LinearEncoding; grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(5, 5);
  const chairMesh = new THREE.InstancedMesh(parts.upholstery, new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.86, roughnessMap: grain, metalness: 0, clearcoat: 0.08, clearcoatRoughness: 0.7,
  }), chairs.length);
  chairMesh.name = 'Hospitality armchairs';
  const free = lin(COL.leather), taken = lin(COL.chairTaken);
  const base = (i, availability = true) => availability && chairs[i].taken ? taken : free;
  chairs.forEach((c, i) => {
    const p = ovalPt(c.u, c.d);
    const q = new THREE.Quaternion().setFromAxisAngle(UPV, Math.atan2(-p.nx, -p.nz));
    chairMesh.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, c.y, p.z), q, new THREE.Vector3(1, 1, 1)));
    chairMesh.setColorAt(i, base(i, false));
  });
  chairMesh.instanceMatrix.needsUpdate = true; chairMesh.instanceColor.needsUpdate = true;
  chairMesh.castShadow = chairMesh.receiveShadow = true;
  scene.add(chairMesh);
  // Keep crests white and mounting frames graphite when an armchair is highlighted or sold.
  for (const [name, geometry, material] of [
    ['Hospitality chair mounting frames', parts.frame, std(0x262b2e, 0.58, 0.45)],
    ['Hospitality embroidered crests', parts.crest, std(0xffffff, 0.95, 0, {
      map: crestTex(), transparent: true, alphaTest: 0.15, depthWrite: false,
    })],
  ]) {
    const detail = new THREE.InstancedMesh(geometry, material, chairs.length); detail.name = name;
    detail.instanceMatrix = chairMesh.instanceMatrix; detail.castShadow = name.includes('frames');
    detail.receiveShadow = true; scene.add(detail);
  }
  // one warm light that moves to the box being chosen, so the leather reads behind the glass
  // (always in the scene: adding/removing lights would recompile every material)
  const light = new THREE.PointLight(lin(0xffd9a0), 0, 16, 1.6);
  scene.add(light);
  const lightOn = box => {
    if (!box) { light.intensity = 0; return; }
    const p = ovalPt(box.u, box.L.front + 1.2); light.position.set(p.x, box.L.ceil - 0.5, p.z); light.intensity = 2.2;
  };
  // Capture the opposite stand in the lounge glass. Cache one small cubemap for each
  // lighting mode, so reflections add no scene renders while choosing seats.
  const reflections = new Map();
  const bakeReflection = (renderer, night = false) => {
    const glazing = scene.getObjectByName('Hospitality glazing');
    const windows = glazing.getObjectByName('Dark hospitality windows');
    if (!reflections.has(night)) {
      const type = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float')
        ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const target = new THREE.WebGLCubeRenderTarget(256, { type });
      const probe = new THREE.CubeCamera(0.15, 4000, target), L = VIP_LEVELS[0];
      const point = ovalPt(A_SEG + 0.5, L.glass - 0.1);
      probe.position.set(point.x, L.floor + 2.1, point.z);
      const visible = glazing.visible, toneMapping = renderer.toneMapping;
      try {
        glazing.visible = false; renderer.toneMapping = THREE.NoToneMapping;
        scene.updateMatrixWorld(true); renderer.shadowMap.needsUpdate = true; probe.update(renderer, scene);
        const pmrem = new THREE.PMREMGenerator(renderer);
        try { reflections.set(night, pmrem.fromCubemap(target.texture)); } finally { pmrem.dispose(); }
      } finally {
        target.dispose(); glazing.visible = visible; renderer.toneMapping = toneMapping;
        renderer.shadowMap.needsUpdate = true;
      }
    }
    windows.material.envMap = reflections.get(night).texture; windows.material.needsUpdate = true;
  };
  return { boxes, chairs, chairMesh, chairBase: base, lightOn, bakeReflection };
}

// Local +z faces the pitch. The reference chair has a broad tapered back, a separate
// crest headrest, lumbar padding, a thick seat cushion and slim upholstered armrests.
function chairGeometry() {
  const pad = (w, h, depth, radius = 0.035, bevel = 0.012) => new THREE.ExtrudeGeometry(
    rrS(w / 2, h / 2, Math.min(radius, w / 2 - 0.003, h / 2 - 0.003)),
    { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  const lean = g => g.rotateX(-0.12).translate(0, 0.82, -0.24);
  const outline = new THREE.Shape();
  outline.moveTo(-0.2, -0.37); outline.quadraticCurveTo(-0.225, -0.37, -0.228, -0.34);
  outline.lineTo(-0.252, 0.3); outline.quadraticCurveTo(-0.256, 0.36, -0.205, 0.37);
  outline.lineTo(0.205, 0.37); outline.quadraticCurveTo(0.256, 0.36, 0.252, 0.3);
  outline.lineTo(0.228, -0.34); outline.quadraticCurveTo(0.225, -0.37, 0.2, -0.37); outline.closePath();
  const shell = new THREE.ExtrudeGeometry(outline, { depth: 0.07, bevelEnabled: true,
    bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 2, curveSegments: 5 });
  const upholstered = [
    [lean(shell), 0.8],
    [lean(pad(0.414, 0.65, 0.063, 0.055).translate(0, -0.005, 0.077)), 1],
    [lean(pad(0.335, 0.225, 0.042, 0.025).translate(0, 0.22, 0.149)), 0.82],
    [lean(pad(0.337, 0.16, 0.026, 0.04).translate(0, -0.16, 0.145)), 0.95],
    [pad(0.476, 0.52, 0.125, 0.06).rotateX(-Math.PI / 2).translate(0, 0.37, 0.055), 1],
    // A rounded front roll gives the seat cushion a deep upholstered edge.
    [pad(0.462, 0.078, 0.052, 0.033).translate(0, 0.438, 0.299), 0.92],
    ...[-1, 1].map(side => [pad(0.046, 0.43, 0.05, 0.018, 0.008)
      .rotateX(-Math.PI / 2).translate(side * 0.263, 0.59, 0.035), 0.8]),
  ];
  const frame = [-1, 1].flatMap(side => [
    new THREE.BoxGeometry(0.045, 0.355, 0.065).translate(side * 0.168, 0.215, -0.075),
    new THREE.BoxGeometry(0.072, 0.035, 0.42).translate(side * 0.168, 0.0175, -0.02),
    new THREE.BoxGeometry(0.032, 0.22, 0.045).translate(side * 0.263, 0.48, -0.045),
  ]);
  frame.push(new THREE.BoxGeometry(0.53, 0.045, 0.075).translate(0, 0.36, -0.06));
  const merge = entries => {
    const position = [], normal = [], colors = [], geometry = new THREE.BufferGeometry();
    for (const [source, shade = 1] of entries) {
      const g = source.index ? source.toNonIndexed() : source;
      position.push(...g.attributes.position.array); normal.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) colors.push(shade, shade, shade);
      if (g !== source) g.dispose(); source.dispose();
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    // Shared metre-based grain coordinates, small enough to read as upholstery.
    const uv = [];
    for (let i = 0; i < position.length; i += 3) uv.push(position[i], position[i + 1] + position[i + 2]);
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.computeBoundingBox(); geometry.computeBoundingSphere(); return geometry;
  };
  const crest = lean(new THREE.PlaneGeometry(0.145, 0.145).translate(0, 0.225, 0.204));
  return { upholstery: merge(upholstered), frame: merge(frame.map(g => [g])), crest };
}

// ─── CONCOURSE WAYFINDING (IPA visualization: big red block names on white walls) ───
export function buildConcourseSigns(scene, L) {
  const M = new THREE.Matrix4();
  for (const b of L.blocks) {
    if (!inUs(b.uMid, 0, 5)) continue;                          // the open concourses behind the colonnade
    const t = canvasTex(256, 192, (g, w, h) => {
      g.fillStyle = '#f2efe9'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#c8102e'; g.font = '900 150px Arial Black, Arial, sans-serif'; g.textBaseline = 'alphabetic';
      const L0 = b.num[0], n = b.num.slice(1); g.fillText(L0, 18, 160); const wL = g.measureText(L0).width;
      g.font = '900 78px Arial Black, Arial, sans-serif'; g.fillText(n, 22 + wL, 88);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.95), new THREE.MeshBasicMaterial({ map: t }));
    orient(M, b.uMid, 8.06, 1.45, 1, 1, 1).decompose(m.position, m.quaternion, m.scale); scene.add(m);
  }
}

// ─── VIDEO BOARDS (two corner displays suspended from the roof) ─────────────────
// Suspended match displays just ahead of the ribbon; Г's board sits above exit 22's upper aisle.
export function buildScoreboard(parent) {
  const boards = new THREE.Group(); boards.name = 'Corner scoreboards'; parent.add(boards);
  const W = 9.6, H = 6, DEPTH = 0.48, d = RIBBON.d - 1.55, rim = 0.12;
  const steel = std(0x969fa7, 0.45, 0.72), frame = std(0x343a3e, 0.48, 0.5), body = std(0x1c2025, 0.78, 0.15);
  const display = matchDisplayMaterial(true);
  const M = new THREE.Matrix4(), tu = evenUs((ROOF_DO + ROOF_DI) / 2, 8.5);
  const bottomChord = depth => {
    const f = (depth - ROOF_DI) / (ROOF_DO - ROOF_DI);
    return ROOF_YI + (ROOF_YO - ROOF_YI) * f - 0.6 - (0.8 + 3.6 * f);
  };
  const yTop = bottomChord(d) - 0.65, yMid = yTop - H / 2;
  // Opposite corners: В | Б and the vehicle corner beside Г. Faces follow the corner tangent.
  const gCornerEntrance = STANDS[0].entAt.find(([, , opt]) => opt?.u > 7)[2].u;
  for (const target of [3.5, gCornerEntrance]) {
    let best = 0, distance = Infinity;
    for (let i = 0; i + 1 < tu.length; i++) {
      if (Math.floor(tu[i]) !== Math.floor(target) || Math.floor(tu[i + 1]) !== Math.floor(target)) continue;
      const delta = Math.abs((tu[i] + tu[i + 1]) / 2 - target);
      if (delta < distance) { distance = delta; best = i; }
    }
    const u0 = tu[best], u1 = tu[best + 1], u = (u0 + u1) / 2, pc = ovalPt(u, d);
    const group = new THREE.Group(); group.name = 'Scoreboard ' + (target < 4 ? 'В / Б' : 'Г / А');
    orient(M, u, d, yMid, 1, 1, 1).decompose(group.position, group.quaternion, group.scale); boards.add(group);
    group.userData = { u, depth: d, width: W, height: H, bottom: yMid - H / 2, top: yTop, score: '3:0', clock: '90:00' };
    const box = (name, w, h, depth, mat, x, y, z) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), mat);
      mesh.name = name; mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh;
    };
    const beam = (name, a, b, width = 0.12) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), steel); mesh.name = name;
      beamMatrix(a, b, width, width, M).decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.castShadow = true; group.add(mesh); return mesh;
    };
    box('Scoreboard cabinet', W + rim * 2 + 0.08, H + rim * 2 + 0.08, DEPTH, body, 0, 0, 0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), display); screen.name = 'Scoreboard LED face';
    screen.rotation.y = Math.PI; screen.position.z = -DEPTH / 2 - 0.018; screen.receiveShadow = true; group.add(screen);
    // All four edges are slim metal extrusions; the housing no longer reads as a thick black box.
    for (const side of [-1, 1]) {
      box('Scoreboard vertical frame', rim, H + rim * 2, 0.095, frame, side * (W + rim) / 2, 0, -DEPTH / 2 - 0.025);
      box('Scoreboard horizontal frame', W, rim, 0.095, frame, 0, side * (H + rim) / 2, -DEPTH / 2 - 0.025);
    }
    // Rear service cabinets and bracing remain visible from the seats behind / beside the screen.
    const nx = 8, ny = 5, cabinets = new THREE.InstancedMesh(new THREE.BoxGeometry(W / nx - 0.025, H / ny - 0.025, 0.055), body, nx * ny);
    cabinets.name = 'Scoreboard rear modules';
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) cabinets.setMatrixAt(y * nx + x,
      M.makeTranslation(-W / 2 + (x + 0.5) * W / nx, -H / 2 + (y + 0.5) * H / ny, DEPTH / 2 + 0.025));
    cabinets.instanceMatrix.needsUpdate = true; cabinets.castShadow = true; group.add(cabinets);
    for (const side of [-1, 1]) box('Scoreboard rear rail', 0.1, H + 0.1, 0.12, steel, side * W * 0.34, 0, DEPTH / 2 + 0.1);
    beam('Scoreboard rear brace', new THREE.Vector3(-W * 0.34, -H * 0.42, DEPTH / 2 + 0.17), new THREE.Vector3(W * 0.34, H * 0.42, DEPTH / 2 + 0.17), 0.08);
    // Work from the actual world positions of the two neighbouring roof trusses. On a curved corner
    // the anchor depth differs from the flat screen plane; using only their spacing leaves floating rods.
    const anchorD = d + 0.9;
    const localAnchor = au => {
      const p = ovalPt(au, anchorD), dx = p.x - pc.x, dz = p.z - pc.z;
      return new THREE.Vector3(dx * pc.nz - dz * pc.nx, bottomChord(anchorD) - yMid, dx * pc.nx + dz * pc.nz);
    };
    const anchors = [localAnchor(u0), localAnchor(u1)];
    const mounts = anchors.map(p => new THREE.Vector3(p.x, H / 2 + rim + 0.1, p.z));
    beam('Scoreboard suspension header', mounts[0], mounts[1], 0.18);
    anchors.forEach((anchor, i) => {
      const hanger = beam('Scoreboard roof hanger', mounts[i], anchor, 0.16);
      hanger.userData.anchor = { u: i ? u1 : u0, d: anchorD, y: bottomChord(anchorD) };
      const side = Math.sign(anchor.x);
      beam('Scoreboard suspension brace', new THREE.Vector3(side * W * 0.34, H / 2, DEPTH / 2 + 0.1), mounts[i], 0.12);
    });
  }
  return boards;
}

// ─── PARK (Borisova Gradina: plaza, lime trees, clustered woods, curving roads) ──────
const OA = BHL + D, OB = BHW + D, OR = BCR + D;
function makeRnd(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// flat ribbon along a smooth closed / open curve
function ribbon(pts, width, closed, mat, y = 0.04) {
  const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  const N = Math.max(60, pts.length * 24), P = curve.getSpacedPoints(N), pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const p = P[Math.min(i, P.length - 1)], t = curve.getTangentAt(Math.min(1, i / N));
    const nx = -t.z, nz = t.x, l = Math.hypot(nx, nz) || 1;
    pos.push(p.x + nx / l * width / 2, y, p.z + nz / l * width / 2, p.x - nx / l * width / 2, y, p.z - nz / l * width / 2);
    if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
  return m;
}

// the park round the stadium lives in park.js (Borisova Gradina: forest, drives, alleys, track, fan zone)
export { buildPark } from './park.js';
