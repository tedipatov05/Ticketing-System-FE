// ─── GEOMETRY ───────────────────────────────────────────────────────────────
// The bowl has one cross-section all the way round, so it is built by sweeping a
// (d, y) profile along the oval (layout.js ovalPt). Then the radial stair aisles
// with their lighter steps, the vomitory tunnels and the skybox glass.

import * as THREE from 'three';
import {
  PL, PW, TIERS, T1, COL, BOWL_DEPTH, BOWL_TOP, layoutFor, DUGOUT, DUGOUT_FRONT_Z,
  SKY_SEG, A_SEG, A_ROWS, BAL_F, BAL_Y, N_BACK, VIP_LEVELS, CATER, STANDS, isOpenSeg, SECTOR_HW, AISLE_HW, wrapEd, OPEN_BACK_N, WRAPS, HOME_FENCE, AWAY_SECTION,
} from './config.js';
import { ovalPt, aisleUs, segLen } from './layout.js';
import { lin, std } from './materials.js';
const STEP = 1.0;
const recessedEntrance = b => !b.tunnel;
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
export function sweep(edges, { us = uSamples(), uv = false, openings = [] } = {}) {
  const pos = [], nor = [], col = [], uvs = [], idx = [];
  const pts = us.map(u => ovalPt(u, 0));
  let ulen = 0; const ul = [0];
  for (let k = 1; k < us.length; k++) { ulen += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z); ul.push(ulen); }

  for (const e of edges) {
    const [d0, y0] = e.a, [d1, y1] = e.b;
    const cuts = openings.filter(o => Math.min(d0, d1) >= o.d0 - 1e-6 && Math.max(d0, d1) <= o.d1 + 1e-6);
    const edgeUs = cuts.length ? [...new Set([...us, ...cuts.flatMap(o => [o.u0, o.u1])
      .filter(u => u > us[0] && u < us[us.length - 1])])].sort((a, b) => a - b) : us;
    const edgeUl = edgeUs === us ? ul : [0];
    if (uv && edgeUs !== us) for (let k = 1; k < edgeUs.length; k++) {
      const a = ovalPt(edgeUs[k - 1], 0), b = ovalPt(edgeUs[k], 0);
      edgeUl.push(edgeUl[k - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    const ed = d1 - d0, ey = y1 - y0, el = Math.hypot(ed, ey) || 1;
    const nd = -ey / el, ny = ed / el;                // CCW turn: open-air side
    const base = pos.length / 3;
    for (let k = 0; k < edgeUs.length; k++) {
      const pa = ovalPt(edgeUs[k], d0), pb = ovalPt(edgeUs[k], d1);
      pos.push(pa.x, y0, pa.z, pb.x, y1, pb.z);
      const nx = nd * pa.nx, nz = nd * pa.nz;
      nor.push(nx, ny, nz, nx, ny, nz);
      col.push(e.c.r, e.c.g, e.c.b, e.c.r, e.c.g, e.c.b);
      if (uv) uvs.push(edgeUl[k] / (e.uvScale || 10), 0, edgeUl[k] / (e.uvScale || 10), 1);
    }
    // winding: make the face normal agree with the analytic normal
    const A = new THREE.Vector3(pos[base * 3], pos[base * 3 + 1], pos[base * 3 + 2]);
    const B = new THREE.Vector3(pos[base * 3 + 3], pos[base * 3 + 4], pos[base * 3 + 5]);
    const C = new THREE.Vector3(pos[base * 3 + 6], pos[base * 3 + 7], pos[base * 3 + 8]);
    const fn = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
    const flip = fn.dot(new THREE.Vector3(nor[base * 3], nor[base * 3 + 1], nor[base * 3 + 2])) < 0;
    for (let k = 0; k < edgeUs.length - 1; k++) {
      const mid = (edgeUs[k] + edgeUs[k + 1]) / 2;
      if (cuts.some(o => mid > o.u0 && mid < o.u1)) continue;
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
  // Cut the seating slab as well as the seats: these portals have an open, level throat.
  // All spectator entrances share this profile. Walls cover the small curved-edge allowance.
  const openings = L.voms.map(b => {
    const rows = TIERS[b.tier].rows, d0 = rows[b.from].d, d1 = rows[b.to + 1].d;
    const du = (b.hw + 0.02) / segLen(Math.floor(b.u), (d0 + d1) / 2);
    return { u0: b.u - du, u1: b.u + du, d0, d1 };
  });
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
  const full = new THREE.Mesh(OPEN_BACK_N < 5 ? sweep(EN, { us: uSamples(28, OPEN_BACK_N, 5 - OPEN_BACK_N), openings }) : new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));   // closed-back stands (none left: Г, В, Б are open)
  // sectors Г and В (photos): OPEN back — the top row ends on a light walkway with a low white parapet,
  // then nothing up to the roof but columns; the trees show through the louvres
  const EG = [...path([[T1.d0, 0], [T1.d0, T1.y0]], cF)];
  steps(EG, T1, 0);
  EG.push(...path([[T1.dEnd, T1.yEnd], [N_BACK + 0.6, T1.yEnd], [N_BACK + 0.6, T1.yEnd + 1.1], [N_BACK + 0.85, T1.yEnd + 1.1],
    [N_BACK + 0.85, OPEN_BACK_FLOOR], [BOWL_DEPTH + 3.6, OPEN_BACK_FLOOR]], [jitter(cT, 99), cW, cW, cW, lin(0x8f8c86)]));
  grp.add(new THREE.Mesh(sweep(EG, { us: uSamples(28, 0, OPEN_BACK_N), openings }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })));

  // ── sector А: lower seating, recessed catering windows, then two hospitality
  //    balconies with pale slab edges and dark lounges behind the outdoor chairs.
  const lastA = T1.rows[A_ROWS - 1], dA = lastA.d + lastA.T, [L1, L2] = VIP_LEVELS;
  const cCarpet = lin(0x5c5354), cLounge = lin(0x141e21), cCeil = lin(0x30383b);
  const EA = [...path([[T1.d0, 0], [T1.d0, T1.y0]], cF)];
  steps(EA, T1, 0, A_ROWS);
  const floorPts = (L, yBelow) => [
    [L.front, yBelow], [L.front, L.sill], [L.front + 0.22, L.sill], [L.front + 0.22, L.floor],
    [L.back, L.floor], [L.back, L.ceil],
  ];
  const floorCols = [cW, cW, cW, cCarpet, cLounge];
  const caterCols = [cW, cW, cW, lin(0x444b4e), lin(0x121b20)];
  const C = CATER;
  EA.push(...path([
    [dA, lastA.y], ...floorPts(C, lastA.y),                // floor 1: bar + catering lounge
    [L1.front, C.ceil],                                    // its ceiling, out to the next slab edge
    ...floorPts(L1, C.ceil).slice(1),                      // floor 2: skyboxes
    [L2.front, L1.ceil],
    ...floorPts(L2, L1.ceil).slice(1),                     // floor 3: skyboxes
    [L2.front + STEP, L2.ceil], [L2.front + STEP, BOWL_TOP], [BOWL_DEPTH + 3, BOWL_TOP],   // ceiling, roof front slab, deck
  ], [jitter(cT, 98), ...caterCols, cCeil, ...floorCols, cCeil, ...floorCols, cCeil, cW, lin(COL.roof)]));
  const mainLength = segLen(A_SEG, T1.d0);
  const benchOpenings = DUGOUT.bays.map(([x0, x1]) => ({
    u0: A_SEG + 0.5 + x0 / mainLength, u1: A_SEG + 0.5 + x1 / mainLength, d0: T1.d0, d1: T1.d0,
  }));
  const main = new THREE.Mesh(sweep(EA, { us: uSamples(28, A_SEG, 1), openings: [...openings, ...benchOpenings] }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));

  // ── the two open vehicle-access corners beside the main stand: concrete floor out to a
  //    dark back wall with the vehicle gate, deck above
  // photo from А by the Г corner (2026-12-26): the back wall is only closed up to А's first-floor walkway; that walkway
  // carries on across the corner as a concrete bridge with a glass rail (people walk over the vehicle passage), and above
  // it the corner is OPEN — columns, the steel slats of the facade and the trees behind them, under the LED ribbon
  const yDeck = BAL_Y - 0.7;
  const EO = path([[T1.d0, 0.03], [N_BACK, 0.03], [N_BACK, yDeck]], [lin(0xb4b0a8), lin(0x9d9a93)]);   // grey concrete back wall (photo)
  const EU = path([[N_BACK + 0.4, yDeck], [N_BACK + 0.4, BOWL_TOP]], lin(0xffffff)).map(e => ({ ...e, uvScale: 6 }));
  const EUc = path([[N_BACK + 0.4, BOWL_TOP], [BOWL_DEPTH + 3, BOWL_TOP]], cS);
  for (const seg of [0, 1, 2, 3, 4, 5, 6, 7].filter(isOpenSeg)) {
    const m = new THREE.Mesh(sweep(EO, { us: uSamples(28, seg, 1) }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    if (seg === 7) { m.name = 'Г / А vehicle passage'; m.material.color.copy(lin(0xbbbbb7)); }
    m.receiveShadow = true; grp.add(m);
    if (seg === 7) grp.add(buildOpenCornerBackdrop(seg, yDeck));
    else grp.add(new THREE.Mesh(sweep(EU, { us: uSamples(28, seg, 1), uv: true }), slatMat()));
    grp.add(new THREE.Mesh(sweep(EUc, { us: uSamples(28, seg, 1) }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
    grp.add(buildCornerDeck(seg));
  }

  // ── white end walls where a stand stops at an open corner (its own cross-section)
  const fullOutline = [[T1.d0, 0], [T1.d0, T1.y0]];
  T1.rows.forEach(r => { fullOutline.push([r.d, r.y], [r.d + r.T, r.y]); });
  fullOutline.push([N_BACK, T1.yEnd], [N_BACK, BOWL_TOP], [BOWL_DEPTH + 3, BOWL_TOP], [BOWL_DEPTH + 3, 0]);
  const aOutline = [[T1.d0, 0], [T1.d0, T1.y0]];
  T1.rows.slice(0, A_ROWS).forEach(r => { aOutline.push([r.d, r.y], [r.d + r.T, r.y]); });
  aOutline.push([CATER.front, lastA.y], [CATER.front, CATER.sill], [L1.front, CATER.ceil], [L1.front, L1.sill], [L2.front, L1.ceil], [L2.front, L2.sill],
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
      if (seg === 7 && nb === A_SEG) {
        cap.material = std(0x24292d, 0.85); cap.name = 'Sector A dark hospitality end';
        const lower = [[T1.d0, 0], [T1.d0, T1.y0]];
        T1.rows.slice(0, A_ROWS).forEach(r => lower.push([r.d, r.y], [r.d + r.T, r.y]));
        lower.push([dA + 0.12, lastA.y], [dA + 0.12, 0]);
        const lg = new THREE.ShapeGeometry(new THREE.Shape(lower.map(([d, y]) => new THREE.Vector2(d, y)))), lp = lg.attributes.position;
        for (let i = 0; i < lp.count; i++) { const p = ovalPt(u + 0.00005, lp.getX(i)); lp.setXYZ(i, p.x, lp.getY(i), p.z); }
        lg.computeVertexNormals();
        const end = new THREE.Mesh(lg, capMat); end.name = 'Sector A concrete seating end'; end.castShadow = end.receiveShadow = true; grp.add(end);
      }
    }
    // vehicle gate in the back wall with a white lintel over it
    const cornerWrap = WRAPS.find(w => (w.seg + (w.side < 0 ? 7 : 1)) % 8 === seg);
    const mid = seg + 0.5 + (cornerWrap ? cornerWrap.side * wrapEd(N_BACK, cornerWrap) / (2 * segLen(seg, N_BACK)) : 0), M = new THREE.Matrix4();
    const gate = new THREE.Mesh(new THREE.BoxGeometry(7.5, 5.2, 0.4), new THREE.MeshBasicMaterial({ color: 0x08090b }));
    if (seg === 7) { gate.name = 'Г / А rear access gate'; gate.userData = { u: mid, depth: N_BACK - 0.15 }; }
    if (seg === 5) { gate.name = 'Б / А rear access gate'; gate.userData = { u: mid, depth: N_BACK - 0.15 }; }
    placeOne(gate, mid, N_BACK - 0.15, 2.6, M); grp.add(gate);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.7, 0.6), new THREE.MeshStandardMaterial({ color: lin(COL.skyFascia), roughness: 0.8 }));
    placeOne(lintel, mid, N_BACK - 0.3, 5.55, M); grp.add(lintel);
    // glazing either side of the gate (photo: office / first-aid windows in the corner's back wall)
    for (const off of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 0.1), std(0x5d7184, 0.1, 0.6));
      placeOne(w, mid + off * 7.2 / segLen(seg, N_BACK), N_BACK - 0.08, 2.0, M); grp.add(w);
    }
    // glass screens towards the pitch
    if (seg !== 7) {
      const scr = sweep(path([[T1.d0 + 0.3, 2.5], [T1.d0 + 0.3, 0.05]], lin(0xffffff)), { us: uSamples(28, seg, 1) });
      grp.add(new THREE.Mesh(scr, new THREE.MeshStandardMaterial({ color: lin(0xcfe2f0), transparent: true, opacity: 0.3, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false, vertexColors: true })));
    }
  }

  for (const m of [full, main]) { m.receiveShadow = true; m.castShadow = true; grp.add(m); }
  for (const w of WRAPS) grp.add(buildGWrap(w, L));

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

  grp.add(buildMeshFences(L, [[WRAPS.find(w => w.seg === 0).frontS / segLen(0, T1.d0), 1]], HOME_FENCE.height));
  grp.add(buildAwayEnclosure(L));
  grp.add(buildHomeSectorFence());
  grp.add(buildSafeStanding(L));
  grp.add(buildPressDesks(L));
  grp.add(buildCatering());
  for (let seg = 0; seg < 8; seg++) if (STANDS[seg].frontPlatform) grp.add(buildFrontTerrace(seg, STANDS[seg].frontPlatform, STANDS[seg].doorF ?? 0.36, L));

  grp.add(buildAisles(L));
  grp.add(buildCornerPitchSteps());
  grp.add(buildVomitories(L));
  grp.add(buildSkyGlass());
  return grp;
}

// the open back of a vehicle corner above the walkway bridge: dark, with the facade's vertical steel slats and the
// trees of the park seen through them (photo)
let _slat = null;
function slatMat() {
  if (_slat) return _slat;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#1a201c'; g.fillRect(0, 0, 256, 256);
  let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(${40 + r() * 30 | 0},${70 + r() * 40 | 0},${40 + r() * 20 | 0},0.55)`; g.beginPath(); g.arc(r() * 256, 40 + r() * 216, 8 + r() * 22, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#7d8288'; for (let x = 0; x < 256; x += 16) g.fillRect(x, 0, 4, 256);          // vertical slats
  g.fillStyle = '#4a4d52'; g.fillRect(0, 0, 256, 10);                                          // the deck edge above
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding;
  return (_slat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
}

// Real gaps between horizontal blades let the park show through the Г / А corner.
function buildOpenCornerBackdrop(seg, bottom) {
  const group = new THREE.Group(); group.name = 'Г / А open louvres';
  const d = N_BACK + 0.4, edges = [], c = lin(0x323a3d), top = BOWL_TOP;
  for (let y = bottom + 0.18; y < top; y += 0.3) edges.push(...path(
    [[d, y - 0.04], [d, y + 0.04], [d + 0.13, y + 0.04], [d + 0.13, y - 0.04], [d, y - 0.04]], c));
  const blades = new THREE.Mesh(sweep(edges, { us: uSamples(36, seg, 1) }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.5 }));
  blades.name = 'Corner horizontal louvre blades'; blades.castShadow = blades.receiveShadow = true; group.add(blades);
  const steel = std(0x293135, 0.58, 0.65);
  for (const f of [0.04, 0.28, 0.52, 0.76, 0.98]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.17, top - bottom, 0.2), steel);
    post.name = 'Corner louvre upright'; placeOne(post, seg + f, d + 0.2, (top + bottom) / 2); post.castShadow = true; group.add(post);
  }
  group.userData = { depth: d, bottom, top, bladePitch: 0.3, bladeHeight: 0.08 };
  return group;
}

// А's first-floor walkway carried across a vehicle corner (photo): a concrete slab from the walkway's front edge to the back
// wall, between А's end wall and the raking wall of the corner wrap (it widens as the wrap goes deeper), a glass rail with a
// steel top rail along its edge, and concrete columns under it either side of the vehicle passage
function buildCornerDeck(c) {
  const grp = new THREE.Group(), yT = BAL_Y, yB = yT - 0.7;
  grp.name = c === 7 ? 'Г / А corner bridge' : 'Б / А corner bridge';
  const wLo = WRAPS.find(w => w.seg === (c + 7) % 8 && w.side > 0), wHi = WRAPS.find(w => w.seg === (c + 1) % 8 && w.side < 0);
  const profile = wLo || wHi;
  const off = d => (wrapEd(d, profile) + profile.wall + 0.15) / segLen(c, d);
  const uLo = d => c + (wLo ? off(d) : 0.002), uHi = d => c + 1 - (wHi ? off(d) : 0.002);
  const ND = 10, NU = 16, d0 = BAL_F, d1 = N_BACK, pos = [], idx = [];
  const P = (k, j, y) => { const d = d0 + (d1 - d0) * j / ND, u = uLo(d) + (uHi(d) - uLo(d)) * k / NU, p = ovalPt(u, d); return [p.x, y, p.z]; };
  const grid = y => { const b = pos.length / 3;
    for (let j = 0; j <= ND; j++) for (let k = 0; k <= NU; k++) pos.push(...P(k, j, y));
    for (let j = 0; j < ND; j++) for (let k = 0; k < NU; k++) { const a = b + j * (NU + 1) + k; idx.push(a, a + 1, a + NU + 2, a, a + NU + 2, a + NU + 1); } };
  grid(yT); grid(yB);
  { const b = pos.length / 3; for (let k = 0; k <= NU; k++) pos.push(...P(k, 0, yT), ...P(k, 0, yB));       // front edge
    for (let k = 0; k < NU; k++) { const a = b + k * 2; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const slab = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: lin(0xa9a6a0), roughness: 0.9, side: THREE.DoubleSide }));
  slab.name = 'Corner bridge slab';
  slab.castShadow = slab.receiveShadow = true; grp.add(slab);
  // glass rail + steel top rail on the edge
  const us = []; for (let k = 0; k <= 24; k++) us.push(uLo(d0) + (uHi(d0) - uLo(d0)) * k / 24);
  grp.add(new THREE.Mesh(sweep(path([[d0 + 0.1, yT + 1.1], [d0 + 0.1, yT]], lin(0xffffff)), { us }),
    new THREE.MeshStandardMaterial({ color: lin(0xcfe2f0), transparent: true, opacity: 0.32, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false, vertexColors: true })));
  grp.add(new THREE.Mesh(sweep(path([[d0 + 0.05, yT + 1.12], [d0 + 0.15, yT + 1.12], [d0 + 0.15, yT + 1.05]], lin(0xc3c7cc)), { us }), std(0xc3c7cc, 0.35, 0.8)));
  // columns: under the bridge either side of the vehicle passage, and up the open back to the deck
  const colG = new THREE.BoxGeometry(0.7, 1, 0.7), colM = new THREE.MeshStandardMaterial({ color: lin(0xb9b6b0), roughness: 0.85 });
  for (const f of [0.06, 0.94]) {
    const dm = d0 + 1.2, u = uLo(dm) + (uHi(dm) - uLo(dm)) * f, a = new THREE.Mesh(colG, colM);
    a.name = 'Corner bridge support'; a.scale.y = yB; placeOne(a, u, dm, yB / 2); a.castShadow = true; grp.add(a);
  }
  for (const f of [0.15, 0.5, 0.85]) {
    const u = uLo(d1) + (uHi(d1) - uLo(d1)) * f, a = new THREE.Mesh(colG, c === 7 ? std(0x333a3e, 0.6, 0.6) : colM);
    if (c === 7) { a.scale.x = a.scale.z = 0.3; a.name = 'Corner rear steel support'; }
    a.scale.y = BOWL_TOP - yT; placeOne(a, u, d1, (BOWL_TOP + yT) / 2); a.castShadow = true; grp.add(a);
  }
  return grp;
}

// Short open steel flights from the aisle gates to pitch level, visible on both sides of this corner.
function buildCornerPitchSteps() {
  const group = new THREE.Group(); group.name = 'Corner pitch access stairs';
  const steel = std(0xaab4ba, 0.56, 0.7), M = new THREE.Matrix4(), width = 1.5, run = 0.24, count = 8, rise = T1.y0 / count;
  const away = STANDS.find(s => s.away), awayExit = away.entAt.filter(([, , opt]) => opt?.u == null).at(-1)[0];
  for (const u of [6.902, ...STANDS[0].entAt.filter(([, , opt]) => opt?.u == null).slice(0, 2).map(([f]) => f), away.seg + awayExit]) {
    const flight = new THREE.Group(); flight.name = 'Pitch access stair'; flight.userData = { u, height: T1.y0, steps: count }; group.add(flight);
    const P = (d, y, side = 0) => {
      const p = ovalPt(u, d); return new THREE.Vector3(p.x + p.nz * side, y, p.z - p.nx * side);
    };
    const beam = (a, b, w, h, name) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), steel); mesh.name = name;
      beamMatrix(a, b, w, h, M).decompose(mesh.position, mesh.quaternion, mesh.scale); mesh.castShadow = true; flight.add(mesh);
    };
    for (let i = 0; i < count; i++) {
      const d = T1.d0 - (count - i - 0.5) * run, y = (i + 1) * rise;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(width, 0.045, run), steel); tread.name = 'Galvanised stair tread';
      placeOne(tread, u, d, y - 0.0225); tread.castShadow = tread.receiveShadow = true; flight.add(tread);
    }
    for (const side of [-width / 2, width / 2]) {
      const d0 = T1.d0 - count * run + 0.08, d1 = T1.d0 - 0.05;
      beam(P(d0, 0.08, side), P(d1, T1.y0 - 0.08, side), 0.065, 0.14, 'Stair side stringer');
      beam(P(d0, 1.0, side), P(d1, T1.y0 + 1, side), 0.035, 0.035, 'Stair handrail');
      beam(P(d0, 0.6, side), P(d1, T1.y0 + 0.6, side), 0.03, 0.03, 'Stair lower rail');
      for (const t of [0, 0.5, 1]) { const d = d0 + (d1 - d0) * t, y = T1.y0 * t;
        beam(P(d, y, side), P(d, y + 1, side), 0.035, 0.035, 'Stair rail post');
      }
    }
  }
  return group;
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
    if (v.minRow > 0) {
      const r = t.rows[v.minRow - 1], rise = t.rows[v.minRow].y - r.y;
      // Half-rise from either corner podium onto its first seated row.
      list.push([v.u, r.d + r.T * 0.75, r.y + rise / 4, 2 * AISLE_HW - 0.06, rise / 2, r.T / 2]);
    }
    t.rows.forEach((r, i) => {
      if (v.seg === A_SEG && i >= A_ROWS) return;                    // main stand: VIP floors above row 14
      if (v.maxRow != null && (i > v.maxRow || i < v.minRow)) return;
      if (L.voms.some(b => recessedEntrance(b) && b.tier === v.tier && Math.abs(b.u - v.u) < 1e-6 && i >= b.from && i <= b.to)) return;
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
      const r = t.rows[i], n = t.rows[i + 1], rise = n ? n.y - r.y : 0, u = f.u + f.off / segLen(Math.floor(f.u), r.d + r.T / 2);
      list.push([u, r.d + r.T / 2, r.y + 0.02, 2 * f.hw, 0.04, r.T]);
      if (rise > 0.22) list.push([u, r.d + r.T * 0.75, r.y + rise / 4, 2 * f.hw - 0.06, rise / 2, r.T / 2]);
    }
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(COL.aisle, 0.85), list.length);
  mesh.name = 'Stair treads';
  list.forEach((a, i) => placeBox(mesh, i, ...a));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.receiveShadow = true;
  const grp = new THREE.Group(); grp.name = 'Spectator stair aisles'; grp.add(mesh);
  // the photo's flights read as white treads with RED risers: a thin red plate on the front of every step and half step
  const rs = [];
  for (const [u, d, y, w, h, dep] of list) {
    if (h <= 0.05) continue;
    rs.push([u, d - dep / 2 - 0.012, y, w, h - 0.02, 0.02]);
    rs.push([u, d + dep / 2 - 0.012, y + h, w, h - 0.02, 0.02]);
  }
  const rsm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xcf5a62, 0.7), rs.length);
  rsm.name = 'Stair risers';
  rs.forEach((a, i) => placeBox(rsm, i, ...a)); rsm.instanceMatrix.needsUpdate = true; rsm.receiveShadow = true; grp.add(rsm);
  // Keep every spectator stairway clear of centre rails and posts.
  // Small gates belong to the pitch wall at the foot of the stairs.
  const gates = [];
  for (const v of L.stairs) {
    // the dark pitch-wall gate — except where the mesh fence (Г, away Б6–Б7) carries its own steel gate
    const inFence = v.u < 2 || (v.seg === AWAY_SECTION.seg && v.u >= v.seg + AWAY_SECTION.start - 0.01);
    const x = ovalPt(v.u, T1.d0).x;
    const aboveBench = v.seg === A_SEG && DUGOUT.bays.some(([x0, x1]) => x > x0 && x < x1);
    if (v.minRow == null && !inFence && !aboveBench) gates.push(v.u);
  }
  const M = new THREE.Matrix4();
  const gm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 1.15, 0.12), new THREE.MeshBasicMaterial({ color: 0x15171a }), gates.length);
  gm.name = 'Pitch-side aisle gates';
  gates.forEach((u, i) => placeBox(gm, i, u, T1.d0 - 0.03, 0.62, 1, 1, 1, M));
  gm.instanceMatrix.needsUpdate = true; grp.add(gm);
  return grp;
}
function placeOne(mesh, u, d, y) {
  const p = ovalPt(u, d);
  mesh.position.set(p.x, y, p.z); mesh.rotation.set(0, Math.atan2(p.nx, p.nz), 0);
}

// ─── FENCES (photo from sector Г18) ──────────────────────────────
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
function buildMeshFences(L, runs, H = 2.8) {
  const grp = new THREE.Group(), d = T1.d0 + 0.12, y0 = T1.y0, M = new THREE.Matrix4();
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
  const postHeight = H + (H < 2.8 ? 0.06 : 0.25);
  const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, postHeight, 8), steel, posts.length);
  posts.forEach((u, i) => { const p = ovalPt(u, d); pm.setMatrixAt(i, M.makeTranslation(p.x, y0 + postHeight / 2, p.z)); });
  // gates: a square steel frame with a cross bar at the foot of each staircase (photo)
  const gm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, gates.length * 5);
  let gi = 0;
  for (const u of gates) {
    const q = 1.5 / segLen(Math.floor(u), d), gateH = Math.min(2.5, H - 0.2);
    for (const o of [-q / 2, q / 2]) placeBox(gm, gi++, u + o, d - 0.08, y0 + gateH / 2, 0.07, gateH, 0.07, M);
    for (const y of [y0 + gateH, y0 + gateH * 0.52, y0 + 0.05]) placeBox(gm, gi++, u, d - 0.08, y, 1.5, 0.07, 0.07, M);
  }
  [pm, gm].forEach(m => { m.instanceMatrix.needsUpdate = true; m.castShadow = true; grp.add(m); });
  return grp;
}

// The away mesh follows the local terrace height around the straight bay,
// curved podium and raking side wall; its top rises with the seating slope.
function buildAwayEnclosure(L) {
  const group = new THREE.Group(); group.name = 'Away sector enclosure';
  const A = AWAY_SECTION, w = WRAPS.find(p => p.seg === A.seg), rows = T1.rows;
  const first = rows[w.frontRows], podiumY = rows[w.frontRows - 1].y;
  const length = segLen(A.seg, 0), start = A.seg + A.start + A.fenceOffset / length;
  group.userData = { startU: start, height: A.fenceHeight, homeBoundary: A.seg + A.start };
  const floorAt = d => { for (let i = rows.length - 1; i >= 0; i--) if (d >= rows[i].d - 1e-6) return rows[i].y; return T1.y0; };
  const slopeAt = d => {
    for (let i = rows.length - 1; i >= 0; i--) if (d >= rows[i].d - 1e-6) {
      const next = rows[i + 1]; return rows[i].y + (next ? (next.y - rows[i].y) * (d - rows[i].d) / rows[i].T : 0);
    }
    return T1.y0;
  };
  // Blend down to the existing rear guard height over the final tread.
  const heightAt = d => d > rows.at(-1).d
    ? A.fenceHeight + (A.rearHeight - A.fenceHeight) * (d - rows.at(-1).d) / (N_BACK - rows.at(-1).d)
    : A.fenceHeight;
  const P = (u, d, y) => { const p = ovalPt(u, d); return new THREE.Vector3(p.x, y, p.z); };
  const cornerU = d => A.seg + 1 + wrapEd(d, w) / segLen(A.seg + 1, d);
  const entrance = L.voms.find(v => v.seg === A.seg && v.u > start && v.u < A.seg + 1);
  const gatePoint = P(entrance.u, T1.d0, T1.y0);
  const point = (u, d, bottom, top) => ({ base: P(u, d, bottom), top });
  const left = [], front = [], side = [], back = [];
  for (const d of [...rows.map(r => r.d), N_BACK]) left.push(point(start, d, floorAt(d), slopeAt(d) + heightAt(d)));
  const podiumStart = A.seg + 1 - w.frontS / length;
  const frontUs = [...new Set([start, podiumStart, A.seg + 1,
    ...Array.from({ length: 25 }, (_, k) => start + (A.seg + 1 - start) * k / 24)])].sort((a, b) => a - b);
  for (const u of frontUs) {
    // Keep the change in podium level vertical, without stretching a panel across it.
    if (u === podiumStart) front.push(point(u, T1.d0, T1.y0, T1.y0 + A.fenceHeight));
    const y = u < podiumStart ? T1.y0 : podiumY; front.push(point(u, T1.d0, y, y + A.fenceHeight));
  }
  for (let k = 1; k <= 24; k++) {
    const d = T1.d0 + (first.d - T1.d0) * k / 24;
    front.push(point(cornerU(d), d, podiumY, Math.max(podiumY, slopeAt(d)) + A.fenceHeight));
  }
  for (const d of [...rows.slice(w.frontRows).map(r => r.d), N_BACK]) side.push(point(cornerU(d), d, slopeAt(d) + 1.05, slopeAt(d) + heightAt(d)));
  for (let k = 0; k <= 18; k++) back.push(point(start + (A.seg + 1 - start) * k / 18, N_BACK, T1.yEnd, T1.yEnd + A.rearHeight));
  for (let k = 1; k <= 24; k++) back.push(point(A.seg + 1 + (cornerU(N_BACK) - A.seg - 1) * k / 24, N_BACK, T1.yEnd, T1.yEnd + A.rearHeight));

  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#e0e4e2'; ctx.fillRect(0, 0, 1.8, 64); ctx.fillRect(0, 0, 64, 1.8);
  const texture = new THREE.CanvasTexture(canvas); texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.encoding = THREE.sRGBEncoding; texture.anisotropy = 8;
  const net = std(0xc4cccd, 0.76, 0.25, { map: texture, transparent: true, opacity: 0.58, alphaTest: 0.025, depthWrite: false, side: THREE.DoubleSide });
  const steel = std(0xa9b5b8, 0.58, 0.6), posts = [], cables = [], M = new THREE.Matrix4();
  const uniquePosts = new Set();
  const post = (p, top) => {
    if (Math.hypot(p.x - gatePoint.x, p.z - gatePoint.z) < 0.82) return;
    const key = `${p.x.toFixed(2)},${p.z.toFixed(2)}`; if (uniquePosts.has(key)) return; uniquePosts.add(key);
    posts.push({ p, height: top + 0.06 - p.y });
  };
  for (const [name, points] of [['Б boundary', left], ['front', front], ['corner side', side], ['rear', back]]) {
    const positions = [], uv = [], indices = [], distances = [0];
    for (let k = 0; k < points.length; k++) {
      const { base: p, top } = points[k];
      if (k) distances.push(distances[k - 1] + Math.hypot(p.x - points[k - 1].base.x, p.z - points[k - 1].base.z));
      positions.push(p.x, p.y, p.z, p.x, top, p.z);
      uv.push(distances[k] / A.meshCell, p.y / A.meshCell, distances[k] / A.meshCell, top / A.meshCell);
      if (k) {
        const b = (k - 1) * 2; indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        const { base: a, top: previousTop } = points[k - 1];
        cables.push([new THREE.Vector3(a.x, previousTop, a.z), new THREE.Vector3(p.x, top, p.z), 0.025]);
        if (Math.min(previousTop - a.y, top - p.y) > 1.1) cables.push([a.clone().add(new THREE.Vector3(0, 1.1, 0)), p.clone().add(new THREE.Vector3(0, 1.1, 0)), 0.025]);
      }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(indices); geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, net); mesh.name = `Away ${name} net`; group.add(mesh);
    const end = distances.at(-1), count = Math.ceil(end / A.postSpacing);
    for (let i = 0; i <= count; i++) {
      const distance = end * i / count; let k = 1; while (k < distances.length - 1 && distances[k] < distance) k++;
      const f = (distance - distances[k - 1]) / (distances[k] - distances[k - 1]);
      const a = points[k - 1], b = points[k], p = a.base.clone().lerp(b.base, f);
      if (name === 'Б boundary') p.y = Math.min(a.base.y, b.base.y);
      post(p, a.top + (b.top - a.top) * f);
    }
  }
  for (const sign of [-1, 1]) post(P(entrance.u + sign * 0.85 / length, T1.d0, T1.y0), T1.y0 + A.fenceHeight);
  const uprights = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.045, 1, 10), steel, posts.length);
  uprights.name = 'Away enclosure posts';
  posts.forEach(({ p, height }, i) => uprights.setMatrixAt(i, M.makeScale(1, height, 1).setPosition(p.x, p.y + height / 2, p.z)));
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, cables.length); ties.name = 'Away enclosure perimeter rails';
  cables.forEach(([a, b, width], i) => ties.setMatrixAt(i, beamMatrix(a, b, width, width, M)));
  for (const mesh of [uprights, ties]) { mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; group.add(mesh); }
  // A mesh gate marks the pitch access at the foot of the straight entrance stair.
  const gate = new THREE.Group(); gate.name = 'Away pitch access gate'; gate.userData.u = entrance.u; group.add(gate);
  for (const [du, y, width, height] of [[-0.75 / length, 1.15, 0.065, 2.3], [0.75 / length, 1.15, 0.065, 2.3], [0, 2.3, 1.56, 0.065], [0, 1.05, 1.5, 0.05]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.07), steel);
    placeOne(m, entrance.u + du, T1.d0 - 0.04, T1.y0 + y); gate.add(m);
  }
  return group;
}

// A low silver mesh return follows the terrace and the Г | В seating rake.
// Height is measured from the local floor, so no tall screen spans the whole bowl.
function buildHomeSectorFence() {
  const group = new THREE.Group(); group.name = 'Г–В sector fence';
  const cfg = HOME_FENCE, terrace = STANDS[1], floorY = T1.rows[terrace.frontPlatform - 1].y;
  const dFront = T1.d0 + 0.12, dRear = N_BACK + 0.6;
  group.userData = { u: cfg.u, front: dFront, rear: dRear, height: cfg.height, clearance: cfg.clearance };
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, 128, 128); ctx.fillStyle = '#aeb7ba';
  for (let x = 0; x < 128; x += 16) ctx.fillRect(x, 0, 1, 128);
  for (let y = 0; y < 128; y += 32) ctx.fillRect(0, y, 128, 1);
  const texture = new THREE.CanvasTexture(canvas); texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.encoding = THREE.sRGBEncoding; texture.anisotropy = 8; texture.name = 'Silver security mesh';
  const meshMat = new THREE.MeshStandardMaterial({ map: texture, color: lin(0xbdc5c7), transparent: true,
    opacity: 0.6, alphaTest: 0.02, metalness: 0.25, roughness: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const steel = std(0xaeb8bf, 0.65, 0.4), beams = [], posts = [], M = new THREE.Matrix4();
  const panel = (name, points) => {
    const pos = [], uv = [], idx = []; let length = 0;
    points.forEach((p, i) => {
      if (i) length += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
      pos.push(p.x, p.bottom, p.z, p.x, p.top, p.z);
      uv.push(length, p.bottom, length, p.top);
      if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(idx); geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, meshMat); mesh.name = name; group.add(mesh);
  };
  const vector = (p, y) => new THREE.Vector3(p.x, y, p.z);
  for (const [seg, a, b] of [[1, 1, 2]]) {
    const count = Math.ceil((b - a) * segLen(seg, dFront) / 0.5);
    const us = Array.from({ length: count + 1 }, (_, i) => a + (b - a) * i / count);
    us.push(...terrace.frontChamfer.map(f => seg + f));
    us.sort((a, b) => a - b);
    const base = floorY + 0.15, top = base + cfg.height;
    const points = us.map(u => ({ ...cornerFrontPoint(seg, u, dFront), bottom: base, top }));
    panel('Г corner front mesh', points);
    let distance = cfg.postSpacing;
    points.forEach((p, i) => {
      if (i) {
        const previous = points[i - 1]; distance += Math.hypot(p.x - previous.x, p.z - previous.z);
        beams.push([vector(previous, top), vector(p, top), 0.03]);
      }
      if (distance >= cfg.postSpacing || i === points.length - 1) {
        posts.push([vector(p, base), vector(p, top + 0.06), 0.06]); distance = 0;
      }
    });
  }
  const floorAt = d => d < T1.rows[terrace.frontPlatform].d ? floorY :
    T1.rows[Math.min(T1.rows.length - 1, Math.floor((d - T1.d0) / T1.rows[0].T))].y;
  const topAt = d => {
    const i = Math.max(0, Math.min(T1.rows.length - 1, Math.floor((d - T1.d0) / T1.rows[0].T)));
    const row = T1.rows[i], next = T1.rows[i + 1] || row;
    const slopeY = row.y + (next.y - row.y) * Math.min(1, (d - row.d) / row.T);
    return Math.max(floorY + 0.15, slopeY) + cfg.height;
  };
  const depths = [dFront, ...T1.rows.filter(r => r.d > dFront).map(r => r.d), T1.dEnd, dRear];
  for (let i = 1; i < depths.length; i++) {
    const a = depths[i - 1], b = depths[i], bottom = floorAt((a + b) / 2);
    const p = ovalPt(cfg.u, a), q = ovalPt(cfg.u, b);
    panel('Г–В divider mesh', [{ ...p, bottom, top: topAt(a) }, { ...q, bottom, top: topAt(b) }]);
    beams.push([vector(p, topAt(a)), vector(q, topAt(b)), 0.03]);
  }
  const n = Math.ceil((dRear - dFront) / cfg.postSpacing);
  for (let i = 0; i <= n; i++) {
    const d = dFront + (dRear - dFront) * i / n, p = ovalPt(cfg.u, d);
    posts.push([vector(p, floorAt(d)), vector(p, topAt(d) + 0.06), 0.06]);
  }
  for (const [name, list] of [['Г–В fence posts', posts], ['Г–В fence top cables', beams]]) {
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 8).rotateX(Math.PI / 2), steel, list.length);
    mesh.name = name; list.forEach(([a, b, w], i) => mesh.setMatrixAt(i, beamMatrix(a, b, w, w, M)));
    mesh.instanceMatrix.needsUpdate = true; group.add(mesh);
  }
  return group;
}

// Original Г rail arrangement, also used throughout the away enclosure.
function buildSafeStanding(L) {
  const beams = [], posts = [], M = new THREE.Matrix4();
  const byRow = {};
  for (const s of L.seats) if (STANDS[s.stand].sector === 'Г' || L.blocks[s.block].away) (byRow[s.stand * 100 + s.ri] ??= []).push(s);
  for (const list of Object.values(byRow)) {
    list.sort((a, b) => a.u - b.u);
    const r = T1.rows[list[0].ri], dR = r.d + 0.12, P = s => { const p = ovalPt(s.u, dR); return new THREE.Vector3(p.x, r.y + 1.0, p.z); };
    let run = [list[0]];
    const flush = () => {
      for (let k = 0; k < run.length - 1; k += 4) {
        const a = P(run[k]), b = P(run[Math.min(run.length - 1, k + 4)]); beams.push([a, b]);
        beams.push([a.clone().add(new THREE.Vector3(0, -0.48, 0)), b.clone().add(new THREE.Vector3(0, -0.48, 0))]);
      }
      run.forEach(s => posts.push(P(s)));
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
  bm.name = 'Standing horizontal rails';
  beams.forEach(([p, q], i) => bm.setMatrixAt(i, beamMatrix(p, q, 0.035, 0.035, M)));
  const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 1.0, 0.035), steel, posts.length);
  pm.name = 'Standing seat uprights';
  posts.forEach((p, i) => pm.setMatrixAt(i, M.makeTranslation(p.x, p.y - 0.5, p.z)));
  const grp = new THREE.Group();
  grp.name = 'Original home and away standing rails';
  [bm, pm].forEach(m => { m.instanceMatrix.needsUpdate = true; grp.add(m); });
  return grp;
}

// ─── FRONT TERRACE OF THE Г | В CORNER (photo) ────────────────────────────────────
// The front `n` rows are solid: a curved white wall from the apron up to the walkway, the walkway at
// the height of row n−1, a steel rail along its front edge and one where it steps up to the seats,
// and a flush service door in the flat central face.
function cornerFrontPoint(seg, u, d) {
  const chamfer = STANDS[seg].frontChamfer;
  if (!chamfer || d > T1.d0 + 0.35 || u < seg + chamfer[0] || u > seg + chamfer[1]) return ovalPt(u, d);
  const a = ovalPt(seg + chamfer[0], d), b = ovalPt(seg + chamfer[1], d), f = (u - seg - chamfer[0]) / (chamfer[1] - chamfer[0]);
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
}
function buildFrontTerrace(seg, n, doorF, L) {
  const grp = new THREE.Group(), rows = T1.rows, yW = rows[n - 1].y, dB = rows[n].d, M = new THREE.Matrix4();
  grp.name = `Corner terrace ${seg}`;
  const us = uSamples(28, seg, 1), cW = lin(0xe9e8e4);
  const chamfer = STANDS[seg].frontChamfer;
  if (chamfer) { us.push(...chamfer.map(f => seg + f)); us.sort((a, b) => a - b); }
  // A flat central face joins the curved ends of the podium; its rear edge follows the seat rows.
  const terracePt = (u, d) => cornerFrontPoint(seg, u, d);
  const terraceSweep = (edges, samples = us) => {
    const geo = sweep(edges, { us: samples }), positions = geo.attributes.position;
    let i = 0;
    for (const e of edges) for (const u of samples) for (const [d, y] of [e.a, e.b]) {
      const p = terracePt(u, d); positions.setXYZ(i++, p.x, y, p.z);
    }
    geo.computeVertexNormals(); return geo;
  };
  const podium = new THREE.Mesh(terraceSweep([
    { a: [T1.d0, 0], b: [T1.d0, yW + 0.15], c: cW },               // front wall
    { a: [T1.d0, yW + 0.15], b: [T1.d0 + 0.3, yW + 0.15], c: cW },  // its coping
    { a: [T1.d0 + 0.3, yW + 0.15], b: [T1.d0 + 0.3, yW], c: cW },  // inside of the coping
    { a: [T1.d0 + 0.3, yW], b: [dB, yW], c: lin(0xcfccc5) },        // the walkway
  ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  podium.name = 'Chamfered corner podium'; podium.castShadow = podium.receiveShadow = true; grp.add(podium);
  // Close the raised terrace against the lower rows in the adjoining straight stands.
  // Otherwise the original bowl steps show through below its unsupported side edges.
  if (STANDS[seg].edgeAisles === false) for (const u of [seg, seg + 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.12, yW, dB - T1.d0), std(0xe9e8e4, 0.85));
    wall.name = 'Corner terrace side wall';
    placeOne(wall, u, (T1.d0 + dB) / 2, yW / 2);
    wall.castShadow = wall.receiveShadow = true; grp.add(wall);
  }
  // steel rails: along the front edge and at the step up to the first seated row
  const steel = std(0xc3c7cc, 0.35, 0.85), posts = [];
  for (const [dR, y] of [[T1.d0 + 0.2, yW + 0.15], [dB - 0.1, yW]]) {
    const rear = dR > T1.d0 + 0.3, intervals = [], SL = segLen(seg, dR);
    let start = seg;
    // Open the rail at stair approaches and at portals opening directly onto the terrace.
    const approaches = L.stairs.filter(s => s.u >= seg && s.u <= seg + 1).map(s => ({ u: s.u, hw: AISLE_HW + 0.1 }));
    for (const v of L.voms) if (v.seg === seg && v.from === n) approaches.push({ u: v.u, hw: v.hw + 0.35 });
    if (rear) for (const { u, hw } of approaches.sort((a, b) => a.u - b.u)) {
      const gap = hw / SL;
      if (u - gap > start) intervals.push([start, u - gap]);
      start = Math.max(start, u + gap);
    }
    if (start < seg + 1) intervals.push([start, seg + 1]);
    for (const [a, b] of intervals) {
      const samples = Math.max(1, Math.ceil((b - a) * 28)), railUs = Array.from({ length: samples + 1 }, (_, i) => a + (b - a) * i / samples);
      if (chamfer) { railUs.push(...chamfer.map(f => seg + f).filter(u => u > a && u < b)); railUs.sort((a, b) => a - b); }
      const rail = new THREE.Mesh(terraceSweep(path([[dR - 0.04, y + 1.05], [dR - 0.04, y + 1.12], [dR + 0.04, y + 1.12]], lin(0xc3c7cc)), railUs),
        new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.35 }));
      rail.name = rear ? 'Terrace rear rail' : 'Terrace front rail'; grp.add(rail);
      const k = Math.max(1, Math.ceil((b - a) * segLen(seg, dR) / 1.6));
      for (let j = 0; j <= k; j++) { const p = terracePt(a + (b - a) * j / k, dR); posts.push(new THREE.Vector3(p.x, y + 0.56, p.z)); }
    }
  }
  const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1.12, 0.05), steel, posts.length);
  posts.forEach((p, i) => pm.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z))); pm.instanceMatrix.needsUpdate = true; grp.add(pm);
  // The service door sits flush in the podium face, without a separate projecting box.
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.3, 0.06), new THREE.MeshBasicMaterial({ color: lin(0x0b0c0f) }));
  const doorPt = terracePt(seg + doorF, T1.d0), normal = ovalPt(seg + 0.5, T1.d0);
  door.name = 'Corner podium service door';
  door.position.set(doorPt.x - normal.nx * 0.04, 1.15, doorPt.z - normal.nz * 0.04);
  door.rotation.y = Math.atan2(normal.nx, normal.nz); grp.add(door);
  return grp;
}

// ─── FLOOR 1 OF THE MAIN STAND: BAR + CATERING (open to every sector-А ticket) ─────────
// Recessed behind the top seats; the outside reads as a narrow dark window band.
function buildCatering() {
  const grp = new THREE.Group(), M = new THREE.Matrix4(), C = CATER, SL = segLen(A_SEG, C.glass);
  const span = u => u > A_SEG + 0.03 && u < A_SEG + 0.97;
  grp.name = 'Recessed catering lounge';
  const bars = [], shelves = [], tables = [], stools = [];
  for (let k = 0; k < 7; k++) {                                  // seven bar counters, 9 m long, along the back wall
    const uc = A_SEG + (k + 0.5) / 7, w = 9;
    bars.push([uc, C.back - 1.1, C.floor + 0.55, w, 1.1, 0.7]);
    shelves.push([uc, C.back - 0.12, C.floor + 1.9, w, 1.2, 0.22]);
  }
  for (let x = 2; x < SL - 2; x += 3.2) {                        // high tables + stools in the lounge
    const u = A_SEG + x / SL; if (!span(u)) continue;
    tables.push([u, C.glass + 1.6, C.floor + 1.05, 0.7, 0.06, 0.7], [u, C.glass + 1.6, C.floor + 0.52, 0.08, 1.04, 0.08]);
    for (const o of [-0.55, 0.55]) stools.push([u + o / SL, C.glass + 1.6, C.floor + 0.38, 0.38, 0.76, 0.38]);
  }
  const mk = (list, mat) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length); list.forEach((a, i) => placeBox(m, i, ...a, M)); m.instanceMatrix.needsUpdate = true; grp.add(m); };
  mk(bars, std(0x3a2a22, 0.5, 0.1));                              // dark-wood bar counters
  mk(shelves, std(0x292d30, 0.8));
  mk(tables, std(0x26282c, 0.4, 0.5));
  mk(stools, std(0xc8102e, 0.5));                                 // red stools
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
function buildGWrap(w, L) {            // w.side −1: the stand's start meets the corner before it; +1: its end, the corner after
  const grp = new THREE.Group(), g0 = w.seg, sd = w.side, cs = (g0 + (sd < 0 ? 7 : 1)) % 8, M = new THREE.Matrix4();
  grp.name = g0 === 0 ? 'Г raking corner' : 'Б raking corner';
  const cT = lin(COL.tread), cR = lin(COL.riser), cA = lin(COL.aisle), cTop = lin(0xd9d6cf);
  const rows = T1.rows, last = rows.length - 1, W = w.wall;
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
  const E = d => wrapEd(d, w), dS = rows[w.frontRows].d;
  const portals = L.voms.filter(v => v.seg === g0 && Math.floor(v.u) === cs);
  const slab = (d0, y0, d1, y1, color) => {
    const portal = portals.find(v => Math.min(d0, d1) >= rows[v.from].d - 1e-6 && Math.max(d0, d1) <= rows[v.to + 1].d + 1e-6);
    if (!portal) { loft(d0, y0, d1, y1, E(d0), E(d1), color); return; }
    const center = d => Math.abs(U0 - portal.u) * segLen(cs, d), half = portal.hw + 0.02;
    loft(d0, y0, d1, y1, center(d0) - half, center(d1) - half, color);
    loft(d0, y0, d1, y1, E(d0), E(d1), color, center(d0) + half, center(d1) + half);
  };
  for (let ri = w.frontRows; ri <= last; ri++) {
    const r = rows[ri], d1 = ri === last ? N_BACK : r.d + r.T, pv = rows[ri - 1];
    slab(r.d, ri === w.frontRows ? 0 : pv.y, r.d, r.y, cR);
    slab(r.d, r.y, d1, r.y, cT);
    // the diagonal stair just inside the wall: lighter treads + a half step on each riser
    const a0 = E(r.d) - W, a1 = E(d1) - W, b0 = Math.max(0, a0 - w.aisle), b1 = Math.max(0, a1 - w.aisle);
    if (w.edgeStair && a0 > 0.2) {
      loft(r.d, r.y + 0.02, d1, r.y + 0.02, a0, a1, cA, b0, b1);
      const n = rows[ri + 1];
      if (n && w.straightCut) {
        const mid = r.d + r.T / 2, ym = (r.y + n.y) / 2, am = E(mid) - W, bm = Math.max(0, am - w.aisle);
        loft(mid, ym, r.d + r.T, ym, am, a1, cA, bm, b1);
        loft(mid, r.y + 0.02, mid, ym, am, am, cA, bm, bm);
        loft(r.d + r.T, ym, r.d + r.T, n.y, a1, a1, cA, b1, b1);
      } else if (n) loft(r.d + r.T / 2, r.y + (n.y - r.y) / 2, r.d + r.T, r.y + (n.y - r.y) / 2, a0, a1, cA, b0, b1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const wm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }));
  wm.name = g0 === 0 ? 'Г corner seating treads' : 'Б corner seating treads';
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
  wall.name = 'Raking concrete wall';
  wall.castShadow = wall.receiveShadow = true; grp.add(wall);
  // a steel handrail up the diagonal stair
  const rp = []; for (let d = dS + 1; w.edgeStair && d < N_BACK - 0.5; d += 1.6) { const e = E(d) - W - w.aisle / 2; if (e > 0.5) { const p = ovalPt(uAt(e, d), d); rp.push(new THREE.Vector3(p.x, rakeY(d) + 0.95, p.z)); } }
  const hr = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xa9adb3, 0.35, 0.85), Math.max(0, rp.length - 1));
  for (let k = 0; k + 1 < rp.length; k++) hr.setMatrixAt(k, beamMatrix(rp[k], rp[k + 1], 0.05, 0.05, M));
  hr.instanceMatrix.needsUpdate = true; grp.add(hr);
  if (w.straightCut) {
    for (const p of rp) {
      const railPost = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.95, 0.035), std(0xa9adb3, 0.35, 0.85));
      railPost.position.copy(p).y -= 0.475; grp.add(railPost);
    }
  }
  // a dark doorway and glazing in the raking wall, low down, facing the corner (photo)
  const dark = new THREE.MeshBasicMaterial({ color: lin(0x0b0c0f) }), glass = std(0x5d7184, 0.1, 0.6);
  const onWall = (mat, d, len, h, y) => {
    const e = E(d) + 0.06, m = new THREE.Mesh(new THREE.BoxGeometry(w.straightCut ? len : 0.05, h, w.straightCut ? 0.05 : len), mat);
    placeOne(m, uAt(e, d), d, y);
    if (w.straightCut) { const a = ovalPt(uAt(E(d - 0.1), d - 0.1), d - 0.1), b = ovalPt(uAt(E(d + 0.1), d + 0.1), d + 0.1);
      m.rotation.y = Math.atan2(a.z - b.z, b.x - a.x); }
    grp.add(m);
  };
  onWall(dark, N_BACK - 2.2, 2.6, 2.7, 1.35);                                   // photo: low at the back end
  onWall(glass, N_BACK - 5.4, 2.6, 1.6, 1.6); onWall(glass, N_BACK - 8.4, 2.6, 1.6, 1.6);
  // The white front podium ends below the first occupied corner row.
  const SL = segLen(g0, 5), yTop = rows[w.frontRows - 1].y, dB = dS, wq = w.frontS;
  const blkG = sweep([
    { a: [T1.d0, 0], b: [T1.d0, yTop], c: cTop },          // face to the pitch
    { a: [T1.d0, yTop], b: [dB, yTop], c: cTop },          // flat top
  ], { us: sd < 0 ? [g0, g0 + wq / SL] : [g0 + 1 - wq / SL, g0 + 1] });
  grp.add(new THREE.Mesh(blkG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })));
  const endCap = new THREE.ShapeGeometry(new THREE.Shape([[T1.d0, 0], [T1.d0, yTop], [dB, yTop], [dB, 0]].map(([d, y]) => new THREE.Vector2(d, y))));
  { const P = endCap.attributes.position; for (let i = 0; i < P.count; i++) { const p = ovalPt(sd < 0 ? g0 + wq / SL : g0 + 1 - wq / SL, P.getX(i)); P.setXYZ(i, p.x, P.getY(i), p.z); } endCap.computeVertexNormals(); }
  grp.add(new THREE.Mesh(endCap, new THREE.MeshStandardMaterial({ color: lin(0xd9d6cf), roughness: 0.85, side: THREE.DoubleSide })));
  if (!w.returnDoor) {
    const pd = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.06), dark);
    placeOne(pd, sd < 0 ? g0 + 0.72 * wq / SL : g0 + 1 - 0.72 * wq / SL, T1.d0 - 0.03, 1.15); grp.add(pd);
  }
  if (w.baseE > 0) {
    // The shorter front platform turns into the corner and supports the first fanned seating row.
    const edge = [], contour = [], wallPos = [], wallIdx = [];
    for (let k = 0; k <= 16; k++) {
      const d = T1.d0 + (dS - T1.d0) * k / 16, p = ovalPt(uAt(E(d), d), d);
      edge.push(p); contour.push(new THREE.Vector2(p.x, -p.z));
      wallPos.push(p.x, 0, p.z, p.x, yTop, p.z);
      if (k) { const b = (k - 1) * 2; wallIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    for (let k = 1; k <= 12; k++) { const p = ovalPt(uAt(E(dS) * (1 - k / 12), dS), dS); contour.push(new THREE.Vector2(p.x, -p.z)); }
    const material = new THREE.MeshStandardMaterial({ color: cTop, roughness: 0.86, side: THREE.DoubleSide });
    if (w.returnDoor) {
      const distance = [0];
      for (let k = 1; k < edge.length; k++) distance.push(distance[k - 1] + Math.hypot(edge[k].x - edge[k - 1].x, edge[k].z - edge[k - 1].z));
      const door = w.returnDoor, centre = distance.at(-1) * door.at, lo = centre - door.width / 2, hi = centre + door.width / 2;
      const pointAt = s => {
        let k = 1; while (k < distance.length - 1 && distance[k] < s) k++;
        const f = (s - distance[k - 1]) / (distance[k] - distance[k - 1]);
        return new THREE.Vector3(edge[k - 1].x, 0, edge[k - 1].z).lerp(new THREE.Vector3(edge[k].x, 0, edge[k].z), f);
      };
      const cuts = [...distance, lo, hi].sort((a, b) => a - b); wallPos.length = wallIdx.length = 0;
      for (let k = 1; k < cuts.length; k++) {
        const a = pointAt(cuts[k - 1]), b = pointAt(cuts[k]), mid = (cuts[k - 1] + cuts[k]) / 2;
        const bottom = mid > lo && mid < hi ? door.height : 0, base = wallPos.length / 3;
        wallPos.push(a.x, bottom, a.z, a.x, yTop, a.z, b.x, bottom, b.z, b.x, yTop, b.z);
        wallIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
      const a = pointAt(lo), b = pointAt(hi), tangent = b.clone().sub(a).normalize();
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x), mid = a.clone().add(b).multiplyScalar(0.5);
      const doorway = new THREE.Group(); doorway.name = 'Away podium access doorway';
      doorway.userData = { centre: mid.toArray(), normal: normal.toArray(), width: door.width, height: door.height }; grp.add(doorway);
      const part = (name, offset, y, width, height, depth, mat, inset = 0.13) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat); mesh.name = name;
        mesh.position.copy(mid).addScaledVector(tangent, offset).addScaledVector(normal, -inset); mesh.position.y = y;
        mesh.rotation.y = Math.atan2(normal.x, normal.z); mesh.castShadow = mesh.receiveShadow = true; doorway.add(mesh);
      };
      part('Away podium doorway interior', 0, door.height / 2, door.width, door.height, 0.035, dark, 0.28);
      for (const side of [-1, 1]) part('Away podium doorway jamb', side * (door.width / 2 + 0.035), door.height / 2, 0.07, door.height, 0.36, material);
      part('Away podium doorway lintel', 0, door.height + 0.06, door.width + 0.14, 0.12, 0.36, material);
      part('Away podium doorway threshold', 0, 0.025, door.width + 0.14, 0.05, 0.5, material, 0);
    }
    const landing = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(contour)).rotateX(-Math.PI / 2), material);
    landing.name = `${STANDS[g0].sector} corner landing return`; landing.position.y = yTop; landing.castShadow = landing.receiveShadow = true; grp.add(landing);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3)); geo.setIndex(wallIdx); geo.computeVertexNormals();
    const returnWall = new THREE.Mesh(geo, material); returnWall.name = `${STANDS[g0].sector} corner platform return wall`; returnWall.castShadow = returnWall.receiveShadow = true; grp.add(returnWall);
    const steel = std(0xb9c0c4, 0.4, 0.75), rail = (a, b, width = 0.035) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), steel); beamMatrix(a, b, width, width, M).decompose(mesh.position, mesh.quaternion, mesh.scale); grp.add(mesh);
    };
    const front = [];
    for (let k = 0; k <= 4; k++) front.push(ovalPt(sd < 0 ? g0 + k * wq / SL / 4 : g0 + 1 - k * wq / SL / 4, T1.d0 - 0.02));
    for (const points of [edge, front]) {
      for (let k = 1; k < points.length; k++) for (const h of [0.48, 1.02])
        rail(new THREE.Vector3(points[k - 1].x, yTop + h, points[k - 1].z), new THREE.Vector3(points[k].x, yTop + h, points[k].z));
      points.forEach((p, i) => { if (i % 4 === 0 || points === front) rail(new THREE.Vector3(p.x, yTop, p.z), new THREE.Vector3(p.x, yTop + 1.02, p.z)); });
    }
  }
  return grp;
}

// ─── VOMITORIES (tunnel openings onto the cross-aisle) ─────────────────────────
function buildVomitories(L) {
  const grp = new THREE.Group();
  const vb = L.voms, spectatorVoms = vb.filter(b => !b.tunnel);
  // the mouth (photo of Г 21/22, 2026-12-26): dark inside, a grey steel gate across it
  const mouthTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#0d0e10'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#26282c'; g.fillRect(0, 16, 128, 112);
    g.fillStyle = '#80858c'; for (let x = 4; x < 128; x += 11) g.fillRect(x, 20, 3, 108); g.fillRect(0, 20, 128, 4); g.fillRect(0, 74, 128, 3);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; })();
  const dark = new THREE.MeshBasicMaterial({ map: mouthTex });
  const conc = std(COL.riser, 0.9), top = std(COL.tread, 0.9);
  // faces: +x, -x, +y, -y, +z(back), -z(front, toward pitch) → open dark mouth in front
  const mouth = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), [conc, conc, top, conc, conc, dark], spectatorVoms.length);
  const M = new THREE.Matrix4();
  const tang = (u, d) => { const p = ovalPt(u, d); return new THREE.Vector3(p.nz, 0, -p.nx); };   // points to DEcreasing u (left seen from the pitch)
  const signed = vb.filter(b => !b.tunnel && ['Г', 'В', 'Б', 'А'].includes(STANDS[b.seg].sector));
  // entrance numbers (photo): 22 is Г's end entrance beside the А corner, 21 the next one along Г, … counting down with u
  const entranceOrder = b => b.seg === 0 && b.u > 7 ? b.u - 8 : b.u;
  const order = signed.slice().sort((x, y) => entranceOrder(x) - entranceOrder(y)), N = order.length;
  const k22 = order.findIndex(b => b.seg === 0);
  // (going the other way from 22, round onto sector А, the numbers carry on upwards: 23, 24, …)
  const num = new Map(order.map((b, k) => { const j = ((k - k22) % N + N) % N; return [b, 22 - j >= 1 && j < N - Math.max(0, N - 22) ? 22 - j : 22 + (N - j)]; }));
  // Across the vehicle passage, А starts at exit 23; Г continues 22, 21, 20 along its end.
  order.filter(b => b.seg === A_SEG).sort((a, b) => b.u - a.u).forEach((b, k) => num.set(b, 23 + k));
  // the sign face: one atlas, one quad per entrance (red panel, white tile with the number, ИЗХОД / EXIT)
  const CW = 256, CH = 112, COLS = 4, ROWS = Math.ceil(N / COLS) || 1;
  const atlas = document.createElement('canvas'); atlas.width = CW * COLS; atlas.height = CH * ROWS; const g = atlas.getContext('2d');
  order.forEach((b, k) => {
    const x = (k % COLS) * CW, y = Math.floor(k / COLS) * CH;
    g.fillStyle = '#d2171d'; g.fillRect(x, y, CW, CH);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, y + CH - 10, CW, 10);
    g.fillStyle = '#fff'; g.fillRect(x + 62, y + 40, 52, 44);
    g.fillStyle = '#b3121c'; g.font = '700 38px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num.get(b)), x + 88, y + 63);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '700 19px Arial, sans-serif'; g.fillText('ИЗХОД', x + 122, y + 52); g.fillText('EXIT', x + 122, y + 74);
  });
  const atlasT = new THREE.CanvasTexture(atlas); atlasT.encoding = THREE.sRGBEncoding; atlasT.anisotropy = 4;
  const facePos = [], faceUv = [], faceIdx = [];
  const panel = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xd2171d, 0.6), signed.length);
  panel.name = 'Spectator entrance signs';
  panel.userData.entrances = signed.map(b => ({ u: b.u, sector: b.seg, number: num.get(b) }));
  const portalRails = [], cheekMat = new THREE.MeshStandardMaterial({ color: lin(COL.rim), roughness: 0.75 });
  const portalFloor = std(0x9da5aa, 0.9), portalRed = std(0xb91022, 0.6);
  spectatorVoms.forEach((b, k) => {
    const t = TIERS[b.tier], rf = t.rows[b.from], rt = t.rows[b.to + 1] || t.rows[b.to];
    const y0 = t.rows[b.from - 1].y, y1 = rt.y - 0.02, d0 = rf.d, d1 = rt.d;
    const recessed = recessedEntrance(b);
    placeBox(mouth, k, b.u, recessed ? d1 - 0.03 : (d0 + d1) / 2, (y0 + y1) / 2, 2 * b.hw, y1 - y0, recessed ? 0.06 : d1 - d0, M);
    // In the reference the white cheeks rise from a low front parapet to the sign at the BACK.
    const dB = d1, yTF = y0 + 1.05, yTB = y1 + 1.3;
    for (const sgn of [-1, 1]) {
      const sh = new THREE.Shape([[d0 - 0.3, y0 - 0.05], [dB, y0 - 0.05], [dB, yTB], [d0 - 0.3, yTF]].map(([x, y]) => new THREE.Vector2(x, y)));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }), P = geo.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const d = P.getX(i), off = sgn * (b.hw + 0.02 + P.getZ(i)), p = ovalPt(b.u + off / segLen(Math.floor(b.u), d), d);
        P.setXYZ(i, p.x, P.getY(i), p.z);
      }
      // Mirroring the left cheek reverses its winding; keep both solid walls facing outward.
      if (sgn < 0) {
        const indices = [];
        for (let i = 0; i < P.count; i += 3) indices.push(i, i + 2, i + 1);
        geo.setIndex(indices);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, cheekMat); m.castShadow = m.receiveShadow = true; grp.add(m);
    }
    if (recessed) {
      const floor = new THREE.Mesh(new THREE.BoxGeometry(2 * b.hw, 0.12, d1 - d0 + 0.3), portalFloor);
      placeOne(floor, b.u, (d0 + d1 - 0.3) / 2, y0 - 0.06); floor.receiveShadow = true; grp.add(floor);
      const point = (off, d, y) => { const p = ovalPt(b.u + off / segLen(Math.floor(b.u), d), d); return new THREE.Vector3(p.x, y, p.z); };
      for (const side of [-1, 1]) {
        // Red wall-mounted handrail backing, with a slim silver grip inside the opening.
        const backing = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.22, d1 - d0 - 0.4), portalRed);
        const dm = (d0 + d1) / 2;
        placeOne(backing, b.u + side * (b.hw - 0.015) / segLen(Math.floor(b.u), dm), dm, y0 + 0.83); grp.add(backing);
        const off = side * (b.hw - 0.13);
        portalRails.push([point(off, d0 + 0.15, y0 + 0.86), point(off, d1 - 0.25, y0 + 0.86), 0.04]);
        // Guard above each raking wall, returning across the landing behind the sign.
        const railOff = side * (b.hw + 0.16), a = point(railOff, d1 - 0.9, yTB + 0.34), z = point(railOff, d1, yTB + 0.34);
        portalRails.push([a, z, 0.045], [a.clone().setY(yTB - 0.35), a, 0.04], [z.clone().setY(yTB), z, 0.04]);
      }
      portalRails.push([point(-b.hw - 0.16, d1, yTB + 0.34), point(b.hw + 0.16, d1, yTB + 0.34), 0.045]);
      return;
    }
  });
  signed.forEach((b, k) => {
    const t = TIERS[b.tier], rf = t.rows[b.from], rt = t.rows[b.to + 1] || t.rows[b.to], y1 = rt.y - 0.02, w = 2 * b.hw + 0.04;
    const signD = rt.d - 0.15;
    placeBox(panel, k, b.u, signD, y1 + 0.65, w, 1.3, 0.3, M);
    const c = ovalPt(b.u, signD - 0.16), tv = tang(b.u, signD), C = new THREE.Vector3(c.x, 0, c.z), j = order.indexOf(b);
    const L0 = C.clone().addScaledVector(tv, w / 2), R0 = C.clone().addScaledVector(tv, -w / 2), base = facePos.length / 3;
    facePos.push(L0.x, y1, L0.z, R0.x, y1, R0.z, R0.x, y1 + 1.3, R0.z, L0.x, y1 + 1.3, L0.z);
    const u0 = (j % COLS) / COLS, u1 = u0 + 1 / COLS, v1 = 1 - Math.floor(j / COLS) / ROWS, v0 = v1 - 1 / ROWS;
    faceUv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    faceIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  if (signed.length) {
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(facePos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(faceUv, 2)); fg.setIndex(faceIdx);
    grp.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ map: atlasT, side: THREE.DoubleSide })));
    panel.instanceMatrix.needsUpdate = true; panel.castShadow = true; grp.add(panel);
  }
  if (portalRails.length) {
    const tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 8).rotateX(Math.PI / 2);
    const rm = new THREE.InstancedMesh(tube, std(0xc3c7cc, 0.3, 0.85), portalRails.length);
    portalRails.forEach(([p, q, w], i) => rm.setMatrixAt(i, beamMatrix(p, q, w, w, M)));
    rm.instanceMatrix.needsUpdate = true; grp.add(rm);
  }
  // The players' passage cuts through the front rows, with white cheeks and a dark rear opening.
  for (const b of vb.filter(v => v.tunnel)) {
    const t = TIERS[b.tier], rearD = t.rows[b.to + 1].d, yTop = t.rows[b.to + 1].y - 0.02, w = 2 * b.hw;
    const passage = new THREE.Group(); passage.name = 'Players tunnel passage'; grp.add(passage);
    const wallMat = std(0xc9cdce, 0.86), railMat = std(0xc0c5c8, 0.4, 0.65);
    const piece = (name, width, height, depth, u, d, y, material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material); mesh.name = name;
      placeOne(mesh, u, d, y); mesh.castShadow = mesh.receiveShadow = true; passage.add(mesh);
    };
    piece('Tunnel dark interior', w, yTop, 0.12, b.u, rearD + 0.06, yTop / 2, new THREE.MeshBasicMaterial({ color: lin(0x090b0c) }));
    const segW = segLen(b.seg, T1.d0), depth = rearD - T1.d0;
    for (const side of [-1, 1]) {
      const u = b.u + side * (b.hw + 0.08) / segW;
      piece('Tunnel white cheek', 0.16, yTop, depth, u, (rearD + T1.d0) / 2, yTop / 2, wallMat);
      piece('Tunnel cheek handrail', 0.04, 0.04, depth, u, (rearD + T1.d0) / 2, yTop + 0.45, railMat);
      for (const d of [T1.d0 + 0.1, rearD - 0.1]) piece('Tunnel rail post', 0.04, 0.45, 0.04, u, d, yTop + 0.225, railMat);
    }
    piece('Tunnel rear lintel', w + 0.32, 0.15, 0.22, b.u, rearD, yTop, wallMat);
  }
  mouth.instanceMatrix.needsUpdate = true; mouth.receiveShadow = true;
  grp.add(mouth);
  return grp;
}

// ─── SKYBOX GLASS BAND ────────────────────────────────────────────────────────
function buildSkyGlass() {                         // glass only along sector А
  const us = { us: uSamples(28, SKY_SEG, 1) }, grp = new THREE.Group();
  grp.name = 'Hospitality glazing';
  const windows = new THREE.Mesh(sweep([CATER, ...VIP_LEVELS].flatMap(L =>
    path([[L.glass, Math.max(L.floor + 0.05, L.sill)], [L.glass, L.ceil - (L.k >= 0 ? 0.85 : 0.12)]], lin(0xffffff))), us),
    std(0x7598ad, 0.055, 0.82, { transparent: true, opacity: 0.87, vertexColors: true, depthWrite: false, envMapIntensity: 1.25 }));
  windows.name = 'Dark hospitality windows'; grp.add(windows);
  const spandrels = new THREE.Mesh(sweep(VIP_LEVELS.flatMap(L =>
    path([[L.glass - 0.025, L.ceil - 0.85], [L.glass - 0.025, L.ceil]], lin(0xffffff))), us), std(0x252c33, 0.72, 0.25, { vertexColors: true }));
  spandrels.name = 'Hospitality dark spandrels'; grp.add(spandrels);
  const rail = new THREE.Mesh(sweep(VIP_LEVELS.flatMap(L =>
    path([[L.front + 0.12, L.sill], [L.front + 0.12, L.floor + 1.1]], lin(0xffffff))), us),
    std(0xa3c5d7, 0.055, 0.25, { transparent: true, opacity: 0.24, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.1 }));
  rail.name = 'Clear balcony balustrades'; grp.add(rail);
  const frosted = new THREE.Mesh(sweep(VIP_LEVELS.flatMap(L =>
    path([[L.front + 0.095, L.sill], [L.front + 0.095, L.floor + 0.43]], lin(0xffffff))), us),
    std(0xccdfe0, 0.52, 0.12, { transparent: true, opacity: 0.86, vertexColors: true, side: THREE.DoubleSide }));
  frosted.name = 'Balcony frosted lower glass'; grp.add(frosted);
  // Fine panel joints remain visible at an oblique angle without bulky rail posts.
  const joints = [], length = segLen(A_SEG, VIP_LEVELS[0].front), count = Math.ceil(length / 1.4);
  for (const L of VIP_LEVELS) for (let k = 0; k <= count; k++)
    joints.push([A_SEG + k / count, L.front + 0.1, L.floor + 0.61, 0.009, 0.98, 0.025]);
  const seams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    std(0x66838b, 0.35, 0.5, { transparent: true, opacity: 0.5 }), joints.length);
  const M = new THREE.Matrix4(); joints.forEach((j, i) => placeBox(seams, i, ...j, M));
  seams.name = 'Balcony glass panel joints'; seams.instanceMatrix.needsUpdate = true; grp.add(seams);
  return grp;
}

// ─── RINGS (flat rounded-rect rings for pitch apron, plaza …) ───────────────────
// Shape coordinates are (world x, -world z) before their rotation onto the ground.
export function addDugoutCutouts(shape) {
  for (const [x0, x1] of DUGOUT.bays) {
    const hole = new THREE.Path();
    hole.moveTo(x0, -DUGOUT.backZ); hole.lineTo(x1, -DUGOUT.backZ);
    hole.lineTo(x1, -DUGOUT_FRONT_Z); hole.lineTo(x0, -DUGOUT_FRONT_Z); hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}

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
