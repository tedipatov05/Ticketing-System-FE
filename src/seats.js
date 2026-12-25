// ─── SEATS ──────────────────────────────────────────────────────────────────
// Every seat is one instance in one InstancedMesh (guide Ch.01); the layout array
// next to it knows tier, row, stand, block and number (layout.js), so one line
// lights up a whole stand, a block or a single seat (guide Ch.02).

import * as THREE from 'three';
import { COL, T1 } from './config.js';
import { lin } from './materials.js';
import { segLen } from './layout.js';

// one moulded seat: pan + slightly reclined back + dark bracket, merged into one
// geometry. Local +z faces the pitch. Vertex colour darkens the bracket so a single
// instance colour still gives a dark steel fixing.
function seatGeometry() {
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
  add(new THREE.BoxGeometry(0.44, 0.07, 0.40).translate(0, 0.43, 0.05), 1, [3]);                       // pan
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

// A far-away seat: pan top, back front and back top as three quads (6 triangles instead of 26). Same colours and
// normals, so a stand looks the same from the overview, at a quarter of the triangles.
function seatGeometryLow() {
  const q = (a, b, c, d, n, shade) => ({ v: [a, b, c, a, c, d], n, shade });
  const tilt = -0.2, cy = Math.cos(tilt), sy = Math.sin(tilt);
  const rot = (x, y, z) => [x, y * cy - z * sy, y * sy + z * cy];            // the back is rotated about x like the real one
  const bk = (x, y, z) => { const p = rot(x, y, z); return [p[0], p[1] + 0.68, p[2] - 0.17]; };
  const quads = [
    q([-0.22, 0.465, -0.15], [-0.22, 0.465, 0.25], [0.22, 0.465, 0.25], [0.22, 0.465, -0.15], [0, 1, 0], 1),                 // pan top
    q(bk(-0.22, -0.2, 0.025), bk(0.22, -0.2, 0.025), bk(0.22, 0.2, 0.025), bk(-0.22, 0.2, 0.025), [0, 0.2, 1], 0.92),       // back, front face
    q(bk(-0.22, 0.2, -0.025), bk(-0.22, 0.2, 0.025), bk(0.22, 0.2, 0.025), bk(0.22, 0.2, -0.025), [0, 1, 0], 0.92),         // back, top edge
  ];
  const pos = [], nor = [], col = [];
  for (const k of quads) for (const p of k.v) { pos.push(...p); nor.push(...k.n); col.push(k.shade, k.shade, k.shade); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// All seats: the stands are cut into chunks of ~500 consecutive seats (a stand's seats are consecutive in the layout).
// Every chunk is two InstancedMeshes — the detailed seat and the simple one — that share their matrices and ONE colour
// buffer, and update() shows just the chunks that are in view, the near ones detailed. (Before: one mesh with all 18,237
// seats, always drawn in full, 474k triangles whatever the camera saw.)
const CHUNK = 500;
export function buildSeatMesh(L, lodDist = 120) {
  const { seats } = L, total = seats.length;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });
  const hiG = seatGeometry(), loG = seatGeometryLow();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  const mats = new Float32Array(total * 16), color = new Float32Array(total * 3);
  for (const s of seats) {
    Q.setFromAxisAngle(UP, Math.atan2(-s.nx, -s.nz));     // local +z → toward the pitch
    P.set(s.x, s.y, s.z);
    M.compose(P, Q, S).toArray(mats, s.i * 16);
  }
  markLettering(L);
  const base = new Float32Array(total * 3);
  // red seats, white ЦСКА letters on sector В, graphite seats in the away section
  const cR = lin(COL.seatRed), cW = lin(COL.seatWhite), cA = lin(COL.seatAway);
  const cP = lin(COL.seatPress);
  for (const s of seats) { const b = L.blocks[s.block], c = s.press ? cP : b.away ? cA : (s.letter || s.white) ? cW : cR; base.set([c.r, c.g, c.b], s.i * 3); }
  color.set(base);

  const group = new THREE.Group(), chunks = [], attrs = [];
  for (let a = 0; a < total;) {
    let b = Math.min(total, a + CHUNK);
    while (b < total && seats[b].stand === seats[b - 1].stand && b - a < CHUNK) b++;
    const st = seats[a].stand; while (b > a + 1 && seats[b - 1].stand !== st) b--;          // never cross a stand: its seats are one run
    const n = b - a;
    const im = new THREE.InstancedBufferAttribute(mats.subarray(a * 16, b * 16), 16), ic = new THREE.InstancedBufferAttribute(color.subarray(a * 3, b * 3), 3);
    attrs.push(ic);
    const make = g => { const m = new THREE.InstancedMesh(g, mat, n); m.instanceMatrix = im; m.instanceColor = ic; m.count = n; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; group.add(m); return m; };
    const hi = make(hiG), lo = make(loG);
    let cx = 0, cy = 0, cz = 0; for (let i = a; i < b; i++) { cx += seats[i].x; cy += seats[i].y; cz += seats[i].z; }
    cx /= n; cy /= n; cz /= n;
    let r = 0; for (let i = a; i < b; i++) r = Math.max(r, Math.hypot(seats[i].x - cx, seats[i].y - cy, seats[i].z - cz));
    chunks.push({ hi, lo, c: new THREE.Vector3(cx, cy, cz), r: r + 1 });
    a = b;
  }
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere();
  let lastKey = '';
  return {
    mesh: group, base, color, attrs,
    // call before rendering: the chunks in view, near ones detailed. Returns true if the picture's content changed.
    update(camera) {
      camera.updateMatrixWorld();
      fr.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      let key = '';
      for (const k of chunks) {
        sph.set(k.c, k.r);
        const vis = fr.intersectsSphere(sph), near = vis && camera.position.distanceTo(k.c) - k.r * 0.35 < lodDist;      // by the chunk's middle, so a long stand is not detailed all along
        k.hi.visible = near; k.lo.visible = vis && !near; key += near ? 2 : vis ? 1 : 0;
      }
      const changed = key !== lastKey; lastKey = key; return changed;
    },
  };
}

// ─── COLOUR LAYERS ──────────────────────────────────────────────────────────
// paint(list of [indices, hex]) restores the last painted seats to their base
// colour, then applies the new layers in order (later layers win).
export function makePainter(seatView) {
  const { color: arr, base, attrs } = seatView;
  let painted = [];
  return function paint(layers) {
    for (const list of painted) for (const i of list) { arr[i * 3] = base[i * 3]; arr[i * 3 + 1] = base[i * 3 + 1]; arr[i * 3 + 2] = base[i * 3 + 2]; }
    painted = [];
    for (const [list, hex] of layers) {
      if (!list || !list.length) continue;
      const c = typeof hex === 'number' ? lin(hex) : null;
      for (const i of list) {
        const cc = c || hex(i);
        arr[i * 3] = cc.r; arr[i * 3 + 1] = cc.g; arr[i * 3 + 2] = cc.b;
      }
      painted.push(list);
    }
    for (const a of attrs) a.needsUpdate = true;
  };
}

// ─── ЦСКА LETTERING (white seats spelling ЦСКА on sector В, facing the main stand) ──
// Photo (Dec 2026): the four letters are huge — rows 6–22, Ц's tail lower — and each fills one bay between two of
// В's staircases (at 0.1 / 0.3 / 0.5 / 0.7 / 0.9 of the stand): Ц, С, К, А, К just past halfway.
// Each glyph is a shape in metres (x across, 0 = its left edge seen from the pitch) × rows (y up).
// every letter stays ≥ 1.7 m clear of its bay ends, so the staircases and entrances never cut it
const LET_R0 = 5, LET_H = 16;                       // baseline row index (≈5 red rows below), cap height in rows (to row 22)
const band = (x, y, x0, y0, x1, y1, w) => {          // inside a slanted stroke from (x0,y0) to (x1,y1), w metres wide horizontally
  if (y < Math.min(y0, y1) || y > Math.max(y0, y1)) return false;
  const xc = x0 + (x1 - x0) * (y - y0) / (y1 - y0); return Math.abs(x - xc) <= w / 2;
};
// y runs from 0 (baseline) to LET_H (cap height); Ц's tail goes below the baseline
const GLYPH = {
  'Ц': { W: 12.4, c: 0.5, f: (x, y) =>
    (y >= 0 && (x <= 3.2 || (x >= 6.9 && x <= 10.1))) ||                 // two stems, 3.7 m apart
    (y >= 0 && y <= 2.6 && x <= 10.1) ||                                   // bottom bar
    (y < 0 && y >= -2.2 && x >= 8.4 && x <= 12.4) },                       // tail below the baseline, under the right stem
  // С (photo): straight top and bottom bars (~4 rows), a straight left side (3.7 m), the two outer
  // left corners cut off at 45° (chamfers), square ends at the opening — a geometric, not a round С
  'С': { W: 12.6, c: 0.5, f: (x, y) => {
    const t = 3.7, b = 3.9, cx = 3.7, cy = 5.4;      // side width (m), bar height (rows), chamfer (m × rows)
    if (x < 0 || x > 12.6 || y < 0 || y > LET_H) return false;
    if (x / cx + (LET_H - y) / cy < 1 || x / cx + y / cy < 1) return false;   // chamfered outer corners
    return x <= t || y <= b || y >= LET_H - b;
  } },
  // К (photo): stem + two arms growing out of ONE solid junction on the stem (no flat band ends,
  // so no notches); a counter only opens where it is ≥ 1 m (2 seats) wide — no stray single seats
  'К': { W: 15, c: 0.55, f: (x, y) => {
    if (x < 0 || x > 15 || y < 0 || y > LET_H) return false;
    if (x <= 3.4) return true;                                   // stem
    const yJ = 6.8;
    if (y >= yJ) {                                               // upper arm, to the top right
      const xl = 3.0 + (y - yJ) * (9.0 - 3.0) / (LET_H - yJ), xr = xl + 3.9;
      return x <= xr && (x >= xl || xl - 3.4 < 1.0);
    }
    const xr = 7.6 + (yJ - y) * (15 - 7.6) / yJ, xl = xr - 4.2;  // lower arm, to the bottom right
    return x <= xr && (x >= xl || xl - 3.4 < 1.0);
  } },
  // А (photo): flat-topped trapezoid, legs 3.4 m, crossbar, a triangular hole that only opens where
  // it is ≥ 1 m (2 seats) wide (no single-seat tip); ≥ 3 m clear of the staircases either side
  'А': { W: 17.6, c: 0.5, f: (x, y) => {
    const W = 17.6, leg = 3.4, xl = 6.6 * y / LET_H, xr = W - 6.6 * y / LET_H;
    if (y < 0 || y > LET_H || x < xl || x > xr) return false;
    const il = xl + leg, ir = xr - leg;
    if (x <= il || x >= ir) return true;                         // the legs
    if (y >= 3.4 && y <= 6.6) return true;                       // crossbar (photo: rows 3–7)
    if (y > 6.6) return ir - il < 1.0;                           // the hole (filled where under 2 seats → solid apex)
    return false;                                                // the gap between the feet
  } },
};
function markLettering(L) {
  const seg = 2, word = ['Ц', 'С', 'К', 'А'], bays = [0.1, 0.3, 0.5, 0.7, 0.9];
  for (const s of L.seats) {
    if (s.stand !== seg || s.tier !== 0) continue;
    // the glyphs are drawn for a 26-row stand (photo); with more rows they scale up so the word keeps its place
    const k = T1.rows.length / 26, y = (s.ri - Math.round(LET_R0 * k)) / k; if (y < -2.2 || y > LET_H) continue;
    const f = s.u - seg, b = bays.findIndex((v, k) => k < 4 && f >= v && f < bays[k + 1]);
    if (b < 0) continue;
    const SL = segLen(seg, s.d), g = GLYPH[word[b]], bayW = (bays[b + 1] - bays[b]) * SL;
    const x = (f - bays[b]) * SL - (g.c * bayW - g.W / 2);
    if (x >= 0 && x <= g.W && g.f(x, y)) s.letter = true;
  }
}
