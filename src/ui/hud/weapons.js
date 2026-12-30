// The Weapons menu in play (ctx.equipment.open): what Lad has with him in its three places, and under it the weapons he owns but left behind.
// A click or the confirm key takes one along, or puts one away. What fits is not up to this menu: systems/hands.js. What makes room for the
// chosen one goes where that one was. It opens from the pause menu and from the RPG journal's Bag.
import { ladView } from '../ladView.js';
import { mirror, units } from '../handheld/mirror.js';
import { domNav, hintHTML, registerPanelOpener } from './menunav.js';
import { gearPicture, cutout } from '../handheld/gearPicture.js';
import { ring, inRing } from '../handheld/gear.js';
import { effectText } from '../../play/effects.js';
import { carryEffects } from '../../game/weaponsRecord.js';
import { handsOf } from '../../systems/hands.js';
import { getWeapon } from '../../systems/api.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.wp { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; pointer-events: auto; --hh: veil #2a2140 .45; } .wp * { box-sizing: border-box; } .wp button { border: 0; background: none; padding: 0; cursor: pointer; }
.wp-card { width: min(624u, calc(100vw - 10u)); height: min(338u, calc(100vh - 16u)); display: grid; grid-template-columns: 4fr 9fr; gap: 12u; padding: 13u 14u 15u; --hh: cloth main; }
.wp-lad { position: relative; min-width: 0; min-height: 0; overflow: hidden; --hh: sunk #bfe8f7 10; } .wp-lad canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; touch-action: none; }
.wp-main { min-width: 0; min-height: 0; display: flex; flex-direction: column; } .wp h2 { margin: 2u 0 6u; font-size: 22u; font-weight: 800; } .wp h3 { flex: none; margin: 8u 2u 3u; font-size: 16u; font-weight: 800; }
.wp-with { flex: none; display: grid; grid-template-columns: repeat(3, 1fr); gap: 7u; } .wp-place { min-width: 0; display: flex; flex-direction: column; gap: 3u; font-size: 14u; text-align: center; }
.wp-it { position: relative; height: 78u; padding: 4u 3u 7u !important; font-size: 14u; line-height: 1; display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center; color: #5b3a2b; --hh: card #fffaf0 paper 8; }
.wp-it canvas { width: 48u; height: 48u; } .wp-list .wp-it { height: 72u; } .wp-list .wp-it canvas { width: 44u; height: 44u; } .wp-it.on { --hh: card #ffe8a8 paper 8; } .wp-it.nav-focus { --hh: card #fffaf0 paper 8 | chosen gold 8; } .wp-it.on.nav-focus { --hh: card #ffe8a8 paper 8 | chosen red 8; }
.wp-free { height: 78u; display: grid; place-items: center; padding: 0 6u; font-size: 14u; line-height: 1.1; color: #8f6d5b; --hh: sunk #efe0c2 8; }
.wp-list { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(112u, 1fr)); grid-auto-rows: max-content; gap: 7u; padding: 4u 14u 7u 4u; margin-right: -9u; }
.wp-none { grid-column: 1/-1; padding: 14u 12u; text-align: center; font-size: 15u; line-height: 1.2; color: #8f6d5b; }
.wp-info { flex: none; min-height: 25u; display: flex; flex-wrap: wrap; align-items: center; gap: 4u; padding: 5u 2u 0; font-size: 15u; } .wp-info b { font-size: 16u; font-weight: 800; margin-right: 3u; }
.wp-info i { font-style: normal; padding: 3u 8u 5u; color: #fff; --hh: btn leaf 6; } .wp-info i.hands { --hh: btn violet 6; }
.wp-foot { flex: none; display: flex; align-items: center; gap: 8u; margin-top: 6u; font-size: 14u; } .wp-go { margin-left: auto; height: 29u; padding: 0 18u 4u !important; color: #fff; font-size: 18u; font-weight: 800; --hh: btn leaf 9; } .wp-go.nav-focus { color: #5b3a2b; --hh: btn gold 9; }
`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let cssDone = false;
export function openWeapons({ ctx, eq, onClose }) {
  if (typeof document === 'undefined') return null;
  if (!cssDone) { cssDone = true; document.head.append(el('style', '', units(CSS))); }
  const root = el('div', 'wp'), card = el('div', 'wp-card'), stage = el('div', 'wp-lad'), cv = el('canvas'), main = el('div', 'wp-main'), places = el('div', 'wp-with'), list = el('div', 'wp-list'), info = el('div', 'wp-info'), foot = el('div', 'wp-foot'), hint = el('span'), go = el('button', 'wp-go', 'Done');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Weapons');
  stage.append(cv); foot.append(hint, go); main.append(el('h2', '', 'Weapons'), places, el('h3', '', 'Not with you'), list, info, foot); card.append(stage, main); root.append(card); const drawn = mirror(root);
  (document.getElementById('ui') || document.body).append(root);
  const view = ladView(cv, { from: ctx.player?.model }), rec = () => ctx.settings?.weapons; let nav = null, shut = false;
  const show = (hop) => { view.wear(ctx.wardrobe?.worn || {}, [eq.active, eq.back].filter(Boolean)); if (hop) view.hop(); };
  const spent = (x) => { const most = eq.usesOf(x.id); return most ? { part: Math.min(x.left ?? most, most) / most, text: `${Math.min(x.left ?? most, most)} of ${most} uses left` } : null; }; // drawn as a ring around the picture; the words are for screen readers
  function about(x) {
    const r = getWeapon(x.id); info.replaceChildren(el('b', '', r.label)); if (handsOf(r) === 2) info.append(el('i', 'hands', 'Both hands'));
    const n = eq.ammo(x.id); if (Number.isFinite(n)) info.append(el('i', '', `${n + eq.clip(x.id)} shots`));
    const does = effectText(carryEffects(rec(), x.id)); if (does) for (const t of does.split(', ')) info.append(el('i', '', t[0].toUpperCase() + t.slice(1)));
  }
  function tile(x, with_, click) {
    const r = getWeapon(x.id), b = el('button', 'wp-it' + (with_ ? ' on' : '')), c = el('canvas'); c.width = c.height = 144; b.append(c, el('span', '', r.label)); b.dataset.weapon = x.id; const worn = spent(x); if (worn) { b.dataset.left = worn.part; b.setAttribute('aria-label', `${r.label}, ${worn.text}`); } b.setAttribute('aria-pressed', String(with_));
    gearPicture(r, (img) => { const g = c.getContext('2d'); g.setTransform(3, 0, 0, 3, 0, 0); if (worn) ring(g, 24, 23.5, 46, worn.part); if (img) { cutout(g, img, 24, worn ? 23.5 : 24, worn ? inRing(img, 46) : 46); } else { g.fillStyle = '#' + (+r.color || 0xffd23f).toString(16).padStart(6, '0'); g.beginPath(); g.arc(24, 24, 14, 0, 7); g.fill(); } }, x.look);
    b.onclick = () => { try { if (click()) { show(true); fill(b); } } catch (e) { console.error('[weapons menu]', e); } }; b._look = () => about(x); b.onmouseenter = b._look; return b;
  }
  function fill() {
    const at = [...root.querySelectorAll('.wp-it')].findIndex((b) => b.classList.contains('nav-focus')), top = list.scrollTop, both = eq.active && handsOf(getWeapon(eq.active)) === 2;
    const place = (name, id, free) => { const p = el('div', 'wp-place'); p.append(el('span', '', name), id ? tile({ id, left: eq.usesLeft(id), look: eq.looks.get(id) }, true, () => eq.stow(id)) : el('div', 'wp-free', free)); return p; };
    places.replaceChildren(place(both ? 'Both hands' : 'Right hand', eq.active, 'Nothing'), place('Left hand', eq.left, both ? 'Both hands are full' : 'Nothing'), place('On the back', eq.stowed || eq.back, 'Nothing'));
    list.replaceChildren(...eq.bag.map((x) => tile(x, false, () => eq.take(eq.bag.indexOf(x)))));
    if (!eq.bag.length) list.append(el('div', 'wp-none', eq.ownsMore ? 'Everything is with you. What you find and can\u2019t carry waits here.' : 'Everything is with you.'));
    list.scrollTop = top; const all = [...root.querySelectorAll('.wp-it')], to = all[Math.max(0, Math.min(at, all.length - 1))]; info.replaceChildren(); to?._look(); nav?.focus(to || go);
  }
  const down = (e) => { if (nav?.onKey(e, true)) e.preventDefault(); e.stopImmediatePropagation(); }, up = (e) => { nav?.onKey(e, false); e.stopImmediatePropagation(); };
  function close(silent) { if (shut) return; shut = true; removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); try { nav?.stop(); } catch (e) {} view.stop(); drawn.stop(); root.remove(); if (!silent) onClose?.(); }
  go.onclick = () => close(); root.addEventListener('pointerdown', (e) => { if (e.target === root) close(); }); root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  addEventListener('keydown', down, true); addEventListener('keyup', up, true); fill(); show(false);
  nav = domNav(root, { id: 'weapons', pause: true, immediate: true, selector: '.wp-it, .wp-go', onBack: () => close(), onMove: (e) => e?._look?.() }); nav?.focus(root.querySelector('.wp-it') || go);
  hint.innerHTML = hintHTML([[['up', 'down', 'left', 'right'], 'Look'], ['confirm', 'Choose'], ['back', 'Close']]);
  return { close, el: root };
}
registerPanelOpener('weapons', () => globalThis.app?.world?.ctx?.equipment?.open());
