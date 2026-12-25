// A small display that belongs to one kit or one enemy (a gauge, a counter, a splat), drawn like every other screen of the game.
//   const s = small('tide', CSS, HTML, { z }) -> { root, $: (selector) => element, stop() }, or null without a page
// CSS is laid out in units and written against .sm-<id>; mirror.js draws it. Use this rather than an element with its own look.
import { mirror, units } from './mirror.js';
const styled = new Set();
export function small(id, css, html, { z = 30 } = {}) {
  if (typeof document === 'undefined' || document.__qaStub || !document.body || !document.head) return null;
  if (!styled.has(id)) { styled.add(id); const s = document.createElement('style'); s.dataset.tb = 'sm-' + id; s.textContent = units(`.sm-${id}{position:fixed;inset:0;pointer-events:none;z-index:${z};color:#5b3a2b;font-size:15u}` + css); document.head.append(s); }
  const root = document.createElement('div'); root.className = 'sm-' + id; root.innerHTML = html;
  (document.getElementById('ui') || document.body).append(root); const drawn = mirror(root, { hud: true });
  return { root, drawn, $: (q) => root.querySelector(q), stop() { drawn.stop(); root.remove(); } };
}
