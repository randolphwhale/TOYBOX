// The wardrobe in play (ctx.wardrobe.open): Lad on a patch of grass, and his clothes as pictures, one tab per kind and one for outfits.
// A click or E puts a piece on at once; pressing it again takes it off. With `pick` it is a choice between a few outfits instead ("choose
// your class"): each is shown worn and armed, and the choice is made with the big button.
import { ladView, picture } from '../ladView.js';
import { mirror, units } from '../handheld/mirror.js';
import { domNav, hintHTML, registerPanelOpener } from './menunav.js';
import { SLOTS, ownOf, garmentOf, cleanWear } from '../../play/player/ladwear.js';
import { clothesKey } from '../../game/wardrobeRecord.js';
import { effectText } from '../../play/effects.js';
import { getWeapon, getSpell } from '../../systems/api.js';
import { slotIcon } from '../../editor/wardrobe/slotIcons.js';

export const SLOT_NAMES = { outfits: 'Outfits', hat: 'Hats', face: 'Face', neck: 'Neck', top: 'Tops', back: 'Back', hands: 'Hands', bottom: 'Bottoms', legs: 'Socks and tights', shoes: 'Shoes' };
const COLOURS = ['#ff4d4d', '#ff8a3d', '#ffd23f', '#6cd24a', '#2f8f3a', '#2ec4b6', '#7fc8f0', '#4d8dff', '#3a4db0', '#9b6bff', '#ff7ab8', '#fff6e6', '#b9c2cf', '#8a5a2e', '#2a2a3a'];
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.wd { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; pointer-events: auto; --hh: veil #2a2140 .45; } .wd * { box-sizing: border-box; } .wd button { border: 0; background: none; padding: 0; cursor: pointer; }
.wd-card { width: min(624u, calc(100vw - 10u)); height: min(338u, calc(100vh - 16u)); display: grid; grid-template-columns: 5fr 8fr; gap: 12u; padding: 13u 14u 15u; --hh: cloth main; }
.wd-lad { position: relative; min-width: 0; min-height: 0; padding: 0; overflow: hidden; --hh: sunk #bfe8f7 10; } .wd-lad canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; touch-action: none; }
.wd-main { min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.wd h2 { margin: 2u 0 0; font-size: 22u; font-weight: 800; }
.wd-tabs { flex: none; display: flex; gap: 3u; margin: 7u 0 6u; --hh: line; } .wd-tabs button { flex: 1 1 0; min-width: 0; height: 29u; padding: 5u 0 0 !important; display: grid; place-items: center; color: #fff; --hh: tab teal; } .wd-tabs button.on { padding: 0 !important; --hh: tab orange on; } .wd-tabs svg { width: 19u; height: 19u; }
.wd-name { flex: none; font-size: 17u; font-weight: 800; margin: 0 2u 5u; }
.wd-list { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(76u, 1fr)); grid-auto-rows: max-content; gap: 7u; padding: 4u 14u 7u 4u; margin-right: -9u; }
.wd-it { position: relative; padding: 2u 3u 8u !important; font-size: 14u; line-height: 1; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 1u; color: #5b3a2b; --hh: card #fffaf0 paper 8; } .wd-it canvas { width: 100%; aspect-ratio: 1.12; object-fit: cover; }
.wd-it.on { --hh: card #ffe8a8 paper 8; } .wd-it.nav-focus { --hh: card #fffaf0 paper 8 | chosen gold 8; } .wd-it.on.nav-focus { --hh: card #ffe8a8 paper 8 | chosen red 8; }
.wd-none { grid-column: 1/-1; padding: 24u 12u; text-align: center; font-size: 16u; line-height: 1.2; color: #8f6d5b; }
.wd-info { flex: none; min-height: 25u; display: flex; flex-wrap: wrap; align-items: center; gap: 4u; padding: 5u 2u 0; font-size: 15u; } .wd-info b { font-size: 16u; font-weight: 800; margin-right: 3u; }
.wd-info i { font-style: normal; padding: 3u 8u 5u; color: #fff; --hh: btn leaf 6; } .wd-info i.gear { --hh: btn orange 6; } .wd-info i.spell { --hh: btn violet 6; }
.wd-dots { display: flex; flex-wrap: wrap; gap: 3u; margin-left: auto; } .wd-dots button { width: 15u; height: 15u; background: none !important; --hh: badge var(--c); } .wd-dots button.on { --hh: badge var(--c) | chosen ink 8; } .wd-dots button.nav-focus { --hh: badge var(--c) | chosen gold 8; }
.wd-foot { flex: none; display: flex; align-items: center; gap: 8u; margin-top: 6u; font-size: 14u; }
.wd-go { margin-left: auto; height: 29u; padding: 0 18u 4u !important; color: #fff; font-size: 18u; font-weight: 800; white-space: nowrap; --hh: btn leaf 9; } .wd-go.nav-focus { color: #5b3a2b; --hh: btn gold 9; }
.wd.pick .wd-list { grid-template-columns: repeat(auto-fill, minmax(112u, 1fr)); margin-top: 8u; }
`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let cssDone = false;
export function openWardrobe({ ctx, W, pick = null, must = false, chose = null, title = '', onClose }) {
  if (typeof document === 'undefined') return null;
  if (!cssDone) { cssDone = true; document.head.append(el('style', '', units(CSS))); }
  const root = el('div', 'wd' + (pick ? ' pick' : '')), card = el('div', 'wd-card'), stage = el('div', 'wd-lad'), cv = el('canvas'), main = el('div', 'wd-main'), tabs = el('div', 'wd-tabs'), name = el('div', 'wd-name'), list = el('div', 'wd-list'), info = el('div', 'wd-info'), foot = el('div', 'wd-foot'), hint = el('span'), go = el('button', 'wd-go', 'Done');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', pick ? 'Choose an outfit' : 'Wardrobe');
  stage.append(cv); foot.append(hint, go); main.append(el('h2', '', title || (pick ? 'Choose an outfit' : 'Wardrobe')), ...(pick ? [] : [tabs, name]), list, info, foot); card.append(stage, main); root.append(card); const drawn = mirror(root);
  (document.getElementById('ui') || document.body).append(root);
  const who = ctx.player?.model?.who, OWN = ownOf(who), view = ladView(cv, { from: ctx.player?.model }), free = W.rec.from === 'all', busy = (f) => { try { f(); } catch (e) { console.error('[wardrobe menu]', e); } };
  const sound = (n, o) => { try { ctx.audio?.play?.(n, o); } catch (e) {} };
  const outfits = () => pick || W.outfits().filter((o) => o.mine), kinds = ['outfits', ...SLOTS].filter((s) => (s === 'outfits' ? outfits().length : W.rec.from !== 'outfits' && (W.choices(s).length > (OWN[s] ? 1 : 0) || W.gear(s).length)));
  let tab = kinds[0] || 'hat', chosen = pick ? pick[0] : null, nav = null, shut = false;
  const gearNow = () => W.outfits().find((o) => o.id === W.outfit)?.gear;
  const show = (hop) => { chosen ? view.wear(cleanWear(chosen.wear), chosen.gear) : view.wear(W.worn, gearNow()); if (hop) view.hop(); };
  function about(label, does, gear, spells) {
    info.replaceChildren(el('b', '', label)); const text = W.rec.effects ? effectText(does, ctx.game?.healthKind) : ''; if (text) for (const t of text.split(', ')) info.append(el('i', '', t[0].toUpperCase() + t.slice(1)));
    for (const g of gear || []) { const r = getWeapon(g); if (r) info.append(el('i', 'gear', r.label)); } for (const s of spells || []) { const r = getSpell(s); if (r) info.append(el('i', 'spell', r.label)); }
  }
  const tile = (label, on, draw, click, look) => { const b = el('button', 'wd-it' + (on ? ' on' : '')), c = el('canvas'); b.append(c, el('span', '', label)); b.setAttribute('aria-pressed', !!on); list.append(b); draw(c); b.onclick = (e) => { if (pick && on && !e.detail) go.click(); else busy(click); }; b._pick = () => busy(click); b._look = look; b.onmouseenter = look; return b; };
  function fill() {
    const top = list.scrollTop; list.replaceChildren(); info.replaceChildren(); name.textContent = SLOT_NAMES[tab];
    if (pick || tab === 'outfits') {
      const own = !pick && W.rec.from !== 'outfits'; if (own) tile('My own clothes', !W.outfit && !Object.keys(W.worn).length, (c) => picture(c, null, null, null, who), () => { W.wearOutfit(null, { plain: true }); after(); }, () => about('My own clothes'));
      for (const o of outfits()) tile(o.name, pick ? chosen.id === o.id : W.outfit === o.id, (c) => picture(c, cleanWear(o.wear), null, o.gear, who), () => { if (pick) { chosen = o; sound('ui', { pitch: 1.2 }); show(true); fill(); } else { W.wearOutfit(W.outfit === o.id && own ? null : o.id); after(); } }, () => about(o.name, o.effects, o.gear, o.spells));
    } else {
      const rpg = W.gear(tab), geared = rpg.some((g) => g.on), now = W.worn[tab], plain = geared ? undefined : now === undefined ? OWN[tab]?.[0] : now?.[0];
      tile('Nothing', !plain && !geared, (c) => picture(c, { [tab]: null }, tab, null, who), () => { W.wear(tab, OWN[tab] ? null : undefined); after(); }, () => about('Nothing'));
      for (const v of W.choices(tab)) { const g = garmentOf(tab, v), on = plain === v[0], d = W.rec.clothes?.[clothesKey(tab, v)], wearing = on && now ? now : v; tile(g.label, on, (c) => picture(c, { [tab]: wearing }, tab, null, who), () => { W.wear(tab, on ? (OWN[tab] ? null : undefined) : OWN[tab]?.[0] === v[0] && !v[1] ? undefined : v); after(); }, () => about(g.label, d)); }
      for (const g of rpg) { const b = tile(g.label, g.on, (c) => picture(c, { [tab]: g.wear }, tab, null, who), () => { if (g.on) ctx.wearables.off([tab]); else ctx.wearables.wear(g.uid); after(); }, () => { about(g.label, null); for (const t of g.does) info.append(el('i', '', t)); }); if (b) b.querySelector('span').style.color = g.color === '#e8e8ee' ? '' : `color-mix(in srgb, ${g.color} 70%, #1f2440)`; }
      if (free && plain && garmentOf(tab, plain)) { const dots = el('div', 'wd-dots'), cur = now?.[1] ? [].concat(now[1])[0] : null; for (const c of COLOURS) { const b = el('button', c === cur ? 'on' : ''); b.style.setProperty('--c', c); b.title = 'This colour'; b.onclick = () => busy(() => { W.wear(tab, [plain, c]); after(false); }); dots.append(b); } info._dots = dots; } else info._dots = null;
    }
    if (!list.children.length) list.append(el('div', 'wd-none', 'Nothing here yet.')); list.scrollTop = top;
    (list.querySelector('.on') || list.firstElementChild)?._look?.(); if (info._dots) info.append(info._dots);
    go.textContent = pick ? 'Choose ' + chosen.name : 'Done';
  }
  function after(hop = true) { sound('equip', { volume: 0.5 }); show(hop); fill(); }
  function head() { tabs.replaceChildren(...kinds.map((s) => { const b = el('button', s === tab ? 'on' : ''); b.innerHTML = slotIcon(s); b.title = SLOT_NAMES[s]; b.setAttribute('aria-label', SLOT_NAMES[s]); b.onclick = () => turn(s); return b; })); }
  function turn(s) { tab = s; list.scrollTop = 0; head(); fill(); view.turn(s === 'back' ? Math.PI + 0.5 : 0.35); }
  const step = (d) => { if (!pick && kinds.length > 1) { turn(kinds[(kinds.indexOf(tab) + d + kinds.length) % kinds.length]); nav?.focus(list.querySelector('.on') || list.firstElementChild); } };
  const down = (e) => { if (nav?.onKey(e, true)) e.preventDefault(); e.stopImmediatePropagation(); }, up = (e) => { nav?.onKey(e, false); e.stopImmediatePropagation(); };
  function close(silent) {
    if (shut) return; shut = true; removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); try { nav?.stop(); } catch (e) {} view.stop(); drawn.stop(); root.remove();
    if (!silent) onClose?.(chosen && picked ? chosen.id : null);
  }
  let picked = false; go.onclick = () => { if (pick) { picked = true; busy(() => { W.S.own['outfit:' + chosen.id] ??= 1; W.wearOutfit(chosen.id); chose?.(chosen.id); }); sound('equip'); } close(); };
  const back = () => { if (!must) close(); }; root.addEventListener('pointerdown', (e) => { if (e.target === root) back(); }); root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  addEventListener('keydown', down, true); addEventListener('keyup', up, true);
  if (!pick) head(); fill(); show(false);
  nav = domNav(root, { id: 'wardrobe', pause: true, immediate: true, selector: pick ? '.wd-it, .wd-go' : '.wd-it, .wd-go, .wd-dots button', onBack: back, onTab: step, onMove: (e) => { e?._look?.(); if (info._dots && e?._look) info.append(info._dots); if (pick) e?._pick?.(); } });
  nav?.focus(list.querySelector('.on') || list.firstElementChild);
  hint.innerHTML = hintHTML([[['up', 'down', 'left', 'right'], 'Look'], ['confirm', pick ? 'Choose' : 'Wear'], kinds.length > 1 && !pick && [['tabPrev', 'tabNext'], 'Kind'], !must && ['back', 'Close']]);
  return { close, el: root, turn };
}
registerPanelOpener('wardrobe', () => globalThis.app?.world?.ctx?.wardrobe?.open());
