// The wardrobe in play (ctx.wardrobe.open): Lad on a patch of grass, and his clothes as pictures, one tab per kind and one for outfits.
// A click or E puts a piece on at once; pressing it again takes it off. With `pick` it is a choice between a few outfits instead ("choose
// your class"): each is shown worn and armed, and the choice is made with the big button.
import { ladView, picture } from '../ladView.js';
import { domNav, hintHTML, registerPanelOpener } from './menunav.js';
import { WARDROBE } from '../../successor/models/wardrobe/index.js';
import { SLOTS, OWN, cleanWear } from '../../play/player/ladwear.js';
import { clothesKey } from '../../game/wardrobeRecord.js';
import { effectText } from '../../play/effects.js';
import { getWeapon, getSpell } from '../../systems/api.js';
import { slotIcon } from '../../editor/wardrobe/slotIcons.js';

export const SLOT_NAMES = { outfits: 'Outfits', hat: 'Hats', face: 'Face', neck: 'Neck', top: 'Tops', back: 'Back', hands: 'Hands', bottom: 'Bottoms', shoes: 'Shoes' };
const COLOURS = ['#ff4d4d', '#ff8a3d', '#ffd23f', '#6cd24a', '#2f8f3a', '#2ec4b6', '#7fc8f0', '#4d8dff', '#3a4db0', '#9b6bff', '#ff7ab8', '#fff6e6', '#b9c2cf', '#8a5a2e', '#2a2a3a'];
const CSS = `
.wd { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(20,30,60,.42); pointer-events: auto; font-family: var(--font); color: var(--ink); animation: tbFade .15s; }
.wd-card { width: min(1040px, calc(100vw - 32px)); height: min(640px, calc(100vh - 32px)); display: grid; grid-template-columns: minmax(240px, 5fr) 7fr; border-radius: 30px; overflow: hidden; background: #fffdf6; box-shadow: 0 0 0 6px #fff, 0 14px 0 6px rgba(20,30,60,.22); animation: wdIn .28s cubic-bezier(.3,1.5,.5,1); }
@keyframes wdIn { from { transform: translateY(26px) scale(.96); opacity: 0; } }
.wd-lad { position: relative; min-width: 0; min-height: 0; background: radial-gradient(circle at 50% 42%, #e9fbff 0 26%, #bfeaff 60%, #8fd6fb 100%); }
.wd-lad canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; touch-action: none; }
.wd-main { min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: 18px 20px 14px; }
.wd h2 { margin: 0; font: 900 26px/1.1 var(--font); }
.wd-tabs { flex: none; display: flex; gap: 6px; margin: 12px 0 10px; }
.wd-tabs button { flex: 1 1 0; min-width: 0; max-width: 66px; height: 50px; border: 0; border-radius: 16px; display: grid; place-items: center; background: #f0ead8; color: #8a7b58; cursor: pointer; transition: transform .12s; }
.wd-tabs button:hover { transform: translateY(-2px); }
.wd-tabs button.on { background: #ff8a3d; color: #fff; box-shadow: 0 4px 0 #d9651c; }
.wd-tabs svg { width: 27px; height: 27px; }
.wd-name { flex: none; font: 900 17px var(--font); margin: 0 2px 8px; }
.wd-list { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); grid-auto-rows: max-content; gap: 12px; padding: 5px 6px 12px 5px; scrollbar-width: thin; }
.wd-it { position: relative; border: 0; padding: 0 6px 9px; border-radius: 20px; background: #fff; box-shadow: 0 0 0 3px #efe6cd, 0 4px 0 3px #e2d7b8; cursor: pointer; font: 800 13.5px/1.15 var(--font); color: var(--ink); display: flex; flex-direction: column; align-items: center; gap: 2px; }
.wd-it canvas { width: 100%; aspect-ratio: 1; }
.wd-it.on { background: #fff3d6; box-shadow: 0 0 0 3px #ff8a3d, 0 4px 0 3px #d9651c; }
.wd-it.on::after { content: ''; position: absolute; top: 8px; right: 8px; width: 24px; height: 24px; border-radius: 50%; background: #ff8a3d url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 12.5 4 4 8-9'/%3E%3C/svg%3E") center/18px no-repeat; }
.wd-none { grid-column: 1/-1; padding: 40px 20px; text-align: center; font: 700 16px/1.4 var(--font); color: var(--ink2); }
.wd-info { flex: none; min-height: 40px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 2px 0; font: 700 14px/1.35 var(--font); color: var(--ink2); }
.wd-info b { color: var(--ink); font-weight: 900; margin-right: 2px; }
.wd-info i { font-style: normal; font-weight: 800; padding: 4px 11px; border-radius: 13px; background: #e2f5d3; color: #2f6a1d; }
.wd-info i.gear { background: #ffe5cf; color: #92430c; }
.wd-info i.spell { background: #ece3ff; color: #5a35a8; }
.wd-dots { display: flex; flex-wrap: wrap; gap: 6px; margin-left: auto; }
.wd-dots button { width: 24px; height: 24px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 2px #e2d7b8; cursor: pointer; padding: 0; }
.wd-dots button.on { box-shadow: 0 0 0 3px var(--ink); }
.wd-foot { flex: none; display: flex; align-items: center; gap: 12px; margin-top: 10px; font: 700 13px var(--font); color: var(--ink2); }
.wd-go { margin-left: auto; height: 48px; padding: 0 26px; border: 0; border-radius: 24px; background: #34c768; color: #fff; font: 900 18px var(--font); box-shadow: 0 5px 0 #23a052; cursor: pointer; white-space: nowrap; }
.wd-go:active { transform: translateY(3px); box-shadow: 0 2px 0 #23a052; }
.wd.pick .wd-list { grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); margin-top: 14px; }
@media (max-width: 720px) { .wd-card { grid-template-columns: 1fr; grid-template-rows: 38% 1fr; } .wd h2 { font-size: 21px; } }
`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let cssDone = false;
export function openWardrobe({ ctx, W, pick = null, must = false, chose = null, title = '', onClose }) {
  if (typeof document === 'undefined') return null;
  if (!cssDone) { cssDone = true; document.head.append(el('style', '', CSS)); }
  const root = el('div', 'wd' + (pick ? ' pick' : '')), card = el('div', 'wd-card'), stage = el('div', 'wd-lad'), cv = el('canvas'), main = el('div', 'wd-main'), tabs = el('div', 'wd-tabs'), name = el('div', 'wd-name'), list = el('div', 'wd-list'), info = el('div', 'wd-info'), foot = el('div', 'wd-foot'), hint = el('span'), go = el('button', 'wd-go', 'Done');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', pick ? 'Choose an outfit' : 'Wardrobe');
  stage.append(cv); foot.append(hint, go); main.append(el('h2', '', title || (pick ? 'Choose an outfit' : 'Wardrobe')), ...(pick ? [] : [tabs, name]), list, info, foot); card.append(stage, main); root.append(card);
  (document.getElementById('ui') || document.body).append(root);
  const who = ctx.player?.model?.who, view = ladView(cv, { from: ctx.player?.model }), free = W.rec.from === 'all', busy = (f) => { try { f(); } catch (e) { console.error('[wardrobe menu]', e); } };
  const sound = (n, o) => { try { ctx.audio?.play?.(n, o); } catch (e) {} };
  const outfits = () => pick || W.outfits().filter((o) => o.mine), kinds = ['outfits', ...SLOTS].filter((s) => (s === 'outfits' ? outfits().length : W.rec.from !== 'outfits' && (W.choices(s).length > (OWN[s] ? 1 : 0) || W.gear(s).length)));
  let tab = kinds[0] || 'hat', chosen = pick ? pick[0] : null, nav = null, shut = false;
  const gearNow = () => W.outfits().find((o) => o.id === W.outfit)?.gear;
  const show = (hop) => { chosen ? view.wear(cleanWear(chosen.wear), chosen.gear) : view.wear(W.worn, gearNow()); if (hop) view.hop(); };
  function about(label, does, gear, spells) {
    info.replaceChildren(el('b', '', label)); const text = W.rec.effects ? effectText(does) : ''; if (text) for (const t of text.split(', ')) info.append(el('i', '', t[0].toUpperCase() + t.slice(1)));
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
      for (const v of W.choices(tab)) { const g = WARDROBE[tab][v[0]], on = plain === v[0], d = W.rec.clothes?.[clothesKey(tab, v)], wearing = on && now ? now : v; tile(g.label, on, (c) => picture(c, { [tab]: wearing }, tab, null, who), () => { W.wear(tab, on ? (OWN[tab] ? null : undefined) : OWN[tab]?.[0] === v[0] && !v[1] ? undefined : v); after(); }, () => about(g.label, d)); }
      for (const g of rpg) { const b = tile(g.label, g.on, (c) => picture(c, { [tab]: g.wear }, tab, null, who), () => { if (g.on) ctx.wearables.off([tab]); else ctx.wearables.wear(g.uid); after(); }, () => { about(g.label, null); for (const t of g.does) info.append(el('i', '', t)); }); if (b) b.querySelector('span').style.color = g.color === '#e8e8ee' ? '' : `color-mix(in srgb, ${g.color} 70%, #1f2440)`; }
      if (free && plain && WARDROBE[tab][plain]) { const dots = el('div', 'wd-dots'), cur = now?.[1] ? [].concat(now[1])[0] : null; for (const c of COLOURS) { const b = el('button', c === cur ? 'on' : ''); b.style.background = c; b.title = 'This colour'; b.onclick = () => busy(() => { W.wear(tab, [plain, c]); after(false); }); dots.append(b); } info._dots = dots; } else info._dots = null;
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
    if (shut) return; shut = true; removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); try { nav?.stop(); } catch (e) {} view.stop(); root.remove();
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
