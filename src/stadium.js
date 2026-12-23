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
  PL, PW, BHL, BHW, BCR, T1, BOWL_TOP, BOWL_DEPTH, COL,
  SKY_SEG, VIP_TAKEN, N_BACK, A_SEG, VIP_LEVELS, isOpenSeg, STANDS,
  ROOF_DO, ROOF_DI, ROOF_YO, ROOF_YI, OPEN_BACK_N,
} from './config.js';
import { ovalPt, segLen, skyboxes } from './layout.js';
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

// ─── PITCH ───────────────────────────────────────────────────────────────────
export function buildPitch(scene) {
  // grass apron from the pitch out to the lower-tier wall
  const apron = new THREE.Mesh(new THREE.ShapeGeometry(rrS(BHL + T1.d0 + 0.05, BHW + T1.d0 + 0.05, BCR + T1.d0 + 0.05), 24).rotateX(-Math.PI / 2),
    lam(0x2a7d30));
  apron.position.y = 0.005; apron.receiveShadow = true; scene.add(apron);

  // pitch with mowing stripes drawn into one texture (no z-fighting strips)
  const tex = canvasTex(2048, 1365, (g, w, h) => {
    const n = 18;
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#2c8a34' : '#34a03c'; g.fillRect(i * w / n, 0, w / n + 1, h); }
    const sx = w / (PL + 6), ox = 3 * sx, oy = 3 * sx, L = PL * sx, W = PW * sx;
    g.strokeStyle = '#f4f7f2'; g.lineWidth = 0.12 * sx * 1.4;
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
    new THREE.MeshLambertMaterial({ map: tex }));
  pitch.position.y = 0.02; pitch.receiveShadow = true; scene.add(pitch);

  // goals with nets
  const postMat = std(0xffffff, 0.5), net = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  [-1, 1].forEach(s => {
    const gx = s * PL / 2, g = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 7.44), postMat); bar.position.set(gx, 2.44, 0); g.add(bar);
    [-3.66, 3.66].forEach(z => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.44, 0.12), postMat); p.position.set(gx, 1.22, z); g.add(p); });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 2.44), net); back.position.set(gx + s * 2, 1.22, 0); back.rotation.y = Math.PI / 2; g.add(back);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(2, 7.32), net); top.rotation.set(-Math.PI / 2, 0, Math.PI / 2); top.position.set(gx + s, 2.44, 0); g.add(top);
    g.traverse(o => o.castShadow = true);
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
  const boards = [[0, -(PW / 2 + 4.2), PL + 6, 0], [0, PW / 2 + 4.2, PL + 6, Math.PI], [PL / 2 + 4.5, 0, PW + 4, -Math.PI / 2], [-(PL / 2 + 4.5), 0, PW + 4, Math.PI / 2]];
  for (const [x, z, len, ry] of boards) {
    const t = ad.clone(); t.needsUpdate = true; t.repeat.set(len / 26, 1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, 0.2), [lam(0x222222), lam(0x222222), lam(0x222222), lam(0x222222), new THREE.MeshBasicMaterial({ map: t }), lam(0x222222)]);
    m.position.set(x, 0.45, z); m.rotation.y = ry; m.castShadow = true; scene.add(m);
  }

  // "ГОСТИ · AWAY" sign on the pitch wall in front of the away section (Б6–Б7)
  {
    const bSeg = STANDS.findIndex(s => s.away), st = STANDS[bSeg], uA = bSeg + (st.away[0] + st.away.length / 2) / st.ent.length;
    const t = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#2a2c33'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 40px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ГОСТИ  ·  AWAY', w / 2, h / 2 + 2); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.1), new THREE.MeshBasicMaterial({ map: t }));
    const p = ovalPt(uA, T1.d0 - 0.03), q = new THREE.Quaternion().setFromAxisAngle(UPV, Math.atan2(-p.nx, -p.nz));
    m.position.set(p.x, T1.y0 * 0.55, p.z); m.quaternion.copy(q); scene.add(m);
  }

  // team benches (photo "Substitutes' bench"): long rows of red-and-white leather seats under a white
  // canopy, set against the front wall of the main stand, either side of the halfway line
  {
    const zW = -(BHW + T1.d0), seatsN = 48, white = std(0xf0eeea, 0.6), leather = std(0xc8102e, 0.35, 0.05), M2 = new THREE.Matrix4();
    const bseat = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 1.1, 0.55), leather, seatsN * 2);
    let n = 0;
    for (const sx of [-1, 1]) {
      const x0 = sx * 4, x1 = sx * 30, cx = (x0 + x1) / 2, len = Math.abs(x1 - x0);   // close-up photo: ~4…30 m either side of the tunnel
      const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 0.2, 2.6), white); roof.position.set(cx, 2.25, zW + 1.25); roof.castShadow = true; scene.add(roof);
      const back = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 2.25, 0.15), white); back.position.set(cx, 1.12, zW + 0.08); scene.add(back);
      [x0, x1].forEach(x => { const side = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.25, 2.6), white); side.position.set(x, 1.12, zW + 1.25); scene.add(side); });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 2.4), std(0x6f6b66, 0.9)); floor.position.set(cx, 0.04, zW + 1.25); scene.add(floor);
      for (let k = 0; k < seatsN; k++) {
        const x = x0 + sx * (0.5 + k * (len - 1) / (seatsN - 1));
        bseat.setMatrixAt(n++, M2.makeTranslation(x, 0.55, zW + 0.7));
      }
    }
    bseat.instanceMatrix.needsUpdate = true; bseat.castShadow = true; scene.add(bseat);
  }

  // the LED ribbon all round the bowl, on the closed band where there are no skyboxes
  const rib = canvasTex(1024, 96, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#7a0a18'); gr.addColorStop(0.5, '#d0142e'); gr.addColorStop(1, '#7a0a18');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff18'; for (let x = 0; x < w; x += 5) g.fillRect(x, 0, 1, h);
    g.fillStyle = '#fff'; g.font = '900 54px Arial Black, Arial, sans-serif'; g.textBaseline = 'middle';
    g.fillText('ЦСКА  ★  1948', 40, h / 2 + 3); g.fillText('ЧЕРВЕНАТА АРМИЯ', 520, h / 2 + 3);
  });
  rib.wrapS = THREE.RepeatWrapping;
  const ribMat = new THREE.MeshBasicMaterial({ map: rib });
  const rw = (d, y0, y1, us) => scene.add(new THREE.Mesh(sweep(path([[d, y0], [d, y1]], lin(0xffffff)).map(e => ({ ...e, uvScale: 22 })), { us, uv: true }), ribMat));
  // the ~400 m LED ribbon round the whole bowl (real photos): along the top of every seated stand
  // and the vehicle corners, right under the roof edge; on the main stand it runs on the second slab
  rw(N_BACK - 0.06, BOWL_TOP - 1.6, BOWL_TOP - 0.1, uSamples(28, A_SEG + 1, 7));
  const [L1, L2] = VIP_LEVELS;
  rw(L2.front - 0.05, L1.ceil + 0.1, L2.floor + 0.9, uSamples(28, A_SEG, 1));      // main stand: on the second slab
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
  const membMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: ribs, roughness: 0.5, metalness: 0.35 });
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
    const dL = D + 2.4, y0 = BOWL_TOP + 0.5, y1 = ROOF_YO - 0.9, cR = lin(COL.roofTruss);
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
// No walls between the boxes (photos): one continuous lounge per floor behind the glass,
// warm vertical light strips every few metres, TVs hanging inside, and in front of the
// glass one outdoor row of 8 padded armchairs per box behind the slab balustrade.
export function buildSkyboxes(scene) {
  const boxes = skyboxes();
  const M = new THREE.Matrix4();
  const stripU = evenUs(VIP_LEVELS[0].glass, 2.6).filter(u => Math.floor(u) === A_SEG);
  const strip = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1, 0.08), new THREE.MeshBasicMaterial({ color: lin(0xffd59a) }), stripU.length * VIP_LEVELS.length);
  const mull = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 1, 0.07), std(0x202226, 0.4, 0.6), stripU.length * VIP_LEVELS.length);
  const down = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.04, 0.5), new THREE.MeshBasicMaterial({ color: lin(0xfff0d6) }), stripU.length * VIP_LEVELS.length * 2);
  let n = 0, nd = 0;
  for (const L of VIP_LEVELS) for (const u of stripU) {
    const h = L.ceil - L.floor;
    strip.setMatrixAt(n, orient(M, u, L.glass + 0.35, L.floor + h / 2, 1, h - 0.4, 1));         // lit pilaster inside the glass
    mull.setMatrixAt(n, orient(M, u + 0.013, L.glass, L.floor + h / 2, 1, h, 1));                 // glazing mullion
    n++;
    for (const dd of [1.6, 3.6]) down.setMatrixAt(nd++, orient(M, u + 0.0125, L.glass + dd, L.ceil - 0.03, 1, 1, 1));   // ceiling downlights
  }
  [strip, mull, down].forEach(m => { m.instanceMatrix.needsUpdate = true; scene.add(m); });
  // two TVs hanging inside every box, near the glass (the green screens in the photos)
  const tvs = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.7, 0.06), new THREE.MeshBasicMaterial({ color: lin(0x5fd38a) }), boxes.length * 2);
  boxes.forEach((b, i) => [-0.25, 0.25].forEach((f, j) => tvs.setMatrixAt(i * 2 + j, orient(M, b.u + f * (b.u1 - b.u0), b.L.glass + 0.9, b.L.ceil - 0.65, 1, 1, 1))));
  tvs.instanceMatrix.needsUpdate = true; scene.add(tvs);

  // armchairs: one row of 8 per box on the outdoor row of its floor
  const chairs = [], rnd = makeRnd(4242);
  boxes.forEach(b => {
    const w = segLen(b.seg, b.L.front) * (b.u1 - b.u0), gap = Math.min(1.15, w / 8.6);
    for (let k = 0; k < 8; k++) {
      const along = (k - 3.5) * gap;
      chairs.push({ box: b.id, lv: b.lv, num: k + 1, u: b.u + (along / w) * (b.u1 - b.u0), d: b.L.front + 1.15, y: b.L.floor, taken: rnd() < VIP_TAKEN });
    }
  });
  const g = chairGeometry();
  const chairMesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.05 }), chairs.length);
  const free = lin(COL.leather), taken = lin(COL.chairTaken);
  const base = i => chairs[i].taken ? taken : free;
  chairs.forEach((c, i) => {
    const p = ovalPt(c.u, c.d);
    const q = new THREE.Quaternion().setFromAxisAngle(UPV, Math.atan2(-p.nx, -p.nz));
    chairMesh.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, c.y, p.z), q, new THREE.Vector3(1, 1, 1)));
    chairMesh.setColorAt(i, base(i));
  });
  chairMesh.instanceMatrix.needsUpdate = true; chairMesh.instanceColor.needsUpdate = true;
  chairMesh.castShadow = true;
  scene.add(chairMesh);
  // one warm light that moves to the box being chosen, so the leather reads behind the glass
  // (always in the scene: adding/removing lights would recompile every material)
  const light = new THREE.PointLight(lin(0xffd9a0), 0, 16, 1.6);
  scene.add(light);
  const lightOn = box => {
    if (!box) { light.intensity = 0; return; }
    const p = ovalPt(box.u, box.L.front + 1.2); light.position.set(p.x, box.L.ceil - 0.5, p.z); light.intensity = 2.2;
  };
  return { boxes, chairs, chairMesh, chairBase: base, lightOn };
}

