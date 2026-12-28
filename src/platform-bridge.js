// Versioned, same-origin boundary between the independent stadium and Angular.
// No network requests, event inventory or payment logic belong in the renderer.
export function createPlatformBridge() {
  const params = new URLSearchParams(location.search);
  if (parent === window || params.get('embed') !== 'platform') return null;
  const channel = params.get('channel');
  if (!channel || !/^[a-zA-Z0-9-]{8,80}$/.test(channel)) return null;
  document.body.classList.add('platform-embed');
  const style = document.createElement('style');
  style.textContent = `.platform-embed #bar{background:none;box-shadow:none;pointer-events:none;justify-content:flex-end}
    .platform-embed #bar>:not(#night-btn){display:none}.platform-embed #night-btn{pointer-events:auto}
    .platform-embed #cart{display:none!important}.platform-embed #hud{top:12px;right:130px;left:12px;max-width:720px}
    .platform-embed #hint{white-space:normal}@media(max-width:700px){.platform-embed #hud{top:55px;right:12px}}`;
  document.head.append(style);
  let ctl, layout, disposeScene, previous = '', directVip = null, lastState = { items: [], busy: true, level: 'fly', block: -1 };
  let pricingConfigured = false;
  const send = (type, payload) => parent.postMessage({ source: 'cska-stadium', version: 1, channel, type, payload }, location.origin);
  const selectionChanged = state => {
    lastState = state;
    if (state.items.length) directVip = null;
    const value = { ...state, items: directVip ? [directVip] : state.items };
    const next = JSON.stringify(value);
    if (next !== previous) { previous = next; send('selection', value); }
  };
  const ready = () => {
    send('ready', { pricingConfigured, blocks: layout.blocks.map((b, i) => ({ index: i, label: b.num, sector: layout.stands[b.stand].sector,
      available: b.free, away: !!b.away, priceMinor: Math.round(b.price * 100) })) });
    previous = ''; selectionChanged(lastState);
  };
  const receive = event => {
    const m = event.data;
    if (event.origin !== location.origin || event.source !== parent || !m || m.source !== 'cska-platform' || m.version !== 1 || m.channel !== channel || !ctl) return;
    const p = m.payload;
    if (m.type === 'hello') return ready();
    if (m.type === 'dispose') { disposeScene(); return; }
    if (m.type === 'pricing' && !pricingConfigured && !ctl.selection().length && !directVip) {
      const amount = v => Number.isInteger(v) && v > 0 && v <= 1000000;
      if (!p || !amount(p.vipMinor) || !['А', 'Б', 'В', 'Г'].every(s => amount(p.sectorMinor?.[s]))) return;
      ctl.setPricing(p); pricingConfigured = true; ready(); return;
    }
    if (m.type === 'unavailable' && Array.isArray(p) && p.length <= 25000 && p.every(id => typeof id === 'string' && /^(seat|vip):\d+$/.test(id))) { ctl.applyUnavailable(p); ready(); return; }
    if (ctl.busy()) return;
    if (m.type === 'block' && Number.isInteger(p)) { directVip = null; ctl.openBlock(p); }
    if (m.type === 'together' && Number.isInteger(p) && p >= 1 && p <= 6) ctl.together(p);
    if (m.type === 'inspect' && Number.isInteger(p)) ctl.cartInspect(p);
    if (m.type === 'remove' && typeof p === 'string') {
      if (directVip?.id === p) { directVip = null; selectionChanged(lastState); }
      else { const item = ctl.selection().find(item => item.id === p); if (item) ctl.cartRemove(item.modelSeatId); }
    }
    if (m.type === 'clear') { directVip = null; ctl.cartClear(); }
  };
  addEventListener('message', receive);
  return {
    selectionChanged,
    checkout: () => send('checkout', null),
    directVip: item => { directVip = item; selectionChanged(lastState); send('checkout', null); },
    attach(controller, L, dispose) { ctl = controller; layout = L; disposeScene = dispose; ready(); },
    dispose() { removeEventListener('message', receive); style.remove(); },
  };
}
