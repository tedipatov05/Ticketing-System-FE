// ─── LAYOUT ─────────────────────────────────────────────────────────────────
// Pure maths, no three.js: the oval coordinate system, stands → blocks → rows →
// seats (guide Ch.02), the aisles between them, picking a seat under the mouse,
// and the camera positions of every step (guide Ch.03).
//
// Every point of the bowl is addressed as (u, d):
//   u ∈ [0, 8) — perimeter segment index + fraction along it (straights and corner
//               arcs of the rounded rectangle). A fixed u is a radial line, so
//               stands, blocks and aisles stay radial in every tier.
//   d        — horizontal distance outward from the inner oval (BHL, BHW, BCR).

import {
  BHL, BHW, BCR, SEAT_P, AISLE_HW, SECTOR_HW, TIERS, TIER_LAYOUT, STANDS,
  PRICES, TIER_ADD, SOLD_OUT_STAND, SOLD_OUT_BLOCK, SOLD_RANDOM, WHITE_ACCENT,
  BOWL_TOP, BOWL_DEPTH, SKY_COUNT, SKY_PER_LEVEL, SKY_SEG, BLOCKS_PER, VIP_CENTRAL, VIP_SEATS_PER_ROW, VIP_SEAT_ROWS,
  A_SEG, A_ROWS, A_TIER, tierFor, BAL_F, N_BACK, layoutFor, VIP_LEVELS, CATER, isOpenSeg, wrapEd, WRAPS, wrapAt, FLANK_W, HOME_FENCE,
} from './config.js';
export const isA = u => Math.floor(((u % 8) + 8) % 8) === A_SEG;

const CX = BHL - BCR, CZ = BHW - BCR, HP = Math.PI / 2;

// point + outward normal at (u, d)
export function ovalPt(u, d) {
  u = ((u % 8) + 8) % 8;
  const seg = Math.floor(u), f = u - seg;
  switch (seg) {
    case 0: return { x: BHL + d, z: -CZ + f * 2 * CZ, nx: 1, nz: 0 };
    case 2: return { x: CX - f * 2 * CX, z: BHW + d, nx: 0, nz: 1 };
    case 4: return { x: -(BHL + d), z: CZ - f * 2 * CZ, nx: -1, nz: 0 };
    case 6: return { x: -CX + f * 2 * CX, z: -(BHW + d), nx: 0, nz: -1 };
    default: {
      const ox = (seg === 1 || seg === 7) ? CX : -CX, oz = (seg === 1 || seg === 3) ? CZ : -CZ;
      const a = (seg - 1) / 2 * HP + f * HP, R = BCR + d;
      const c = Math.cos(a), s = Math.sin(a);
      return { x: ox + R * c, z: oz + R * s, nx: c, nz: s };
    }
  }
}

// inverse: world (x, z) → (u, d)
export function ovalInv(x, z) {
  const ax = Math.abs(x), az = Math.abs(z), px = ax - CX, pz = az - CZ;
  if (px > 0 && pz > 0) {
    const q = Math.atan2(pz, px) / HP, d = Math.hypot(px, pz) - BCR;   // q: 0 at x-axis side, 1 at z side
    if (x > 0 && z > 0) return { u: 1 + q, d };
    if (x < 0 && z > 0) return { u: 3 + (1 - q), d };
    if (x < 0 && z < 0) return { u: 5 + q, d };
    return { u: 7 + (1 - q), d };
  }
  if (px >= pz) {
    const d = ax - BHL;
    return x >= 0 ? { u: (z + CZ) / (2 * CZ), d } : { u: 4 + (CZ - z) / (2 * CZ), d };
  }
  const d = az - BHW;
  return z >= 0 ? { u: 2 + (CX - x) / (2 * CX), d } : { u: 6 + (x + CX) / (2 * CX), d };
}

// metres along one whole segment at depth d
export const segLen = (seg, d) => seg % 2 ? HP * (BCR + d) : (seg % 4 === 0 ? 2 * CZ : 2 * CX);
export const tierMidD = t => (t.d0 + t.dEnd) / 2;

