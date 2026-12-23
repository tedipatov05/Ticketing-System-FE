// ─── GEOMETRY ───────────────────────────────────────────────────────────────
// The bowl has one cross-section all the way round, so it is built by sweeping a
// (d, y) profile along the oval (layout.js ovalPt). Then the radial stair aisles
// with their lighter steps, the vomitory tunnels and the skybox glass.

import * as THREE from 'three';
import {
  PL, PW, TIERS, T1, COL, BOWL_DEPTH, BOWL_TOP, layoutFor,
  SKY_SEG, A_SEG, A_ROWS, BAL_F, BAL_Y, N_BACK, VIP_LEVELS, CATER, STANDS, isOpenSeg, SECTOR_HW, AISLE_HW, G_WRAP, wrapEd, OPEN_BACK_N, WRAPS,
} from './config.js';
import { ovalPt, aisleUs, segLen } from './layout.js';
import { lin, std } from './materials.js';
const STEP = 1.0;
export const OPEN_BACK_FLOOR = 6.0;   // open back of Г: top of the concourse roof behind the parapet (= louvre underside)   // the roof's front slab sits this far behind the second slab edge

// u samples around the oval: straights need only their ends, arcs get ARC steps.
// from / count: a run of whole segments (default: the full loop).
export function uSamples(ARC = 28, from = 0, count = 8) {
  const us = [];
  for (let k = 0; k < count; k++) {
    const seg = from + k;
    if (seg % 2 === 0) us.push(seg);
    else for (let j = 0; j < ARC; j++) us.push(seg + j / ARC);
  }
  us.push(from + count);
  return us;
}

// Sweep a list of profile edges {a:[d,y], b:[d,y], c:THREE.Color} round the oval.
// The outward normal of an edge a→b is its direction turned +90° in (d, y): walk
// the profile so that open air is on the left (front up, over the top, back down).
export function sweep(edges, { us = uSamples(), uv = false } = {}) {
  const pos = [], nor = [], col = [], uvs = [], idx = [];
  const pts = us.map(u => ovalPt(u, 0));
  let ulen = 0; const ul = [0];
  for (let k = 1; k < us.length; k++) { ulen += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z); ul.push(ulen); }

  for (const e of edges) {
    const [d0, y0] = e.a, [d1, y1] = e.b;
    const ed = d1 - d0, ey = y1 - y0, el = Math.hypot(ed, ey) || 1;
    const nd = -ey / el, ny = ed / el;                // CCW turn: open-air side
    const base = pos.length / 3;
    for (let k = 0; k < us.length; k++) {
      const pa = ovalPt(us[k], d0), pb = ovalPt(us[k], d1);
      pos.push(pa.x, y0, pa.z, pb.x, y1, pb.z);
      const nx = nd * pa.nx, nz = nd * pa.nz;
      nor.push(nx, ny, nz, nx, ny, nz);
      col.push(e.c.r, e.c.g, e.c.b, e.c.r, e.c.g, e.c.b);
      if (uv) uvs.push(ul[k] / (e.uvScale || 10), 0, ul[k] / (e.uvScale || 10), 1);
    }
    // winding: make the face normal agree with the analytic normal
    const A = new THREE.Vector3(pos[base * 3], pos[base * 3 + 1], pos[base * 3 + 2]);
    const B = new THREE.Vector3(pos[base * 3 + 3], pos[base * 3 + 4], pos[base * 3 + 5]);
    const C = new THREE.Vector3(pos[base * 3 + 6], pos[base * 3 + 7], pos[base * 3 + 8]);
    const fn = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
    const flip = fn.dot(new THREE.Vector3(nor[base * 3], nor[base * 3 + 1], nor[base * 3 + 2])) < 0;
    for (let k = 0; k < us.length - 1; k++) {
      const a = base + k * 2, b = a + 1, c = a + 2, d = a + 3;
      if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}

// polyline of (d,y) points → edges, each with its own colour
export function path(points, cols) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) out.push({ a: points[i], b: points[i + 1], c: Array.isArray(cols) ? cols[i] : cols });
  return out;
}

