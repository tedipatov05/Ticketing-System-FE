// ─── CONFIG ─────────────────────────────────────────────────────────────────
// The new Стадион „Българска армия" (ЦСКА София, Borisova Gradina, opened 2026, IPA
// Architects): a football-only, single-tier bowl surrounding the pitch, a continuous
// roof over every seat, sectors А, Б, В, Г, 20 modeled executive skyboxes,
// two corner video boards and a ~400 m LED ribbon. The user-supplied site/floor plans
// now calibrate the inner footprint and main-stand treads (docs/plans/REPORT.md).
// Heights, roof and sector labels still require independent evidence. Built with the method of
// the Omnya "Full Stadium Blueprint" (tier() recipe, one InstancedMesh, guide cameras).
// Pure data — no three.js import, so layout maths can be tested in Node.

// Pitch (FIFA standard ~105×68 m) and the inner oval the bowl wraps around.
export const PL = 105, PW = 68;            // pitch length / width (m)
// Site PDF, pitch-scaled: front-wall corner arc ≈7.46 m, centres (±52.55, ±33.81).
// ovalPt is offset inward by T1.d0 (0.60 m); first concrete edge is at d0.
// These are drawing-derived fits, not surveyed/as-built dimensions.
export const BHL = 59.41, BHW = 40.67, BCR = 6.86; // inner half-length / half-width / corner radius (m)

// Seat spacing along a row (50 cm, per guide "t += 0.5 / sc").
export const SEAT_P = 0.5;
// Radial stair aisle half-width (guide: nearAisle(t, 0.62 / sc)) → ~1.24 m aisle.
export const AISLE_HW = 0.75;
// Wider stair aisle on the border between two stands (sectors) so the sectors read apart.
export const SECTOR_HW = 1.3;
// Target block width along the row (m); stands are cut into blocks of about this size.
export const BLOCK_W = 13;

// ─── TIERS ────────────────────────────────────────────────────────────────────
// tier(n, d0, y0, T, r0, r1): n rows; horizontal depth grows by tread T each row;
// height rises r0→r1 per row, steeper as it climbs (pow 1.2). Verbatim from Ch.01.
export function tier(n, d0, y0, T, r0, r1) {
  const rows = [];
  let d = d0, y = y0;
  for (let i = 0; i < n; i++) {
    rows.push({ d, y, T });
    d += T;
    y += r0 + (r1 - r0) * Math.pow(n === 1 ? 0 : i / (n - 1), 1.2);
  }
  return { rows, d0, y0, dEnd: d, yEnd: rows[n - 1].y };
}

// ONE tier all the way round (the new stadium has a "single-tier seating bowl").
export const T1 = tier(29, 0.6, 1.3, 0.80, 0.36, 0.58);   // Photo-derived cross-section; generated count is not official capacity.
export const TIERS = [T1];
export const TIER_NAME = ['Single tier'];

// Floor PDF: 14 lower main-stand rows at 0.901 m pitch and three 0.300 m
// stair treads per seating row. Keep photo-derived elevations until sections exist.
export const A_SEG = 6, A_ROWS = 14;
export const A_TIER = { ...T1, rows: T1.rows.slice(0, A_ROWS).map((r, i) =>
  ({ ...r, d: T1.d0 + i * 0.90, T: 0.90 })),
  dEnd: T1.d0 + A_ROWS * 0.90, yEnd: T1.rows[A_ROWS - 1].y };
export const tierFor = (seg, ti = 0) => seg === A_SEG && ti === 0 ? A_TIER : TIERS[ti];
// World X centres traced from the floor-plan staircase treads, in metres.
export const A_ACCESS_X = [-42.038, -30.077, -23.321, -8.518, 8.518, 30.077, 42.038];
const aFraction = x => 0.5 + x / (2 * (BHL - BCR));