// deterministic PRNG so the layout is stable across reloads
export function makeRnd(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// ─── BLOCKS ─────────────────────────────────────────────────────────────────
// Stand order for numbering: start at the home North stand and go round.
// segment order 0…7 visits each sector's straight before its corner, so А1…А8 + А9–А10
const NUM_ORDER = [0, 1, 2, 3, 4, 5, 6, 7];

export function blocksPerStand(seg, ti) {
  const st = STANDS[seg];
  return st.open ? 0 : st.entAt ? standBounds(seg).length - 1 : st.ent ? st.ent.length : st.blocks ?? BLOCKS_PER[st.kind];
}
// block borders along a stand (fractions 0 … 1). With explicit entrances (Г, В: photos) a block is
// the bay BETWEEN two staircases — the stairs are the block borders, not the block middles.
export function standBounds(seg) {
  const st = STANDS[((seg % 8) + 8) % 8];
  if (st.bounds) return st.bounds;
  if (st.entAt) return [0, ...[...st.entAt.filter(e => e[1] !== 'T').map(e => e[0]), ...(st.plainAt || []), ...(st.borderAt || [])].filter(f => f > 0.05 && f < 0.95).sort((a, b) => a - b), 1];   // borderAt: block border with no stair
  const nb = st.open ? 0 : st.ent ? st.ent.length : st.blocks ?? BLOCKS_PER[st.kind];
  return Array.from({ length: nb + 1 }, (_, k) => k / nb);
}
const blockIndex = (seg, f) => { const B = standBounds(seg); let k = 0; while (k < B.length - 2 && f >= B[k + 1]) k++; return k; };

// aisle positions (u) for one tier — the borders of every block, stand edges included
// wide aisle only where two different sectors meet (А|Б, Б|В …)
export const sectorEdge = seg => STANDS[seg].sector !== STANDS[(seg + 7) % 8].sector;
export function aisleUs(ti) {
  const us = [];
  for (let seg = 0; seg < 8; seg++) {
    const nb = blocksPerStand(seg, ti);
    for (let k = 0; k < nb; k++) {
      const edge = k === 0 && sectorEdge(seg);
      us.push({ u: seg + k / nb, hw: edge ? SECTOR_HW : AISLE_HW, sector: edge });
    }
  }
  return us;
}

// ─── SEATS ──────────────────────────────────────────────────────────────────
// Returns { seats, blocks, stands }. Each seat knows its tier, row, stand, block,
// number and position; each block knows its seats per row (for picking).
export function generateLayout() {
  const seats = [], blocks = [], stands = STANDS.map(s => ({ ...s, blocks: [], seats: [] }));
  // each section: ONE entrance with its staircase through the middle; plain staircases on every
  // section border, including the borders between stands and sectors (not at an open corner's end wall)
  const voms = [], stairs = [], flanks = [];
  const entRows = (h, n) => h === 'H' ? [n - 5, n - 2] : h === 'T' ? [0, 4] : h === 'U' ? [12, 15] : h === 'G' ? [7, 10] : h === 'M' ? [Math.round(n * 0.38), Math.round(n * 0.38) + 3] : [1, 4];
  TIERS.forEach((t, ti) => { for (let seg = 0; seg < 8; seg++) {
    const st = STANDS[seg], nb = blocksPerStand(seg, ti);
    if (!nb) continue;
    const nRows = seg === A_SEG ? A_ROWS : t.rows.length;
    if (st.entAt) {                                    // explicit entrances (photos) + only the plain stairs listed
      const fp = st.frontPlatform ? { minRow: st.frontPlatform, maxRow: 999 } : {};   // stairs start above a front terrace
      if (!isOpenSeg(seg - 1) && st.edgeAisles !== false && STANDS[(seg + 7) % 8].edgeAisles !== false)
        stairs.push({ tier: ti, seg, u: seg, plain: true, ...fp });
      for (const f of st.plainAt || []) stairs.push({ tier: ti, seg, u: seg + f, plain: true, ...fp });
      for (const [f, h, opt] of st.entAt) {
        const u = opt?.u ?? seg + f, [from, to] = entRows(h, nRows);
        // A corner entrance can belong to a straight stand while occupying the preceding arc.
        // Keep the legacy edge stair only for entrances without an explicit corner position.
        const w = wrapAt(seg), endG = w && opt?.u == null && (w.side < 0 ? f < 0.05 : f > 0.95);
        if (h === 'T') { voms.push({ tier: ti, seg, u, hw: 2.4, from, to, height: h, tunnel: true }); continue; }   // players' tunnel: no stair
        const fl = endG ? 0 : (opt && opt.flank) ?? FLANK_W;
        const entryStair = endG ? { tier: ti, seg, u, minRow: w.frontRows, maxRow: to + 1 } : { tier: ti, seg, u, ...fp,
          ...(opt && opt.minRow != null ? { minRow: opt.minRow, maxRow: 999 } : {}),
          ...(opt?.stairsAbove === false ? { minRow: opt.minRow ?? st.frontPlatform ?? 0, maxRow: from - 1 } : {}) };
        // A portal level with the terrace needs no central flight at all.
        if (entryStair.maxRow == null || entryStair.minRow <= entryStair.maxRow) stairs.push(entryStair);
        voms.push({ tier: ti, seg, u, hw: 1.3, from, to, height: h, flank: fl, seatClearance: opt?.seatClearance ?? 0 });
        if (fl) for (const sd of [-1, 1]) flanks.push({ tier: ti, seg, u, side: sd, off: sd * (1.3 + 0.3 + fl / 2), hw: fl / 2, from, to: to + 1 });
      }
      continue;
    }
    for (let k = 0; k < nb; k++) {
      if (k > 0 || !isOpenSeg(seg - 1)) stairs.push({ tier: ti, seg, u: seg + k / nb, plain: true });     // section border
      const u = seg + (k + 0.5) / nb, [from, to] = entRows(st.ent[k], nRows);
      stairs.push({ tier: ti, seg, u });                                                                // through the entrance
      voms.push({ tier: ti, seg, u, hw: 1.3, from, to, height: st.ent[k] });
    }
  } });
  const rnd = makeRnd(12345), rnd2 = makeRnd(777);

  for (let ti = 0; ti < TIERS.length; ti++) {
    const num = {};                                   // running block number per sector letter
    for (const seg of NUM_ORDER) {
      const t = tierFor(seg, ti), nb = blocksPerStand(seg, ti), st = stands[seg], lay = layoutFor(seg);
      if (!nb) continue;
      // 1) the blocks of this stand (numbering, price, sold state)
      const segBlocks = [];
      for (let k = 0; k < nb; k++) {
        const Bd = standBounds(seg), u0 = seg + Bd[k], u1 = seg + Bd[k + 1];
        const blk = {
          id: blocks.length, tier: ti, stand: seg, nth: k, u0, u1, uMid: (u0 + u1) / 2,
          num: `${st.sector}${num[st.sector] = (num[st.sector] || 0) + 1}`, rows: [], seats: [],
          price: PRICES[st.id] + TIER_ADD[ti],
          away: !!(st.away && st.away.includes(k)),
          sub: st.away && st.away.includes(k) ? 'Away fans' : st.sub,
          soldOut: st.id === SOLD_OUT_STAND || (st.id === SOLD_OUT_BLOCK.stand && ti === SOLD_OUT_BLOCK.tier && k === SOLD_OUT_BLOCK.nth),
        };
        for (let ri = 0; ri < t.rows.length; ri++) blk.rows[ri] = [];
        blocks.push(blk); st.blocks.push(blk.id); segBlocks.push(blk);
      }
      // 2) the real gaps along this stand: stair aisles ONLY at the entrances (photos), the white
      //    end wall at an open corner, the away glass fence; between them the seats run on
      //    continuously across block borders
      const stairAt = u => stairs.some(a => a.tier === ti && Math.abs(a.u - u) < 1e-6 || a.tier === ti && Math.abs(a.u - u + 8) < 1e-6);
      const cuts = [{ u: seg, hw: isOpenSeg(seg - 1) ? 0.45 : stairAt(seg) ? AISLE_HW : 0.02 },
                    { u: seg + 1, hw: isOpenSeg(seg + 1) ? 0.45 : stairAt((seg + 1) % 8) ? AISLE_HW : 0.02 }];
      for (const cut of cuts) if (cut.u === HOME_FENCE.u) cut.hw = Math.max(cut.hw, HOME_FENCE.clearance);
      for (const a of stairs) if (a.tier === ti && a.u > seg + 1e-6 && a.u < seg + 1 - 1e-6) cuts.push({ u: a.u, hw: AISLE_HW, minRow: a.minRow, maxRow: a.maxRow });

      cuts.sort((p, q) => p.u - q.u);
      const wrap = wrapAt(seg), wrapSeg = !!wrap;
      for (let ri = 0; ri < t.rows.length; ri++) {
        if (ri === lay.crossRow) continue;
        if (seg === A_SEG && ri >= A_ROWS) continue;       // main stand: VIP levels above row 14
        const row = t.rows[ri], d = row.d + row.T * 0.55, SL = segLen(seg, d);
        // The recessed portals' rear lintel occupies one more row; keep seats off that landing.
        const myVoms = voms.filter(v => v.tier === ti && v.seg === seg && ri >= v.from &&
          ri <= v.to + (v.tunnel ? 0 : 1));
        let rc = cuts.filter(a => !(a.maxRow != null && (ri > a.maxRow || ri < a.minRow)));
        let cornerUs = [];
        if (wrapSeg && ri < wrap.frontRows) {            // front rows stop at the white block
          if (wrap.side < 0) { const u0 = seg + wrap.frontS / SL; rc = [{ u: u0, hw: 0.3 }, ...rc.filter(a => a.u > u0 + 1e-6)]; }
          else { const u1 = seg + 1 - wrap.frontS / SL; rc = [...rc.filter(a => a.u < u1 - 1e-6), { u: u1, hw: 0.3 }]; }
        } else if (wrapSeg && wrapEd(row.d, wrap) - wrap.wall - wrap.aisle > 0.55) {   // upper rows run on into the corner
          if (wrap.side < 0) rc = [{ ...rc[0], hw: 0.25 }, ...rc.slice(1)];
          else rc = [...rc.slice(0, -1), { ...rc[rc.length - 1], hw: 0.25 }];
          const cs = (seg + (wrap.side < 0 ? 7 : 1)) % 8, SLc = segLen(cs, d);
          const e = wrapEd(wrap.straightCut ? d : row.d, wrap) - wrap.wall - wrap.aisle + 0.3, n = Math.floor((e - 0.3 - 0.25) / SEAT_P);
          const U0 = wrap.side < 0 ? seg + 8 : seg + 1;
          for (let j = 0; j < n; j++) cornerUs.push(U0 + wrap.side * (0.25 + (e - 0.55 - n * SEAT_P) / 2 + SEAT_P / 2 + j * SEAT_P) / SLc);
          // The corner's own portal and radial aisle cut through the return as well as its seats.
          cornerUs = cornerUs.filter(u =>
            !stairs.some(a => a.tier === ti && Math.floor(a.u) === cs &&
              (a.minRow == null || ri >= a.minRow) && (a.maxRow == null || ri <= a.maxRow) && Math.abs(u - a.u) * SLc < AISLE_HW + SEAT_P / 2) &&
            !myVoms.some(v => Math.floor(v.u) === cs && Math.abs(u - v.u) * SLc < v.hw + 0.3 + SEAT_P / 2) &&
            !flanks.some(f => f.seg === seg && Math.floor(f.u) === cs && ri >= f.from && ri <= f.to &&
              Math.abs((u - f.u) * SLc - f.off) < f.hw + SEAT_P / 2));
          cornerUs.sort((p, q) => p - q);
        }
        const pushCorner = () => {
          const blk = segBlocks[wrap.side < 0 ? 0 : segBlocks.length - 1];
          for (const u of cornerUs) {
            const p = ovalPt(u, d);
            const s = { i: seats.length, tier: ti, ri, row: ri + 1, stand: seg, block: blk.id, u, d, x: p.x, y: row.y, z: p.z, nx: p.nx, nz: p.nz,
              white: rnd() < WHITE_ACCENT, sold: blk.soldOut || rnd2() < SOLD_RANDOM };
            seats.push(s); blk.rows[ri].push(s.i); blk.seats.push(s.i); st.seats.push(s.i);
          }
        };
        if (cornerUs.length && wrap.side < 0) pushCorner();   // the corner part is to the left: first
        for (let c = 0; c + 1 < rc.length; c++) {
          const a0 = rc[c], a1 = rc[c + 1], Lr = (a1.u - a0.u) * SL;
          const n = Math.floor((Lr - a0.hw - a1.hw) / SEAT_P);
          if (n <= 0) continue;
          const start = a0.hw + (Lr - a0.hw - a1.hw - n * SEAT_P) / 2 + SEAT_P / 2;
          for (let j = 0; j < n; j++) {
            const u = a0.u + (start + j * SEAT_P) / SL;
            if (myVoms.some(v => Math.abs(u - v.u) * SL < v.hw + 0.3 + (v.seatClearance ?? 0))) continue;   // opening and cheek clearance
            const blk = segBlocks[blockIndex(seg, u - seg)];
            if (st.frontPlatform && ri < st.frontPlatform) continue;                       // the corner's front terrace
            if (flanks.some(f => f.seg === seg && ri >= f.from && ri <= f.to && Math.abs((u - f.u) * SL - f.off) < f.hw + 0.25)) continue;   // the bare flights beside the entrance
            const pz = st.press, inPress = pz && u - seg >= pz.f0 && u - seg <= pz.f1 && ri >= pz.fromRow;
            if (inPress && (ri - pz.fromRow) % 2 === 0) continue;   // press tribune: this row carries the desk
            const p = ovalPt(u, d);
            const s = {
              i: seats.length, tier: ti, ri, row: ri + 1, stand: seg, block: blk.id, u, d,
              x: p.x, y: row.y, z: p.z, nx: p.nx, nz: p.nz,
              white: rnd() < WHITE_ACCENT,
              press: !!inPress,
              sold: !!inPress || blk.soldOut || rnd2() < SOLD_RANDOM,   // press places are media-only, never on sale
            };
            if (inPress) blk.sub = 'Main stand · press tribune above row 4';
            seats.push(s); blk.rows[ri].push(s.i); blk.seats.push(s.i); st.seats.push(s.i);
          }
        }
        if (cornerUs.length && wrap.side > 0) pushCorner();   // the corner part is to the right: last
        // seat numbers left → right as seen sitting down, facing the pitch (increasing u)
        for (const blk of segBlocks) blk.rows[ri].forEach((i, k2) => seats[i].num = k2 + 1);
      }
    }
  }
  for (const b of blocks) b.free = b.seats.reduce((n, i) => n + !seats[i].sold, 0);
  for (const s of stands) {
    s.free = s.blocks.reduce((n, b) => n + blocks[b].free, 0);
    s.priceFrom = s.blocks.length ? Math.min(...s.blocks.map(b => blocks[b].price)) : 0;
  }
  return { seats, blocks, stands, voms, stairs, flanks };
}

// block containing (tier, u)
export function blockAt(L, ti, u) {
  u = ((u % 8) + 8) % 8;
  const seg = Math.floor(u), nb = blocksPerStand(seg, ti);
  if (!nb) return null;
  const k = blockIndex(seg, u - seg);
  return L.stands[seg].blocks.map(b => L.blocks[b]).find(b => b.tier === ti && b.nth === k) || null;
}

// is (u, d) on the part of Г that wraps into the vehicle corner?
export function inWrap(u, d) {
  u = ((u % 8) + 8) % 8;
  if (!rowAtD(d) && d > N_BACK) return null;
  for (const w of WRAPS) {
    const cs = (w.seg + (w.side < 0 ? 7 : 1)) % 8;
    if (Math.floor(u) !== cs) continue;
    const e = w.side < 0 ? (cs + 1 - u) : (u - cs);              // fraction of the corner from the stand's end
    if (e * segLen(cs, d) < wrapEd(d, w)) return w;
  }
  return null;
}

// ─── PICKING ──────────────────────────────────────────────────────────────────
// The bowl has the same section all the way round, so the seat under the mouse is
// found by marching the ray over that section — no raycast over 100k instances.
const SEAT_TOP = 0.6;   // pick against a surface ~seat height above the treads

export function rowAtD(d, u = 0) {
  for (let ti = 0; ti < TIERS.length; ti++) {
    const t = tierFor(Math.floor(((u % 8) + 8) % 8), ti), T = t.rows[0].T;
    if (d >= t.d0 && d < t.dEnd) return { ti, ri: Math.min(t.rows.length - 1, Math.floor((d - t.d0) / T)) };
  }
  return null;
}

// height of the solid bowl (+ seat envelope) at depth d
export function pickHeight(d, u = 0) {
  if (d < TIERS[0].d0) return d < 0 ? -1 : TIERS[0].y0 - 0.3;
  const corner = inWrap(u, d);
  if (corner) {
    const r = rowAtD(d);
    if (r && r.ri < corner.frontRows) return TIERS[0].rows[corner.frontRows - 1].y;
    return r ? TIERS[0].rows[r.ri].y + SEAT_TOP : TIERS[0].yEnd;
  }
  if (isOpenSeg(Math.floor(((u % 8) + 8) % 8))) return d < N_BACK ? 0.02 : BOWL_TOP;   // open corner: floor, back wall
  if (isA(u) && d >= A_TIER.dEnd) {      // main stand above its lower seating
    const [L1, L2] = VIP_LEVELS;
    if (d < Math.min(BAL_F, L1.front)) return A_TIER.yEnd; // walkway under the overhang
    if (d < L1.front) return CATER.sill;                 // recessed catering windows
    if (d < L2.front) return L1.floor + 1.0;              // floor 2: skyboxes, balustrade / armchairs
    if (d < L2.front + 1.0) return L2.floor + 1.0;        // floor 3: skyboxes, balustrade / armchairs
    return d > BOWL_DEPTH + 3 ? -1 : BOWL_TOP;
  }
  const r = rowAtD(d, u);
  if (r) return tierFor(Math.floor(((u % 8) + 8) % 8), r.ti).rows[r.ri].y + SEAT_TOP;
  if (d > BOWL_DEPTH + 3) return -1;
  for (let ti = 0; ti < TIERS.length - 1; ti++)
    if (d >= TIERS[ti].dEnd && d < TIERS[ti + 1].d0) return TIERS[ti].yEnd;
  const last = TIERS[TIERS.length - 1];
  if (d < N_BACK) return last.yEnd;                 // walkway in front of the concourse wall
  return BOWL_TOP;
}

// ray (origin o, dir v normalised) → hit { x, y, z, u, d } or null
export function marchBowl(o, v) {
  const top = BOWL_TOP + 2;
  if (o.y > top && v.y >= 0) return null;
  let t = o.y > top ? (o.y - top) / -v.y : 0;
  const tMax = t + 900, step = 0.2;
  const hit = t => { const x = o.x + v.x * t, y = o.y + v.y * t, z = o.z + v.z * t; const q = ovalInv(x, z); return y <= pickHeight(q.d, q.u); };
  let prev = t;
  for (; t < tMax; t += step) {
    const y = o.y + v.y * t;
    if (y < -1) return null;
    if (hit(t)) {
      let lo = prev, hi = t;
      for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (hit(m)) hi = m; else lo = m; }
      const x = o.x + v.x * hi, yy = o.y + v.y * hi, z = o.z + v.z * hi, q = ovalInv(x, z);
      if (q.d < TIERS[0].d0 - 0.5 || q.d > BOWL_DEPTH + 1) return null;   // pitch, apron or facade
      return { x, y: yy, z, u: q.u, d: q.d };
    }
    prev = t;
  }
  return null;
}