// ─── BOWL STRUCTURE ────────────────────────────────────────────────────────
export function buildBowl(L) {
  const grp = new THREE.Group();
  const cT = lin(COL.tread), cR = lin(COL.riser), cF = lin(COL.fascia), cS = lin(COL.soffit),
        cP = lin(COL.plaster), cRim = lin(COL.rim);
  const jitter = (c, k) => c.clone().multiplyScalar(1 + ((k * 7919) % 13 - 6) / 160);   // per-row tone, reads as precast units
  const cW = lin(COL.skyFascia), cOak = lin(0x8a6440), cDk = lin(0x24252a);
  const steps = (E, t, ti, n = t.rows.length) => {
    for (let i = 0; i < n; i++) {
      const r = t.rows[i];
      E.push({ a: [r.d, r.y], b: [r.d + r.T, r.y], c: jitter(cT, i + ti * 50) });
      const nx = t.rows[i + 1];
      if (nx && i < n - 1) E.push({ a: [r.d + r.T, r.y], b: [r.d + r.T, nx.y], c: cR });
    }
  };

  // ── every stand but А: seating up to the dark concourse wall, deck to the facade
  const EN = [...path([[T1.d0, 0], [T1.d0, T1.y0]], cF)];
  steps(EN, T1, 0);
  EN.push(...path([[T1.dEnd, T1.yEnd], [N_BACK, T1.yEnd], [N_BACK, BOWL_TOP], [BOWL_DEPTH + 3, BOWL_TOP]], [jitter(cT, 99), lin(0x24252a), cS]));
  const full = new THREE.Mesh(OPEN_BACK_N < 5 ? sweep(EN, { us: uSamples(28, OPEN_BACK_N, 5 - OPEN_BACK_N) }) : new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));   // closed-back stands (none left: Г, В, Б are open)
  // sectors Г and В (photos): OPEN back — the top row ends on a light walkway with a low white parapet,
  // then nothing up to the roof but columns; the trees show through the louvres
  const EG = [...path([[T1.d0, 0], [T1.d0, T1.y0]], cF)];
  steps(EG, T1, 0);
  EG.push(...path([[T1.dEnd, T1.yEnd], [N_BACK + 0.6, T1.yEnd], [N_BACK + 0.6, T1.yEnd + 1.1], [N_BACK + 0.85, T1.yEnd + 1.1],
    [N_BACK + 0.85, OPEN_BACK_FLOOR], [BOWL_DEPTH + 3.6, OPEN_BACK_FLOOR]], [jitter(cT, 99), cW, cW, cW, lin(0x8f8c86)]));
  grp.add(new THREE.Mesh(sweep(EG, { us: uSamples(28, 0, OPEN_BACK_N) }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })));

  // ── sector А, the main stand: lower seating, walkway, then two hospitality floors —
  //    each a white slab edge with a solid balustrade, an outdoor armchair row and a
  //    continuous glazed lounge — then the roof's front slab and the deck
  const lastA = T1.rows[A_ROWS - 1], dA = lastA.d + lastA.T, [L1, L2] = VIP_LEVELS;
  const cCarpet = lin(0x5a2a2c), cLounge = lin(0xefe2cc), cCeil = lin(0xe6e2da);
  const EA = [...path([[T1.d0, 0], [T1.d0, T1.y0]], cF)];
  steps(EA, T1, 0, A_ROWS);
  const floorPts = (L, yBelow) => [
    [L.front, yBelow], [L.front, L.floor + 0.45], [L.front + 0.25, L.floor + 0.45], [L.front + 0.25, L.floor],   // slab edge + low upstand (glass rail above)
    [L.back, L.floor], [L.back, L.ceil],                                                                     // floor, lit back wall
  ];
  const floorCols = [cW, cW, cW, cCarpet, cLounge];
  const caterCols = [cW, cW, cW, lin(0x8a7f73), lin(0xe8cfa6)];   // floor 1: stone floor, warm bar wall
  const C = CATER;
  EA.push(...path([
    [dA, lastA.y], ...floorPts(C, lastA.y),                // floor 1: bar + catering lounge
    [L1.front, C.ceil],                                    // its ceiling, out to the next slab edge
    ...floorPts(L1, C.ceil).slice(1),                      // floor 2: skyboxes
    [L2.front, L1.ceil],
    ...floorPts(L2, L1.ceil).slice(1),                     // floor 3: skyboxes
    [L2.front + STEP, L2.ceil], [L2.front + STEP, BOWL_TOP], [BOWL_DEPTH + 3, BOWL_TOP],   // ceiling, roof front slab, deck
  ], [jitter(cT, 98), ...caterCols, cCeil, ...floorCols, cCeil, ...floorCols, cCeil, cW, lin(COL.roof)]));
  const main = new THREE.Mesh(sweep(EA, { us: uSamples(28, A_SEG, 1) }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));

  // ── the two open vehicle-access corners beside the main stand: concrete floor out to a
  //    dark back wall with the vehicle gate, deck above
  const EO = path([[T1.d0, 0.03], [N_BACK, 0.03], [N_BACK, BOWL_TOP], [BOWL_DEPTH + 3, BOWL_TOP]], [lin(0xb4b0a8), lin(0x9d9a93), cS]);   // grey concrete back wall (photo)
  for (const seg of [0, 1, 2, 3, 4, 5, 6, 7].filter(isOpenSeg)) {
    const m = new THREE.Mesh(sweep(EO, { us: uSamples(28, seg, 1) }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    m.receiveShadow = true; grp.add(m);
  }

  // ── white end walls where a stand stops at an open corner (its own cross-section)
  const fullOutline = [[T1.d0, 0], [T1.d0, T1.y0]];
  T1.rows.forEach(r => { fullOutline.push([r.d, r.y], [r.d + r.T, r.y]); });
  fullOutline.push([N_BACK, T1.yEnd], [N_BACK, BOWL_TOP], [BOWL_DEPTH + 3, BOWL_TOP], [BOWL_DEPTH + 3, 0]);
  const aOutline = [[T1.d0, 0], [T1.d0, T1.y0]];
  T1.rows.slice(0, A_ROWS).forEach(r => { aOutline.push([r.d, r.y], [r.d + r.T, r.y]); });
  aOutline.push([CATER.front, lastA.y], [CATER.front, CATER.floor + 0.45], [L1.front, CATER.ceil], [L1.front, L1.floor + 0.45], [L2.front, L1.ceil], [L2.front, L2.floor + 0.45],
    [L2.front + STEP, L2.ceil], [L2.front + STEP, BOWL_TOP], [BOWL_DEPTH + 3, BOWL_TOP], [BOWL_DEPTH + 3, 0]);
  const capMat = new THREE.MeshStandardMaterial({ color: lin(COL.skyFascia), roughness: 0.85, side: THREE.DoubleSide });   // white end walls
  for (let seg = 0; seg < 8; seg++) {
    if (!isOpenSeg(seg)) continue;
    for (const [u, nb] of [[seg, (seg + 7) % 8], [seg + 1, (seg + 1) % 8]]) {   // both ends of the open corner
      if (isOpenSeg(nb)) continue;
      const outline = nb === A_SEG ? aOutline : fullOutline;
      const g = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([d, y]) => new THREE.Vector2(d, y)))), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const p = ovalPt(u, P.getX(i)); P.setXYZ(i, p.x, P.getY(i), p.z); }
      g.computeVertexNormals();
      const cap = new THREE.Mesh(g, capMat); cap.castShadow = cap.receiveShadow = true; grp.add(cap);
    }
    // vehicle gate in the back wall with a white lintel over it
    const mid = seg + 0.5, M = new THREE.Matrix4();
    const gate = new THREE.Mesh(new THREE.BoxGeometry(7.5, 5.2, 0.4), new THREE.MeshBasicMaterial({ color: 0x08090b }));
    placeOne(gate, mid, N_BACK - 0.15, 2.6, M); grp.add(gate);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.7, 0.6), new THREE.MeshStandardMaterial({ color: lin(COL.skyFascia), roughness: 0.8 }));
    placeOne(lintel, mid, N_BACK - 0.3, 5.55, M); grp.add(lintel);
    // glazing either side of the gate (photo: office / first-aid windows in the corner's back wall)
    for (const off of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 0.1), std(0x5d7184, 0.1, 0.6));
      placeOne(w, mid + off * 7.2 / segLen(seg, N_BACK), N_BACK - 0.08, 2.0, M); grp.add(w);
    }
    // glass screens towards the pitch
    const scr = sweep(path([[T1.d0 + 0.3, 2.5], [T1.d0 + 0.3, 0.05]], lin(0xffffff)), { us: uSamples(28, seg, 1) });
    grp.add(new THREE.Mesh(scr, new THREE.MeshStandardMaterial({ color: lin(0xcfe2f0), transparent: true, opacity: 0.3, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false, vertexColors: true })));
  }

  for (const m of [full, main]) { m.receiveShadow = true; m.castShadow = true; grp.add(m); }
  for (const w of WRAPS) grp.add(buildGWrap(w));

  // white raking end walls where the main stand's lower seating stops (photo: the sloped white wall)
  const rake = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: lin(COL.skyFascia), roughness: 0.8 }), 2);
  const RM = new THREE.Matrix4();
  [A_SEG, A_SEG + 1].forEach((u, k) => {
    const s = k ? -1 : 1, du = 0.22 / segLen(A_SEG, 0);                     // just inside the main stand
    const a = ovalPt(u + s * du, T1.d0 - 0.2), b = ovalPt(u + s * du, BAL_F);
    const p = new THREE.Vector3(a.x, T1.y0 + 0.55, a.z), q = new THREE.Vector3(b.x, BAL_Y + 0.55, b.z);
    rake.setMatrixAt(k, beamMatrix(p, q, 0.4, 1.2, RM));
  });
  rake.instanceMatrix.needsUpdate = true; rake.castShadow = true; grp.add(rake);

  // glass segregation fence on the home side of the away section (Б6–Б7), front row to back (the far side
  // is the raking wall of the corner wrap)
  const fence = [];
  const bSeg = STANDS.findIndex(s => s.away), bSt = STANDS[bSeg], nbB = bSt.ent.length, fOff = (AISLE_HW + 0.08) / segLen(bSeg, 10);
  for (const u of [bSeg + bSt.away[0] / nbB + fOff]) T1.rows.forEach((r, i) => {   // beside the stair, on the away side
    fence.push([u, r.d + r.T / 2, r.y + 1.1, 0.06, 2.2, r.T]);
  });
  // pitch-side fences (photo from Г18, Dec 2026): tall welded steel MESH on round posts with a gate at
  // the foot of every staircase — along the ultras end Г (straight + corner) and the away section Б6–Б7
  const bA = STANDS[bSeg];
  const fenceRuns = [[0, 1], [bSeg + bA.away[0] / nbB, bSeg + 1]];   // the Г|В corner has its front terrace + rail instead
  grp.add(buildMeshFences(L, fenceRuns));
  // the home | away segregation up the rake: the same mesh, on posts at every row
  const mm = meshMaterial();
  const fm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mm, fence.length);
  fence.forEach((f, i) => placeBox(fm, i, ...f));
  fm.instanceMatrix.needsUpdate = true; grp.add(fm);
  const fpo = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8), std(0xc3c7cc, 0.35, 0.85), fence.length);
  fence.forEach(([u, d, y, , h, T], i) => { const p = ovalPt(u, d - T / 2); fpo.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p.x, y, p.z), new THREE.Quaternion(), new THREE.Vector3(1, h + 0.1, 1))); });
  fpo.instanceMatrix.needsUpdate = true; grp.add(fpo);
  grp.add(buildSafeStanding(L));
  grp.add(buildPressDesks(L));
  grp.add(buildCatering());
  for (let seg = 0; seg < 8; seg++) if (STANDS[seg].frontPlatform) grp.add(buildFrontTerrace(seg, STANDS[seg].frontPlatform, STANDS[seg].doorF ?? 0.36));

  grp.add(buildAisles(L));
  grp.add(buildVomitories(L));
  grp.add(buildSkyGlass());
  return grp;
}