// Reserve benches sit below the main stand's first row, reached by shallow turf steps.
// Shared bounds let the apron, underlying ground and stand wall leave the same open recess.
const DUGOUT_WALL_Z = -(BHW + T1.d0);
export const DUGOUT = {
  bays: [[-30, -4], [4, 30]],
  // The photo has two long team benches and a separate four-seat staff group left of the tunnel.
  seatRuns: [{ x0: -28.8, x1: -9.1, count: 29 }, { x0: -7.1, x1: -4.8, count: 4 },
    { x0: 9.1, x1: 28.8, count: 29 }],
  floorY: -0.72, slabTop: T1.y0 - 0.01, slabThickness: 0.16,
  backZ: DUGOUT_WALL_Z - 0.82, coverFrontZ: DUGOUT_WALL_Z + 0.72,
  floorFrontZ: DUGOUT_WALL_Z + 1.55, stepDepth: 0.34, steps: 5,
  technicalFrontZ: -(PW / 2 + 1.4), technicalMargin: 1.0,
};
export const DUGOUT_FRONT_Z = DUGOUT.floorFrontZ + DUGOUT.stepDepth * DUGOUT.steps;
export const PLAYER_TUNNEL = { halfWidth: 2.15, backZ: -(BHW + A_TIER.rows[5].d) + 0.12, frontZ: -(PW / 2 + 2.0), eaveY: 2.35, ridgeY: 2.68 };

// ─── SECTOR А, THE MAIN STAND (its own cross-section, from the Nov 2026 photos) ────
// Lower seating → low recessed catering windows → two hospitality balconies.
// The close-up has two stepped seat rows below, one above, dark structural bays,
// pale slab edges and a central enclosure interrupting the upper seating.
// The 20 executive skyboxes are 10 per floor along the lounges.
// photos: the entrances open ON the stair aisles (white walls, steps running down from them) —
// `at` lists AISLE indices k (the aisle at k / blocks along the stand): a quarter, the centre, three quarters
// Staircases and entrances, read strip by strip off the full-res match photos (perspective-corrected):
// a staircase on EVERY block border; an entrance only on every other one, at a given height —
//   H = top of the seating (just under the walkway), M = mid-height, L = near the front.
// Legacy fallback; explicit measured STANDS[A_SEG] access overrides these fractions.
// Main stand А (8 blocks), from the Б-end corner: stairs at 1/8 … 7/8; entrances H at 1/8, M at 3/8,
// L at 5/8 (red-lined, near the halfway line), H at 7/8; stairs only at 2/8, 4/8, 6/8.
export const A_LAYOUT = { crossRow: -1, vom: { hw: 1.3, stairs: { side: [1, 2, 3, 4, 5, 6, 7] },
  ent: { side: [[1, 'H'], [3, 'M'], [5, 'L'], [7, 'H']] } } };
const A_LAST = A_TIER.rows[A_ROWS - 1];
export const BAL_F = A_LAST.d + A_LAST.T + 1.2;   // front edge of the first slab
export const LOUNGE_H = 4.25, LOUNGE_D = 5.0, SLAB = 0.45, OUT_ROW = 2.65, STEP_BACK = 0.8;
// Most of the catering room is behind the seating, with only its upper windows exposed.
export const CATER = { k: -1, n: 0, front: BAL_F, floor: A_LAST.y - 1.1,
  sill: A_LAST.y + 0.12, glass: BAL_F + 0.55, ceil: A_LAST.y + 1.55, back: BAL_F + 7.2 };
export const VIP_LEVELS = [0, 1].map(k => {
  const front = BAL_F - 0.15 + k * STEP_BACK, floor = CATER.ceil + SLAB + k * (LOUNGE_H + SLAB);
  return { k, n: k + 1, front, floor, sill: floor + 0.12, glass: front + OUT_ROW,
    ceil: floor + LOUNGE_H, back: front + OUT_ROW + LOUNGE_D };
});
export const VIP_SEATS_PER_ROW = 16, VIP_SEAT_ROWS = [2, 1];
export const VIP_CENTRAL = { halfWidth: 5.0, clearance: 0.25, frontOffset: -0.35, drop: 0.85 };
export const SKY_COUNT = 20, SKY_PER_LEVEL = 10;  // 20 executive skyboxes, 10 per floor
export const SKY_SEG = A_SEG;
export const BAL_Y = A_LAST.y + 1.1;              // existing corner bridge and raking end-wall datum

