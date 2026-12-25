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

export function buildSeatMesh(L) {
  const { seats } = L;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });
  const mesh = new THREE.InstancedMesh(seatGeometry(), mat, seats.length);
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  for (const s of seats) {
    Q.setFromAxisAngle(UP, Math.atan2(-s.nx, -s.nz));     // local +z → toward the pitch
    P.set(s.x, s.y, s.z);
    mesh.setMatrixAt(s.i, M.compose(P, Q, S));
  }
  mesh.instanceMatrix.needsUpdate = true;
  markLettering(L);
  const base = new Float32Array(seats.length * 3);
  // red seats, white ЦСКА letters on sector В, graphite seats in the away section
  const cR = lin(COL.seatRed), cW = lin(COL.seatWhite), cA = lin(COL.seatAway);
  const cP = lin(COL.seatPress);
  for (const s of seats) { const b = L.blocks[s.block], c = s.press ? cP : b.away ? cA : (s.letter || s.white) ? cW : cR; base.set([c.r, c.g, c.b], s.i * 3); }
  mesh.instanceColor = new THREE.InstancedBufferAttribute(base.slice(), 3);
  return { mesh, base };
}

// ─── COLOUR LAYERS ──────────────────────────────────────────────────────────
// paint(list of [indices, hex]) restores the last painted seats to their base
// colour, then applies the new layers in order (later layers win).
export function makePainter(mesh, base) {
  const arr = mesh.instanceColor.array;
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
    mesh.instanceColor.needsUpdate = true;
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