// ─── AISLES ─────────────────────────────────────────────────────────────────
// Radial stair aisles at every block border: a light nosing on each tread and an
// intermediate half-step, so they read as stairs between the blocks (guide: "aisles
// with lighter steps every few metres").
const UPV = new THREE.Vector3(0, 1, 0);
function placeBox(mesh, i, u, d, y, w, h, depth, M = new THREE.Matrix4()) {
  const p = ovalPt(u, d);
  const q = new THREE.Quaternion().setFromAxisAngle(UPV, Math.atan2(p.nx, p.nz));
  mesh.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, y, p.z), q, new THREE.Vector3(w, h, depth)));
}

// stair aisles only at the entrances (photos): light nosings + half steps from the front row to
// the back row, straight through the entrance opening
function buildAisles(L) {
  const list = [];
  for (const v of L.stairs) {
    const t = TIERS[v.tier];
    t.rows.forEach((r, i) => {
      if (v.seg === A_SEG && i >= A_ROWS) return;                    // main stand: VIP floors above row 14
      if (v.maxRow != null && (i > v.maxRow || i < v.minRow)) return;
      const hw = AISLE_HW;
      const n = t.rows[i + 1], rise = n ? n.y - r.y : 0;
      list.push([v.u, r.d + r.T / 2, r.y + 0.02, 2 * hw, 0.04, r.T]);                              // tread nosing
      if (rise > 0.22) list.push([v.u, r.d + r.T * 0.75, r.y + rise / 4, 2 * hw - 0.06, rise / 2, r.T / 2]); // half step
    });
  }
  // bare flights on both sides of an entrance mouth (corner photo): light treads + half steps, from the
  // entrance's rows up one row, each as wide as the entrance's side walls are far apart
  for (const f of L.flanks) {
    const t = TIERS[f.tier];
    for (let i = f.from; i <= f.to && i < t.rows.length; i++) {
      const r = t.rows[i], n = t.rows[i + 1], rise = n ? n.y - r.y : 0, u = f.u + f.off / segLen(f.seg, r.d + r.T / 2);
      list.push([u, r.d + r.T / 2, r.y + 0.02, 2 * f.hw, 0.04, r.T]);
      if (rise > 0.22) list.push([u, r.d + r.T * 0.75, r.y + rise / 4, 2 * f.hw - 0.06, rise / 2, r.T / 2]);
    }
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(COL.aisle, 0.85), list.length);
  list.forEach((a, i) => placeBox(mesh, i, ...a));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.receiveShadow = true;
  const grp = new THREE.Group(); grp.add(mesh);
  // a steel handrail up the middle of every staircase + posts, and a small gate in the pitch wall
  // at its foot (photos)
  const rails = [], posts = [], gates = [], UPv = new THREE.Vector3(0, 1, 0);
  for (const v of L.stairs) {
    const t = TIERS[v.tier], nR = v.seg === A_SEG ? A_ROWS : t.rows.length;
    const P = (i, h) => { const r = t.rows[i], p = ovalPt(v.u, r.d + r.T / 2); return new THREE.Vector3(p.x, r.y + h, p.z); };
    for (let i = 0; i + 1 < nR; i++) {
      if (L.voms.some(e => e.tier === v.tier && Math.abs(e.u - v.u) < 1e-6 && i + 1 >= e.from && i <= e.to + 1)) continue;   // through the entrance opening
      if (v.maxRow != null && (i + 1 > v.maxRow || i < v.minRow)) continue;
      rails.push([P(i, 0.95), P(i + 1, 0.95)]);
      if (i % 3 === 0) posts.push(P(i, 0.48));
    }
    // the dark pitch-wall gate — except where the mesh fence (Г, away Б6–Б7) carries its own steel gate
    const inFence = v.u < 2 || (STANDS[v.seg].away && v.u >= v.seg + STANDS[v.seg].away[0] / STANDS[v.seg].ent.length - 0.01);
    if (v.minRow == null && !inFence) gates.push(v.u);
  }
  const rm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xa9adb3, 0.35, 0.85), rails.length), M = new THREE.Matrix4();
  rails.forEach(([p, q], i) => rm.setMatrixAt(i, beamMatrix(p, q, 0.05, 0.05, M)));
  const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.95, 0.05), std(0xa9adb3, 0.35, 0.85), posts.length);
  posts.forEach((p, i) => pm.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)));
  const gm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 1.15, 0.12), new THREE.MeshBasicMaterial({ color: 0x15171a }), gates.length);
  gates.forEach((u, i) => placeBox(gm, i, u, T1.d0 - 0.03, 0.62, 1, 1, 1, M));
  [rm, pm, gm].forEach(m => { m.instanceMatrix.needsUpdate = true; grp.add(m); });
  return grp;
}
function placeOne(mesh, u, d, y) {
  const p = ovalPt(u, d);
  mesh.position.set(p.x, y, p.z); mesh.rotation.set(0, Math.atan2(p.nx, p.nz), 0);
}

