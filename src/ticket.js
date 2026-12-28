// ─── UI: TICKET, TOOLTIP, HUD ───────────────────────────────────────────────
// The ticket (guide Ch.07) is the moment people share: the view from the seat on the
// left, row / seat / gate in the middle, the price on the stub. "Upgrade" flips it
// over to the skybox. Small tickets follow the mouse on stands, blocks and seats.

import { CURRENCY, VIP_PRICE } from './config.js';

const $ = (s, r = document) => r.querySelector(s);

function barcode() {
  let bars = '';
  for (let i = 0; i < 38; i++) bars += `<i style="width:${1 + (i * 7 % 3)}px;opacity:${i % 5 ? 1 : 0.6}"></i>`;
  return `<div class="bc">${bars}</div>`;
}

export function createUI(h) {
  let vipPrice = VIP_PRICE;
  // ─── tooltip that follows the mouse ───────────────────────────────────────
  const tipEl = $('#tip');
  const tip = {
    show(html, x, y) {
      if (tipEl.dataset.h !== html) { tipEl.innerHTML = html; tipEl.dataset.h = html; }
      const w = tipEl.offsetWidth, hh = tipEl.offsetHeight;
      const tx = Math.min(innerWidth - w - 8, Math.max(8, x - w / 2)), ty = y - hh - 22 < 60 ? y + 26 : y - hh - 22;
      tipEl.style.transform = `translate(${tx}px,${ty}px)`;
      tipEl.classList.add('on');
    },
    hide() { tipEl.classList.remove('on'); },
  };

  // ─── HUD breadcrumb + back ───────────────────────────────────────────────
  const crumbsEl = $('#crumbs'), hintEl = $('#hint'), backEl = $('#back-btn');
  let crumbCb = null;
  crumbsEl.addEventListener('click', e => { const a = e.target.closest('[data-l]'); if (a && crumbCb) crumbCb(a.dataset.l); });
  backEl.addEventListener('click', () => h.onBack());
  const vipEl = $('#vip-btn'), prevEl = $('#nav-prev'), nextEl = $('#nav-next');
  vipEl.addEventListener('click', () => h.onVipDirect());
  prevEl.addEventListener('click', () => h.onShift(-1));
  nextEl.addEventListener('click', () => h.onShift(1));
  function hud(crumbs, hint, showBack, opts = {}) {
    vipEl.classList.toggle('vis', !!opts.vip);
    prevEl.classList.toggle('vis', !!opts.nav); nextEl.classList.toggle('vis', !!opts.nav);
    crumbsEl.innerHTML = crumbs.map(([t, l], i) => i < crumbs.length - 1 ? `<a data-l="${l}">${t}</a><em>›</em>` : `<b>${t}</b>`).join('');
    hintEl.textContent = hint;
    backEl.classList.toggle('vis', !!showBack);
  }

  // ─── toast ───────────────────────────────────────────────────────────────
  const toastEl = $('#toast'); let tt = 0;
  function toast(msg, ms = 1800) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('on'), ms); }

  // ─── ticket ──────────────────────────────────────────────────────────────
  const el = $('#ticket'), veil = $('#veil');
  // the veil blurs the stadium behind the ticket whenever it sits in the centre
  const syncVeil = () => veil.classList.toggle('on', !el.hidden && el.classList.contains('in') && !el.classList.contains('docked'));
  veil.addEventListener('click', () => h.onClose());
  let seatData = null, vipOnly = false;
  function render(d) {
    const [avTxt, avCls] = d.avail || ['', ''];
    el.innerHTML = `
    <div class="tk-in">
      ${vipOnly ? '' : `<div class="face front">
        <button class="x" aria-label="close">×</button>
        <div class="view" title="Sit here and look around">${d.view ? `<img src="${d.view}" alt="">` : ''}<div class="tag">Your view</div><div class="eye">👁 Sit here</div></div>
        <div class="body">
          <div class="meta">${d.stand} · ${d.tier}</div>
          <div class="block">Block ${d.block}</div>
          <div class="rsg">
            <div><span>ROW</span><b>${d.row}</b></div><div><span>SEAT</span><b>${d.seat}</b></div><div><span>GATE</span><b>${d.gate}</b></div>
          </div>
          <div class="avail ${avCls}">● ${avTxt} in this block</div>
          <div class="acts"><button class="up" data-a="up">Upgrade · +${vipPrice - d.price > 0 ? vipPrice - d.price : vipPrice} ${CURRENCY}</button><button class="keep">${d.cart ? '← Back to my seats' : 'Keep my seat'}</button></div>
          <div class="booked">✓ Booked · Row ${d.row}, Seat ${d.seat}</div>
        </div>
        <div class="stub"><span>${CURRENCY}</span>${barcode()}<b class="pr">${d.price}</b></div>
      </div>`}
      <div class="face backf">${vipOnly ? '<button class="x" aria-label="close">×</button>' : ''}
        <div class="view vipv"><img alt=""><div class="tag">Your view from the box</div></div>
        <div class="body">
          <div class="meta">VIP · LEVEL 2</div>
          <div class="block">Skybox <span class="bid"></span></div>
          <div class="rsg"><div><span class="vsl">SEATS</span><b class="vs">8</b></div><div><span>ENTRY</span><b>VIP</b></div></div>
          <div class="avail ok vip-hint"></div>
          <div class="acts"></div>
          <div class="booked">✓ Booked · Skybox <span class="bid"></span>, Seat <span class="vsn"></span></div>
        </div>
        <div class="stub"><span>${CURRENCY}</span>${barcode()}<b class="pr">${vipPrice}</b></div>
      </div>
    </div>`;
    el.querySelector('.x').onclick = () => h.onClose();
    el.querySelector('.vipv').onclick = () => h.onAnotherView();     // sit in the armchair and look around
    if (!vipOnly) {
      el.querySelector('.up').onclick = () => h.onUpgrade();
      el.querySelector('.keep').onclick = () => h.onKeep();
      el.querySelector('.front .view').onclick = () => h.onView();
    }
    // back face buttons are re-rendered per VIP stage; one delegated handler
    el.querySelector('.backf .acts').onclick = e => {
      const a = e.target.closest('[data-a]'); if (!a || a.disabled) return;
      ({ go: h.onVipGo, keep2: h.onBackToSeat, view: h.onAnotherView, ok: h.onConfirm, re: h.onRepick })[a.dataset.a]?.();
    };
  }
  // VIP stages, in the order of the guide:
  //   offer  → flipped at the seat: "Choose your VIP seat →"
  //   pick   → at the VIP row, armchairs light up orange under the mouse
  //   chosen → in the skybox: "Another view", "Confirm ticket"
  //   booked → confirmed, back up over the park
  const VIP_ACTS = {
    offer:  '<button class="go" data-a="go">Choose your VIP seat →</button><button class="keep2" data-a="keep2">← Keep my seat</button>',
    pick:   '<button class="keep2" data-a="keep2">← Keep my seat</button>',
    chosen: '<button class="go" data-a="ok">Confirm ticket</button><button class="keep2 vw" data-a="view">Another view</button><button class="keep2" data-a="re">Change</button>',
  };
  const VIP_HINT = {
    offer: 'Padded balcony seating + a glazed lounge',
    pick: 'Pick your armchair — free ones light up orange',
  };

  // ─── cart: the seats of this order ─────────────────────────────────────────
  const cartEl = $('#cart'); let tgN = 2;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cart = {
    set(d) {
      const n = d.items.length;
      cartEl.innerHTML = `
        <div class="ch"><b>Your seats</b><span class="n">${n} / ${d.max}</span>${n ? '<button data-a="clear">Clear</button>' : ''}</div>
        <div class="cl-list">${n ? d.items.map(it => `<div class="ci${it.vip ? ' vip' : ''}" data-i="${it.i}" title="Look at this seat">
            <span class="dot"></span><div class="ci-m"><div class="ci-t">${esc(it.title)}</div><div class="ci-s">${esc(it.vip || it.sub)}</div></div>
            <b>${it.price}</b><button class="rm" data-rm="${it.i}" aria-label="Remove">×</button></div>`).join('')
          : '<div class="empty">Click free seats to add them to your order.<br>Shift-click to select a whole stretch of a row.</div>'}</div>
        ${d.together ? `<div class="tg">Find <button class="st" data-a="m">−</button><span class="tn">${tgN}</span><button class="st" data-a="p">+</button> together<button class="fd" data-a="find">Find</button></div>` : ''}
        ${n ? `<div class="ct"><span>Total</span><b><i>${CURRENCY}</i>${d.total}</b></div><button class="bk" data-a="book">Book ${n} ${n === 1 ? 'seat' : 'seats'}</button>` : ''}`;
    },
    show(on) { cartEl.classList.toggle('on', !!on); },
    max: 6,
  };
  cartEl.addEventListener('click', e => {
    const rm = e.target.closest('[data-rm]'); if (rm) return h.onCartRemove(+rm.dataset.rm);
    const a = e.target.closest('[data-a]');
    if (a) {
      const act = a.dataset.a;
      if (act === 'clear') return h.onCartClear();
      if (act === 'book') return h.onCartBook();
      if (act === 'find') return h.onTogether(tgN);
      tgN = Math.max(2, Math.min(cart.max, tgN + (act === 'p' ? 1 : -1))); const t = cartEl.querySelector('.tn'); if (t) t.textContent = tgN; return;
    }
    const it = e.target.closest('[data-i]'); if (it) h.onCartInspect(+it.dataset.i);
  });

  // ─── order: every ticket on one sheet, one confirmation ─────────────────────
  const orderEl = $('#order');
  const order = {
    show(d) {
      return new Promise(res => {
        orderEl.classList.remove('done');
        orderEl.innerHTML = `<div class="od">
          <div class="oh"><b>Your order</b><span>${d.items.length} ${d.items.length === 1 ? 'ticket' : 'tickets'} · ${esc(d.items[0].sector)}</span></div>
          <div class="ol">${d.items.map(it => `<div class="oc"><div class="im">${it.view ? `<img src="${it.view}" alt="">` : ''}</div>
            <div class="tx"><div class="k">${esc(it.sector)} · Gate ${esc(it.gate)}</div><div class="t">Block ${esc(it.block)}</div><div class="s">Row ${it.row} · Seat ${it.seat}</div>
            ${it.vip ? `<div class="v">★ ${esc(it.vip)}</div>` : ''}<div class="p">${CURRENCY} ${it.price}</div></div></div>`).join('')}</div>
          <div class="of"><div class="tot">Total<b>${CURRENCY} ${d.total}</b></div><button class="bb" data-a="back">← Back to seats</button><button class="ok" data-a="ok">Confirm order</button></div>
          <div class="dn"></div></div>`;
        orderEl.onclick = e => { const a = e.target.closest('[data-a]'); if (a) res(a.dataset.a); else if (e.target === orderEl) res('back'); };
        orderEl.classList.add('on');
      });
    },
    done(n) { orderEl.querySelector('.dn').textContent = `✓ ${n} ${n === 1 ? 'ticket' : 'tickets'} booked`; orderEl.classList.add('done'); },
    close() { orderEl.classList.remove('on'); },
  };
  const ticket = {
    showSeat(d) {
      seatData = d; vipOnly = false; render(d);
      el.className = 'ticket'; el.hidden = false;
      void el.offsetWidth; el.classList.add('in'); syncVeil();
    },
    dock(on) { el.classList.toggle('docked', !!on); syncVeil(); },
    // a VIP ticket chosen straight from the skybox row — no regular seat behind it
    showVip(d) {
      seatData = { vip: true }; vipOnly = true; render({});
      el.className = 'ticket viponly' + (el.classList.contains('docked') ? ' docked' : ''); el.hidden = false;
      void el.offsetWidth; el.classList.add('in'); syncVeil();
      this.vip('chosen', d);
    },
    show() { if (seatData) { el.hidden = false; el.classList.add('in'); syncVeil(); } },
    hide() { el.classList.remove('in'); el.hidden = true; syncVeil(); },
    booked() { el.classList.add('done'); },
    vip(stage, d = {}) {
      if (!seatData) return;
      el.hidden = false; el.classList.add('in');
      if (d.id !== undefined) el.querySelectorAll('.bid').forEach(b => b.textContent = d.id);
      if (d.view) el.querySelector('.vipv img').src = d.view;
      el.querySelector('.vipv .tag').textContent = stage === 'chosen' ? `Your view from armchair ${d.num}` : 'Your view from the box';
      if (stage === 'booked') { el.classList.add('vdone'); return; }
      el.classList.remove('vdone');
      const chosen = stage === 'chosen';
      el.querySelector('.vsl').textContent = chosen ? 'SEAT' : 'SEATS';
      el.querySelector('.vs').textContent = chosen ? d.num : 8;
      if (chosen) el.querySelector('.vsn').textContent = d.num;
      if (d.lv !== undefined) el.querySelector('.backf .meta').textContent = `VIP · FLOOR ${d.lv + 2}`;
      el.querySelector('.vip-hint').textContent = chosen ? `Padded armchair · floor ${(d.lv ?? 0) + 2}, outdoor row` : VIP_HINT[stage];
      el.querySelector('.backf .acts').innerHTML = vipOnly ? VIP_ACTS[stage].replace(/<button[^>]*data-a="keep2"[^>]*>[^<]*<\/button>/, '') : VIP_ACTS[stage];
      el.classList.add('flipped'); syncVeil();
    },
    viewLabel(t) { const b = el.querySelector('.vw'); if (b) b.textContent = t; },
    flipSeat() { el.classList.remove('flipped', 'vdone'); },
  };
  return { setVipPrice: value => { vipPrice = value; }, tip, hud, onCrumb: cb => crumbCb = cb, toast, ticket, cart, order };
}
