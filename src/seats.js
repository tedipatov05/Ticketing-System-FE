// ─── SEATS ──────────────────────────────────────────────────────────────────
// Every seat is one instance in one InstancedMesh (guide Ch.01); the layout array
// next to it knows tier, row, stand, block and number (layout.js), so one line
// lights up a whole stand, a block or a single seat (guide Ch.02).

import * as THREE from 'three';
import { COL, T1, STANDS, SEAT_P } from './config.js';
import { lin } from './materials.js';
import { surface, seatContact } from './surfaces.js';
import { segLen } from './layout.js';

// Original Г seat: flat pan, reclined rectangular back and integral dark bracket.
// The home end and away enclosure use this model with the pan folded up by default.
function classicSeatGeometry(closed = true) {
  const parts = [];
  // BoxGeometry faces: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z — drop the hidden ones
  const add = (g, shade, drop = []) => {
    g = g.toNonIndexed();
    if (drop.length) {
      const keep = [0, 1, 2, 3, 4, 5].filter(f => !drop.includes(f));
      const pick = a => { const out = new Float32Array(keep.length * 18); keep.forEach((f, k) => out.set(a.array.subarray(f * 18, f * 18 + 18), k * 18)); return new THREE.BufferAttribute(out, 3); };
      const ng = new THREE.BufferGeometry();
      ng.setAttribute('position', pick(g.attributes.position)); ng.setAttribute('normal', pick(g.attributes.normal));
      g = ng;
    }
    const n = g.attributes.position.count, c = new Float32Array(n * 3).fill(shade);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    parts.push(g);
  };
  const pan = new THREE.BoxGeometry(0.44, 0.07, 0.40);
  if (closed) {
    // Rotate around the rear hinge, leaving the upright pan just ahead of the backrest.
    pan.translate(0, 0, 0.20).rotateX(-Math.PI / 2).translate(0, 0.43, -0.10);
  } else pan.translate(0, 0.43, 0.05);
  add(pan, 1, closed ? [] : [3]); // The folded pan exposes both faces.
  add(new THREE.BoxGeometry(0.44, 0.40, 0.05).rotateX(-0.2).translate(0, 0.68, -0.17), 0.92, [3]);      // back
  add(new THREE.BoxGeometry(0.06, 0.40, 0.06).translate(0, 0.2, -0.06), 0.12, [2, 3, 4]);                     // bracket
  let n = 0; parts.forEach(p => n += p.attributes.position.count);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array, o); nor.set(p.attributes.normal.array, o); col.set(p.attributes.color.array, o);
    o += p.attributes.position.count * 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// ─── NEW SEAT (user photo, 2026-12-26) ─────────────────────────────────────────