// ─── FENCES + SAFE STANDING (photo from sector Г18) ──────────────────────────────
let _meshMat = null;
function meshMaterial() {                           // welded steel mesh: thin light bars, see-through between
  if (_meshMat) return _meshMat;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64); g.fillStyle = 'rgba(214,218,222,0.95)';
  for (let k = 0; k < 64; k += 16) { g.fillRect(k, 0, 2, 64); g.fillRect(0, k, 64, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1); t.anisotropy = 8;
  return (_meshMat = new THREE.MeshStandardMaterial({ map: t, color: lin(0xe2e5e8), transparent: true, opacity: 0.55, alphaTest: 0.02,
    metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide, depthWrite: false }));
}
function buildMeshFences(L, runs) {
  const grp = new THREE.Group(), H = 2.8, d = T1.d0 + 0.12, y0 = T1.y0, M = new THREE.Matrix4();
  const steel = std(0xc3c7cc, 0.35, 0.85), posts = [], gates = [];
  for (const [ua, ub] of runs) {
    const us = [ua]; for (let u = Math.ceil(ua * 28) / 28; u < ub; u += 1 / 28) if (u > ua + 1e-6) us.push(u); us.push(ub);
    // mesh panel (uv: ~0.25 m squares), top rail and a mid rail
    grp.add(new THREE.Mesh(sweep(path([[d, y0 + H], [d, y0]], lin(0xffffff)).map(e => ({ ...e, uvScale: 1.0 })), { us, uv: true }), (() => {
      const m = meshMaterial().clone(); m.map = m.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(1, H * 4 / 4); return m; })()));
    for (const y of [y0 + H, y0 + 1.15]) grp.add(new THREE.Mesh(sweep(path([[d - 0.05, y - 0.05], [d - 0.05, y + 0.05], [d + 0.05, y + 0.05]], lin(0xc3c7cc)), { us }),
      new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.35 })));
    for (let k = 0; k < 8; k++) { const sg = Math.floor(ua) + k; if (sg >= ub) break;
      const n = Math.max(1, Math.round(segLen(sg, d) / 2.5)); for (let j = 0; j <= n; j++) { const u = sg + j / n; if (u >= ua - 1e-6 && u <= ub + 1e-6) posts.push(u); } }
    for (const st of L.stairs) if (st.u > ua + 0.005 && st.u < ub - 0.005 && st.minRow == null) gates.push(st.u);
  }
  const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, H + 0.25, 8), steel, posts.length);
  posts.forEach((u, i) => { const p = ovalPt(u, d); pm.setMatrixAt(i, M.makeTranslation(p.x, y0 + (H + 0.25) / 2, p.z)); });
  // gates: a square steel frame with a cross bar at the foot of each staircase (photo)
  const gm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, gates.length * 5);
  let gi = 0;
  for (const u of gates) {
    const q = 1.5 / segLen(Math.floor(u), d);
    for (const o of [-q / 2, q / 2]) placeBox(gm, gi++, u + o, d - 0.08, y0 + 1.25, 0.07, 2.5, 0.07, M);
    for (const y of [y0 + 2.5, y0 + 1.3, y0 + 0.05]) placeBox(gm, gi++, u, d - 0.08, y, 1.5, 0.07, 0.07, M);
  }
  [pm, gm].forEach(m => { m.instanceMatrix.needsUpdate = true; m.castShadow = true; grp.add(m); });
  return grp;
}
// safe-standing rails in the ultras end (photo): a steel rail in front of every row at ~1 m, on posts
function buildSafeStanding(L) {
  const beams = [], posts = [], M = new THREE.Matrix4();
  const byRow = {};
  for (const s of L.seats) if (s.stand === 0 || s.stand === 1) (byRow[s.stand * 100 + s.ri] ??= []).push(s);
  for (const list of Object.values(byRow)) {
    list.sort((a, b) => a.u - b.u);
    const r = T1.rows[list[0].ri], dR = r.d + 0.12, P = s => { const p = ovalPt(s.u, dR); return new THREE.Vector3(p.x, r.y + 1.0, p.z); };
    let run = [list[0]];
    const flush = () => {
      for (let k = 0; k < run.length - 1; k += 4) { const a = run[k], b = run[Math.min(run.length - 1, k + 4)]; beams.push([P(a), P(b)]); posts.push(P(a)); }
      if (run.length) posts.push(P(run[run.length - 1]));
    };
    for (let k = 1; k < list.length; k++) {
      const a = list[k - 1], b = list[k], gap = Math.hypot(a.x - b.x, a.z - b.z);
      if (gap > 0.8) { flush(); run = []; }
      run.push(b);
    }
    flush();
  }
  const steel = std(0xc3c7cc, 0.35, 0.85);
  const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, beams.length);
  beams.forEach(([p, q], i) => bm.setMatrixAt(i, beamMatrix(p, q, 0.06, 0.06, M)));
  const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1.0, 0.05), steel, posts.length);
  posts.forEach((p, i) => pm.setMatrixAt(i, M.makeTranslation(p.x, p.y - 0.5, p.z)));
  const grp = new THREE.Group();
  [bm, pm].forEach(m => { m.instanceMatrix.needsUpdate = true; grp.add(m); });
  return grp;
}

