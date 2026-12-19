// Wave 1 Controls stream (V1-02). Hold-to-retry feedback: a radial that fills at the bottom centre of the screen while the retry
// key is held (controls.md 4.1 / 8). createRetryRing() -> { set(progress 0..1, dt), dispose() }. Inert without a DOM (node tests).
import { glyphHTML } from './glyphs.js';

export function createRetryRing() {
  if (typeof document === 'undefined' || !document.body || document.__qaStub) return { set() {}, dispose() {} };
  const st = document.querySelector('style[data-tb="retry-ring"]') || Object.assign(document.createElement('style'), { textContent: `
.tb-retry { position: fixed; left: 50%; bottom: 96px; transform: translateX(-50%) scale(0.85); z-index: 40; pointer-events: none; opacity: 0;
  display: flex; align-items: center; gap: 10px; padding: 8px 14px 8px 8px; border-radius: 999px; background: rgba(42,50,82,0.82); color: #fff;
  font: 900 14px var(--font, system-ui); transition: opacity .12s, transform .12s cubic-bezier(.3,1.6,.5,1); box-shadow: 0 6px 20px rgba(0,0,0,.25); }
.tb-retry.on { opacity: 1; transform: translateX(-50%) scale(1); }
.tb-retry svg { display: block; }
.tb-retry .arc { transition: stroke-dashoffset .05s linear; }
.tb-retry.done { background: rgba(52,199,104,0.92); }` });
  st.dataset.tb = 'retry-ring'; if (!st.isConnected) document.head.append(st);
  const C = 2 * Math.PI * 15;
  const el = document.createElement('div'); el.className = 'tb-retry';
  el.innerHTML = `<svg width="38" height="38" viewBox="0 0 38 38"><circle cx="19" cy="19" r="15" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="5"/>
<circle class="arc" cx="19" cy="19" r="15" fill="none" stroke="#ffc61a" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 19 19)"/></svg>
<span class="k"></span><span>Hold to retry</span>`;
  document.body.append(el);
  const arc = el.querySelector('.arc'), k = el.querySelector('.k');
  let shown = false, doneT = 0, last = -1;
  return {
    set(p, dt = 0) {
      if (p > 0.02) {
        if (!shown) { shown = true; k.innerHTML = glyphHTML('respawn', { context: 'global', size: 'inline', noUnboundNote: true }); el.classList.add('on'); el.classList.remove('done'); }
        if (Math.abs(p - last) > 0.005) { last = p; arc.setAttribute('stroke-dashoffset', String(C * (1 - p))); }
        if (p >= 0.999) { el.classList.add('done'); doneT = 0.25; }
      } else if (shown) {
        if (last > 0.95 && doneT > 0) { doneT -= dt; arc.setAttribute('stroke-dashoffset', '0'); el.classList.add('done'); if (doneT > 0) return; }
        shown = false; last = -1; el.classList.remove('on');
      }
    },
    dispose() { el.remove(); },
  };
}
