// ─── QUALITY TIERS ──────────────────────────────────────────────────────────────
// One place that decides how heavy the scene is, so an old phone gets a lighter stadium instead of a frozen page.
// Chosen automatically (phone? how much memory / how many cores?) and overridable:
//     ?quality=low | mid | high      (also remembered by the ⚙ button in the top bar)
// What a tier controls:
//   ratio      highest render resolution (1 = one pixel per CSS pixel); the page scales it down by itself when frames are slow
//   aa         anti-aliasing (MSAA)
//   shadow     size of the sun shadow map, 0 = no shadows at all;  soft = smooth shadow edges (costlier)
//   env        reflection map for glass / steel / louvres (needs PMREM, costs load time and memory)
//   seatLod    seats nearer than this (metres) use the detailed 26-triangle model, farther ones a 6-triangle one
//   park       tree detail (see park.js): crown detail, lumps per crown, forest radius and spacing, trunk sides
//   fps        0 = as fast as the screen, otherwise the highest frame rate while the camera moves
//   hemi       sky light level, a bit higher without a reflection map so steel does not look dark

export const TIERS = {
  high: { ratio: 1.5,  aa: true,  shadow: 4096, soft: true,  env: true,  seatLod: 120, aniso: 8, fps: 0,  hemi: 0.45, park: { detail: 1, lumps: 'full', rmax: 600, sp: 7.5, trunk: 7 } },
  mid:  { ratio: 1.25, aa: true,  shadow: 2048, soft: false, env: true,  seatLod: 40,  aniso: 4, fps: 0,  hemi: 0.45, park: { detail: 0, lumps: 'ring', rmax: 520, sp: 7.5, trunk: 5 } },
  low:  { ratio: 1,    aa: false, shadow: 0,    soft: false, env: false, seatLod: 22,  aniso: 1, fps: 30, hemi: 0.95, park: { detail: 0, lumps: 'min',  rmax: 420, sp: 9,   trunk: 4 } },
};
const ORDER = ['low', 'mid', 'high'];
const KEY = 'stadium.quality';

export function detectTier() {
  const url = new URLSearchParams(location.search).get('quality');
  if (TIERS[url]) return { name: url, why: 'URL' };
  let saved = null; try { saved = localStorage.getItem(KEY); } catch { /* private mode */ }
  if (TIERS[saved]) return { name: saved, why: 'your choice' };

  const ua = navigator.userAgent || '';
  const mobile = !!(navigator.userAgentData && navigator.userAgentData.mobile) || /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(ua)
    || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);                 // iPadOS says "Macintosh"
  const mem = navigator.deviceMemory || 0, cores = navigator.hardwareConcurrency || 0;           // Safari reports neither memory nor exact cores
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  if (saveData) return { name: 'low', why: 'data saver' };
  if (mobile) return { name: (mem && mem <= 3) || (cores && cores <= 4) ? 'low' : 'mid', why: 'phone' };
  if ((mem && mem <= 2) || (cores && cores <= 2)) return { name: 'low', why: 'weak computer' };
  return { name: 'high', why: 'computer' };
}

const picked = detectTier();
export const Q = { name: picked.name, why: picked.why, ...TIERS[picked.name] };

export const nextTier = name => ORDER[(ORDER.indexOf(name) + 1) % ORDER.length];
export function rememberTier(name) { try { localStorage.setItem(KEY, name); } catch { /* ignore */ } }