// hit → { tier, ri, stand, block, seat } (seat = index or -1 when on an aisle)
export function locate(L, hit) {
  if (!hit) return null;
  const seg = Math.floor(((hit.u % 8) + 8) % 8);
  let r = rowAtD(hit.d, hit.u);
  if (!r) {                                         // concourse between tiers → the tier in front
    for (let ti = TIERS.length - 1; ti >= 0; ti--) if (hit.d >= tierFor(seg, ti).dEnd) { r = { ti, ri: tierFor(seg, ti).rows.length - 1 }; break; }
    if (!r) return null;
  }
  const t = tierFor(seg, r.ti);
  let ri = r.ri;
  // hit on a riser face: that is the seat of the row in front sitting there
  if (hit.y < t.rows[ri].y + SEAT_TOP - 0.05) ri--;
  const wr = blockAt(L, r.ti, hit.u) ? null : inWrap(hit.u, hit.d), wb = wr && L.stands[wr.seg].blocks;
  const blk = blockAt(L, r.ti, hit.u) || (wr ? L.blocks[wb[wr.side < 0 ? 0 : wb.length - 1]] : null);
  if (!blk) return null;                            // open vehicle-access corner
  const out = { tier: r.ti, ri, stand: blk.stand, block: blk.id, seat: -1 };
  if (ri < 0) { out.ri = 0; return out; }          // tier fascia
  const list = blk.rows[ri] || [];
  let best = -1, bd = 1e9;
  for (const i of list) { const du = Math.abs(L.seats[i].u - hit.u); if (du < bd) { bd = du; best = i; } }
  if (best >= 0 && bd * segLen(Math.floor(L.seats[best].u), L.seats[best].d) < SEAT_P * 0.7) out.seat = best;
  return out;
}

