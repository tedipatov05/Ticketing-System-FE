// ─── PARK (Borisova Gradina) ─────────────────────────────────────────────────
// After the aerial photos (Dec 2026): the stadium sits in a dense, mature park forest that comes close
// all round — big broadleaf crowns in many greens (lime to dark), dark spruces mixed in, a few columnar
// poplars — cut by winding grey asphalt drives and alleys with lamps, benches and bins; a light plaza
// round the facade with mulched planting beds; the paved approach avenue to the main entrance; a red
// running track beside it; a fan zone with a small pitch and white tents near the Б | В corner.
// Everything is instanced (a few thousand trees), deterministic (seeded), built once.

import * as THREE from 'three';
import { BHL, BHW, BCR, BOWL_DEPTH, COL } from './config.js';
import { ovalPt, segLen } from './layout.js';
import { sweep, path, ring, addDugoutCutouts } from './geometry.js';
import { lin, lam } from './materials.js';

const D = BOWL_DEPTH;
const OA = BHL + D, OB = BHW + D, OR = BCR + D;       // outer footprint of the facade (half-length, half-width, corner radius)
const UPV = new THREE.Vector3(0, 1, 0);
const ARCH_U = 6.5;                                   // main entrance (middle of the main stand)
const rndOf = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ── smooth 2D value noise (deterministic) ──
function hash(ix, iz) { let h = ix * 374761393 + iz * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
const fbm = (x, z) => 0.55 * vnoise(x, z) + 0.3 * vnoise(x * 2.1 + 17, z * 2.1 - 9) + 0.15 * vnoise(x * 4.3 - 5, z * 4.3 + 31);

// ── canvas texture helper (works with the Node stub too) ──
function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ── ground strips along a smooth curve (road, alley, curb) ──
function strip(curve, N, w0, w1, y, mat) {           // the band between offsets w0 … w1 (metres, signed) from the centre line
  const P = curve.getSpacedPoints(N), pos = [], uv = [], idx = [];
  let acc = 0;
  for (let i = 0; i <= N; i++) {
    const p = P[i], t = curve.getTangentAt(Math.min(1, i / N)), nx = -t.z, nz = t.x, l = Math.hypot(nx, nz) || 1;
    if (i) acc += p.distanceTo(P[i - 1]);
    pos.push(p.x + nx / l * w0, y, p.z + nz / l * w0, p.x + nx / l * w1, y, p.z + nz / l * w1);
    uv.push(acc / 4, 0, acc / 4, 1);
    if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

// ── tree geometries: merged, noise-displaced lumps with smooth normals and a light-top / dark-bottom tone ──
function weld(g) {                                    // merge coincident vertices so normals come out smooth
  const P = g.attributes.position, map = new Map(), pos = [], idx = [];
  for (let i = 0; i < P.count; i++) {
    const k = `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`;
    let j = map.get(k); if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(P.getX(i), P.getY(i), P.getZ(i)); }
    idx.push(j);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // ConeGeometry is indexed. Mapping just its vertex list discarded the triangle
  // topology and produced torn conifers and fractional renderer triangle counts.
  o.setIndex(g.index ? Array.from(g.index.array, i => idx[i]) : idx); return o;
}
function lumpy(detail, amp, seed) {                   // one unit blob, gently knobbly
  const g = weld(new THREE.IcosahedronGeometry(1, detail)), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = fbm(x * 1.7 + seed, z * 1.7 + y * 1.3 - seed);
    const k = 1 + amp * (n - 0.5) * 2; P.setXYZ(i, x * k, y * k, z * k);
  }
  return g;
}
function mergeTone(parts, yMin, yMax, dark = 0.6) {   // [geometry, matrix][] → one geometry with a vertical tone in its colours
  const pos = [], col = [], idx = []; let base = 0;
  const v = new THREE.Vector3(), rnd = rndOf(7);
  for (const [g, m, tone = 1] of parts) {
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      const t = Math.min(1, Math.max(0, (v.y - yMin) / (yMax - yMin))), s = (dark + (1 - dark) * Math.pow(t, 0.8)) * tone * (0.92 + rnd() * 0.16);
      col.push(s, s, s);
    }
    for (const i of g.index.array) idx.push(i + base);
    base += P.count;
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  o.setIndex(idx); o.computeVertexNormals(); return o;
}
const TM = (x, y, z, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
// a broadleaf crown of unit height (0 … 1) and unit radius, built like a cloud: a core of three masses,
// a ring of smaller lumps round the middle, a few on top — so the outline is soft and irregular
// Crossed branch cards keep leaf gaps and irregular silhouettes in the near park.
// Placement remains procedural context; these are not surveyed individual trees.
function broadleafCrown(seed, detail = 1) {
  const random = rndOf(seed + 11), position = [], normal = [], uv = [], color = [];
  const count = detail ? 170 : 64;
  for (let i = 0; i < count; i++) {
    const az = random() * Math.PI * 2, y = 0.08 + random() * 0.9;
    const radial = Math.sqrt(random()) * Math.sqrt(Math.max(0, 1 - ((y - 0.52) / 0.55) ** 2));
    const centre = new THREE.Vector3(Math.cos(az) * radial * 0.88, y, Math.sin(az) * radial * 0.88);
    const width = (detail ? 0.44 : 0.66) * (0.8 + random() * 0.5), height = width * 0.65;
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - 0.5) * 1.8, random() * Math.PI * 2, (random() - 0.5) * 0.9));
    const shade = (0.55 + y * 0.45) * (0.85 + random() * 0.25);
    const n = new THREE.Vector3(centre.x * 0.35, 0.8, centre.z * 0.35).normalize();
    for (const turn of [0, Math.PI / 2]) {
      const q = rotation.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UPV, turn));
      const points = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z]) => new THREE.Vector3(x * width / 2, z * height / 2, 0).applyQuaternion(q).add(centre));
      for (const k of [0, 1, 2, 0, 2, 3]) {
        position.push(...points[k].toArray()); normal.push(...n.toArray());
        uv.push(...[[0,0],[1,0],[1,1],[0,1]][k]); color.push(shade, shade, shade);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [key, values, size] of [['position',position,3],['normal',normal,3],['uv',uv,2],['color',color,3]])
    geometry.setAttribute(key, new THREE.Float32BufferAttribute(values, size));
  return geometry;
}
function foliageTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    const random = rndOf(137); g.clearRect(0, 0, w, h);
    for (let i = 0; i < 190; i++) {
      const angle = random() * Math.PI * 2, radius = Math.sqrt(random());
      const x = w * (0.5 + Math.cos(angle) * radius * 0.43), y = h * (0.5 + Math.sin(angle) * radius * 0.39);
      const length = 9 + random() * 14, width = 4 + random() * 7, tone = 145 + Math.floor(random() * 80);
      g.save(); g.translate(x, y); g.rotate(angle + random());
      g.fillStyle = 'rgb(' + tone + ',' + tone + ',' + tone + ')';
      g.beginPath(); g.moveTo(-length / 2, 0);
      g.quadraticCurveTo(0, -width, length / 2, 0); g.quadraticCurveTo(0, width, -length / 2, 0); g.fill();
      g.strokeStyle = 'rgba(245,245,235,.15)'; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(-length / 2,0); g.lineTo(length / 2,0); g.stroke(); g.restore();
    }
  });
}
function bush(seed) { return broadleafCrown(seed, 0).translate(0, -0.5, 0).scale(1, 2, 1); }
function farCrown() { return mergeTone([[lumpy(1, 0.2, 3), TM(0, 0.55, 0, 0.9, 0.48, 0.9)]], 0.1, 1.03, 0.6); }
// spruce: a stack of drooping, slightly ragged cones (unit height, unit radius at the bottom)
function spruceCrown() {
  const parts = [];
  for (let k = 0; k < 7; k++) {
    const y0 = 0.04 + k * 0.13, h = 0.34, r = 1 - k * 0.135;
    const g = new THREE.ConeGeometry(r, h, 10, 1, false), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (P.getY(i) < 0) { const j = 1 + 0.12 * Math.sin(i * 2.3 + k); P.setX(i, x * j); P.setZ(i, z * j); P.setY(i, P.getY(i) - 0.05 * Math.abs(Math.sin(i * 1.7))); } }
    parts.push([weld(g), TM(0, y0 + h / 2, 0, 1, 1, 1)]);
  }
  return mergeTone(parts, 0, 1, 0.5);
}
function poplarCrown() {                              // tall narrow column, built of stacked knobbly lumps
  const parts = [], r = rndOf(31);
  for (let k = 0; k < 7; k++) { const y = 0.1 + k * 0.13, w = 0.3 * Math.sin(Math.PI * (0.12 + k * 0.12)) + 0.08;
    parts.push([lumpy(1, 0.3, 20 + k), TM((r() - 0.5) * 0.12, y, (r() - 0.5) * 0.12, w + 0.06, 0.12, w + 0.06), 0.9 + r() * 0.15]); }
  return mergeTone(parts, 0.02, 1.0, 0.6);
}