// ─── FRONT TERRACE OF THE Г | В CORNER (photo) ────────────────────────────────────
// The front `n` rows are solid: a curved white wall from the apron up to the walkway, the walkway at
// the height of row n−1, a steel rail along its front edge and one where it steps up to the seats,
// and a white block with a dark door low on the curve.
function buildFrontTerrace(seg, n, doorF) {
  const grp = new THREE.Group(), rows = T1.rows, yW = rows[n - 1].y, dB = rows[n].d, M = new THREE.Matrix4();
  const us = uSamples(28, seg, 1), cW = lin(0xe9e8e4);
  grp.add(new THREE.Mesh(sweep([
    { a: [T1.d0, 0], b: [T1.d0, yW + 0.15], c: cW },               // curved front wall
    { a: [T1.d0, yW + 0.15], b: [T1.d0 + 0.3, yW + 0.15], c: cW },  // its coping
    { a: [T1.d0 + 0.3, yW], b: [dB, yW], c: lin(0xcfccc5) },        // the walkway
  ], { us }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })));
  // steel rails: along the front edge and at the step up to the first seated row
  const steel = std(0xc3c7cc, 0.35, 0.85), posts = [];
  for (const [dR, y] of [[T1.d0 + 0.2, yW + 0.15], [dB - 0.1, yW]]) {
    grp.add(new THREE.Mesh(sweep(path([[dR - 0.04, y + 1.05], [dR - 0.04, y + 1.12], [dR + 0.04, y + 1.12]], lin(0xc3c7cc)), { us }),
      new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.35 })));
    const k = Math.round(segLen(seg, dR) / 1.6);
    for (let j = 0; j <= k; j++) { const p = ovalPt(seg + j / k, dR); posts.push(new THREE.Vector3(p.x, y + 0.56, p.z)); }
  }
  const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1.12, 0.05), steel, posts.length);
  posts.forEach((p, i) => pm.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z))); pm.instanceMatrix.needsUpdate = true; grp.add(pm);
  // white block with a dark door, low on the curve, a little towards Г (photo)
  const blk = new THREE.Mesh(new THREE.BoxGeometry(5, yW + 0.15, 2.2), std(0xe9e8e4, 0.85));
  placeOne(blk, seg + doorF, T1.d0 + 0.9, (yW + 0.15) / 2); grp.add(blk);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.3, 0.06), new THREE.MeshBasicMaterial({ color: lin(0x0b0c0f) }));
  placeOne(door, seg + doorF + (doorF < 0.5 ? 0.02 : -0.02), T1.d0 - 0.22, 1.15); grp.add(door);
  return grp;
}

// ─── FLOOR 1 OF THE MAIN STAND: BAR + CATERING (open to every sector-А ticket) ─────────
// Behind the glazing: long bar counters against the warm back wall with bottle shelves, high tables
// with stools, warm pendant lights; at the slab edge a standing terrace with drink ledges on the rail.
function buildCatering() {
  const grp = new THREE.Group(), M = new THREE.Matrix4(), C = CATER, SL = segLen(A_SEG, C.glass);
  const span = u => u > A_SEG + 0.03 && u < A_SEG + 0.97;
  const bars = [], shelves = [], tables = [], stools = [], lamps = [], ledges = [];
  for (let k = 0; k < 7; k++) {                                  // seven bar counters, 9 m long, along the back wall
    const uc = A_SEG + (k + 0.5) / 7, w = 9;
    bars.push([uc, C.back - 1.1, C.floor + 0.55, w, 1.1, 0.7]);
    shelves.push([uc, C.back - 0.12, C.floor + 1.9, w, 1.2, 0.22]);
  }
  for (let x = 2; x < SL - 2; x += 3.2) {                        // high tables + stools in the lounge
    const u = A_SEG + x / SL; if (!span(u)) continue;
    tables.push([u, C.glass + 1.6, C.floor + 1.05, 0.7, 0.06, 0.7], [u, C.glass + 1.6, C.floor + 0.52, 0.08, 1.04, 0.08]);
    for (const o of [-0.55, 0.55]) stools.push([u + o / SL, C.glass + 1.6, C.floor + 0.38, 0.38, 0.76, 0.38]);
    lamps.push([u, C.glass + 2.4, C.ceil - 0.35, 0.45, 0.25, 0.45]);
  }
  for (let x = 1.5; x < SL - 1.5; x += 6) { const u = A_SEG + x / SL; if (span(u)) ledges.push([u, C.front + 0.32, C.floor + 1.08, 4.5, 0.05, 0.3]); }
  const mk = (list, mat) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length); list.forEach((a, i) => placeBox(m, i, ...a, M)); m.instanceMatrix.needsUpdate = true; grp.add(m); };
  mk(bars, std(0x3a2a22, 0.5, 0.1));                              // dark-wood bar counters
  mk(shelves, new THREE.MeshBasicMaterial({ color: lin(0xd9b77a) })); // lit bottle shelves
  mk(tables, std(0x26282c, 0.4, 0.5));
  mk(stools, std(0xc8102e, 0.5));                                 // red stools
  mk(lamps, new THREE.MeshBasicMaterial({ color: lin(0xffe2a8) })); // warm pendants
  mk(ledges, std(0xf1efea, 0.5));                                 // drink ledges on the terrace rail
  // "БАР · BAR" signs hanging just inside the glass
  const t = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#c8102e'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fff'; g.font = '800 34px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('БАР · BAR', 128, 34); const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding; return tx; })();
  for (const f of [0.18, 0.5, 0.82]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
    placeOne(m, A_SEG + f, C.glass + 0.25, C.ceil - 0.55); m.rotation.y += Math.PI; grp.add(m);
  }
  return grp;
}