// ─── CAMERAS (guide Ch.03) ────────────────────────────────────────────────────
// Each returns { eye, target, fov } in metres. From the sky, into a stand, into a
// block, down to the seat, to the VIP row and into one skybox.
const P3 = (u, d, y) => { const p = ovalPt(u, d); return [p.x, y, p.z]; };

export const camAbove = () => ({ eye: [0, 300, 0.01], target: [0, 0, 0], fov: 50 });   // 41: from above (guide: V(0,480,0.01))

export function camStand(L, seg) {                  // 44: inside the stand looking at its blocks
  const u = seg + 0.5, mid = tierFor(seg, Math.min(1, TIERS.length - 1)), r = mid.rows[Math.floor(mid.rows.length * 0.45)];
  const wide = segLen(seg, tierMidD(mid));
  const back = 26 + wide * 0.4;
  return { eye: P3(u, -back * 0.5, 22 + back * 0.85), target: P3(u, r.d, r.y - 3), fov: 50 };
}

export function camBlock(L, b, aspect = 1.6) {      // 45: one block between two aisles
  const blk = L.blocks[b], t = tierFor(blk.stand, blk.tier);
  let last = 0; blk.rows.forEach((r, i) => { if (r.length) last = i; });     // А has only 14 rows
  const dE = t.rows[last].d + t.rows[last].T, yE = t.rows[last].y;
  const dm = (t.d0 + dE) / 2, ym = (t.y0 + yE) / 2;
  const ext = Math.hypot(dE - t.d0, yE - t.y0), base = ext * 1.25 + (last < t.rows.length - 1 ? 3 : 0);
  const k = 1 / Math.hypot(1, 0.6);                 // look in from the front, ~31° above the slope
  const target = P3(blk.uMid, dm - 1, ym - 1.9);
  const dir = [P3(blk.uMid, dm - k, ym + 0.6 * k)[0] - P3(blk.uMid, dm, ym)[0], 0.6 * k, P3(blk.uMid, dm - k, ym + 0.6 * k)[2] - P3(blk.uMid, dm, ym)[2]];
  // back the camera off along its line of sight until EVERY seat of the block fits on screen,
  // with room kept for the top bar and the tooltip (the old fixed distance cropped wide / corner blocks)
  const dl = Math.hypot(...dir); dir[0] /= dl; dir[1] /= dl; dir[2] /= dl;
  const fw = dir.map(c => -c), rt = [fw[2], 0, -fw[0]], rl = Math.hypot(rt[0], rt[2]); rt[0] /= rl; rt[2] /= rl;
  const up = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]];
  const fits = (dist, tv, th) => {
    const e = [target[0] - fw[0] * dist, target[1] - fw[1] * dist, target[2] - fw[2] * dist];
    for (const i of blk.seats) {
      const q = L.seats[i], r = [q.x - e[0], q.y - e[1], q.z - e[2]];
      const z = r[0] * fw[0] + r[1] * fw[1] + r[2] * fw[2];
      if (z < 0.5) return false;
      if (Math.abs(r[0] * rt[0] + r[1] * rt[1] + r[2] * rt[2]) > z * th * 0.84) return false;   // side margin
      if (Math.abs(r[0] * up[0] + r[1] * up[1] + r[2] * up[2]) > z * tv * 0.64) return false;   // room for the top bar + tooltip
    }
    return true;
  };
  // first back off along the line of sight, but never up into the roof edge (BOWL_TOP + 6) …
  const maxDist = Math.min(base * 3, (BOWL_TOP + 4.8 - target[1]) / Math.max(0.05, -fw[1]));
  let dist = base, f = 44, tvf = Math.tan(f * Math.PI / 360);
  while (!fits(dist, tvf, tvf * aspect) && dist < maxDist) dist = Math.min(maxDist, dist * 1.04);
  // … then, if the block is still too big for the view (wide corner fans), open the lens instead
  while (!fits(dist, tvf, tvf * aspect) && f < 66) { f += 2; tvf = Math.tan(f * Math.PI / 360); }
  return { eye: [target[0] - fw[0] * dist, target[1] - fw[1] * dist, target[2] - fw[2] * dist], target, fov: f };
}