function chairGeometry() {
  const parts = [
    new THREE.BoxGeometry(0.78, 0.22, 0.72).translate(0, 0.32, 0.04),
    new THREE.BoxGeometry(0.78, 0.72, 0.2).rotateX(-0.15).translate(0, 0.72, -0.32),
    new THREE.BoxGeometry(0.14, 0.32, 0.74).translate(-0.39, 0.52, 0),
    new THREE.BoxGeometry(0.14, 0.32, 0.74).translate(0.39, 0.52, 0),
    new THREE.BoxGeometry(0.7, 0.22, 0.6).translate(0, 0.11, 0),
  ].map(p => p.toNonIndexed());
  let n = 0; parts.forEach(p => n += p.attributes.position.count);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) { pos.set(p.attributes.position.array, o); nor.set(p.attributes.normal.array, o); o += p.attributes.position.count * 3; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.computeBoundingSphere();
  return g;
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

// ─── VIDEO BOARDS (two, in opposite corners, hung from the roof) ──────────────────
export function buildScoreboard(parent) {
  let scene = parent;
  const tex = canvasTex(1024, 432, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#0d0e12'); gr.addColorStop(1, '#2a0a10');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff14'; for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 1, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#c8102e'; g.fillRect(60, 120, 330, 170); g.fillStyle = '#fff'; g.font = '900 96px Arial Black, Arial, sans-serif'; g.fillText('ЦСКА', 225, 208);
    g.font = '900 150px Arial Black, Arial, sans-serif'; g.fillText('0 : 0', 690, 210);
    g.font = '700 40px Arial, sans-serif'; g.fillStyle = '#ffd0d4'; g.fillText('„БЪЛГАРСКА АРМИЯ" · PICK YOUR SEAT', w / 2, h - 50);
  });
  const M = new THREE.Matrix4(), frame = lam(0x111216);
  const boards = new THREE.Group(); scene.add(boards);   // returned: hidden while a block / seat is being chosen
  scene = boards;
  for (const u of [3.12, 7.5]) {                    // photos: over the Б end of sector В (by the corner), and the А/Г corner
    const d = 0.5, y = ROOF_YI - 5.2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(13, 5.5, 0.9), [frame, frame, frame, frame, frame, new THREE.MeshBasicMaterial({ map: tex })]);
    orient(M, u, d, y, 1, 1, 1).decompose(m.position, m.quaternion, m.scale);
    m.castShadow = true; scene.add(m);
    [-5, 5].forEach(off => {
      const p = ovalPt(u, d), tx = p.nz, tz = -p.nx;
      const a = new THREE.Vector3(p.x + tx * off, y + 2.75, p.z + tz * off);
      const b = new THREE.Vector3(p.x + tx * off, ROOF_YI - 0.8, p.z + tz * off);
      const cable = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), std(COL.steel, 0.5, 0.6));
      beamMatrix(a, b, 0.1, 0.1, M).decompose(cable.position, cable.quaternion, cable.scale);
      scene.add(cable);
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