// No horizontal cross-aisle (removed): entrances open straight onto the stair aisles.
export const TIER_LAYOUT = [
  { crossRow: -1, vom: { hw: 1.3,
    stairs: { side: [1, 2, 3, 4, 5, 6, 7], end: [1, 3, 5], corner: [1] },
    // В: white-walled entrances in the lower / middle rows (keeps the ЦСКА letters, rows 15+, whole)
    ent: { side: [[1, 'M'], [3, 'L'], [5, 'M'], [7, 'L']], end: [[1, 'H'], [3, 'L'], [5, 'H']], corner: [[1, 'H']] } } },
];
export const layoutFor = seg => seg === A_SEG ? A_LAYOUT : TIER_LAYOUT[0];

export const N_BACK = T1.dEnd + 1.2;                         // concourse wall behind the last row
// Keep the common roof datum independent of the main stand's recessed hospitality floors.
export const BOWL_TOP = Math.max(T1.yEnd + 3.0, A_LAST.y + 12.7);
export const BOWL_DEPTH = Math.max(VIP_LEVELS[1].back, N_BACK) + 1.5;        // back of the bowl

// Continuous roof over every seat: from just outside the facade to in front of row 1.
export const ROOF_DO = BOWL_DEPTH + 4.5, ROOF_DI = -1;        // outer / inner edge depth
// The roof floats ROOF_LIFT m above the top of the stands so the LED ribbon (and the results board) have clear air
// between the stands and the roof steel, like the match photos — the trusses no longer hang down in front of the screens.
export const ROOF_LIFT = 1.6; // Photo-fit estimate: closes the excessive gap above the LED ribbon.
export const ROOF_YO = BOWL_TOP + 3.2 + ROOF_LIFT, ROOF_YI = BOWL_TOP + 6 + ROOF_LIFT;  // outer / inner edge height
export const ROOF = { clearFraction: 0.38, deckThickness: 0.16, fasciaHeight: 0.7,
  trussTipDepth: 0.65, trussRootDepth: 2.8, baySpacing: 8.5 };
export const roofHeight = d => ROOF_YI + (ROOF_YO - ROOF_YI) * (d - ROOF_DI) / (ROOF_DO - ROOF_DI);
export const roofBottomChord = d => roofHeight(d) - 0.34 -
  (ROOF.trussTipDepth + (ROOF.trussRootDepth - ROOF.trussTipDepth) * (d - ROOF_DI) / (ROOF_DO - ROOF_DI));

// Away photo: a short straight bay beside Б, opening out into the large corner fan.
// Its two bookable blocks and its physical enclosure use the same boundary.
export const AWAY_SECTION = { seg: 4, start: 0.765, split: 0.97, fenceOffset: 0.52,
  fenceHeight: 2.4, rearHeight: 1.8, postSpacing: 3.2, meshCell: 0.22 };

