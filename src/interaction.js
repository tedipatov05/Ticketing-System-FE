// ─── INTERACTION ────────────────────────────────────────────────────────────
// The choice in steps, like the guide (Ch.02/03/07/08):
//   stadium (from above) → pick a stand → inside the stand → pick a block →
//   in front of the block → pick a seat → three rows close, the seat in orange,
//   the rest of the block grey, ticket with the view → Upgrade → VIP row → skybox.
// Every passage is one straight camera move "like a drone going down: no turns in
// the descent" — eye and target both travel in straight lines with one easing.

import * as THREE from 'three';
import { COL, CURRENCY, VIP_PRICE, availLabel, VIP_LEVELS, SKY_PER_LEVEL, SEAT_P, BHL, BHW } from './config.js';
import {
  marchBowl, locate, isA, boxAtLevel, camStand, camBlock, camSeat, seatEye, camVipRow, camSkybox, boxEye, chairEye,
} from './layout.js';

const V = a => new THREE.Vector3(a[0], a[1], a[2]);
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function initInteraction(o) {
  const { camera, canvas, L, paint, roof, boards, sky, ui, snapshot } = o;
  const noIntro = !!o.noIntro;                                   // a recorded video plays instead of the live opening flight
  const { seats, blocks, stands } = L;
  let vipPrice = VIP_PRICE;

  const st = { level: 'stadium', stand: -1, block: -1, seat: -1, box: null, chair: -1 };
  const hv = { stand: -1, block: -1, seat: -1, chair: -1, box: -1 };

  // ─── THE ORDER: several seats in one go ─────────────────────────────────────
  // At the block step a click on a free seat adds / removes it (the camera stays put, so you can pick
  // seat after seat); Shift-click takes the stretch of the row in between. The seats sit in the cart
  // panel; a click on one there flies to it (the single-seat ticket: view, VIP upgrade), "Book" confirms all.
  const MAX_SEATS = 6;
  const cart = [];                                     // [{ seat, vip: null | { box, lv, num, chair } }]
  let inspecting = false, lastPick = -1;               // inspecting: the single-seat ticket belongs to a cart seat
  const inCart = i => cart.findIndex(c => c.seat === i);
  const itemPrice = c => (c.vip ? vipPrice : blocks[seats[c.seat].block].price);
  // Public integration data; never expose the mutable cart or Three.js objects.
  const selection = () => cart.map(c => {
    const s = seats[c.seat], b = blocks[s.block];
    return { id: c.vip ? `vip:${c.vip.chair}` : `seat:${c.seat}`, modelSeatId: c.seat,
      sector: stands[s.stand].sector, gate: stands[s.stand].gate, block: b.num, row: s.row, seat: s.num,
      priceMinor: Math.round(itemPrice(c) * 100), currency: 'BGN',
      vip: c.vip ? { box: c.vip.box, chair: c.vip.chair, number: c.vip.num } : null };
  });

  // ─── camera ───────────────────────────────────────────────────────────────
  const eye = new THREE.Vector3(), tgt = new THREE.Vector3();
  let fov = 50, roofO = 0;
  const orb = { r: 290, phi: 0.06, theta: Math.PI };   // from the main-stand side, like TV: the ЦСКА on sector В reads upright   // guide camera 41: straight above the bowl
  const peek = { yaw: 0, pitch: 0 };                  // small look-around at the close levels
  const pov = { yaw: 0, pitch: 0 };                   // look-around from the seat itself
  // from above the roof is hidden (guide "noroof" camera); turned down to a side view, the
  // stadium is seen from outside with its roof on
  const stadiumRoof = () => clamp((orb.phi - 0.55) / 0.35, 0, 1);
  const orbitView = () => {
    // seen from outside (tilted down to the side, roof on) the camera comes in closer so the stadium looks big
    // (user, Dec 2026); straight above the stands it stays at the full distance
    const sp = Math.sin(orb.phi), r = orb.r * (1 - 0.42 * stadiumRoof());
    return { eye: [r * sp * Math.sin(orb.theta), r * Math.cos(orb.phi), r * sp * Math.cos(orb.theta)], target: [0, 0, 0], fov: 50, roof: stadiumRoof() };
  };
  const tmp = new THREE.Vector3();
  // the video boards hang right in the sightline of the corner blocks (user, Dec 2026): out of the way
  // while a stand / block / seat is being chosen, back for the view FROM the seat and for the ticket photos
  let boardsOff = false;
  // the picture is drawn only when something changed (main.js asks takeDirty()): the camera, the seat colours, any step of the choice
  let dirty = true;
  function applyCam() {
    dirty = true;
    boards.visible = !boardsOff || st.level === 'pov';
    if (st.level === 'pov' || st.level === 'boxview') {
      camera.position.copy(eye);
      const cp = Math.cos(pov.pitch);
      camera.lookAt(tmp.set(eye.x + Math.sin(pov.yaw) * cp, eye.y + Math.sin(pov.pitch), eye.z + Math.cos(pov.yaw) * cp));
    } else {
      tmp.subVectors(eye, tgt).applyAxisAngle(THREE.Object3D.DefaultUp, peek.yaw);
      camera.position.copy(tgt).add(tmp);
      camera.position.y += peek.pitch * tmp.length() * 0.35;
      camera.lookAt(tgt);
    }
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();                       // picking reads it between two drawn frames
    roof.setOpacity(roofO);
  }
  function setView(v) { eye.copy(V(v.eye)); tgt.copy(V(v.target)); fov = v.fov; if (v.roof !== undefined) roofO = v.roof; applyCam(); }
  setView(orbitView());

  // ─── START ANIMATION (guide clip C7, "back up over the park") ─────────────────
  // The camera starts low in the ultras end Г (where the Г18 photo was taken) looking across at the
  // ЦСКА letters, then rises over the pitch in one smooth move, turning steadily (heading −63° → 0°,
  // never back) and tilting down, and ends exactly on the overview above the bowl — the roof fades
  // out as the camera climbs above it. A click / key / wheel speeds it up; ?intro=0 skips it.
  const end = orbitView();
  const introEye = new THREE.CatmullRomCurve3([V([67, 6.5, 19]), V([52, 20, 2]), V([40, 70, -32]), V([16, 175, -26]), V(end.eye)], false, 'centripetal');
  const introTgt = new THREE.CatmullRomCurve3([V([0, 8, 52]), V([5, 6, 30]), V([2, 0, 8]), V([0, 0, 2]), V(end.target)], false, 'centripetal');
  const intro = { on: false, t: 0, dur: 12, hold: 0.9, rate: 1, done: null };
  const smoother = x => x * x * x * (x * (x * 6 - 15) + 10);
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const introEl = document.getElementById('intro') || { style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {} } };
  function introFrame() {
    const k = clamp((intro.t - intro.hold) / (intro.dur - intro.hold), 0, 1), u = smoother(k);
    const tt = introEye.getUtoTmapping(u);                   // even speed along the path, eased in and out
    introEye.getPoint(tt, eye); introTgt.getPoint(tt, tgt);
    fov = 64 + (end.fov - 64) * smooth(0.1, 0.9, u);
    roofO = 1 - smooth(62, 100, eye.y);                       // the roof leaves the frame as we climb (short fade: no ghostly half-roof)
    peek.yaw = peek.pitch = 0;
    applyCam();
    {
      introEl.style.setProperty('--blk', String(1 - smooth(0, 1.4, intro.t)));
      introEl.classList.toggle('title', intro.t > 1.2 && intro.t < 6.2 && intro.rate === 1);
      introEl.classList.toggle('bars', k < 0.93);
    }
  }
  function playIntro() {
    return new Promise(res => {
      intro.on = true; intro.t = 0; intro.rate = 1; intro.done = res;
      introEl.classList.remove('gone');
      st.level = 'fly'; canvas.style.cursor = 'default'; ui.tip.hide(); hud();
      document.body.classList.add('intro');
      introFrame();
    });
  }
  function endIntro() {
    intro.on = false;
    setView(end); st.level = 'stadium'; hud();
    document.body.classList.remove('intro');
    introEl.classList.remove('title', 'bars'); introEl.style.setProperty('--blk', '0'); setTimeout(() => { if (!intro.on) introEl.classList.add('gone'); }, 1200);
    const d = intro.done; intro.done = null; if (d) d();
  }
  const skipIntro = () => { if (intro.on) { intro.rate = 5; introEl.classList.remove('title'); } };
  for (const ev of ['pointerdown', 'wheel', 'keydown']) addEventListener(ev, skipIntro, { capture: true, passive: true });
  const wantIntro = !noIntro && !/[?&]intro=0/.test(location.search) && !/[?&](s|seg|mask)=/.test(location.search);

  // ─── flights: a list of straight legs ───────────────────────────────────
  let legs = [], leg = null, onDone = null;
  // Seen from OUTSIDE (the tilted overview, which starts on the main-stand side) a straight flight to a stand
  // inside the bowl — sector А above all — swings the view 180° at low height right over the roof, past the
  // facade and the hospitality floors (user, 2026-12-26: "looks broken"). From a low outside view, go up to the
  // straight-down view first (keeping the heading, so it is a smooth climb and tilt), and turn into the stand
  // from up there — the same move as from the top-down overview, which already looked right.
  function overTheRoof(list) {
    const n = list[0], e1 = V(n.eye), e0 = eye;
    const inside = (p, m) => Math.abs(p.x) < BHL + m && Math.abs(p.z) < BHW + m;
    if (inside(e0, 50) || e0.y > 140 || !inside(e1, 8)) return list.slice();
    const h = Math.hypot(e0.x, e0.z) || 1;                    // keep looking the way we were: from the camera toward the middle
    const up = [-e0.x / h * -12, 240, -e0.z / h * -12];       // just behind the middle, straight above
    return [{ eye: up, target: [0, 0, 0], fov: 50, roof: 0, dur: 2.4 }, ...list];
  }
  function fly(list, flightPaint) {
    return new Promise(res => {
      // start from where the camera really is (peek / pov included)
      const look = new THREE.Vector3(); camera.getWorldDirection(look);
      const t0 = (st.level === 'pov' || st.level === 'boxview') ? camera.position.clone().addScaledVector(look, 20) : tgt.clone();
      eye.copy(camera.position); tgt.copy(t0);
      peek.yaw = peek.pitch = 0;
      st.level = 'fly'; ui.tip.hide(); canvas.style.cursor = 'progress'; hud();
      legs = overTheRoof(list); onDone = res;
      flyPaint = flightPaint || null; repaint();
      nextLeg();
    });
  }
  function nextLeg() {
    const n = legs.shift();
    if (!n) { leg = null; const d = onDone; onDone = null; flyPaint = null; if (d) d(); return; }
    const e1 = V(n.eye), t1 = V(n.target);
    const dist = Math.max(eye.distanceTo(e1), tgt.distanceTo(t1) * 0.6);
    leg = { e0: eye.clone(), t0: tgt.clone(), f0: fov, r0: roofO, e1, t1, f1: n.fov, r1: n.roof ?? roofO, t: 0,
            dur: n.dur || clamp(1.6 + dist * 0.006, 2.2, 3.4) };   // guide clips: one passage ≈ 4 s
    // the look direction is turned as heading + pitch + distance, not by sliding the target point: sliding it made the
    // target pass right under the camera on flights from the overview into sector А (same side as the camera), and the
    // view then snapped 180° in one frame (user, 2026-12-26: "the animation for sector A looks broken")
    const dirOf = (e, t) => { const d = t.clone().sub(e), h = Math.hypot(d.x, d.z); return { yaw: Math.atan2(d.x, d.z), pitch: Math.atan2(d.y, h), len: d.length() }; };
    const a = dirOf(leg.e0, leg.t0), b = dirOf(e1, t1);
    let dy = b.yaw - a.yaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
    if (Math.abs(Math.abs(dy) - Math.PI) < 1e-3) dy = Math.PI;      // exactly opposite: always turn the same way
    Object.assign(leg, { yaw0: a.yaw, dyaw: dy, p0: a.pitch, p1: b.pitch, l0: a.len, l1: b.len });
  }
  function update(dt) {
    if (intro.on) {
      intro.t += dt * intro.rate;
      if (intro.t >= intro.dur) endIntro(); else introFrame();
      return;
    }
    if (leg) {
      leg.t = Math.min(1, leg.t + dt / leg.dur);
      const e = ease(leg.t);
      eye.lerpVectors(leg.e0, leg.e1, e);
      if (leg.t >= 1) tgt.copy(leg.t1);
      else {
        // a big turn (≥ 90°) is done in the first 80 % of the flight, while the camera is still high, so it reads as the map turning
        const ky = Math.abs(leg.dyaw) > Math.PI / 2 ? ease(clamp(leg.t / 0.8, 0, 1)) : e;
        const yw = leg.yaw0 + leg.dyaw * ky, pt = leg.p0 + (leg.p1 - leg.p0) * e, ln = leg.l0 + (leg.l1 - leg.l0) * e, cp = Math.cos(pt);
        tgt.set(eye.x + Math.sin(yw) * cp * ln, eye.y + Math.sin(pt) * ln, eye.z + Math.cos(yw) * cp * ln);
      }
      fov = leg.f0 + (leg.f1 - leg.f0) * e;
      roofO = leg.r0 + (leg.r1 - leg.r0) * clamp(leg.t * 1.6 - 0.3, 0, 1);
      applyCam();
      if (leg.t >= 1) nextLeg();
    } else if (pendingHover) { const p = pendingHover; pendingHover = null; doHover(p.x, p.y); }
  }

  // ─── colours ────────────────────────────────────────────────────────────
  let flyPaint = null;
  const takenOf = b => blocks[b].taken ??= blocks[b].seats.filter(i => seats[i].sold && !seats[i].press);   // press seats stay red under their desks
  function repaint() {
    dirty = true;
    if (flyPaint) return paint(flyPaint);
    const Ls = [];
    switch (st.level) {
      case 'stadium':
        if (hv.stand >= 0) Ls.push([stands[hv.stand].seats, stands[hv.stand].free ? COL.pick : COL.soldTint]);
        break;
      case 'stand':
        if (hv.block >= 0) Ls.push([blocks[hv.block].seats, blocks[hv.block].free ? COL.pick : COL.soldTint]);
        break;
      case 'block':
        Ls.push([takenOf(st.block).filter(i => !seats[i].letter), COL.seatTaken]);
        Ls.push([takenOf(st.block).filter(i => seats[i].letter), 0xc4c2bd]);   // taken seats in the ЦСКА letters: pale grey, so the word stays whole
        if (hv.block >= 0) Ls.push([blocks[hv.block].seats, blocks[hv.block].free ? COL.pick : COL.soldTint]);
        if (hv.seat >= 0) Ls.push([[hv.seat], seats[hv.seat].sold ? COL.soldTint : COL.pick]);
        break;
      case 'viprow': case 'skybox': case 'boxview':   // the VIP row: clean reds in the foreground
        break;
      case 'seat': case 'pov':
        Ls.push(...seatPaint(st.seat));
        if (st.level === 'seat' && hv.block >= 0) Ls.push([blocks[hv.block].seats, blocks[hv.block].free ? COL.pick : COL.soldTint]);
        if (st.level === 'seat' && hv.seat >= 0 && hv.seat !== st.seat) Ls.push([[hv.seat], seats[hv.seat].sold ? COL.soldTint : COL.pick]);
        break;
    }
    if (cart.length && ['stadium', 'stand', 'block', 'seat'].includes(st.level)) Ls.push([cart.map(c => c.seat), COL.pick]);
    paint(Ls);
    paintChairs();
  }
  // "seats go grey, yours stays orange"
  const seatPaint = i => [[blocks[seats[i].block].seats, COL.seatGrey], [[i], COL.pick]];

  const chairCol = new THREE.Color();
  function paintChairs() {
    const m = sky.chairMesh;
    const availability = ['viprow', 'skybox', 'boxview'].includes(st.level);
    sky.chairs.forEach((c, i) => {
      // "the armchairs of the box are chosen in orange from the VIP row"
      const on = i === st.chair || (i === hv.chair && !c.taken);
      m.setColorAt(i, on ? chairCol.set(COL.pick).convertSRGBToLinear() : sky.chairBase(i, availability));
    });
    m.instanceColor.needsUpdate = true;
  }

  // ─── text ───────────────────────────────────────────────────────────────
  const money = n => `<span>${CURRENCY}</span><b>${n}</b>`;
  const avail = n => { const [t, c] = availLabel(n); return `<div class="tt-a ${c}">${t}</div>`; };
  const tipStand = s => `<div class="tt-m"><div class="tt-k">${s.sub}</div><div class="tt-t">${s.label}</div>${avail(s.free)}</div><div class="tt-p"><span>from ${CURRENCY}</span><b>${s.priceFrom}</b></div>`;
  const tipBlock = b => `<div class="tt-m"><div class="tt-k">${stands[b.stand].label} · ${b.sub}</div><div class="tt-t">Block ${b.num}</div>${avail(b.free)}</div><div class="tt-p">${money(b.price)}</div>`;
  const tipSeat = s => s.press
    ? `<div class="tt-m"><div class="tt-k">Block ${blocks[s.block].num} · Row ${s.row} · Press</div><div class="tt-t">Press seat ${s.num}</div><div class="tt-a no">Accredited media only</div></div>`
    : s.sold
    ? `<div class="tt-m"><div class="tt-k">Block ${blocks[s.block].num} · Row ${s.row}</div><div class="tt-t">Seat ${s.num}</div><div class="tt-a no">Taken</div></div>`
    : `<div class="tt-m"><div class="tt-k">Block ${blocks[s.block].num} · Row ${s.row}</div><div class="tt-t">Seat ${s.num}</div><div class="tt-a ok">Free</div></div><div class="tt-p">${money(blocks[s.block].price)}</div>`;
  const tipPicked = s => `<div class="tt-m"><div class="tt-k">Block ${blocks[s.block].num} · Row ${s.row}</div><div class="tt-t">Seat ${s.num}</div><div class="tt-a ok">In your order · click to remove</div></div><div class="tt-p">${money(itemPrice(cart[inCart(s.i)]))}</div>`;
  const tipChair = c => `<div class="tt-m"><div class="tt-k">Skybox ${c.box} · Floor ${c.lv + 2}</div><div class="tt-t">Seat ${c.num}</div>` +
    (c.taken ? `<div class="tt-a no">Taken</div></div>` : `<div class="tt-a ok">Leather armchair</div></div><div class="tt-p">${money(vipPrice)}</div>`);

  const freeChairs = box => sky.chairs.filter(c => c.box === box.id && !c.taken).length;
  const tipBox = box => { const n = freeChairs(box), total = sky.chairs.filter(c => c.box === box.id).length; return `<div class="tt-m"><div class="tt-k">VIP · Floor ${box.lv + 2} · ${stands[box.seg].label}</div><div class="tt-t">Skybox ${box.id}</div>` +
    (n ? `<div class="tt-a ${n <= 2 ? 'few' : 'ok'}">${n} of ${total} armchairs free</div></div><div class="tt-p">${money(vipPrice)}</div>` : `<div class="tt-a no">Sold out</div></div>`); };

  function hud() {
    dirty = true;
    const crumbs = [['„Българска армия"', 'stadium']];
    if (st.stand >= 0 && st.level !== 'stadium') crumbs.push([stands[st.stand].label, 'stand']);
    if (st.block >= 0 && !['stadium', 'stand'].includes(st.level)) crumbs.push([`Block ${blocks[st.block].num}`, 'block']);
    const VIPL = ['viprow', 'skybox', 'boxview'];
    if (st.seat >= 0 && ['seat', 'pov', 'fly', ...VIPL].includes(st.level)) crumbs.push([`Row ${seats[st.seat].row} · Seat ${seats[st.seat].num}`, 'seat']);
    if (st.box && VIPL.includes(st.level)) crumbs.push([`${vip.direct ? 'VIP · ' : ''}Skybox ${st.box.id}`, 'viprow']);
    if (st.chair >= 0 && ['skybox', 'boxview'].includes(st.level)) crumbs.push([`Armchair ${sky.chairs[st.chair].num}`, 'skybox']);
    const hint = {
      stadium: 'Pick a stand · drag to turn, scroll to zoom',
      stand: 'Pick a block', block: 'Click seats to add them · Shift-click for a stretch', seat: vip.offer ? 'Skybox offer on your ticket' : 'Your seat',
      viprow: vip.direct ? 'Pick an armchair · ◀ ▶ to move along the boxes' : 'Pick your armchair in the skybox', skybox: 'Your armchair · Another view or Confirm on the ticket',
      boxview: 'The view from your armchair · drag to look around',
      pov: 'The view from your seat · drag to look around', fly: '',
    }[st.level];
    ui.ticket.dock(['fly', 'viprow', 'boxview', 'pov'].includes(st.level));
    ui.hud(crumbs, hint, st.level !== 'stadium' && st.level !== 'fly',
      { vip: st.level === 'stadium' || st.level === 'stand', nav: st.level === 'viprow' });
    refreshCart();
  }
  ui.onCrumb(lvl => {
    if (st.level === 'fly') return;
    if (lvl === 'stadium') goStadium();
    else if (lvl === 'stand' && st.level !== 'stand') goStand(st.stand);
    else if (lvl === 'block' && st.level !== 'block') goBlock(st.block);
    else if (lvl === 'seat' && ['viprow', 'skybox', 'boxview'].includes(st.level)) backToSeat();
    else if (lvl === 'viprow' && ['skybox', 'boxview'].includes(st.level)) goVipRow();
    else if (lvl === 'skybox' && st.level === 'boxview') anotherView();
    else if (lvl === 'seat' && st.level === 'pov') leavePov();
  });

  function refreshCart() {
    o.onSelection?.({ items: selection(), level: st.level, block: st.block, busy: st.level === 'fly' });
    ui.cart.set({
      items: cart.map(c => { const s = seats[c.seat], b = blocks[s.block]; return {
        i: c.seat, title: `${b.num} · Row ${s.row} · Seat ${s.num}`, sub: `${stands[s.stand].label} · Gate ${stands[s.stand].gate}`,
        price: itemPrice(c), vip: c.vip ? `★ Skybox ${c.vip.box} · armchair ${c.vip.num}` : '' }; }),
      total: cart.reduce((n, c) => n + itemPrice(c), 0), max: MAX_SEATS, together: st.level === 'block',
    });
    if (st.level !== 'fly') ui.cart.show(st.level === 'block' || (cart.length > 0 && ['stadium', 'stand', 'seat'].includes(st.level)));
  }
  function changed() { repaint(); refreshCart(); }
  // add seats to the order (all or nothing for a single seat; as many as fit for a stretch); true if something was added
  function addSeats(list) {
    list = list.filter(i => inCart(i) < 0);
    if (!list.length) return false;
    if (cart.length && seats[list[0]].stand !== seats[cart[0].seat].stand) { ui.toast(`One order, one stand: your seats are in ${stands[seats[cart[0].seat].stand].label}`); return false; }
    const room = MAX_SEATS - cart.length;
    if (room <= 0) { ui.toast(`At most ${MAX_SEATS} seats per order`); return false; }
    if (list.length > room) { list = list.slice(0, room); ui.toast(`At most ${MAX_SEATS} seats per order`); }
    for (const i of list) cart.push({ seat: i, vip: null });
    changed(); return true;
  }
  function removeSeat(i) { const k = inCart(i); if (k >= 0) { cart.splice(k, 1); if (lastPick === i) lastPick = -1; changed(); } }
  function toggleSeat(i, range) {
    const s = seats[i];
    if (s.sold) return ui.toast(s.press ? 'Press seat — accredited media only' : 'That seat is taken');
    if (inCart(i) >= 0) return removeSeat(i);
    const p = lastPick >= 0 ? seats[lastPick] : null;
    if (range && p && p.block === s.block && p.ri === s.ri && inCart(lastPick) >= 0) {   // a stretch of one row
      const [a, b] = p.u < s.u ? [p.u, s.u] : [s.u, p.u];
      const between = blocks[s.block].rows[s.ri].filter(j => seats[j].u >= a - 1e-9 && seats[j].u <= b + 1e-9 && !seats[j].sold)
        .sort((x, y) => Math.abs(seats[x].u - s.u) - Math.abs(seats[y].u - s.u)).slice(0, Math.max(1, MAX_SEATS - cart.length));   // if it does not all fit: nearest the click
      between.sort((x, y) => seats[x].u - seats[y].u);
      if (addSeats(between)) lastPick = i;
      return;
    }
    if (addSeats([i])) lastPick = i;
  }
  // "Find N together": the best row of this block with N free seats side by side (middle rows, middle of the block)
  function findTogether(n) {
    if (st.level !== 'block') return;
    const b = blocks[st.block], rows = b.rows;
    if (cart.length + n > MAX_SEATS) return ui.toast(`At most ${MAX_SEATS} seats per order`);
    if (cart.length && b.stand !== seats[cart[0].seat].stand) return ui.toast(`One order, one stand: your seats are in ${stands[seats[cart[0].seat].stand].label}`);
    let best = null, bs = 1e9;
    rows.forEach((row, ri) => {
      const r = row.filter(i => !seats[i].sold && inCart(i) < 0).sort((x, y) => seats[x].u - seats[y].u);
      for (let j = 0; j + n <= r.length; j++) {
        const w = r.slice(j, j + n);
        if (!w.every((i, k) => !k || Math.hypot(seats[i].x - seats[w[k - 1]].x, seats[i].z - seats[w[k - 1]].z) < SEAT_P * 1.6)) continue;   // an aisle in between
        const cu = w.reduce((a, i) => a + seats[i].u, 0) / n, sc = Math.abs(ri - rows.length * 0.45) + Math.abs(cu - b.uMid) * 25;
        if (sc < bs) { bs = sc; best = w; }
      }
    });
    if (!best) return ui.toast(`No ${n} free seats side by side in this block`);
    if (addSeats(best)) lastPick = best[best.length - 1];
  }
  async function bookCart() {
    if (!cart.length) return;
    if (o.onCheckout) { o.onCheckout(); return; }
    const items = cart.map(c => { const s = seats[c.seat], b = blocks[s.block]; return {
      view: shot(seatEye(L, c.seat)), sector: stands[s.stand].label, gate: stands[s.stand].gate, block: b.num, row: s.row, seat: s.num,
      price: itemPrice(c), vip: c.vip ? `Skybox ${c.vip.box} · armchair ${c.vip.num}` : '' }; });
    const r = await ui.order.show({ items, total: items.reduce((n, x) => n + x.price, 0) });
    if (r !== 'ok') return ui.order.close();
    ui.order.done(items.length);
    for (const c of cart) {                                       // the seats are ours now: grey for everybody else
      const s = seats[c.seat], b = blocks[s.block]; s.sold = true; b.free--; stands[s.stand].free--; delete b.taken;
      if (c.vip) sky.chairs[c.vip.chair].taken = true;
    }
    cart.length = 0; lastPick = -1; inspecting = false; ui.ticket.hide();
    await sleep(1600); ui.order.close();
    await goUp();
  }

  function arrive(level) { st.level = level; Object.assign(hv, { stand: -1, block: -1, seat: -1, chair: -1, box: -1 }); canvas.style.cursor = 'default'; repaint(); hud(); }

  // ─── steps ──────────────────────────────────────────────────────────────
  async function goStadium() {
    resetVip();
    st.stand = st.block = st.seat = -1; st.box = null; ui.ticket.hide(); inspecting = false;
    boardsOff = false; hud();
    await fly([orbitView()]);
    arrive('stadium');
  }
  async function goStand(seg) {
    resetVip();
    st.stand = seg; st.block = st.seat = -1; st.box = null; ui.ticket.hide(); inspecting = false;
    boardsOff = true; hud();
    await fly([{ ...camStand(L, seg), roof: 0 }], [[stands[seg].seats, COL.pick]]);
    arrive('stand');
  }
  async function goBlock(b) {
    resetVip();
    st.block = b; st.stand = blocks[b].stand; st.seat = -1; st.box = null; ui.ticket.hide(); inspecting = false;
    boardsOff = true; hud();
    await fly([{ ...camBlock(L, b, camera.aspect), roof: 1 }], [[blocks[b].seats, COL.pick]]);
    arrive('block');
  }
  async function goSeat(i) {
    resetVip();
    st.seat = i; st.block = seats[i].block; st.stand = seats[i].stand; st.box = null; boardsOff = true;
    const url = shot(seatEye(L, i));
    hud();
    await fly([{ ...camSeat(L, i), roof: 1 }], seatPaint(i));
    arrive('seat');
    const s = seats[i], b = blocks[s.block];
    ui.ticket.showSeat({
      stand: stands[s.stand].label, tier: b.sub, block: b.num, row: s.row, seat: s.num,
      gate: stands[s.stand].gate, price: b.price, avail: availLabel(b.free), view: url, cart: inspecting,
    });
  }
  const nearestBox = s => {
    let best = sky.boxes[0], bd = 9;
    for (const bx of sky.boxes) { const du = Math.abs(bx.u - s.u), d = Math.min(du, 8 - du); if (d < bd) { bd = d; best = bx; } }
    return best;
  };
  // ─── VIP (guide Ch.07 + tour step 4-5) ────────────────────────────────────
  //  Upgrade → the ticket flips to the skybox (camera stays on the seat)
  //  "Choose your VIP seat →" → C4 back to the VIP row; armchairs light up orange
  //  pick an armchair → C5 into that skybox; "Another view" → C6 out over the bowl
  //  "Confirm ticket" → C7 back up over the park
  const vip = { offer: false, direct: false, ticket: false };
  function resetVip() { vip.offer = vip.direct = vip.ticket = false; st.box = null; st.chair = -1; sky.lightOn(null); paintChairs(); }
  function offerVip() {
    const box = nearestBox(seats[st.seat]);
    st.box = box; st.chair = -1; vip.offer = true;
    sky.lightOn(box);
    ui.ticket.vip('offer', { id: box.id, lv: box.lv, view: shot(boxEye(box)) });
    hud();
  }
  function cancelOffer() { resetVip(); ui.ticket.flipSeat(); hud(); }
  async function goVipRow() {
    st.chair = -1; paintChairs(); sky.lightOn(st.box); boardsOff = false;   // the VIP row looks across the bowl: boards are part of that view
    ui.ticket.vip('pick');
    await fly([{ ...camVipRow(st.box), roof: 1 }]);
    arrive('viprow');
  }
  // ─── VIP straight away (no regular seat): HUD button or a click on the glass row ───
  const boxNear = u => { let best = sky.boxes[0], bd = 9; for (const bx of sky.boxes) { const du = Math.abs(bx.u - u), d = Math.min(du, 8 - du); if (d < bd) { bd = d; best = bx; } } return best; };
  async function goVipDirect(box) {
    resetVip(); ui.ticket.hide();
    st.seat = st.block = -1; st.stand = box.seg; st.box = box; vip.direct = true; boardsOff = false;
    sky.lightOn(box);
    await fly([{ ...camVipRow(box), roof: 1 }]);
    arrive('viprow');
  }
  async function shiftBox(dir) {                       // ◀ ▶ along the row of boxes
    const n = SKY_PER_LEVEL, k = (st.box.id - 1) % n, box = sky.boxes[st.box.lv * n + (k + dir + n) % n];   // along the same floor
    st.box = box; st.stand = box.seg; sky.lightOn(box);
    if (vip.ticket || vip.offer) ui.ticket.vip('pick', { id: box.id, lv: box.lv, view: shot(boxEye(box)) });
    await fly([{ ...camVipRow(box), roof: 1, dur: 1.1 }]);
    arrive('viprow');
  }
  function leaveVip() { return st.stand >= 0 ? goStand(st.stand) : goStadium(); }

  async function chooseChair(c) {
    const ch = sky.chairs[c];
    if (cart.some(x => x.vip && x.vip.chair === c && x.seat !== st.seat)) return ui.toast('That armchair is already in your order');
    if (ch.box !== st.box.id) {                       // an armchair in the box next door
      st.box = sky.boxes[ch.box - 1]; sky.lightOn(st.box);
      ui.ticket.vip('pick', { id: st.box.id, lv: st.box.lv, view: shot(boxEye(st.box)) });
    }
    st.chair = c; paintChairs();
    const view = shot(chairEye(ch));                  // the ticket shows the view from THIS armchair
    if (vip.direct && !vip.ticket) { vip.ticket = true; ui.ticket.showVip({ id: st.box.id, num: ch.num, lv: ch.lv, view }); }
    else ui.ticket.vip('chosen', { num: ch.num, lv: ch.lv, view });
    if (st.level === 'viprow') { await fly([{ ...camSkybox(st.box), roof: 1 }]); arrive('skybox'); }
    else hud();
  }
  async function anotherView() {
    if (st.level === 'skybox') {
      const v = chairEye(sky.chairs[st.chair]);
      await fly([{ ...v, roof: 1 }]);
      setPov(v); arrive('boxview'); applyCam();
      ui.ticket.viewLabel('Back to the box');
    } else if (st.level === 'boxview') {
      await fly([{ ...camSkybox(st.box), roof: 1 }]);
      arrive('skybox');
      ui.ticket.viewLabel('Another view');
    }
  }
  async function goUp() {                             // back up over the park, ticket stays
    st.stand = st.block = -1; boardsOff = false; inspecting = false;
    await fly([orbitView()]);
    vip.offer = false; st.box = null; st.chair = -1; sky.lightOn(null); st.seat = -1;
    arrive('stadium');
  }
  async function confirmVip() {
    if (inspecting && st.seat >= 0 && inCart(st.seat) >= 0) {   // a seat of the order gets its armchair, back to the block
      cart[inCart(st.seat)].vip = { box: st.box.id, lv: st.box.lv, num: sky.chairs[st.chair].num, chair: st.chair };
      ui.ticket.vip('booked'); ui.toast(`Row ${seats[st.seat].row} · Seat ${seats[st.seat].num} upgraded to Skybox ${st.box.id}`);
      return goBlock(seats[st.seat].block);
    }
    if (o.onDirectVip) {
      if (cart.length) return ui.toast('Please finish or clear your current order before choosing a separate skybox ticket.');
      const ch = sky.chairs[st.chair];
      o.onDirectVip({ id: `vip:${st.chair}`, modelSeatId: null, sector: 'А', gate: stands[st.stand].gate,
        block: `Skybox ${st.box.id}`, row: ch.lv + 2, seat: ch.num, priceMinor: vipPrice * 100, currency: 'BGN',
        vip: { box: st.box.id, chair: st.chair, number: ch.num } });
      return;
    }
    ui.ticket.vip('booked'); await goUp();
  }
  async function keepSeat() { if (inspecting) return goBlock(st.block); ui.ticket.booked(); await goUp(); }
  async function backToSeat() {
    ui.ticket.flipSeat(); boardsOff = true;
    await fly([{ ...camSeat(L, st.seat), roof: 1 }], seatPaint(st.seat));
    resetVip();
    arrive('seat');
  }
  const setPov = v => { const d = V(v.target).sub(V(v.eye)).normalize(); pov.yaw = Math.atan2(d.x, d.z); pov.pitch = Math.asin(d.y); };
  async function goPov() {
    if (st.seat < 0) return;
    const v = seatEye(L, st.seat);
    ui.ticket.hide();
    await fly([{ ...v, roof: 1 }], seatPaint(st.seat));
    setPov(v);
    arrive('pov');
    applyCam();
  }
  async function leavePov() {
    await fly([{ ...camSeat(L, st.seat), roof: 1 }], seatPaint(st.seat));
    arrive('seat');
    ui.ticket.show();
  }
  function back() {
    switch (st.level) {
      case 'stand': return goStadium();
      case 'block': return goStand(st.stand);
      case 'seat': return vip.offer ? cancelOffer() : goBlock(st.block);
      case 'viprow': return vip.direct ? leaveVip() : backToSeat();
      case 'skybox': return goVipRow();
      case 'boxview': return anotherView();
      case 'pov': return leavePov();
    }
  }

  // render the view from a camera for the ticket — clean colours, roof on
  function shot(v) {
    const r = roofO, bv = boards.visible; roof.setOpacity(1); boards.visible = true; paint([]);
    const url = snapshot(V(v.eye), V(v.target), v.fov);
    roof.setOpacity(r); boards.visible = bv; repaint();
    return url;
  }

  // ─── picking ────────────────────────────────────────────────────────────
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function castAt(x, y) {
    const rc = canvas.getBoundingClientRect();
    ndc.set(((x - rc.left) / rc.width) * 2 - 1, -((y - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray;
  }
  let lastHit = null;
  function pickBowl(x, y) { const r = castAt(x, y); lastHit = marchBowl(r.origin, r.direction); return locate(L, lastHit); }
  // the glass skybox band: front of the middle tier, between the concourse and its fascia
  const boxAt = u => { u = ((u % 8) + 8) % 8; return sky.boxes.find(b => u >= b.u0 && u < b.u1) || null; };
  // a click on one of the two hospitality floors of the main stand → that floor's box
  const bandBox = () => {
    if (!lastHit || !isA(lastHit.u)) return null;
    const [L1, L2] = VIP_LEVELS, { d, y } = lastHit;
    if (d < L1.front - 0.4 || d > L2.back || y < L1.floor - 0.3) return null;   // floor 1 below is the public bar, not a box
    const lv = y < L1.ceil ? 0 : y < L2.ceil + 0.3 ? 1 : -1;
    return lv < 0 ? null : boxAtLevel(sky.boxes, lastHit.u, lv);
  };
  function pickChair(x, y) {
    castAt(x, y);
    const h = ray.intersectObject(sky.chairMesh)[0];
    return h ? h.instanceId : -1;
  }

  function doHover(x, y) {
    if (st.level === 'fly' || st.level === 'pov' || st.level === 'boxview') return;
    let html = null, ptr = false;
    const prev = JSON.stringify(hv);
    if (st.level === 'viprow' || st.level === 'skybox') {
      hv.chair = pickChair(x, y);
      if (hv.chair >= 0) { html = tipChair(sky.chairs[hv.chair]); ptr = !sky.chairs[hv.chair].taken; }
    } else {
      const loc = pickBowl(x, y), bb = st.level === 'stadium' ? null : bandBox();
      hv.box = bb ? bb.id : -1;
      if (bb) { hv.block = hv.seat = -1; html = tipBox(bb); ptr = freeChairs(bb) > 0; }
      else if (st.level === 'stadium') {
        hv.stand = loc ? loc.stand : -1;
        if (hv.stand >= 0) { html = tipStand(stands[hv.stand]); ptr = stands[hv.stand].free > 0; }
      } else if (st.level === 'stand') {
        hv.block = loc ? loc.block : -1;
        if (hv.block >= 0) { html = tipBlock(blocks[hv.block]); ptr = blocks[hv.block].free > 0; }
      } else {                                    // block / seat
        hv.seat = -1; hv.block = -1;
        if (loc && loc.block === st.block) {
          if (loc.seat >= 0) { hv.seat = loc.seat; html = inCart(loc.seat) >= 0 ? tipPicked(seats[loc.seat]) : tipSeat(seats[loc.seat]); ptr = !seats[loc.seat].sold; }
        } else if (loc) { hv.block = loc.block; html = tipBlock(blocks[loc.block]); ptr = blocks[loc.block].free > 0; }
      }
    }
    if (JSON.stringify(hv) !== prev) repaint();
    canvas.style.cursor = ptr ? 'pointer' : 'default';
    if (html) ui.tip.show(html, x, y); else ui.tip.hide();
  }

  function doClick(x, y, shift) {
    if (st.level === 'fly') return;
    if (st.level === 'viprow' || st.level === 'skybox') {
      const c = pickChair(x, y);
      if (c < 0) return;
      if (sky.chairs[c].taken) return ui.toast('That armchair is taken');
      if (c !== st.chair) chooseChair(c);
      return;
    }
    if (st.level === 'pov' || st.level === 'boxview') return;
    const loc = pickBowl(x, y), bb = st.level === 'stadium' ? null : bandBox();
    if (bb) return freeChairs(bb) ? goVipDirect(bb) : ui.toast(`Skybox ${bb.id} is sold out`);
    if (!loc) return;
    if (st.level === 'stadium') {
      const s = stands[loc.stand];
      return s.free ? goStand(loc.stand) : ui.toast(`${s.label} is sold out`);
    }
    if (st.level === 'stand' || loc.block !== st.block) {
      const b = blocks[loc.block];
      return b.free ? goBlock(loc.block) : ui.toast(`Block ${b.num} is sold out`);
    }
    if (loc.seat < 0) return;
    if (st.level === 'block') return toggleSeat(loc.seat, shift);
    // close up at a seat: the neighbour joins the order and we look at it
    if (seats[loc.seat].sold) return ui.toast(seats[loc.seat].press ? 'Press seat — accredited media only' : 'That seat is taken');
    if (loc.seat !== st.seat) { if (inCart(loc.seat) < 0 && !addSeats([loc.seat])) return; lastPick = loc.seat; inspecting = true; goSeat(loc.seat); }
  }

  // ─── pointer, wheel, keys ───────────────────────────────────────────────
  let down = null, pendingHover = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (down && (e.buttons & 1)) {
      const dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down.moved = true;
      if (!down.moved || st.level === 'fly') return;
      ui.tip.hide();
      if (st.level === 'stadium') {
        orb.theta -= dx * 0.005; orb.phi = clamp(orb.phi - dy * 0.004, 0.02, 1.38);
        const v = orbitView(); eye.copy(V(v.eye)); roofO = v.roof; applyCam();
      } else if (st.level === 'pov' || st.level === 'boxview') {
        pov.yaw -= dx * 0.004; pov.pitch = clamp(pov.pitch + dy * 0.004, -0.9, 0.6); applyCam();
      } else {
        peek.yaw = clamp(peek.yaw - dx * 0.003, -0.45, 0.45); peek.pitch = clamp(peek.pitch - dy * 0.003, -0.5, 0.6); applyCam();
      }
      return;
    }
    pendingHover = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerup', e => {
    const d = down; down = null;
    if (d && !d.moved) doClick(e.clientX, e.clientY, e.shiftKey);
  });
  canvas.addEventListener('pointerleave', () => { ui.tip.hide(); });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (st.level !== 'stadium') return;
    orb.r = clamp(orb.r * (1 + e.deltaY * 0.001), 110, 650);
    const v = orbitView(); eye.copy(V(v.eye)); applyCam();
  }, { passive: false });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' || e.key === 'Backspace') back();
    if (st.level === 'viprow' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) shiftBox(e.key === 'ArrowRight' ? 1 : -1);
  });

  // ─── auto tour (?auto=1, guide Ch.08) ─────────────────────────────────────
  function tipAt(html, worldPt) {
    const p = worldPt.clone().project(camera), rc = canvas.getBoundingClientRect();
    ui.tip.show(html, rc.left + (p.x + 1) / 2 * rc.width, rc.top + (1 - p.y) / 2 * rc.height);
  }
  const centre = list => { const c = new THREE.Vector3(); for (const i of list) c.add(tmp.set(seats[i].x, seats[i].y, seats[i].z)); return c.divideScalar(list.length || 1); };
  async function tour() {
    await sleep(1500);
    const N = 6;
    hv.stand = N; repaint(); tipAt(tipStand(stands[N]), centre(stands[N].seats)); await sleep(1600);
    await goStand(N); await sleep(500);
    const mid = stands[N].blocks.map(b => blocks[b]).filter(b => b.tier === 0);
    const ours = mid.find(b => b.nth === 3) || mid[0];
    for (const b of [mid[1], mid[2], mid[4], ours]) {
      hv.block = b.id; repaint(); tipAt(tipBlock(b), centre(b.seats)); await sleep(b.free ? 650 : 1100);
    }
    await sleep(500); await goBlock(ours.id); await sleep(500);
    const row = ours.rows[9] || ours.rows.find(r => r.length);
    const target = row.map(i => seats[i]).find(s => s.num === 8 && !s.sold) || row.map(i => seats[i]).find(s => !s.sold);
    const taken = row.map(i => seats[i]).find(s => s.sold), free = row.map(i => seats[i]).find(s => !s.sold && s !== target);
    for (const s of [taken, free, target].filter(Boolean)) {
      hv.seat = s.i; repaint(); tipAt(tipSeat(s), tmp.set(s.x, s.y + 0.6, s.z).clone()); await sleep(900);
    }
    ui.tip.hide(); await goSeat(target.i); await sleep(2600);
    offerVip(); await sleep(1800);                                  // 4. Upgrade: it flips
    await goVipRow(); await sleep(700);                             //    Choose your VIP seat
    const mine = sky.chairs.map((c, i) => i).filter(i => sky.chairs[i].box === st.box.id);
    const c5 = mine.find(i => sky.chairs[i].num === 5 && !sky.chairs[i].taken) ?? mine.find(i => !sky.chairs[i].taken);
    const cm = new THREE.Matrix4();
    for (const i of [mine.find(i => sky.chairs[i].taken), c5].filter(i => i !== undefined)) {
      hv.chair = i; paintChairs(); sky.chairMesh.getMatrixAt(i, cm);
      tipAt(tipChair(sky.chairs[i]), new THREE.Vector3().setFromMatrixPosition(cm).add(new THREE.Vector3(0, 1, 0))); await sleep(1100);
    }
    ui.tip.hide(); await chooseChair(c5); await sleep(1500);         // 5. armchair 5
    await anotherView(); await sleep(1800);                          //    Another view
    await confirmVip(); return;                                      //    Confirm ticket, back up over the park
  }
  hud();
  const ready = wantIntro ? playIntro() : Promise.resolve();
  if (!wantIntro) introEl.classList.add('gone');
  if (/[?&]auto=1/.test(location.search)) ready.then(tour);
  const idle = f => (...a) => (st.level === 'fly' ? null : f(...a));   // ignore buttons mid-flight
  return {
    update, back,
    setPricing: pricing => {
      for (const b of blocks) b.price = pricing.sectorMinor[stands[b.stand].sector] / 100;
      stands.forEach((s, i) => {
        const prices = blocks.filter(b => b.stand === i).map(b => b.price);
        if (prices.length) s.priceFrom = Math.min(...prices);
      });
      vipPrice = pricing.vipMinor / 100; ui.setVipPrice(vipPrice); changed();
    },
    selection,
    openBlock: idle(i => Number.isInteger(i) && blocks[i] && !blocks[i].soldOut && blocks[i].free > 0 && goBlock(i)),
    applyUnavailable: ids => {
      for (const id of ids) {
        const match = /^(seat|vip):(\d+)$/.exec(id); if (!match) continue;
        const i = Number(match[2]);
        if (match[1] === 'vip') { if (sky.chairs[i]) sky.chairs[i].taken = true; continue; }
        const s = seats[i]; if (!s || s.sold) continue;
        s.sold = true; blocks[s.block].free--; stands[s.stand].free--; delete blocks[s.block].taken;
      }
      changed();
    },
    busy: () => intro.on || !!leg || st.level === 'fly',     // the camera is moving by itself
    takeDirty: () => { const d = dirty; dirty = false; return d; },
    markDirty: () => { dirty = true; },
    // the recorder (tools/record-intro.mjs) steps the opening flight frame by frame
    introSeek: t => { if (!intro.on) playIntro(); intro.t = t; introFrame(); },
    introLength: () => intro.dur,
    replayIntro: () => (st.level === 'stadium' ? playIntro() : null),   // start animation again (debug / a replay button)
    upgrade: idle(() => st.level === 'seat' && !vip.offer && offerVip()),
    vipGo: idle(() => st.level === 'seat' && vip.offer && goVipRow()),
    backToSeat: idle(() => (st.level === 'seat' && vip.offer ? cancelOffer() : ['viprow', 'skybox', 'boxview'].includes(st.level) && backToSeat())),
    anotherView: idle(() => anotherView()),
    confirm: idle(() => st.chair >= 0 && confirmVip()),
    repick: idle(() => st.level === 'skybox' || st.level === 'boxview' ? goVipRow() : null),
    keep: idle(() => st.level === 'seat' && keepSeat()),
    pov: idle(() => st.level === 'seat' && !vip.offer && goPov()),
    cartRemove: idle(i => { const here = st.level === 'seat' && st.seat === i; removeSeat(i); if (here) goBlock(st.block); }),
    cartInspect: idle(i => { if (inCart(i) < 0 || !['stadium', 'stand', 'block', 'seat'].includes(st.level)) return; inspecting = true; lastPick = i; return goSeat(i); }),
    cartClear: idle(() => { const here = st.level === 'seat' && inspecting; cart.length = 0; lastPick = -1; changed(); if (here) goBlock(st.block); }),
    cartBook: idle(() => ['stadium', 'stand', 'block', 'seat'].includes(st.level) && bookCart()),
    together: idle(n => findTogether(n)),
    vipDirect: idle(() => (st.level === 'stadium' || st.level === 'stand') && goVipDirect(boxNear(st.stand >= 0 ? st.stand + 0.5 : 6.5))),
    shiftBox: idle(d => st.level === 'viprow' && shiftBox(d)),
    close: idle(() => (st.level === 'stadium' ? ui.ticket.hide() : vip.direct ? leaveVip() : st.level === 'seat' ? (vip.offer ? cancelOffer() : goBlock(st.block)) : backToSeat())),
  };
}
