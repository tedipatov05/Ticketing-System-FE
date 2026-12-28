// ─── WEAK DEVICES ───────────────────────────────────────────────────────────────
// Every device uses the same layout, materials and lighting, with distance-based seat detail.
// With ?intro=auto a weak device plays the optional opening flight as a recording
// (assets/intro-*.mp4, see src/introvideo.js) while the stadium is built behind it.
//
// Weak = data saver on, a phone with little memory or few cores, or a computer with 2 cores / 2 GB.
//     ?intro=video plays the recording; ?intro=live flies live; default / ?intro=0 skips the flight

function weak() {
  const nav = navigator, ua = nav.userAgent || '';
  const mobile = !!(nav.userAgentData && nav.userAgentData.mobile) || /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(ua)
    || (/Mac/.test(nav.platform || '') && nav.maxTouchPoints > 1);                             // iPadOS says "Macintosh"
  const mem = nav.deviceMemory || 0, cores = nav.hardwareConcurrency || 0;                      // Safari reports neither memory nor exact cores
  if (nav.connection && nav.connection.saveData) return true;
  if (mobile) return (mem && mem <= 3) || (cores && cores <= 4);
  return (mem && mem <= 2) || (cores && cores <= 2);
}

const param = new URLSearchParams(location.search).get('intro');
// Seat selection is the default entry. The original flight remains available
// explicitly, including automatic recorded/live selection with ?intro=auto.
export const Q = { intro: ['live', 'video', 'auto'].includes(param),
  video: param === 'video' || (param === 'auto' && !!weak()) };
