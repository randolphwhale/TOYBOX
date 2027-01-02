// The list of Warps to travel to (the Exploration pieces): a uiStack modal through domNav, keyboard or mouse. The map: ui/hud/mapPage.js.
import { mirror } from '../handheld/mirror.js';
import { domNav, hintHTML } from '../hud/menunav.js';
import { ensureQuestCss } from './css.js';
import { questIconSVG, hexCss, MV_COLORS } from '../../parts/kit_quest.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function openWarpMenu(ctx, Q, from) {
  ensureQuestCss();
  const list = Q.warpList();
  const back = document.createElement('div'); back.className = 'mvq-back';
  back.innerHTML = `<div class="mvq-warp" role="dialog" aria-label="Warp"><h2>${questIconSVG('warp', 24, hexCss(MV_COLORS.warp))} Warp to...</h2>
    ${list.map((w) => { const r = Q.rooms.find((x) => x.id === Q.markers.find((m) => m.id === w.qid)?.room); return `<button data-w="${esc(w.qid)}"${w === from ? ' disabled' : ''}>${questIconSVG('warp', 18, hexCss(MV_COLORS.warp))}${esc(w.name())}<small>${w === from ? 'you are here' : esc(w.area || r?.area || '')}</small></button>`; }).join('')}
    <button data-x="1">Stay here</button><footer></footer></div>`;
  (document.getElementById('ui') || document.body).appendChild(back); const drawn = mirror(back);
  back.querySelector('footer').innerHTML = hintHTML([[['up', 'down'], 'move'], ['confirm', 'warp'], ['back', 'cancel']]);
  let open = true, nav = null;
  const close = () => { if (!open) return; open = false; nav?.stop(); drawn.stop(); back.remove(); removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); };
  back.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.x) return close(); const w = list.find((x) => x.qid === b.dataset.w); close(); if (w) Q.warpTo(w); });
  const onKey = (e) => { if (open && nav?.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopPropagation(); } };
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  nav = domNav(back, { id: 'quest-warp', pause: true, selector: 'button:not([disabled])', onBack: close, start: () => back.querySelector('button:not([disabled])') });
  return { el: back, close };
}