// ─── PRESS TRIBUNE (А3–А4, rows 5–14 of the zone in config) ──────────────────────────
// A long red desk on every other row with the press seats tucked under its back edge (close-up photo),
// a modesty panel to the tread, a laptop + a little lamp per two places, a "ПРЕСА · PRESS" sign.
function buildPressDesks(L) {
  const grp = new THREE.Group(), M = new THREE.Matrix4(), rows = T1.rows;
  const tops = [], panels = [], laptops = [], screens = [], lamps = [];
  const byRow = {};
  for (const s of L.seats) if (s.press) (byRow[s.ri] ??= []).push(s);
  for (const [riS, list] of Object.entries(byRow)) {
    const ri = +riS, r = rows[ri], f = rows[ri - 1], SL = segLen(A_SEG, r.d);
    list.sort((a, b) => a.u - b.u);
    // one desk per unbroken run of press seats (the 0.286 stair + entrance splits the zone)
    const runs = [[list[0]]];
    for (let k = 1; k < list.length; k++) { if ((list[k].u - list[k - 1].u) * SL > 0.8) runs.push([]); runs[runs.length - 1].push(list[k]); }
    for (const run of runs) {
      const u0 = run[0].u - 0.3 / SL, u1 = run[run.length - 1].u + 0.3 / SL, uc = (u0 + u1) / 2, w = (u1 - u0) * SL;
      // the worktop reaches back OVER the front of the seats, so the seats sit tucked under it (photo)
      const dTop0 = f.d + 0.3, dTop1 = r.d + 0.3, yTop = r.y + 0.74;
      tops.push([uc, (dTop0 + dTop1) / 2, yTop, w, 0.06, dTop1 - dTop0]);
      panels.push([uc, dTop0 + 0.02, (f.y + yTop) / 2, w, yTop - f.y, 0.05]);
      for (let k = 0; k + 1 < run.length; k += 2) {
        const u = run[k].u;
        laptops.push([u, dTop1 - 0.45, yTop + 0.04, 0.36, 0.02, 0.26]);
        screens.push([u, dTop1 - 0.6, yTop + 0.16, 0.36, 0.24, 0.02]);
        if (k % 4 === 0 && run[k + 1]) lamps.push([run[k + 1].u, dTop0 + 0.12, yTop + 0.12, 0.08, 0.22, 0.08]);
      }
    }
  }
  // the sign on the front wall below the press zone
  const pz = STANDS[A_SEG].press;
  if (pz) {
    const t = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d');
      g.fillStyle = '#16181c'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#fff'; g.font = '800 38px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('ПРЕСА  ·  PRESS', 256, 34); const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding; return tx; })();
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.55), new THREE.MeshBasicMaterial({ map: t }));
    const r4 = rows[pz.fromRow];
    placeOne(sg, A_SEG + (pz.f0 + pz.f1) / 2, r4.d - 0.03, r4.y - 0.3); sg.rotation.y += Math.PI; grp.add(sg);   // on the riser under the first desk
  }
  const mk = (list, mat) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length); list.forEach((a, i) => placeBox(m, i, ...a, M)); m.instanceMatrix.needsUpdate = true; m.castShadow = true; grp.add(m); };
  mk(tops, std(0xc8102e, 0.45));                                    // red worktops (ЦСКА red)
  mk(panels, std(0xa50d26, 0.6));                                   // red modesty panels, a shade darker
  mk(laptops, std(0x2a2c30, 0.4, 0.5));                             // laptop bases
  mk(screens, new THREE.MeshBasicMaterial({ color: lin(0x8fb4d6) })); // lit laptop screens
  mk(lamps, std(0x1b1c1f, 0.5, 0.4));                               // desk lamps / microphones
  return grp;
}

