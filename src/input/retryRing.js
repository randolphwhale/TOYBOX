// Wave 1 Controls stream (V1-02). Hold-to-retry feedback: a radial that fills at the bottom centre of the screen while the retry
// key is held (controls.md 4.1 / 8). createRetryRing() -> { set(progress 0..1, dt), dispose() }. Inert without a DOM (node tests).
import { mirror, units } from '../ui/handheld/mirror.js';
import { glyphHTML } from './glyphs.js';

export function createRetryRing() {
  if (typeof document === 'undefined' || !document.body || document.__qaStub) return { set() {}, dispose() {} };
  const st = document.querySelector('style[data-tb="retry-ring"]') || Object.assign(document.createElement('style'), { textContent: units(`
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.tb-retryall{position:fixed;inset:0;z-index:40;pointer-events:none} .tb-retry{position:absolute;left:0;right:0;bottom:48u;width:max-content;margin:0 auto;opacity:0;display:flex;align-items:center;gap:7u;padding:4u 12u 8u 6u;color:#5b3a2b;font-size:16u;transition:opacity .12s;--hh:card #fffaf0 paper 10} .tb-retry.on{opacity:1} .tb-retry .ring{width:24u;height:24u;--hh:ring gold} .tb-retry.done .ring{--hh:ring leaf}`) });
  st.dataset.tb = 'retry-ring'; if (!st.isConnected) document.head.append(st);
  const el = document.createElement('div'); el.className = 'tb-retry';
  el.innerHTML = `<span class="ring"></span><span class="k"></span><span>Hold to retry</span>`;
  const all = document.createElement('div'); all.className = 'tb-retryall'; all.append(el); document.body.append(all); const drawn = mirror(all, { hud: true });
  const ring = el.querySelector('.ring'), k = el.querySelector('.k');
  let shown = false, doneT = 0, last = -1;
  return {
    set(p, dt = 0) {
      if (p > 0.02) {
        if (!shown) { shown = true; k.innerHTML = glyphHTML('respawn', { context: 'global', size: 'inline', noUnboundNote: true }); el.classList.add('on'); el.classList.remove('done'); }
        if (Math.abs(p - last) > 0.005) { last = p; ring.style.setProperty('--hh-v', p.toFixed(2)); }
        if (p >= 0.999) { el.classList.add('done'); doneT = 0.25; }
      } else if (shown) {
        if (last > 0.95 && doneT > 0) { doneT -= dt; ring.style.setProperty('--hh-v', 1); el.classList.add('done'); if (doneT > 0) return; }
        shown = false; last = -1; el.classList.remove('on');
      }
    },
    dispose() { drawn.stop(); all.remove(); },
  };
}