export function camSeat(L, i) {                     // 35: three rows close, chosen seat in the middle
  const s = L.seats[i];
  return { eye: P3(s.u, s.d - 3, s.y + 1.8), target: P3(s.u, s.d + 0.3, s.y + 0.5), fov: 45 };
}

export function seatEye(L, i) {                     // 2: the view from the seat across the bowl
  const s = L.seats[i];
  return { eye: P3(s.u, s.d - 0.05, s.y + 1.2), target: P3(s.u, s.d - 40, s.y - 4.5), fov: 62 };
}

// the 20 executive boxes: 10 side by side on each of the two hospitality floors of sector А
export function skyboxes() {
  const out = [], seg = SKY_SEG, n = SKY_PER_LEVEL;
  for (let lv = 0; lv < SKY_COUNT / n; lv++) {
    const L = VIP_LEVELS[lv], halfGap = (VIP_CENTRAL.halfWidth + VIP_CENTRAL.clearance) / segLen(seg, L.front);
    for (let k = 0; k < n; k++) {
      let u0 = seg + k / n, u1 = seg + (k + 1) / n;
      // Keep the upper central enclosure out of both the seating and the clickable box bounds.
      if (lv === 1 && k === n / 2 - 1) u1 = seg + 0.5 - halfGap;
      if (lv === 1 && k === n / 2) u0 = seg + 0.5 + halfGap;
      out.push({ id: out.length + 1, lv, L, seg, u: (u0 + u1) / 2, u0, u1 });
    }
  }
  return out;
}