// ── the whole park ───────────────────────────────────────────────────────────────
export function buildPark(parent) {
  const scene = new THREE.Group(); scene.name = 'Park context — approximate layout';
  scene.userData.accuracy = 'Procedural context; not a surveyed site plan'; parent.add(scene);
  const rnd = rndOf(99), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  const keep = [];                                    // circles to keep free of trees: [x, z, r]
  const lines = [];                                   // polylines to keep free: { pts, hw }
  const insideEll = (x, z, a, b) => Math.hypot(x / a, z / b) < 1;

  // ground: a big lawn with a painted tone map — darker leaf-litter floor under the forest, lighter lawns
  const EXT = 640;
  const forestMask = (x, z) => fbm(x / 95 + 3.7, z / 95 - 1.3);
  const groundTex = canvasTex(1024, 1024, (g, w, h) => {
    if (!g.createImageData) return;
    const img = g.createImageData(w, h), d = img.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = (i / w - 0.5) * 2 * EXT, z = (j / h - 0.5) * 2 * EXT, f = forestMask(x, z), m = fbm(x / 9, z / 9);
      const forest = Math.min(1, Math.max(0, (f - 0.4) / 0.12)) * (insideEll(x, z, OA + 44, OB + 48) ? 0 : 1);
      const lawn = [78, 122, 56], floor = [46, 66, 36], k = 0.82 + 0.34 * m;
      const o = (j * w + i) * 4;
      for (let c = 0; c < 3; c++) d[o + c] = Math.min(255, (lawn[c] * (1 - forest) + floor[c] * forest) * k);
      d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
  // The park base extends beneath the stadium, so it must also leave the sunken benches open.
  const groundShape = new THREE.Shape([[-EXT, -EXT], [EXT, -EXT], [EXT, EXT], [-EXT, EXT]].map(([x, y]) => new THREE.Vector2(x, y)));
  const groundGeo = new THREE.ShapeGeometry(addDugoutCutouts(groundShape)).rotateX(-Math.PI / 2);
  const groundPos = groundGeo.attributes.position, groundUv = groundGeo.attributes.uv;
  for (let i = 0; i < groundPos.count; i++) groundUv.setXY(i, (groundPos.getX(i) + EXT) / (2 * EXT), (EXT - groundPos.getZ(i)) / (2 * EXT));
  const grass = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ map: groundTex }));
  grass.position.y = -0.03; grass.receiveShadow = true; scene.add(grass);
  const far = new THREE.Mesh(new THREE.RingGeometry(EXT * 0.98, 2600, 64).rotateX(-Math.PI / 2), lam(0x3c6a30));   // beyond the map: forest floor
  far.position.y = -0.04; scene.add(far);

  // plaza: light concrete round the facade
  const plaza = new THREE.Mesh(ring(OA + 30, OB + 30, OR + 30, OA + 4, OB + 4, OR + 4, 0.04, 32), lam(0xc2bdb2));
  plaza.receiveShadow = true; scene.add(plaza);

  // the open areas, fixed first so the alleys break off at them: running track, fan zone, lawns
  const TRACK = { cx: OA + 70, cz: -(OB + 118), rot: 0.18, R0: 36.5, L: 84.4 };
  const FAN = { cx: -(OA + 64), cz: OB + 64, rot: -0.6 };
  keep.push([TRACK.cx, TRACK.cz, TRACK.L / 2 + TRACK.R0 + 14], [FAN.cx, FAN.cz, 44]);
  for (const [x, z, r] of [[OA + 175, OB + 80, 34], [-(OA + 190), -(OB + 60), 40], [40, OB + 210, 30], [-(OA + 40), -(OB + 200), 28]]) keep.push([x, z, r]);
  const blocked = (p, m) => keep.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < r + m);

  // ── roads and alleys ──
  const asphalt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4a4845'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2600; k++) { const v = 60 + Math.floor(rnd() * 40); g.fillStyle = `rgb(${v},${v - 2},${v - 4})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
  }, true);
  const alleyTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8c8984'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2600; k++) { const v = 120 + Math.floor(rnd() * 40); g.fillStyle = `rgb(${v},${v - 2},${v - 6})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
  }, true);
  const DS = { side: THREE.DoubleSide };            // the strips are wound either way round: draw both faces
  const roadM = new THREE.MeshLambertMaterial({ map: asphalt, polygonOffset: true, polygonOffsetFactor: -2, ...DS });
  const alleyM = new THREE.MeshLambertMaterial({ map: alleyTex, polygonOffset: true, polygonOffsetFactor: -2, ...DS });
  const curbM = lam(0xcfcac0, { polygonOffset: true, polygonOffsetFactor: -3, ...DS });
  const gravelM = lam(0xc9bc9c, { polygonOffset: true, polygonOffsetFactor: -2, ...DS });
  const lineM = new THREE.MeshBasicMaterial({ color: lin(0xe9e6dc), polygonOffset: true, polygonOffsetFactor: -4 });
  const addRoad = (pts, w, closed, kind) => {
    if (kind !== 'road') {                             // alleys and gravel paths stop at the track, the fan zone and the lawns
      const c0 = new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), S = c0.getSpacedPoints(Math.max(40, Math.round(c0.getLength() / 3)));
      const free = S.map(p => !blocked(p, w + 3));
      if (free.some(f => !f)) {
        let start = 0; if (closed) { start = free.indexOf(false); }
        const runs = []; let cur = [];
        for (let k = 0; k <= S.length; k++) {
          const i = (start + k) % S.length; if (!closed && k === S.length) break;
          if (free[i]) cur.push(S[i]); else { if (cur.length > 8) runs.push(cur); cur = []; }
        }
        if (cur.length > 8) runs.push(cur);
        for (const r of runs) addRoad(r.filter((_, k) => k % 4 === 0 || k === r.length - 1), w, false, kind + '!');
        return null;
      }
    }
    kind = kind.replace('!', '');
    const c = new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), N = Math.max(80, Math.round(c.getLength() / 2));
    if (kind === 'road') {
      scene.add(strip(c, N, -w / 2, w / 2, 0.05, roadM), strip(c, N, w / 2, w / 2 + 0.45, 0.07, curbM), strip(c, N, -w / 2 - 0.45, -w / 2, 0.07, curbM));
    } else if (kind === 'alley') {
      scene.add(strip(c, N, -w / 2, w / 2, 0.05, alleyM), strip(c, N, w / 2, w / 2 + 0.25, 0.06, curbM), strip(c, N, -w / 2 - 0.25, -w / 2, 0.06, curbM));
    } else scene.add(strip(c, N, -w / 2, w / 2, 0.05, gravelM));
    lines.push({ pts: c.getSpacedPoints(N), hw: w / 2 + 0.6, curve: c, kind, w, closed });
    return c;
  };
  const loop = (rx, rz, wob, n, ph) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const k = 1 + wob * Math.sin(a * 3 + ph) + wob * 0.6 * Math.cos(a * 5 + ph); p.push(new THREE.Vector3(Math.cos(a) * rx * k, 0, Math.sin(a) * rz * k)); } return p; };
  // the ring drive (photos: a dark asphalt road close round the plaza), and drives out into the city
  const ringRoad = addRoad(loop(OA + 52, OB + 54, 0.035, 20, 0.4), 8, true, 'road');
  for (const [a0, bend] of [[-2.4, 0.12], [0.3, -0.2], [1.65, 0.2], [2.95, -0.15]]) {   // clear of the avenue (−z), the track and the fan zone
    const pts = []; for (let j = 0; j < 7; j++) { const r = (OA + 52) * (1 + j * 0.62), a = a0 + Math.sin(j * 0.8) * bend + j * bend * 0.3; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.95)); }
    addRoad(pts, 7, false, 'road');
  }
  // alleys: a second, wandering loop + spokes, and gravel paths in the deeper wood
  addRoad(loop(OA + 120, OB + 118, 0.07, 16, 1.7), 4.5, true, 'alley');
  for (let k = 0; k < 11; k++) {
    const a0 = k / 11 * Math.PI * 2 + 0.2 + rnd() * 0.25, pts = [];
    for (let j = 0; j < 6; j++) { const r = (OA + 56) + j * 62, a = a0 + Math.sin(j * 1.1 + k) * 0.18; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.98)); }
    addRoad(pts, k % 3 ? 3.6 : 4.5, false, 'alley');
  }
  for (let k = 0; k < 8; k++) {
    const a0 = rnd() * Math.PI * 2, r0 = OA + 160 + rnd() * 160, pts = [];
    for (let j = 0; j < 5; j++) { const a = a0 + j * 0.16 + Math.sin(j * 1.7 + k) * 0.05, r = r0 + Math.sin(j + k) * 30; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
    addRoad(pts, 2.4, false, 'gravel');
  }

  // ── the main approach avenue (paved, straight, to the main entrance) ──
  const pav = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#b4afa6'; g.fillRect(0, 0, w, h); g.fillStyle = '#99958d';
    for (let y = 0; y < h; y += 16) { g.fillRect(0, y, w, 2); for (let x = (y / 16) % 2 ? 0 : 16; x < w; x += 32) g.fillRect(x, y, 2, 16); }
  }, true);
  const a = ovalPt(ARCH_U, D + 19), nrm = new THREE.Vector3(a.nx, 0, a.nz), tan = new THREE.Vector3(-a.nz, 0, a.nx);
  const AV_LEN = 150, AV_W = 14, yaw = Math.atan2(a.nx, a.nz), qA = new THREE.Quaternion().setFromAxisAngle(UPV, yaw);
  const at = (off, dist, y = 0) => new THREE.Vector3(a.x + nrm.x * dist + tan.x * off, y, a.z + nrm.z * dist + tan.z * off);
  {
    const t = pav.clone(); t.needsUpdate = true; t.repeat.set(AV_W / 2, AV_LEN / 2);
    const av = new THREE.Mesh(new THREE.PlaneGeometry(AV_W, AV_LEN).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -3 }));
    av.position.copy(at(0, AV_LEN / 2, 0.07)); av.rotation.y = yaw; av.receiveShadow = true; scene.add(av);
    lines.push({ pts: Array.from({ length: 40 }, (_, k) => at(0, k * AV_LEN / 39)), hw: AV_W / 2 + 6 });
  }

  // ── red running track with a green infield (photo: beside the main entrance, towards Г) ──
  {
    const { cx, cz, rot, R0, L } = TRACK, lanes = 6, LW = 1.22;
    const trackShape = (r) => { const s = new THREE.Shape(); s.absarc(L / 2, 0, r, -Math.PI / 2, Math.PI / 2); s.absarc(-L / 2, 0, r, Math.PI / 2, Math.PI * 1.5); return s; };
    const outer = trackShape(R0 + lanes * LW); outer.holes.push(new THREE.Path(trackShape(R0).getPoints(48)));
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(new THREE.ShapeGeometry(outer, 24), lam(0xb8432f)));
    grp.add(new THREE.Mesh(new THREE.ShapeGeometry(trackShape(R0), 24), lam(0x4f8f3c)));
    for (let k = 1; k < lanes; k++) {                 // white lane lines
      const ln = trackShape(R0 + k * LW + 0.03); ln.holes.push(new THREE.Path(trackShape(R0 + k * LW - 0.03).getPoints(64)));
      const m = new THREE.Mesh(new THREE.ShapeGeometry(ln, 32), lineM); m.position.z = 0.01; grp.add(m);
    }
    grp.rotation.x = -Math.PI / 2; grp.rotation.z = rot; grp.position.set(cx, 0.06, cz); scene.add(grp);
    grp.children.forEach(m => m.receiveShadow = true);
  }

  // ── fan zone near the Б | В corner (photo): a small artificial pitch, white canopy tents ──
  {
    const { cx, cz, rot } = FAN, grp = new THREE.Group();
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(40, 24).rotateX(-Math.PI / 2), lam(0x3e9a43)); pitch.position.y = 0.08; grp.add(pitch);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([[-20, -12], [20, -12], [20, 12], [-20, 12], [-20, -12], [0, -12], [0, 12]].map(([x, z]) => new THREE.Vector3(x, 0.1, z)));
    grp.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff })));
    const fenceM = new THREE.MeshLambertMaterial({ color: 0x9aa1a6, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    for (const [w, x, z, ry] of [[42, 0, -13, 0], [42, 0, 13, 0], [26, -21, 0, Math.PI / 2], [26, 21, 0, Math.PI / 2]]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(w, 3), fenceM); f.position.set(x, 1.5, z); f.rotation.y = ry; grp.add(f);
    }
    const tentM = lam(0xf4f4f1), poleM = lam(0x6b6e72);
    for (const [x, z, s] of [[-30, 6, 6], [-31, -6, 6], [28, 16, 5], [12, 20, 4.5], [-8, 21, 4.5]]) {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(s * 0.72, 1.6, 4, 1).rotateY(Math.PI / 4), tentM); roof.position.set(x, 3.6, z); roof.castShadow = true; grp.add(roof);
      for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 5), poleM); p.position.set(x + px * s / 2, 1.4, z + pz * s / 2); grp.add(p); }
    }
    const paveZ = new THREE.Mesh(new THREE.PlaneGeometry(80, 56).rotateX(-Math.PI / 2), lam(0x9fa294)); paveZ.position.y = 0.04; grp.add(paveZ);
    grp.rotation.y = rot; grp.position.set(cx, 0, cz); scene.add(grp);
  }


  // ── tree placement: a jittered grid masked by the forest noise, kept off roads, plaza and clearings ──
  const cell = 8, grid = new Map(), gk = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  for (const l of lines) for (const p of l.pts) {        // a coarse hash of every road / alley point
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const k = `${Math.floor(p.x / cell) + dx},${Math.floor(p.z / cell) + dz}`; (grid.get(k) || grid.set(k, []).get(k)).push([p.x, p.z, l.hw]); }
  }
  const nearLine = (x, z, extra) => { const L = grid.get(gk(x, z)); if (!L) return false; for (const [px, pz, hw] of L) if (Math.hypot(x - px, z - pz) < hw + extra) return true; return false; };
  const trees = { broad: [], far: [], spruce: [], poplar: [] };
  const place = (x, z, near) => {
    const dist = Math.hypot(x, z), f = forestMask(x, z);
    const r = hash(Math.round(x * 7), Math.round(z * 13));
    let kind = r < 0.09 ? 'spruce' : r < 0.13 ? 'poplar' : 'broad';
    if (!near && kind !== 'spruce') kind = 'far';
    const cr = kind === 'spruce' ? 3.4 + 1.6 * hash(5, Math.round(x)) : kind === 'poplar' ? 3.6 : 5.5 + 3.5 * hash(Math.round(z * 5), 9);
    // broadleaf: a round crown (height ≈ 1.35 × its radius) on a clear trunk of 3–7 m — mature park trees 11–19 m
    const clear = kind === 'spruce' ? 1.2 : kind === 'poplar' ? 3 : 3 + 4 * hash(Math.round(x * 5), 13);
    const ch = kind === 'spruce' ? 14 + 10 * hash(Math.round(x), 3) : kind === 'poplar' ? 17 + 7 * hash(Math.round(z), 5) : cr * (1.25 + 0.2 * hash(7, Math.round(z)));
    const h = clear + ch;
    if (nearLine(x, z, cr * 0.35)) return;                           // crowns may overhang the alleys a little
    for (const [kx, kz, kr] of keep) if (kr && Math.hypot(x - kx, z - kz) < kr + cr * 0.4) return;
    trees[kind].push({ x, z, h, cr, ch, clear, yaw: hash(Math.round(x * 11), Math.round(z * 17)) * Math.PI * 2, f, dist });
  };
  const NEAR = 300, RMAX = 600, SP = 7.5;
  for (let gx = -RMAX; gx <= RMAX; gx += SP) for (let gz = -RMAX; gz <= RMAX; gz += SP) {
    const dist = Math.hypot(gx, gz); if (dist > RMAX) continue;
    const near = dist < NEAR, step = near ? SP : SP * 1.5;
    if (!near && (Math.round(gx / SP) % 3 === 1 || Math.round(gz / SP) % 3 === 1)) continue;   // thinner grid far away
    const x = gx + (hash(gx, gz) - 0.5) * step * 0.9, z = gz + (hash(gz + 7, gx - 3) - 0.5) * step * 0.9;
    if (insideEll(x, z, OA + 40, OB + 44)) continue;                   // plaza + street round the facade
    const f = forestMask(x, z), edge = insideEll(x, z, OA + 62, OB + 66);
    const th = edge ? 0.46 : 0.3;                                      // the wood comes right up to the ring drive (photos)
    if (f < th && hash(gx * 3, gz * 5) > 0.08) continue;               // a few lone trees in the lawns too
    place(x, z, near);
  }
  // avenue trees: a regular double row of lindens along the approach avenue
  const lindens = [];
  for (let k = 12; k < AV_LEN; k += 11) for (const sd of [-1, 1]) { const p = at(sd * (AV_W / 2 + 4.2), k); lindens.push({ x: p.x, z: p.z, h: 9.5 + 1.5 * hash(k, sd + 3), cr: 3.6, ch: 5.2, clear: 4.3 + hash(sd, k), yaw: k + sd, near: true }); }
  trees.broad.push(...lindens);

  // ── build the instanced trees ──
  const greens = [0x4f7a30, 0x46722d, 0x5f8a38, 0x557f33, 0x3d6430, 0x6c9440, 0x7a9e48, 0x386029, 0x8aa84e, 0x648a3c, 0x9aaf55].map(lin);
  const crownMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const leafMap = foliageTexture();
  const leafMat = new THREE.MeshLambertMaterial({ map: leafMap, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.08 });
  leafMat.alphaToCoverage = true;
  const trunkMat = lam(0x76695c);                    // grey-brown bark
  const allT = [...trees.broad, ...trees.poplar, ...trees.spruce, ...trees.far];
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.38, 1, 7).translate(0, 0.5, 0), trunkMat, allT.length);
  allT.forEach((t, i) => trunk.setMatrixAt(i, M.compose(new THREE.Vector3(t.x, 0, t.z), Q, new THREE.Vector3(t.cr * 0.11 + 0.3, (t.clear ?? t.h * 0.3) + (t.ch ?? t.h * 0.7) * 0.45, t.cr * 0.11 + 0.3))));
  trunk.instanceMatrix.needsUpdate = true; trunk.castShadow = true; scene.add(trunk);
  const crowns = (geo, list, colFn, sy = 0.62) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, geo.attributes.uv ? leafMat : crownMat, list.length), q = new THREE.Quaternion();
    list.forEach((t, i) => {
      q.setFromAxisAngle(UPV, t.yaw);
      const y0 = t.ch ? t.clear : t.h * (1 - sy), hh = t.ch || t.h * sy;  // crown from y0 to the top
      m.setMatrixAt(i, M.compose(new THREE.Vector3(t.x, y0, t.z), q, new THREE.Vector3(t.cr, hh, t.cr * (0.9 + 0.2 * hash(i, 77)))));
      m.setColorAt(i, colFn(t, i));
    });
    m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.castShadow = true; m.receiveShadow = true; scene.add(m);
  };
  const pick = (t, i) => greens[Math.floor(hash(Math.round(t.x * 3), Math.round(t.z * 3)) * greens.length)].clone().multiplyScalar(0.9 + 0.2 * hash(i, 5));
  // four broadleaf variants, so neighbouring crowns differ in shape
  const BV = [broadleafCrown(1), broadleafCrown(2), broadleafCrown(3), broadleafCrown(4)];
  BV.forEach((g, v) => crowns(g, trees.broad.filter((t, i) => i % 4 === v), pick, 0.76));
  crowns(broadleafCrown(11, 0), trees.far, pick, 0.74);
  crowns(spruceCrown(), trees.spruce, (t, i) => lin(0x24402b).multiplyScalar(0.85 + 0.3 * hash(i, 9)), 0.9);
  crowns(poplarCrown(), trees.poplar, (t, i) => lin(0x5a7f36).multiplyScalar(0.9 + 0.2 * hash(i, 4)), 0.82);

  // ── street round the stadium (photos): walkway along the glass, the service road with curbs,
  //    mulch beds with young trees and shrubs, tall black lamp posts ──
  const walk = pav.clone(); walk.needsUpdate = true;
  scene.add(new THREE.Mesh(sweep(path([[D + 3.4, 0.06], [D + 11.8, 0.06]], lin(0xffffff)).map(e => ({ ...e, uvScale: 2 })), { uv: true }),
    new THREE.MeshLambertMaterial({ map: walk, vertexColors: true })));
  scene.add(new THREE.Mesh(sweep(path([[D + 12, 0.07], [D + 19, 0.07]], lin(0xffffff)).map(e => ({ ...e, uvScale: 4 })), { uv: true }), new THREE.MeshLambertMaterial({ map: asphalt, vertexColors: true })));
  scene.add(new THREE.Mesh(sweep([[D + 11.75, D + 12.0], [D + 19.0, D + 19.25]].flatMap(([p, q]) => path([[p, 0.06], [p, 0.18], [q, 0.18], [q, 0.07]], lin(0xd2cec6)))),
    new THREE.MeshLambertMaterial({ vertexColors: true })));
  scene.add(new THREE.Mesh(sweep(path([[D + 8.6, 0.09], [D + 11.4, 0.09]], lin(0x5a4330))), new THREE.MeshLambertMaterial({ vertexColors: true })));
  const evenUs = (d, spacing) => { const us = []; for (let seg = 0; seg < 8; seg++) { const n = Math.max(1, Math.round(segLen(seg, d) / spacing)); for (let k = 0; k < n; k++) us.push(seg + (k + 0.5) / n); } return us; };
  const youngGeo = broadleafCrown(9);
  const tu = evenUs(D + 10, 9);
  const yT = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.12, 2.6, 5), trunkMat, tu.length);
  const yC = new THREE.InstancedMesh(youngGeo, leafMat, tu.length);
  tu.forEach((u, i) => {
    const p = ovalPt(u, D + 10);
    yT.setMatrixAt(i, M.makeTranslation(p.x, 1.3, p.z));
    yC.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, 1.9, p.z), Q, new THREE.Vector3(1.6, 3.4, 1.6)));
    yC.setColorAt(i, lin(0x6a9a42).multiplyScalar(0.9 + 0.2 * hash(i, 1)));
  });
  const lpU = evenUs(D + 9.2, 18);
  const lpP = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.14, 9, 6), lam(0x16171a), lpU.length);
  const lpH = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.18, 1.4), lam(0x16171a), lpU.length);
  lpU.forEach((u, i) => {
    const p = ovalPt(u, D + 9.2), q = new THREE.Quaternion().setFromAxisAngle(UPV, Math.atan2(p.nx, p.nz));
    lpP.setMatrixAt(i, M.makeTranslation(p.x, 4.5, p.z));
    const h = ovalPt(u, D + 9.8); lpH.setMatrixAt(i, M.compose(new THREE.Vector3(h.x, 8.95, h.z), q, new THREE.Vector3(1, 1, 1)));
  });
  const shU = evenUs(D + 10, 2.4), shr = new THREE.InstancedMesh(bush(5), leafMat, shU.length);
  shU.forEach((u, i) => { const p = ovalPt(u, D + 9.0 + (i % 3) * 0.8); shr.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, 0.3, p.z), Q, new THREE.Vector3(1.1, 0.55, 1.1))); shr.setColorAt(i, lin(0x41702e).multiplyScalar(0.85 + 0.3 * hash(i, 2))); });
  [yT, yC, lpP, lpH, shr].forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.castShadow = true; });
  scene.add(yT, yC, lpP, lpH, shr);

  // ── planting beds on the plaza in front of the main entrance (photo: rounded mulch beds with shrubs) ──
  {
    const bedM = lam(0x5b3f2c), bedG = new THREE.CylinderGeometry(1, 1, 0.16, 28);
    const beds = [[-14, 30, 7, 4], [14, 30, 7, 4], [-24, 16, 5, 3.4], [24, 16, 5, 3.4]];
    const sh = [];
    for (const [off, dist, rx, rz] of beds) {
      const b = new THREE.Mesh(bedG, bedM); b.position.copy(at(off, dist, 0.09)); b.scale.set(rx, 1, rz); b.rotation.y = yaw; b.receiveShadow = true; scene.add(b);
      for (let k = 0; k < 9; k++) { const aa = k / 9 * Math.PI * 2, rr = 0.55 * hash(k, off); sh.push(at(off + Math.cos(aa) * rx * rr, dist + Math.sin(aa) * rz * rr, 0.35)); }
    }
    const shm = new THREE.InstancedMesh(bush(8), leafMat, sh.length);
    sh.forEach((p, i) => { shm.setMatrixAt(i, M.compose(p, Q, new THREE.Vector3(0.9, 0.6, 0.9))); shm.setColorAt(i, lin(0x4c7a32).multiplyScalar(0.9 + 0.2 * hash(i, 3))); });
    shm.instanceMatrix.needsUpdate = true; shm.instanceColor.needsUpdate = true; shm.castShadow = true; scene.add(shm);
  }

  // ── alley furniture: park lanterns, benches with backs, bins; along the approach avenue too ──
  const lantern = [], benches = [], bins = [];
  for (const l of lines) {
    if (l.kind !== 'alley' && l.kind !== undefined) continue;
    const c = l.curve, len = c ? c.getLength() : AV_LEN;
    for (let s = 10; s < len; s += 26) {
      let p, tg;
      if (c) { p = c.getPointAt(s / len); tg = c.getTangentAt(s / len); } else continue;
      if (insideEll(p.x, p.z, OA + 34, OB + 38)) continue;
      const nx = -tg.z, nz = tg.x, side = (Math.floor(s / 26) % 2) ? 1 : -1, off = l.w / 2 + 0.9;
      const yawB = Math.atan2(nx * side, nz * side) + Math.PI;
      lantern.push([p.x - nx * side * off, p.z - nz * side * off]);
      benches.push([p.x + nx * side * off, p.z + nz * side * off, yawB]);
      if (Math.floor(s / 26) % 3 === 0) bins.push([p.x + nx * side * off + tg.x * 1.6, p.z + nz * side * off + tg.z * 1.6]);
    }
  }
  for (let k = 7; k < AV_LEN; k += 14) for (const sd of [-1, 1]) {
    const p = at(sd * (AV_W / 2 - 0.8), k); benches.push([p.x, p.z, yaw + (sd > 0 ? -Math.PI / 2 : Math.PI / 2)]);
    if (k % 28 === 7) { const q = at(sd * (AV_W / 2 - 0.6), k + 7); lantern.push([q.x, q.z]); }
  }
  {
    const poleM = lam(0x1f2a22), glow = new THREE.MeshBasicMaterial({ color: lin(0xfff0cc) });
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 6).translate(0, 2.1, 0), poleM, lantern.length);
    const head = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.14, 0.5, 6).translate(0, 4.4, 0), glow, lantern.length);
    const cap = new THREE.InstancedMesh(new THREE.ConeGeometry(0.3, 0.25, 6).translate(0, 4.78, 0), poleM, lantern.length);
    lantern.forEach(([x, z], i) => { M.makeTranslation(x, 0, z); pole.setMatrixAt(i, M); head.setMatrixAt(i, M); cap.setMatrixAt(i, M); });
    const wood = lam(0x7a5434), iron = lam(0x26282a), q = new THREE.Quaternion();
    const seat = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.06, 0.45).translate(0, 0.45, 0), wood, benches.length);
    const back = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.42, 0.05).translate(0, 0.72, -0.24), wood, benches.length);
    const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.42, 0.4).translate(0, 0.21, 0), iron, benches.length);
    benches.forEach(([x, z, yw], i) => { M.compose(new THREE.Vector3(x, 0.05, z), q.setFromAxisAngle(UPV, yw), new THREE.Vector3(1, 1, 1)); seat.setMatrixAt(i, M); back.setMatrixAt(i, M); legs.setMatrixAt(i, M); });
    const bin = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.22, 0.9, 8).translate(0, 0.45, 0), lam(0x2d3a2f), bins.length);
    bins.forEach(([x, z], i) => bin.setMatrixAt(i, M.makeTranslation(x, 0.05, z)));
    [pole, head, cap, seat, back, legs, bin].forEach(m => { m.instanceMatrix.needsUpdate = true; m.castShadow = true; scene.add(m); });
  }

  // ── a few parked vehicles by the service road (photos: white vans), and cars on the ring drive's lay-bys ──
  {
    const white = lam(0xf1f1ee), glass = lam(0x2a3640), q = new THREE.Quaternion(), list = [];
    for (const [u, dd] of [[5.35, D + 15.5], [5.5, D + 15.5], [7.62, D + 15.5], [3.4, D + 15.5]]) { const p = ovalPt(u, dd); list.push([p.x, p.z, Math.atan2(p.nz, -p.nx)]); }
    const body = new THREE.InstancedMesh(new THREE.BoxGeometry(5.2, 2.2, 2.0).translate(0, 1.3, 0), white, list.length);
    const win = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.8, 1.9).translate(2.2, 1.85, 0), glass, list.length);
    list.forEach(([x, z, yw], i) => { M.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(UPV, yw), new THREE.Vector3(1, 1, 1)); body.setMatrixAt(i, M); win.setMatrixAt(i, M); });
    [body, win].forEach(m => { m.instanceMatrix.needsUpdate = true; m.castShadow = true; scene.add(m); });
  }
  return { trees: allT.length };
}