// ─── STANDS / SECTORS ───────────────────────────────────────────────────────────
// 8 stands = the 8 perimeter segments (4 straights, 4 corners), grouped into the four
// sectors. Each sector is a straight plus the corner after it, blocks numbered on, so
// the away corner of Б comes out as Б6–Б7 like the real away sections.
// From the November 2026 photos (Wikimedia Commons): sector Г is the ultras end behind
// a goal, with the main stand (skybox glass band at the back) on its left; the big LED
// screen is outside Г. Sector В is taken as the long side opposite the main stand.
//   seg 0: +x end, 1: (+x,+z) corner, 2: +z side, 3: (−x,+z) corner,
//   4: −x end, 5: (−x,−z) corner, 6: −z side, 7: (+x,−z) corner.
// The two corners beside the main stand have open vehicle access at pitch level
// and wrapped upper seating (WRAPS) above the passages. The away fans are Б6–Б7, the two blocks
// of the Б end nearest the main stand, inside a mesh enclosure.
// SECTIONS (blocks) — sized from the official capacities (≈ 700–900 seats a section; Б has at least
// Б1–Б7 since the away fans are "Б6 and Б7"): А 4, В 6, Г 7, Б 7. Each section has ONE entrance with
// its staircase through the middle; plain staircases separate the sections (this reproduces the main
// stand photo exactly: entrances at 1/8 3/8 5/8 7/8, plain stairs at 2/8 4/8 6/8).
// ent = height of each section's entrance: H top (under the walkway), M mid-height, L near the front.
export const STANDS = [
  // Г: four staircases on the straight, plus exit 22 and its full-height aisle in the curved return.
  // The corner seats stop above a raised platform; two rows continue below the entrance mouth.
  // entAt overrides the one-entrance-per-block default: [fraction along the stand, height]; no plain stairs.
  { seg: 0, id: 'G',  sector: 'Г', label: 'Sector Г',     sub: 'Ultras end · safe standing', kind: 'end', gate: 'Г1', home: true, ent: ['G', 'G', 'G', 'G', 'G', 'G'],
    // Exit 22 belongs to Г but sits in the curved return, with an aisle above it and
    // two short flights down to the raised front seating. The next straight exit is 21.
    entAt: [[0.016, 'G', { u: 7.66, minRow: 5 }], [0.12, 'G'], [0.375, 'G'], [0.625, 'G'], [0.83, 'G']], openBack: true },
  // Г | В: exit 17 meets the raised terrace; seats run beside and above its cheeks.
  // Two side aisles frame the central fan, mirrored from the opposite В | Б corner.
  // The В edge has a narrow fenced separation, without another full-width staircase.
  { seg: 1, id: 'G2', sector: 'Г', label: 'Sector Г',     sub: 'Ultras corner',       kind: 'corner', gate: 'Г2', ent: ['G', 'G'],
    entAt: [[0.58, 'G', { stairsAbove: false, flank: 0, seatClearance: 0.25 }]], plainAt: [0.32, 0.82], edgeAisles: false,
    bounds: [0, 0.58, 1], frontPlatform: 7, frontChamfer: [0.12, 0.88], doorF: 0.36, openBack: true },
  // В (photo from over the pitch, Dec 2026): a staircase only every ~23 m, each with an entrance on it
  // (rows 8–11, red sign box) — 0.1 … 0.9 of the stand, the middle one on the halfway line; no plain
  // stairs between; the ЦСКА letters fill the four bays between them; open back like Г
  { seg: 2, id: 'V',  sector: 'В', label: 'Sector В',     sub: 'Long side',           kind: 'side',   gate: 'В1', ent: ['G', 'G', 'G', 'G', 'G'],
    entAt: [[0.1, 'G'], [0.3, 'G'], [0.5, 'G'], [0.7, 'G'], [0.9, 'G']], openBack: true },
  // В | Б: exit 11 opens directly onto the raised terrace. The two full-height
  // stairs sit outside its seated bay; seats hug the portal cheeks and continue above.
  // The joins to the straight stands are continuous rows, not extra stair aisles.
  { seg: 3, id: 'V2', sector: 'В', label: 'Sector В',     sub: 'Corner',              kind: 'corner', gate: 'В2', ent: ['G', 'G'],
    entAt: [[0.42, 'G', { stairsAbove: false, flank: 0, seatClearance: 0.25 }]], plainAt: [0.18, 0.68], edgeAisles: false,
    bounds: [0, 0.42, 1], frontPlatform: 7, frontChamfer: [0.12, 0.88], doorF: 0.64, openBack: true },
  // Б: two home entrances, then the narrower away bay and its corner entrance.
  // A fenced stair separates home seating from Б6; Б7 fans into the raised А-side corner.
  // Away = Б6–Б7, RED seats like the rest (photo).
  { seg: 4, id: 'B',  sector: 'Б', label: 'Sector Б',     sub: 'Home end',            kind: 'end',    gate: 'Б1', away: [5, 6], ent: ['G', 'G', 'G', 'G', 'G', 'G', 'G'],
    // no aisle between Б2|Б3 and Б4|Б5 (photo): those are block borders only, the seats run straight across
    // Б6 contains the straight entrance; Б7 contains the curved return and its own entrance.
    entAt: [[1 / 7, 'G'], [3 / 7, 'G'], [0.88, 'G'], [0.94, 'G', { u: 5.34, minRow: 5 }]], plainAt: [AWAY_SECTION.start],
    bounds: [0, 1 / 7, 2 / 7, 3 / 7, 4 / 7, AWAY_SECTION.start, AWAY_SECTION.split, 1], openBack: true },
  { seg: 5, id: 'X1', sector: '',  label: 'Vehicle access', sub: 'Buses · ambulances', kind: 'corner', open: true },
  // А (frontal photo, Dec 2026), from the Б end: staircases at 0.117 · 0.234 · 0.292 · 0.425 · 0.572 ·
  // 0.766 · 0.874 of the stand; spectator entrances only at 0.117, 0.292 and 0.874, all at the TOP of the
  // lower seating (red sign boxes), their stairs running down to the front; the red-framed opening on the
  // halfway line is the PLAYERS' TUNNEL ('T': bottom rows, no stair), not a spectator entrance
  { seg: 6, id: 'A',  sector: 'А', label: 'Sector А',     sub: 'Main stand · VIP',    kind: 'side',   gate: 'А1', ent: ['H', 'H', 'H', 'H', 'H', 'H', 'H', 'H'],
    // close-up photo (Dec 2026) refines it: stairs 0.109 · 0.224 · 0.286 · 0.421 · 0.582 · 0.785 · 0.902,
    // entrances 0.109 / 0.286 / 0.902. PRESS TRIBUNE: a zone, not whole blocks — f 0.229…0.376 (across the
    // 0.286 entrance), rows 5–14 only: a long red desk on rows 5, 7, 9, 11, 13 with the press seats tucked
    // under it on the row behind; the four front rows and the strip up to the 0.421 stair are ordinary seats
    // Floor plan fixes the seven aisle centres; photographs identify the three portals.
    entAt: [[aFraction(A_ACCESS_X[0]), 'H'], [aFraction(A_ACCESS_X[2]), 'H'], [aFraction(A_ACCESS_X[6]), 'H'], [0.5, 'T']],
    plainAt: [1, 3, 4, 5].map(i => aFraction(A_ACCESS_X[i])),
    press: { f0: 0.229, f1: 0.376, fromRow: 4 } },
  { seg: 7, id: 'X2', sector: '',  label: 'Vehicle access', sub: 'Buses · ambulances', kind: 'corner', open: true },
];
// Low mesh around the home end, following the seating rake between Г and В.
// The separation clearance is shared by seat placement and the physical fence.
export const HOME_FENCE = { u: 2, clearance: 0.4, height: 2.2, postSpacing: 2.4 };
// The end of Г beside the open vehicle corner (photo, Dec 2026): the front rows stop short behind a
// white concrete block with a door at pitch level; two seated rows separate its top from exit 22. The upper
// rows WRAP round into the corner, over a grey raking side wall that runs down to the ground.
//   front: rows < frontRows start frontS metres into the stand
//   wrap:  one straight diagonal edge in plan — baseE metres into the corner at the landing,
//          topE metres at the back walkway; along it a smooth grey wall (thickness `wall`) with a
//          white coping. `aisle` leaves an edge clearance; the entrance aisle serves both corners.
// stands with an open back (columns, trees seen through the louvres): Г, В, Б, i.e. segments 0 … OPEN_BACK_N-1
export const OPEN_BACK_N = 5;   // Г, В and Б (segments 0–4)
export const G_WRAP = { seg: 0, frontRows: 5, frontS: 0.12 * 2 * (BHW - BCR) - AISLE_HW, baseE: 9, topE: 28, wall: 0.45, aisle: 0.3, edgeStair: false, straightCut: true };
// The away corner in Б mirrors Г beside the other end of А.
export const WRAPS = [{ ...G_WRAP, side: -1 }, { ...G_WRAP, seg: 4, side: 1, returnDoor: { at: 0.62, width: 1.9, height: 2.3 } }];
export const wrapAt = seg => WRAPS.find(w => w.seg === seg) || null;
export function wrapEd(d, profile = G_WRAP) {
  const d0 = T1.rows[profile.frontRows].d, base = profile.baseE;
  if (d <= d0) return base * Math.max(0, (d - T1.d0) / (d0 - T1.d0));
  if (d >= N_BACK) return profile.topE;
  if (!profile.straightCut) return base + (profile.topE - base) * (d - d0) / (N_BACK - d0);
  // Intersect each circular seat row with one straight end wall, rather than interpolating arc lengths.
  const r0 = BCR + d0, r1 = BCR + N_BACK, r = BCR + d;
  const x0 = r0 * Math.cos(base / r0), z0 = -r0 * Math.sin(base / r0);
  const dx = r1 * Math.cos(profile.topE / r1) - x0, dz = -r1 * Math.sin(profile.topE / r1) - z0;
  const a = dx * dx + dz * dz, b = 2 * (x0 * dx + z0 * dz), c = r0 * r0 - r * r;
  const t = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
  return r * Math.atan2(-(z0 + dz * t), x0 + dx * t);
}
// EVERY entrance (not the players' tunnel) has a narrow bare flight of steps on each side of its mouth —
// the way the fans walk from the entrance to their seats (user, 2026-12-19). FLANK_W metres wide each.
export const FLANK_W = 1.0;
export const isOpenSeg = seg => !!STANDS[((seg % 8) + 8) % 8].open;
export const BLOCKS_PER = { side: 8, end: 5, corner: 2 };   // fallback only — sections come from STANDS[].ent