// A compact moulded plastic shell — a rounded, dished back, a tipped pan, and a moulded stem — on
// two slim steel supports with a base plate bolted
// to the step. The shell takes the instance colour (red / white / grey…); the pedestal is a separate mesh
// with its own bright steel material, because an instance colour would tint it.
// Local +z faces the pitch, y = 0 is the step.
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function triSoup(tris) {                                   // [[a,b,c,shade?], …] → non-indexed geometry with flat normals
  const pos = new Float32Array(tris.length * 9), col = new Float32Array(tris.length * 9);
  tris.forEach(([a, b, c, sh = 1], k) => { pos.set([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z], k * 9); col.fill(sh, k * 9, k * 9 + 9); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // smooth shading like moulded plastic: a vertex takes the average normal of the faces that meet there and lie within
  // ~50° of its own face; harder edges (rim, pan lip, boxes) stay crisp
  const fn = tris.map(([a, b, c]) => b.clone().sub(a).cross(c.clone().sub(a)).normalize());
  const key = v => `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`;
  const at = new Map();
  tris.forEach((t, k) => { for (let j = 0; j < 3; j++) { const kk = key(t[j]); (at.get(kk) || at.set(kk, []).get(kk)).push(k); } });
  const nor = new Float32Array(tris.length * 9), acc = new THREE.Vector3();
  tris.forEach((t, k) => {
    for (let j = 0; j < 3; j++) {
      acc.set(0, 0, 0);
      for (const o of at.get(key(t[j]))) if (fn[o].dot(fn[k]) > 0.64) acc.add(fn[o]);
      acc.normalize(); nor.set([acc.x, acc.y, acc.z], k * 9 + j * 3);
    }
  });
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
// a quad given in any order of winding: it is flipped so its normal points along `dir` (outward)
function facing(out, a, b, c, d, dir, shade = 1) {
  const n = b.clone().sub(a).cross(c.clone().sub(a));
  if (n.dot(dir) >= 0) out.push([a, b, c, shade], [a, c, d, shade]); else out.push([a, c, b, shade], [a, d, c, shade]);
}
const PX = V3(1, 0, 0), NX_ = V3(-1, 0, 0), PY = V3(0, 1, 0), PZ = V3(0, 0, 1), NZ = V3(0, 0, -1);

function shellGeometry(detailed = true) {
  const tris = [];
  // The frontal reference shows a low, broad back with rounded shoulders, not a tall tapered bucket.
  // Extra samples at the rim keep the silhouette round without adding subdivisions to the seat supports.
  const NU = detailed ? 8 : 4, TJ = detailed ? [0, 0.18, 0.46, 0.75, 0.92, 1] : [0, 0.46, 0.85, 1], NV = TJ.length - 1;
  const front = (i, j) => {
    const a = i / NU * 2 - 1, t = TJ[j];
    const hw = 0.18 + 0.05 * Math.sin(t * Math.PI / 2);                              // broad 0.36 m waist → 0.46 m shoulders
    const round = 1 - Math.sqrt(Math.max(0, 1 - a * a));                              // 0 in the middle → 1 at the edge
    const y = 0.46 + 0.36 * t - 0.065 * round * t ** 4;                              // gently rounded rectangular back
    const z = -0.12 - 0.065 * t + 0.075 * a * a + 0.018 * Math.sin(Math.PI * t) * (1 - a * a);
    return V3(a * hw * (1 - 0.07 * round * t ** 4), y, z);
  };
  const thick = (i, j) => { const t = TJ[j], a = i / NU * 2 - 1; return 0.022 + 0.018 * t ** 4 * (1 - 0.3 * a * a); };   // rolled rim
  const back = (i, j) => front(i, j).add(V3(0, 0, -thick(i, j)));
  const F = [], B = [];
  for (let j = 0; j <= NV; j++) { F.push([]); B.push([]); for (let i = 0; i <= NU; i++) { F[j].push(front(i, j)); B[j].push(back(i, j)); } }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    facing(tris, F[j][i], F[j][i + 1], F[j + 1][i + 1], F[j + 1][i], PZ);
    facing(tris, B[j][i], B[j][i + 1], B[j + 1][i + 1], B[j + 1][i], NZ, 0.97);
  }
  for (let j = 0; j < NV; j++) {                            // side edges
    facing(tris, F[j][0], F[j + 1][0], B[j + 1][0], B[j][0], NX_);
    facing(tris, F[j][NU], F[j + 1][NU], B[j + 1][NU], B[j][NU], PX);
  }
  for (let i = 0; i < NU; i++) facing(tris, F[NV][i], F[NV][i + 1], B[NV][i + 1], B[NV][i], PY);   // rolled top edge
  {                                                         // the seam down the back (photo): a thin dark slot
    const m = NU / 2, e = 0.006, sh = V3(0, 0, -0.003);
    const lo = B[0][m].clone().add(V3(0, 0.04, 0)).add(sh), hi = B[NV - 1][m].clone().add(V3(0, -0.04, 0)).add(sh);
    facing(tris, lo.clone().add(V3(-e, 0, 0)), lo.clone().add(V3(e, 0, 0)), hi.clone().add(V3(e, 0, 0)), hi.clone().add(V3(-e, 0, 0)), NZ, 0.06);
  }

  // Rounded, dished pan; the front corners tuck in below the broad back.
  const th = 0.035, PN = detailed ? 4 : 2;
  const panPt = (i, j) => {                                // i across 0..PN, j rear→front 0..PN
    const a = i / PN * 2 - 1, t = j / PN;
    const hw = 0.205 - 0.025 * t ** 4;
    const y = 0.455 - 0.05 * t + 0.016 * Math.abs(a) ** 2 - 0.02 * (1 - a * a) * Math.sin(Math.PI * t) ** 0.8 + (t === 1 ? 0.012 : 0);
    return V3(a * hw, y, -0.14 + 0.36 * t - 0.025 * a * a * t ** 4);
  };
  const dn = v => v.clone().add(V3(0, -th, 0));
  for (let j = 0; j < PN; j++) for (let i = 0; i < PN; i++) facing(tris, panPt(i, j), panPt(i + 1, j), panPt(i + 1, j + 1), panPt(i, j + 1), PY);
  for (let i = 0; i < PN; i++) facing(tris, panPt(i, PN), panPt(i + 1, PN), dn(panPt(i + 1, PN)), dn(panPt(i, PN)), PZ);   // front lip
  for (let j = 0; j < PN; j++) {
    facing(tris, panPt(0, j), panPt(0, j + 1), dn(panPt(0, j + 1)), dn(panPt(0, j)), NX_);
    facing(tris, panPt(PN, j), panPt(PN, j + 1), dn(panPt(PN, j + 1)), dn(panPt(PN, j)), PX);
  }

  // moulded hinge housing under the pan, down to the pedestal head, with the dark recess on each flank
  const q = (x, y, z) => V3(x, y, z);
  const box = (x0, x1, y0, y1, z0, z1) => {
    facing(tris, q(x0, y0, z1), q(x1, y0, z1), q(x1, y1, z1), q(x0, y1, z1), PZ);
    facing(tris, q(x0, y0, z0), q(x1, y0, z0), q(x1, y1, z0), q(x0, y1, z0), NZ);
    facing(tris, q(x0, y0, z0), q(x0, y0, z1), q(x0, y1, z1), q(x0, y1, z0), NX_);
    facing(tris, q(x1, y0, z0), q(x1, y0, z1), q(x1, y1, z1), q(x1, y1, z0), PX);
  };
  box(-0.1, 0.1, 0.29, 0.40, -0.14, 0.05);
  for (const sx of [-1, 1]) {
    const x = sx * 0.1015, dir = sx > 0 ? PX : NX_;
    facing(tris, q(x, 0.32, -0.115), q(x, 0.32, 0.015), q(x, 0.375, 0.015), q(x, 0.375, -0.115), dir, 0.12);
  }
  return triSoup(tris);
}

function pedestalGeometry() {
  const tris = [];
  const box = (x0, x1, y0, y1, z0, z1, top = true) => {
    const q = (x, y, z) => V3(x, y, z);
    facing(tris, q(x0, y0, z1), q(x1, y0, z1), q(x1, y1, z1), q(x0, y1, z1), PZ);
    facing(tris, q(x0, y0, z0), q(x1, y0, z0), q(x1, y1, z0), q(x0, y1, z0), NZ);
    facing(tris, q(x0, y0, z0), q(x0, y0, z1), q(x0, y1, z1), q(x0, y1, z0), NX_);
    facing(tris, q(x1, y0, z0), q(x1, y0, z1), q(x1, y1, z1), q(x1, y1, z0), PX);
    if (top) facing(tris, q(x0, y1, z0), q(x1, y1, z0), q(x1, y1, z1), q(x0, y1, z1), PY);
  };
  box(-0.11, 0.11, 0, 0.01, -0.15, -0.03);                  // base plate bolted to the step
  for (const sx of [-1, 1]) box(sx * 0.09 - 0.009, sx * 0.09 + 0.009, 0.01, 0.31, -0.109, -0.091, false);   // photo: TWO thin chrome tube legs
  return triSoup(tris);
}

export function buildSeatMesh(L) {
  const { seats } = L;
  const isHomeAway = s => STANDS[s.stand].sector === 'Г' || L.blocks[s.block].away;
  markLettering(L);
  const base = new Float32Array(seats.length * 3);
  // Red seats throughout, with white ЦСКА lettering on sector В.
  const cR = lin(COL.seatRed), cW = lin(COL.seatWhite), cA = lin(COL.seatAway);
  const cP = lin(COL.seatPress);
  for (const s of seats) { const b = L.blocks[s.block], c = s.press ? cP : b.away ? cA : (s.letter || s.white) ? cW : cR; base.set([c.r, c.g, c.b], s.i * 3); }

  const part = new Uint8Array(seats.length), local = new Int32Array(seats.length);   // Part 1 restores the original Г model in both Г and the away enclosure.
  const lists = [[], []];
  for (const s of seats) { const k = isHomeAway(s) ? 1 : 0; part[s.i] = k; local[s.i] = lists[k].length; lists[k].push(s); }

  const shellMat = surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 }), 'plastic');        // satin moulded plastic
  const steel = new THREE.MeshStandardMaterial({ color: lin(0xb8bdc1), roughness: 0.46, metalness: 0.65 });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  const make = (geo, material, list, shadow) => {
    const m = new THREE.InstancedMesh(geo, material, Math.max(1, list.length));
    m.count = list.length; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true;
    list.forEach((s, k) => {
      Q.setFromAxisAngle(UP, Math.atan2(-s.nx, -s.nz));     // local +z → toward the pitch
      P.set(s.x, s.y, s.z);
      m.setMatrixAt(k, M.compose(P, Q, S));
    });
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, list.length) * 3), 3);
    list.forEach((s, k) => m.instanceColor.array.set(base.subarray(s.i * 3, s.i * 3 + 3), k * 3));
    return m;
  };
  const detailed = shellGeometry(), distant = shellGeometry(false);
  const shell = make(detailed, shellMat, lists[0], true);
  shell.name = 'Rounded spectator seats';
  const classicMat = surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 }), 'plastic');
  const homeAway = make(classicSeatGeometry(), classicMat, lists[1], true);
  homeAway.name = 'Original home and away seats';
  const grp = new THREE.Group(); grp.name = 'Spectator seats';
  // Original seats include their dark fixing bracket; only rounded seats use chrome pedestals.
  const post = new THREE.InstancedMesh(pedestalGeometry(), steel, Math.max(1, lists[0].length));
  post.name = 'Spectator seat supports';
  post.count = lists[0].length; post.frustumCulled = false; post.receiveShadow = true;
  post.instanceMatrix = shell.instanceMatrix;
  const contacts = [seatContact(shell), seatContact(homeAway, .53, .42)];
  grp.add(shell, post, homeAway, ...contacts);
  grp.userData = { meshes: [shell, homeAway], part, local };
  const bounds = L.blocks.map(block => {
    const box = new THREE.Box3();
    for (const i of block.seats) { const seat = seats[i]; box.expandByPoint(new THREE.Vector3(seat.x, seat.y + 0.5, seat.z)); }
    return box;
  });
  let near = true;
  const cameraPosition = new THREE.Vector3();
  const updateDetail = camera => {
    camera.getWorldPosition(cameraPosition);
    const distance = Math.min(...bounds.map(box => box.distanceToPoint(cameraPosition)));
    // Hysteresis avoids flicker while orbiting at the transition distance.
    near = distance < (near ? 75 : 65);
    shell.geometry = near ? detailed : distant;
    post.visible = near; contacts.forEach(mesh => { mesh.visible = near; });
  };
  grp.userData.lodGeometries = [detailed, distant];
  return { mesh: grp, base, updateDetail };
}

