// ─── THE OPENING FLIGHT AS A VIDEO (weak devices) ───────────────────────────────────────────────
// The opening flight over the park is the same camera path as the live one (interaction.js introFrame), recorded frame by
// frame from this very scene at the best quality by tools/record-intro.mjs. A weak phone plays the recording while it builds the
// stadium behind it, and the video ends exactly on the overview the live page opens on, so the hand-over is a short cross-fade.
// Everything after the opening (choosing a stand, a block, a seat) is live 3D on every device.

export function createIntroVideo() {
  const portrait = innerHeight > innerWidth;                  // a phone held upright gets the tall recording (what it would see live)
  const v = document.createElement('video');
  v.id = 'intro-video'; v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto';
  v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.setAttribute('muted', '');
  v.src = `assets/intro-${portrait ? 'p' : 'l'}.mp4`;
  document.body.appendChild(v);

  let over = null; const ended = new Promise(r => { over = r; });
  v.addEventListener('ended', over);
  const skip = () => { try { v.pause(); } catch { /* ignore */ } over(); };
  v.addEventListener('pointerdown', skip);
  const key = () => skip();
  addEventListener('keydown', key);

  return {
    el: v,
    // resolves true when the picture is really moving, false if the browser refuses (no file, autoplay blocked, too slow)
    start() {
      return new Promise(res => {
        const to = setTimeout(() => res(false), 8000), ok = b => { clearTimeout(to); res(b); };
        v.addEventListener('playing', () => ok(true), { once: true });
        v.addEventListener('error', () => ok(false), { once: true });
        const p = v.play(); if (p && p.catch) p.catch(() => ok(false));
      });
    },
    ended,                                                    // the video reached its end, or was skipped
    // fade the video away (the live scene is already drawn under it) and remove it
    finish() {
      removeEventListener('keydown', key);
      v.classList.add('out'); setTimeout(() => v.remove(), 900);
    },
    remove() { removeEventListener('keydown', key); v.remove(); },
  };
}
