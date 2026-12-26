// W3-06 Cards UI: one overlay scaffold for every card screen (binder, packs, duel, shop, trade, starter picker).
// overlay({id, title, sub, c1, c2, inPlay, selector, onClose, onTab, onKey(e, down) -> handled, start, panelClass}) ->
//   { root, pn, hd, body, ft, pills (header right), nav (domNav), close(result), setHint(items), refocus(el), isOpen }
// A uiStack modal through domNav: the cursor is free, the world waits in play (pause), Esc / Backspace = back (onBack or close),
// W/S/A/D + arrows move the keyboard focus over buttons, E / Enter / Space press, Q / R = onTab. Extra keys go to onKey first.
import { mirror } from '../handheld/mirror.js';
import { domNav, hintHTML } from '../hud/menunav.js';
import { ensureCardCss, E, host } from './style.js';

export function overlay(o = {}) {
  ensureCardCss();
  const root = E('div', 'scx'); root.dataset.panel = o.id || 'cards';
  const pn = E('div', 'scx-pn' + (o.panelClass ? ' ' + o.panelClass : '')); root.appendChild(pn);
  if (o.c1) pn.style.setProperty('--hc1', o.c1); if (o.c2) pn.style.setProperty('--hc2', o.c2);
  const hd = E('div', 'scx-hd'); const t = E('b', null, o.title || 'Cards'); const sub = E('span', 'sub', o.sub || ''); const sp = E('span', 'sp'); const pills = E('span', 'pills'); pills.style.display = 'flex'; pills.style.gap = 'calc(var(--u) * 8)';
  const x = E('button', 'scx-x', '\u2715'); x.title = 'Close'; x.dataset.nav = 'x';
  hd.append(t, sub, sp, pills, x);
  const body = E('div', 'scx-bd'); body.style.cssText = 'position:relative;min-height:0;overflow:hidden;display:flex';
  const ft = E('div', 'scx-ft');
  pn.append(hd, body, ft);
  host().appendChild(root); const drawn = mirror(root);
  let open = true, nav = null;
  const api = {
    root, pn, hd, body, ft, pills, title: t, subEl: sub,
    get isOpen() { return open; },
    setHint(items, extra = '') { ft.innerHTML = hintHTML(items) + (extra ? `<span style="margin-left:auto">${extra}</span>` : ''); },
    refocus(el) { if (el && nav) nav.focus(el, true); },
    close(result) {
      if (!open) return; open = false; drawn.stop();
      try { nav?.stop(); } catch (e) {} nav = null;
      globalThis.removeEventListener?.('keydown', onKey, true); globalThis.removeEventListener?.('keyup', onKeyUp, true);
      try { o.onDispose?.(); } catch (e) { console.error(e); }
      root.classList.add('closing'); root.remove();
      try { o.onClose?.(result); } catch (e) { console.error(e); }
    },
    get nav() { return nav; },
  };
  x.onclick = () => (o.onBack ? o.onBack() : api.close());
  const onKey = (e) => {
    if (!open) return;
    let handled = false;
    try { handled = !!o.onKey?.(e, true); } catch (err) { console.error(err); }
    if (!handled && nav?.onKey(e, true)) handled = true;
    if (handled) e.preventDefault();
    e.stopPropagation(); e.stopImmediatePropagation?.();
  };
  const onKeyUp = (e) => { if (!open) return; try { o.onKey?.(e, false); } catch (err) {} nav?.onKey(e, false); e.stopPropagation(); e.stopImmediatePropagation?.(); };
  globalThis.addEventListener?.('keydown', onKey, true); globalThis.addEventListener?.('keyup', onKeyUp, true);
  root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  nav = domNav(root, { id: o.id || 'cards', pause: o.inPlay !== false, selector: o.selector || 'button:not([disabled]),[data-nav]', onBack: () => (o.onBack ? o.onBack() : api.close()), onTab: o.onTab, start: o.start, onMove: o.onMove });
  return api;
}