// ─── COLOUR LAYERS ──────────────────────────────────────────────────────────
// paint(list of [indices, hex]) restores the last painted seats to their base
// colour, then applies the new layers in order (later layers win).
export function makePainter(group, base) {
  const { meshes, part, local } = group.userData;
  const arrs = meshes.map(m => m.instanceColor.array);
  const put = (i, r, g, b) => { const a = arrs[part[i]], o = local[i] * 3; a[o] = r; a[o + 1] = g; a[o + 2] = b; };
  let painted = [];
  return function paint(layers) {
    for (const list of painted) for (const i of list) put(i, base[i * 3], base[i * 3 + 1], base[i * 3 + 2]);
    painted = [];
    for (const [list, hex] of layers) {
      if (!list || !list.length) continue;
      const c = typeof hex === 'number' ? lin(hex) : null;
      for (const i of list) {
        const cc = c || hex(i);
        put(i, cc.r, cc.g, cc.b);
      }
      painted.push(list);
    }
    for (const m of meshes) m.instanceColor.needsUpdate = true;
  };
}

// ─── ЦСКА LETTERING (white seats spelling ЦСКА on sector В, facing the main stand) ──
// One upright letter per bay, all sharing a baseline and cap height. Coordinates are seat columns
// and rows, sampled at cell centres, so neither aisle cutouts nor rounding change a stroke's width.
// Only Ц's descender extends below the baseline; the lean in the reference comes from perspective.
const LET_R0 = 3, LET_TOP = 5, LET_D = 21;
const GLYPH = {
  // Six-seat stems, a wide counter and a three-row bar, with a two-row tail under the right stem.
  'Ц': { cols: 30, f: (x, y) =>
    (y >= 0 && (x < 6 || x >= 24 || y < 3)) ||
    (y >= -2 && y < 0 && x >= 24) },
  // Chamfered С: keep the middle opening clear and the terminals square.
  'С': { cols: 28, f: (x, y) => {
    if (y < 0) return false;
    const edge = Math.max(0, 4 - y, 4 - (LET_D - y));
    if (x < edge) return false;
    if (x < 6 || y < 3 || y >= LET_D - 3) return true;
    if (x < 8 && (x - 6 + y - 3 < 2 || x - 6 + LET_D - 3 - y < 2)) return true;
    return x >= 24 && (y < 5 || y >= LET_D - 5);
  } },
  // Both diagonals join the stem; their open wedges stay visible above and below the junction.
  'К': { cols: 30, f: (x, y) => {
    if (y < 0) return false;
    if (x < 6) return true;
    const upper = 5 + 18 * (y - 9) / (LET_D - 9), lower = 23 - 18 * y / 11;
    return (y >= 9 && x >= upper && x < upper + 7) ||
      (y < 11 && x >= lower && x < lower + 7);
  } },
  // А has a genuine triangular counter above a three-row crossbar, and two separate feet.
  'А': { cols: 32, f: (x, y) => {
    const left = 12 * y / LET_D, right = 32 - left;
    if (y < 0 || x < left || x >= right) return false;
    return x < left + 6 || x >= right - 6 || (y >= 6 && y < 9);
  } },
};
function markLettering(L) {
  const seg = 2, word = ['Ц', 'С', 'К', 'А'], bays = [0.1, 0.3, 0.5, 0.7, 0.9];
  const n = T1.rows.length, r0 = Math.round(LET_R0 * n / 29), rows = n - r0 - Math.round(LET_TOP * n / 29);   // scales with the stand
  for (const s of L.seats) {
    delete s.letter;
    if (s.stand !== seg || s.tier !== 0) continue;
    const f = s.u - seg, b = bays.findIndex((v, k) => k < 4 && f >= v && f < bays[k + 1]);
    if (b < 0) continue;
    const SL = segLen(seg, s.d), g = GLYPH[word[b]], bayW = (bays[b + 1] - bays[b]) * SL;
    const y = (s.ri - r0 + 0.5) * LET_D / rows;
    if (y < -2 || y >= LET_D) continue;
    const col = Math.floor(((f - bays[b]) * SL - (bayW - g.cols * SEAT_P) / 2) / SEAT_P + 1e-6);
    if (col >= 0 && col < g.cols && g.f(col + 0.5, y)) s.letter = true;
  }
}