// ─── Г END BESIDE THE VEHICLE CORNER (photo) ─────────────────────────────────────
// Upper rows wrapped into the corner, each row a solid concrete step down to the ground (so
// together they make the grey raking side wall), and the white block with a door that replaces
// the front rows at the very end of the stand.
function buildGWrap(w) {               // w.side −1: the stand's start meets the corner before it; +1: its end, the corner after
  const grp = new THREE.Group(), g0 = w.seg, sd = w.side, cs = (g0 + (sd < 0 ? 7 : 1)) % 8, M = new THREE.Matrix4();
  const cT = lin(COL.tread), cR = lin(COL.riser), cA = lin(COL.aisle), cTop = lin(0xd9d6cf);
  const rows = T1.rows, last = rows.length - 1, W = G_WRAP.wall;
  const U0 = sd < 0 ? g0 + 8 : g0 + 1, uAt = (e, d) => U0 + sd * e / segLen(cs, d);   // e metres into the corner from the stand's end
  // a lofted strip between two (d, y) points, from e(d) metres into the corner to the end of Г:
  // straight-sided in plan, so it follows the raking edge exactly
  const pos = [], col = [], idx = [];
  const NS = 14;
  function loft(d0, y0, d1, y1, e0, e1, c, eIn0 = 0, eIn1 = 0) {
    const b = pos.length / 3;
    for (let k = 0; k <= NS; k++) for (const [d, y, eo, ei] of [[d0, y0, e0, eIn0], [d1, y1, e1, eIn1]]) {
      const e = ei + (eo - ei) * k / NS, p = ovalPt(uAt(e, d), d);
      pos.push(p.x, y, p.z); col.push(c.r, c.g, c.b);
    }
    for (let k = 0; k < NS; k++) { const a = b + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const E = wrapEd, dS = rows[G_WRAP.frontRows].d;
  for (let ri = G_WRAP.frontRows; ri <= last; ri++) {
    const r = rows[ri], d1 = ri === last ? N_BACK : r.d + r.T, pv = rows[ri - 1];
    loft(r.d, ri === G_WRAP.frontRows ? 0 : pv.y, r.d, r.y, E(r.d), E(r.d), cR);                 // riser (first one down to the ground)
    loft(r.d, r.y, d1, r.y, E(r.d), E(d1), cT);                                                   // tread
    // the diagonal stair just inside the wall: lighter treads + a half step on each riser
    const a0 = E(r.d) - W, a1 = E(d1) - W, b0 = Math.max(0, a0 - G_WRAP.aisle), b1 = Math.max(0, a1 - G_WRAP.aisle);
    if (a0 > 0.2) {
      loft(r.d, r.y + 0.02, d1, r.y + 0.02, a0, a1, cA, b0, b1);
      const n = rows[ri + 1];
      if (n) loft(r.d + r.T / 2, r.y + (n.y - r.y) / 2, r.d + r.T, r.y + (n.y - r.y) / 2, a0, a1, cA, b0, b1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const wm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }));
  wm.castShadow = wm.receiveShadow = true; grp.add(wm);

  // the smooth raking wall along the edge: grey outer face to the ground, white coping on top,
  // inner face down to the treads — sampled along d
  const rakeY = d => { // the treads' height at depth d, smoothed into a line through the row fronts, + balustrade
    for (let i = rows.length - 1; i >= 0; i--) if (d >= rows[i].d) { const n = rows[i + 1]; return n ? rows[i].y + (n.y - rows[i].y) * (d - rows[i].d) / rows[i].T : rows[i].y; }
    return rows[0].y;
  };
  const treadY = d => { for (let i = rows.length - 1; i >= 0; i--) if (d >= rows[i].d) return rows[i].y; return 0; };
  const wp = [], wc = [], wi = [], cG = lin(0xa9a69f), cC = lin(0xeeede9);
  const ds = []; for (let d = dS - 0.4; d < N_BACK; d += 0.4) ds.push(d); ds.push(N_BACK);
  const yC = d => rakeY(d) + 1.05;
  const strip = (fn, c) => {                                 // fn(d) → [[e, y], [e, y]] bottom/top of the strip
    const b = wp.length / 3;
    for (const d of ds) for (const [e, y] of fn(d)) { const p = ovalPt(uAt(e, d), d); wp.push(p.x, y, p.z); wc.push(c.r, c.g, c.b); }
    for (let k = 0; k + 1 < ds.length; k++) { const a = b + k * 2; wi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  };
  strip(d => [[E(d) + 0.02, 0], [E(d) + 0.02, yC(d) - 0.25]], cG);                // outer face (into the corner)
  strip(d => [[E(d) + 0.04, yC(d) - 0.25], [E(d) + 0.04, yC(d)]], cC);           // white coping, outer edge
  strip(d => [[E(d) + 0.04, yC(d)], [E(d) - W, yC(d)]], cC);                     // coping top
  strip(d => [[E(d) - W, yC(d)], [E(d) - W, treadY(d)]], cC);                    // inner face, white like the photo's balustrade
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
  wg.setIndex(wi); wg.computeVertexNormals();
  const wall = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }));
  wall.castShadow = wall.receiveShadow = true; grp.add(wall);
  // a steel handrail up the diagonal stair
  const rp = []; for (let d = dS + 1; d < N_BACK - 0.5; d += 1.6) { const e = E(d) - W - G_WRAP.aisle / 2; if (e > 0.5) { const p = ovalPt(uAt(e, d), d); rp.push(new THREE.Vector3(p.x, rakeY(d) + 0.95, p.z)); } }
  const hr = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xa9adb3, 0.35, 0.85), Math.max(0, rp.length - 1));
  for (let k = 0; k + 1 < rp.length; k++) hr.setMatrixAt(k, beamMatrix(rp[k], rp[k + 1], 0.05, 0.05, M));
  hr.instanceMatrix.needsUpdate = true; grp.add(hr);
  // a dark doorway and glazing in the raking wall, low down, facing the corner (photo)
  const dark = new THREE.MeshBasicMaterial({ color: lin(0x0b0c0f) }), glass = std(0x5d7184, 0.1, 0.6);
  const onWall = (mat, d, len, h, y) => { const e = E(d) + 0.06, m = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, len), mat); placeOne(m, uAt(e, d), d, y); grp.add(m); };
  onWall(dark, N_BACK - 2.2, 2.6, 2.7, 1.35);                                   // photo: low at the back end
  onWall(glass, N_BACK - 5.4, 2.6, 1.6, 1.6); onWall(glass, N_BACK - 8.4, 2.6, 1.6, 1.6);
  // the white block at the front of the very end, its top flush with the end entrance's floor
  const SL = segLen(g0, 5), yTop = rows[G_WRAP.frontRows - 1].y, dB = dS, wq = G_WRAP.frontS;
  const blkG = sweep([
    { a: [T1.d0, 0], b: [T1.d0, yTop], c: cTop },          // face to the pitch
    { a: [T1.d0, yTop], b: [dB, yTop], c: cTop },          // flat top
  ], { us: sd < 0 ? [g0, g0 + wq / SL] : [g0 + 1 - wq / SL, g0 + 1] });
  grp.add(new THREE.Mesh(blkG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })));
  const endCap = new THREE.ShapeGeometry(new THREE.Shape([[T1.d0, 0], [T1.d0, yTop], [dB, yTop], [dB, 0]].map(([d, y]) => new THREE.Vector2(d, y))));
  { const P = endCap.attributes.position; for (let i = 0; i < P.count; i++) { const p = ovalPt(sd < 0 ? g0 + wq / SL : g0 + 1 - wq / SL, P.getX(i)); P.setXYZ(i, p.x, P.getY(i), p.z); } endCap.computeVertexNormals(); }
  grp.add(new THREE.Mesh(endCap, new THREE.MeshStandardMaterial({ color: lin(0xd9d6cf), roughness: 0.85, side: THREE.DoubleSide })));
  const pd = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.06), dark); placeOne(pd, sd < 0 ? g0 + 0.72 * wq / SL : g0 + 1 - 0.72 * wq / SL, T1.d0 - 0.03, 1.15); grp.add(pd);
  return grp;
}

