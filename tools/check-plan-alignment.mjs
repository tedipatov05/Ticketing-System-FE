import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';

export function checkPlanAlignment(current, previous) {
  const evidence = JSON.parse(fs.readFileSync(new URL('../docs/plans/measurements.json', import.meta.url)));
  for (const source of evidence.sources) {
    const pdf = fs.readFileSync(new URL('../docs/plans/sources/' + source.file, import.meta.url));
    assert.equal(createHash('sha256').update(pdf).digest('hex'), source.sha256, 'Drawing differs from measured source');
  }
  const C = current.config, L = current.layout, model = L.generateLayout();
  // Independent vector trace from the supplied site drawing: inner footprint only.
  const edgeIds = [53326, 53327, 53328, 53329, 53332, ...Array.from({ length: 19 }, (_, i) => 53347 + i)];
  const samples = edgeIds.flatMap(i => evidence.site.tracedOutline[i]);
  const residual = (layout, config) => samples.map(([x, z]) => Math.abs(layout.ovalInv(x, z).d - config.T1.d0));
  const now = residual(L, C), before = residual(previous.layout, previous.config);
  assert(Math.max(...now) < 0.15, 'Inner footprint no longer fits the traced PDF edge within 150 mm');
  assert(Math.max(...now) < Math.max(...before) / 10, 'Footprint fit did not improve');
  assert(Math.abs(evidence.site.pitchWidthCheck - C.PW) < 0.05, 'Independent pitch width scale check');

  const F = evidence.floor, ys = F.aisleTreadY;
  const tread = (ys.at(-1) - ys[0]) / (ys.length - 1) / F.pointsPerMetre;
  assert(Math.abs(C.A_TIER.rows[0].T - tread) < 0.003, 'Main-stand row depth differs from drawing');
  const expectedX = F.aisleTreadX.map(([a, b]) => ((a + b) / 2 - 992) / F.pointsPerMetre);
  const actualX = model.stairs.filter(v => v.seg === C.A_SEG && v.u > 6 && v.u < 7)
    .map(v => L.ovalPt(v.u, 0).x).sort((a, b) => a - b);
  assert.equal(actualX.length, expectedX.length, 'Main-stand stair count');
  actualX.forEach((x, i) => assert(Math.abs(x - expectedX[i]) < 0.005, 'Main-stand aisle position'));

  assert.deepEqual(model, L.generateLayout(), 'Demo inventory is not deterministic');
  const seatKeys = new Set();
  for (const s of model.seats) {
    assert([s.x, s.y, s.z, s.u, s.d].every(Number.isFinite), 'Invalid seat coordinates');
    assert.equal(model.seats[s.i], s, 'Seat instance index drift');
    const picked = L.locate(model, { ...s, y: s.y + 0.6 });
    assert.equal(picked?.seat, s.i, 'Analytic picking disagrees with generated seat ' + s.i);
    seatKeys.add([s.block, s.ri, s.u].join(':'));
  }
  assert.equal(seatKeys.size, model.seats.length, 'Duplicate ticket positions');
  let raySamples = 0;
  for (const b of model.blocks) for (const row of b.rows) if (row.length) {
    const s = model.seats[row[Math.floor(row.length / 2)]];
    const hit = L.marchBowl({ x: s.x, y: 50, z: s.z }, { x: 0, y: -1, z: 0 });
    assert.equal(L.locate(model, hit)?.seat, s.i, 'Ray picking missed ' + b.num + ' row ' + s.ri);
    raySamples++;
  }
  const result = { source: 'User-supplied site/floor plans, pitch-calibrated',
    innerFootprintMaxResidualM: Math.max(...now), beforeMaxResidualM: Math.max(...before),
    mainStandTreadM: tread, seats: model.seats.length, raySamples };
  console.log('PASS: PDF measurements and all seat lookups: ' + JSON.stringify(result));
}