// ─── PALETTE (ЦСКА) ───────────────────────────────────────────────────────────
export const COL = {
  seatRed:   0xb51e29,   // deep red moulded shells in the reference photos
  seatWhite: 0xf1eee8,   // white lettering
  seatPress: 0xb51e29,   // press seats: red like the rest, tucked under the red desks
  seatAway:  0xb51e29,   // away section Б6–Б7: red seats within the mesh enclosure
  seatTaken: 0x9c9a97,   // taken seats go grey (block view)
  seatGrey:  0xb9b7b3,   // "seats go grey, yours stays orange"
  pick:      0xff7a1a,   // the orange of the choice (guide Ch.06)
  soldTint:  0x7d7a77,   // a sold-out stand / block lights grey instead of orange
  tread:     0xb2b1ac,   // neutral precast concrete treads
  riser:     0x969791,   // darker risers
  aisle:     0xdeddd6,   // pale concrete stair edges
  soffit:    0x77736b,
  fascia:    0xdcd9d3,   // light pitch-side wall
  facade:    0x2a2c30,   // dark wall behind the louvres
  louvre:    0x5a5042,   // dark graphite-bronze underside of the louvre blades (real photos) …
  louvreLit: 0xa58c5c,   // … and the gold-bronze upper faces that catch the sun
  roofTruss: 0xb8141f,   // red steel lattice along the back of the roof
  skyFascia: 0xe9e8e4,   // the white fascia slabs of the main stand
  backRed:   0xb3141f,   // red vertical slat cladding at the back of the stands (IPA visualization)
  rim:       0xf3f2ee,   // white facade rim
  roof:      0xe6e4de,   // off-white roof deck seen from above (aerial photo, Dec 2026)
  roofUnder: 0xd5d9dc,   // light grey corrugated underside (real photos)
  steel:     0xbfc3c8,   // light silver roof steel (photo from Г18: no dark trusses)
  grass:     0x456c2d,
  grassDark: 0x3e612b,
  plaza:     0xd3cec2,
  road:      0x3a3835,
  tree:      0x2f6a2a,
  trunk:     0x5a3d22,
  glass:     0x9fc4e8,
  plaster:   0xd9c9ad,   // warm beige skybox plaster
  leather:   0xb3121e,   // red padded VIP armchairs (like the new dugout seats)
  chairTaken: 0x8a8580,  // taken armchairs go grey
};

// ─── PRICING + AVAILABILITY (mock, in-browser; no backend) ─────────────────────
export const PRICES = { A: 60, V: 35, V2: 30, G: 25, G2: 25, B: 30 };
export const TIER_ADD = [0];
export const VIP_PRICE = 250;
export const VIP_TAKEN = 0.3;                            // share of skybox armchairs already taken
export const CURRENCY = 'лв';                             // Bulgarian lev, for ЦСКА Sofia

// Keep every sector explorable, including Г; one block of В remains sold out.
export const SOLD_OUT_STAND = null;
export const SOLD_OUT_BLOCK = { stand: 'V', tier: 0, nth: 2 };
export const SOLD_RANDOM = 0.22;                         // scattered taken seats elsewhere
export const WHITE_ACCENT = 0;                        // fraction of white scattered seats

// availability label from remaining count (guide: avail = n => …)
export const availLabel = n => n <= 0 ? ['Sold out', 'no'] : n <= 20 ? [`${n} left`, 'few'] : [`${n.toLocaleString()} left`, 'ok'];