// Paired seat groups with a narrow centre gap and a full aisle at each structural bay.
export function skyboxSeats(box) {
  const { L, seg } = box, length = segLen(seg, L.front), width = length * (box.u1 - box.u0);
  const count = Math.min(VIP_SEATS_PER_ROW, Math.floor((width - 1.65) / 0.6 + 1e-6));
  const rows = VIP_SEAT_ROWS[box.lv], pitch = (width - 1.65) / count, out = [];
  for (let row = 0; row < rows; row++) for (let k = 0; k < count; k++) {
    const along = (k - (count - 1) / 2) * pitch + (k < count / 2 ? -0.16 : 0.16);
    out.push({ box: box.id, lv: box.lv, row: row + 1, num: row * count + k + 1,
      u: box.u + along / length, d: L.front + (rows === 1 ? 1.5 : 0.72 + row * 1.25),
      y: L.floor + (rows === 1 ? 0.28 : row * 0.42) });
  }
  return out;
}
// the box at (u, floor) — used when a click lands on the hospitality floors
export function boxAtLevel(boxes, u, lv) { u = ((u % 8) + 8) % 8; return boxes.find(b => b.lv === lv && u >= b.u0 && u < b.u1) || null; }

export function camVipRow(box) {                    // 36: the row of VIP skyboxes
  // a little above the box floors, so the raised back row of armchairs is not hidden
  const L = box.L;                                  // from in front, at the height of its own floor
  return { eye: P3(box.u, L.front - 13, L.floor + 2.85), target: P3(box.u, L.glass - 0.6, L.floor + 0.9), fov: 55 };
}
export function camSkybox(box) {                    // 37: just in front of one skybox
  const L = box.L;
  return { eye: P3(box.u, L.front - 3.0, L.floor + 2.6), target: P3(box.u, L.glass + 1.2, L.floor + 0.7), fov: 58 };
}
export function chairEye(c) {                     // sitting in the armchair, across the bowl
  return { eye: P3(c.u, c.d - 0.15, c.y + 1.2), target: P3(c.u, c.d - 40, c.y - 7), fov: 62 };
}
export function boxEye(box) {                       // view from the box: on its balcony, over the armchairs
  const L = box.L;
  return { eye: P3(box.u, L.glass - 0.4, L.floor + 1.7), target: P3(box.u, L.glass - 40, L.floor - 7), fov: 62 };
}