// ─── VOMITORIES (tunnel openings onto the cross-aisle) ─────────────────────────
function buildVomitories(L) {
  const grp = new THREE.Group();
  const vb = L.voms;                                // entrances, each centred on a stair aisle
  const mouthTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#c8102e'; g.fillRect(0, 0, 128, 22); g.fillRect(0, 0, 12, 128); g.fillRect(116, 0, 12, 128);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; })();
  const dark = new THREE.MeshBasicMaterial({ map: mouthTex });                    // dark opening, red lintel + reveals
  const conc = std(COL.riser, 0.9), top = std(COL.tread, 0.9), wall = std(COL.rim, 0.7);
  // faces: +x, -x, +y, -y, +z(back), -z(front, toward pitch) → open dark mouth in front
  const mouth = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), [conc, conc, top, conc, conc, dark], vb.length);
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wall, vb.length * 2);
  const M = new THREE.Matrix4();
  vb.forEach((b, k) => {
    const lay = b, t = TIERS[b.tier];
    const rf = t.rows[lay.from], rt = t.rows[lay.to + 1] || t.rows[lay.to];
    const y0 = t.rows[lay.from - 1].y, y1 = rt.y - 0.02, d0 = rf.d, d1 = rt.d;
    placeBox(mouth, k, b.u, (d0 + d1) / 2, (y0 + y1) / 2, 2 * lay.hw, y1 - y0, d1 - d0, M);
    // white side parapets a little higher than the treads, like the guide photos
    const p = ovalPt(b.u, d0), tx = p.nz, tz = -p.nx;   // tangent
    [-1, 1].forEach((s, j) => {
      const off = s * (lay.hw + 0.12);
      const c = ovalPt(b.u, (d0 + d1) / 2);
      const q = new THREE.Quaternion().setFromAxisAngle(UPV, Math.atan2(c.nx, c.nz));
      walls.setMatrixAt(k * 2 + j, M.compose(new THREE.Vector3(c.x + tx * off, (y0 + y1) / 2 + 0.25, c.z + tz * off), q,
        new THREE.Vector3(0.2, y1 - y0 + 0.5, d1 - d0)));
    });
  });
  // Г and В (photos): a red sign box over every entrance, on the white frame, with a white gate mark
  const gv = vb.filter(b => !b.tunnel && ['Г', 'В', 'Б', 'А'].includes(STANDS[b.seg].sector));
  if (gv.length) {
    const signTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
      g.fillStyle = '#d0142e'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#fff'; g.fillRect(14, 20, 30, 24); g.fillRect(50, 26, 40, 12);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; })();
    const red = std(0xd0142e, 0.6), face = new THREE.MeshBasicMaterial({ map: signTex });
    const sign = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), [red, red, red, red, red, face], gv.length);
    const frame = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wall, gv.length);
    gv.forEach((b, k) => {
      const t = TIERS[b.tier], rf = t.rows[b.from], rt = t.rows[b.to + 1] || t.rows[b.to];
      const y1 = rt.y - 0.02;
      placeBox(sign, k, b.u, rf.d - 0.15, y1 + 0.55, 2 * b.hw + 0.5, 1.1, 0.35, M);
      placeBox(frame, k, b.u, rf.d + 0.1, y1 + 0.2, 2 * b.hw + 0.7, 0.4, 0.6, M);   // white lintel under the sign
    });
    sign.instanceMatrix.needsUpdate = frame.instanceMatrix.needsUpdate = true; grp.add(sign, frame);
  }
  // the players' tunnel (А, on the halfway line): a dark opening from pitch level up through the front
  // rows, framed in red (frontal photo)
  for (const b of vb.filter(v => v.tunnel)) {
    const t = TIERS[b.tier], yTop = t.rows[b.to + 1].y - 0.02, w = 2 * b.hw;
    const hole = new THREE.Mesh(new THREE.BoxGeometry(w, yTop, 0.3), new THREE.MeshBasicMaterial({ color: lin(0x0a0a0c) }));
    placeOne(hole, b.u, T1.d0 - 0.1, yTop / 2); grp.add(hole);
    const red = std(0xc8102e, 0.5);
    const segW = segLen(Math.floor(b.u), T1.d0);
    for (const o of [-1, 1]) { const j = new THREE.Mesh(new THREE.BoxGeometry(0.35, yTop + 0.3, 0.45), red); placeOne(j, b.u + o * (b.hw + 0.17) / segW, T1.d0 - 0.15, (yTop + 0.3) / 2); grp.add(j); }
    const lt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.4, 0.45), red); placeOne(lt, b.u, T1.d0 - 0.15, yTop + 0.1); grp.add(lt);
  }
  mouth.instanceMatrix.needsUpdate = true; walls.instanceMatrix.needsUpdate = true;
  walls.castShadow = true; walls.receiveShadow = true; mouth.receiveShadow = true;
  grp.add(mouth, walls);
  return grp;
}

// ─── SKYBOX GLASS BAND ────────────────────────────────────────────────────────
function buildSkyGlass() {                         // glass only along sector А
  const us = { us: uSamples(28, SKY_SEG, 1) }, grp = new THREE.Group();
  // lounge glazing: dark, reflective solar-control glass — from outside / above in daylight the two
  // hospitality floors read as one dark glass band (aerial photo, Dec 2026); the lit lounge still shows through
  grp.add(new THREE.Mesh(sweep([CATER, ...VIP_LEVELS].flatMap(L => path([[L.glass, L.floor + 0.05], [L.glass, L.ceil - 0.05]], lin(0xffffff))), us),
    std(0x22323a, 0.04, 0.55, { transparent: true, opacity: 0.55, vertexColors: true, depthWrite: false, envMapIntensity: 1.3 })));
  grp.add(new THREE.Mesh(sweep([CATER, ...VIP_LEVELS].flatMap(L => path([[L.front + 0.12, L.floor + 0.45], [L.front + 0.12, L.floor + 1.05]], lin(0xffffff))), us),   // glass rail on the slab edge
    std(COL.glass, 0.05, 0.2, { transparent: true, opacity: 0.22, vertexColors: true, depthWrite: false })));
  return grp;
}

// ─── RINGS (flat rounded-rect rings for pitch apron, plaza …) ───────────────────
export function rrS(a, b, r) {
  const s = new THREE.Shape();
  s.moveTo(a, -(b - r)); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2);
  s.lineTo(-(a - r), b); s.absarc(-(a - r), b - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-a, -(b - r)); s.absarc(-(a - r), -(b - r), r, Math.PI, 1.5 * Math.PI);
  s.lineTo(a - r, -b); s.absarc(a - r, -(b - r), r, 1.5 * Math.PI, 2 * Math.PI);
  return s;
}
export function rrP(a, b, r) {
  const p = new THREE.Path();
  p.moveTo(a, -(b - r)); p.lineTo(a, b - r); p.absarc(a - r, b - r, r, 0, Math.PI / 2);
  p.lineTo(-(a - r), b); p.absarc(-(a - r), b - r, r, Math.PI / 2, Math.PI);
  p.lineTo(-a, -(b - r)); p.absarc(-(a - r), -(b - r), r, Math.PI, 1.5 * Math.PI);
  p.lineTo(a - r, -b); p.absarc(a - r, -(b - r), r, 1.5 * Math.PI, 2 * Math.PI);
  return p;
}
export function ring(oA, oB, oR, iA, iB, iR, depth, segs = 20) {
  const sh = rrS(oA, oB, oR); sh.holes.push(rrP(iA, iB, iR));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: segs });
  g.rotateX(-Math.PI / 2);
  return g;
}

// a box beam from p to q (for trusses)
export function beamMatrix(p, q, w, h, M = new THREE.Matrix4()) {
  const mid = new THREE.Vector3().addVectors(p, q).multiplyScalar(0.5);
  const len = p.distanceTo(q);
  const R = new THREE.Matrix4().lookAt(p, q, Math.abs(q.y - p.y) > 0.99 * len ? new THREE.Vector3(1, 0, 0) : UPV);
  M.makeScale(w, h, len).premultiply(R).setPosition(mid);
  return M;
}

export { PL, PW, BOWL_DEPTH };
