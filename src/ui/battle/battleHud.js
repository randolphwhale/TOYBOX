// W3-05 battle UI (docs/design/battle.md 16.3). One DOM overlay under #ui, driven by src/kits/battle/world/service.js.
// Keyboard only or keyboard + mouse: every control is a button navigated by the shared domNav (src/ui/hud/menunav.js: arrows /
// WASD move, confirm / back from the bindings, tap = 1 step, held repeat timed by MenuNav), hover focuses, click picks. Number keys
// 1-6 quick-pick the visible cards (moves 1-4, party 1-6). The panel is a uiStack modal while a question is open (cursor free,
// Esc = Back to the previous menu, play input neutral).
//
// createBattleHud() -> hud
//   hud.open({ wild, title }) / hud.close()
//   hud.update(view)        nameplates (name, level, type chips, HP bar + numbers for your pet, status, tags, stat arrows), party
//                           pips, field strip (sky / ground / hazards / screens), befriend hearts, turn counter
//   hud.log(text, kind?)    message log (last 3 lines; Tab-free: the full log scrolls in the expanded box)
//   hud.ask(spec) -> Promise<answer>   menus: spec.kind 'main' | 'replace' | 'learn' | 'confirm' | 'pick' (see service.js)
//   hud.float(pt, text, color, big?)   damage / heal numbers at a screen point;  hud.stamp(text, color)  "Strong!" stamp
//   hud.banner(title, sub, color, seconds);  hud.wipe(on) -> Promise (iris wipe);  hud.busy(on) (dims the menu while a turn plays)
import { domNav, hintHTML } from '../hud/menunav.js';
import { TYPE_LOOK, typeLook, statusLook, hex, CAT_LOOK, STAT_NAMES } from '../../kits/battle/world/look.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
.btl { --panel: clamp(244px, 36vh, 282px); position: absolute; inset: 0; pointer-events: none; font-family: var(--font); color: #2a3252; }
.btl.off { display: none; }
/* Keep the exploration HUD attached, but out of the battle's reading and
   pointer order. Selecting a move and a Journal entry cannot share a key. */
#ui:has(>.btl:not(.off))>:is(.hud,.rpg-hud) { display:none !important; }
.btl{z-index:14}
.btl-wipe { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 50% 50%, transparent var(--r, 150%), #111428 calc(var(--r, 150%) + 2%)); z-index: 5; }
.btl-plate { position: absolute; width: 300px; padding: 9px 12px 10px; border-radius: 16px; background: rgba(255,255,255,.95); box-shadow: 0 6px 0 rgba(20,24,48,.18), 0 10px 24px rgba(20,24,48,.18); }
.btl-plate.foe { top: 18px; left: 18px; } .btl-plate.me { right: 18px; bottom: calc(var(--panel) + 28px); }
.btl-plate .nm { display: flex; align-items: baseline; gap: 6px; font: 900 18px var(--font); white-space: nowrap; overflow: hidden; }
.btl-plate .nm b { overflow: hidden; text-overflow: ellipsis; } .btl-plate .nm i { margin-left: auto; font: 800 13px var(--font); font-style: normal; color: #5b6488; }
.btl-plate .chips { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0 5px; min-height: 18px; }
.btl-chip { display: inline-flex; align-items: center; gap: 3px; padding: 1px 7px; border-radius: 9px; font: 800 11px/16px var(--font); color: #fff; text-shadow: 0 1px 0 rgba(0,0,0,.25); }
.btl-chip.lt { color: #2a3252; text-shadow: none; }
.btl-chip.st { border: 2px solid currentColor; background: #fff !important; text-shadow: none; }
.btl-chip.tag { background: #eef1fa; color: #2a3252; text-shadow: none; }
.btl-hp { position: relative; height: 12px; border-radius: 7px; background: #e3e8f5; overflow: hidden; box-shadow: inset 0 1px 2px rgba(0,0,0,.15); }
.btl-hp > s { position: absolute; inset: 0 auto 0 0; background: #ffd0d0; transition: width .8s ease .25s; } .btl-hp > u { position: absolute; inset: 0 auto 0 0; background: #34c768; transition: width .35s ease, background .3s; }
.btl-hp.mid > u { background: #ffc61a; } .btl-hp.low > u { background: #ff4d4d; }
.btl-hpn { margin-top: 3px; font: 800 12px var(--font); color: #5b6488; display: flex; justify-content: space-between; }
.btl-pips { display: flex; gap: 4px; } .btl-pips span { width: 10px; height: 10px; border-radius: 50%; background: #34c768; box-shadow: inset 0 -2px 0 rgba(0,0,0,.18); } .btl-pips span.ko { background: #c4c9d8; } .btl-pips span.hurt { background: #ffc61a; } .btl-pips span.none { background: transparent; border: 2px dashed #c4c9d8; width: 6px; height: 6px; }
.btl-stages { font: 800 11px var(--font); color: #5b6488; min-height: 14px; } .btl-stages em { font-style: normal; color: #2f9a4a; margin-right: 6px; } .btl-stages em.dn { color: #d04040; }
.btl-hearts { margin-top: 4px; font: 900 14px var(--font); color: #ff5f8f; letter-spacing: 2px; } .btl-hearts small { font: 800 11px var(--font); color: #8f97b8; letter-spacing: 0; margin-left: 4px; }
.btl-field { position: absolute; top: 16px; left: 50%; transform: translateX(-50%); display: flex; gap: 6px; align-items: center; padding: 5px 10px; border-radius: 12px; background: rgba(255,255,255,.88); font: 800 12px var(--font); color: #5b6488; box-shadow: 0 3px 0 rgba(20,24,48,.12); }
.btl-field:empty { display: none; } .btl-field .sep { width: 1px; height: 16px; background: #d5dbea; }
.btl-bottom { position: absolute; left: 18px; right: 18px; bottom: 16px; height: var(--panel); display: flex; gap: 14px; }
.btl-log { min-width: 0; flex: 1 1 48%; border-radius: 18px; background: rgba(255,255,255,.95); padding: 14px 18px; font: 800 17px/1.45 var(--font); color: #2a3252; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; box-shadow: 0 6px 0 rgba(20,24,48,.18); }
.btl-log p { margin: 0; opacity: .5; transition: opacity .2s; } .btl-log p:last-child { opacity: 1; } .btl-log p:nth-last-child(2) { opacity: .75; }
.btl-log p.good { color: #23944a; } .btl-log p.bad { color: #c83a3a; } .btl-log p.big { font-size: 19px; color: #7a3ad0; }
.btl-menu { min-width: 0; flex: 0 0 52%; position: relative; border-radius: 18px; background: rgba(255,255,255,.97); padding: 10px; box-shadow: 0 6px 0 rgba(20,24,48,.18); pointer-events: auto; display: flex; flex-direction: column; }
.btl-menu.busy { opacity: .55; pointer-events: none; }
.btl-menu h3 { margin: 0 4px 6px; font: 900 13px var(--font); color: #8f97b8; text-transform: uppercase; letter-spacing: .8px; display: flex; justify-content: space-between; }
.btl-grid { overflow-y: auto; padding: 4px; grid-auto-rows: minmax(min-content, 1fr); display: grid; gap: 7px; flex: 1; min-height: 0; } .btl-grid.g2 { grid-template-columns: repeat(2,minmax(0,1fr)); } .btl-grid.g3 { grid-template-columns: repeat(3,minmax(0,1fr)); } .btl-grid.list { grid-template-columns: 1fr; overflow-y: auto; }
.btl-b { position: relative; border: 0; border-radius: 13px; min-width: 0; white-space: normal; overflow-wrap: anywhere; padding: 6px 22px 6px 10px; font: 900 17px var(--font); color: #2a3252; background: #eef1fa; cursor: pointer; text-align: left; box-shadow: 0 3px 0 rgba(20,24,48,.14); display: flex; flex-direction: column; justify-content: center; gap: 2px; min-height: 44px; outline: none; }
.btl-b:hover, .btl-b.tb-navfocus { box-shadow: 0 0 0 3px #4d8dff, 0 3px 0 rgba(20,24,48,.14); }
.btl-b[disabled] { opacity: .45; cursor: default; }
.btl-b small { font: 700 11.5px/1.25 var(--font); color: #5b6488; } .btl-b .k { position: absolute; top: 6px; right: 8px; font: 800 10px var(--font); color: #8f97b8; }
.btl-b.main { font-size: 20px; align-items: flex-start; } .btl-b.main.slim { grid-column: 1 / -1; min-height: 30px; padding: 4px 10px; font-size: 15px; flex-direction: row; align-items: center; gap: 8px; } .btl-b.main.fight { background: #ffe3dc; } .btl-b.main.bag { background: #fff2c8; } .btl-b.main.party { background: #dcf3e2; } .btl-b.main.run { background: #e3e8f5; } .btl-b.main.friend { background: #ffe0ee; }
.btl-mv { border-left: 7px solid var(--tc, #999); padding-left: 10px; }
.btl-mv .row { display: flex; flex-wrap: wrap; max-width: 100%; gap: 6px; align-items: center; font: 800 11.5px var(--font); color: #5b6488; } .btl-mv .row b { color: #2a3252; }
.btl-mv .eff { font: 900 11px var(--font); padding: 0 6px; border-radius: 6px; } .eff.strong { background: #2fbf5b; color: #fff; } .eff.weak { background: #ffb02e; color: #fff; } .eff.none { background: #8a8fa8; color: #fff; }
.btl-mon { display: flex; flex-direction: row; align-items: center; gap: 8px; } .btl-mon .dot { width: 30px; height: 30px; border-radius: 50%; flex: none; box-shadow: inset 0 -3px 0 rgba(0,0,0,.2); }
.btl-mon .col { flex: 1; min-width: 0; } .btl-mon .col > div { display: flex; justify-content: space-between; } .btl-mon .btl-hp { height: 7px; margin-top: 3px; }
.btl-hint { flex-wrap: wrap; margin-top: 6px; font: 700 12px var(--font); color: #8f97b8; display: flex; justify-content: space-between; gap: 6px; }
.btl-info { margin: 0 4px 6px; font: 700 12.5px/1.35 var(--font); color: #5b6488; min-height: 34px; }
.btl-menu h3, .btl-hint, .btl-info { flex-shrink: 0; }
.btl-info { max-height: 5.4em; overflow-y: auto; }
.btl-b .k { color: #485272; background: #ffffffa6; border-radius: 5px; padding: 1px 4px; right: 5px; }
.btl-b.main.slim { padding-right: 24px; }
@media(max-width: 1000px), (max-height: 650px) {
  .btl { --panel: min(266px, 48vh); }
  .btl-bottom { left: 10px; right: 10px; gap: 8px; }
  .btl-menu { flex-basis: 61%; padding: 8px; }
  .btl-log { padding: 10px; font-size: 14px; }
  .btl-b, .btl-b.main { font-size: 15px; }
  .btl-grid { gap: 6px; }
  .btl-mv { padding-block: 4px; padding-left: 7px; }
  .btl-mv .row { row-gap: 2px; }
  .btl-info { margin-bottom: 3px; }
  .btl-plate { width: min(280px,43vw); }
}
@media(max-width: 650px) {
  .btl { --panel: min(330px, 55vh); }
  .btl-bottom { flex-direction: column; }
  .btl-menu { flex: 1; min-height: 0; }
  .btl-log { flex: 0 0 52px; padding: 5px 10px; }
  .btl-plate .nm { font-size: 14px; }
}
.btl-float { position: absolute; transform: translate(-50%, -50%); font: 900 26px var(--font); color: #fff; -webkit-text-stroke: 1.5px rgba(30,20,40,.65); text-shadow: 0 3px 0 rgba(0,0,0,.25); animation: btlFloat 1s ease-out forwards; pointer-events: none; white-space: nowrap; }
.btl-float.big { font-size: 34px; }
@keyframes btlFloat { 0% { opacity: 0; transform: translate(-50%, -20%) scale(.6); } 15% { opacity: 1; transform: translate(-50%, -60%) scale(1.15); } 100% { opacity: 0; transform: translate(-50%, -170%) scale(1); } }
.btl-stamp { position: absolute; left: 50%; top: 38%; transform: translate(-50%, -50%) rotate(-8deg); font: 900 54px var(--font); color: #fff; -webkit-text-stroke: 3px rgba(30,20,40,.55); text-shadow: 0 5px 0 rgba(0,0,0,.25); animation: btlStamp .9s ease-out forwards; pointer-events: none; }
@keyframes btlStamp { 0% { opacity: 0; transform: translate(-50%, -50%) rotate(-8deg) scale(2.2); } 18% { opacity: 1; transform: translate(-50%, -50%) rotate(-8deg) scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -60%) rotate(-8deg) scale(1); } }
.btl-banner { position: absolute; left: 50%; top: 24%; transform: translateX(-50%); min-width: 360px; padding: 14px 30px 16px; border-radius: 20px; background: rgba(255,255,255,.96); text-align: center; box-shadow: 0 8px 0 rgba(20,24,48,.2); animation: btlBan .35s ease-out; }
.btl-banner b { display: block; font: 900 26px var(--font); } .btl-banner small { display: block; margin-top: 4px; font: 800 14px var(--font); color: #5b6488; }
@keyframes btlBan { from { opacity: 0; transform: translate(-50%, -16px); } to { opacity: 1; transform: translate(-50%, 0); } }
.btl-learn { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 7px; }
/* Keep decision targets stationary when a longer move description is focused.
   History is available without spending a turn, including after a short log. */
.btl .btl-menu{overflow:hidden}
.btl-menu h3{align-items:center;gap:8px;color:#394869;overflow-wrap:anywhere}
.btl-menu h3 .history{background:#e5eeff;color:#21417e;border:0;border-radius:12px;padding:5px 9px;white-space:nowrap;font:800 12px var(--font);cursor:pointer}
.btl-menu .btl-hint{color:#475376}
.btl .btl-stages:empty{display:none}
.btl .btl-hpn{align-items:center}
.btl .btl-pips{align-items:center}
.btl .btl-plate .nm i{flex-shrink:0}
.btl .btl-plate .nm b{min-width:0}
.btl-menu .btl-info{height:3.95em;overflow:auto;overflow-wrap:anywhere;color:#394869}
.btl-menu .btl-grid.lessons {gap:5px;grid-template-rows:repeat(2,minmax(min-content,1fr)) max-content}
.btl-grid.lessons button.btl-mv{padding-block:3px;gap:1px;font-size:14px;line-height:1.08;min-height:35px}
.btl-grid.comparison button.btl-mv{justify-content:flex-start;align-items:flex-start;gap:7px;padding:10px}
.btl-grid.comparison button.btl-mv strong{font-size:15px}.btl-grid.comparison button.btl-mv small{color:#374364;font-size:13px;line-height:1.33}
.btl-grid.comparison button.btl-mv .row{color:#334467;font-size:12px}
.btl-grid.lessons button.keep{grid-column:1/-1;min-height:24px;padding-block:3px;font-size:13px;color:#18356a;background:#d6e7ff}
.btl-grid.fallback{gap:5px}
.btl-grid.fallback .btl-b{gap:1px;padding-block:4px}
.btl-grid.fallback button.btl-mv{font-size:14px}
.btl-grid.fallback button.rescue{grid-column:1/-1;font-size:15px;color:#69350e;background:#ffedc9}
.btl-grid.fallback .rescue small{color:#713713;font-size:12px}
.btl-grid .btl-mon{width:100%}
.btl-grid .btl-mon .col > div{gap:4px}
.btl-grid .btl-mon .col > div small{flex-shrink:0}
.btl-grid{overscroll-behavior:contain;scroll-padding:5px}
.btl-menu button:focus{outline:2px solid #1240a3;outline-offset:1px}
.btl-b:disabled{opacity:1;background:#e4e7ed;color:#58627c;box-shadow:none}
.btl-b:disabled small,.btl-b:disabled .row{color:#525d78}
.btl-b .eff.weak{background:#ffda8e;color:#652e00}
.btl-b .eff.strong{background:#146735;color:#fff}
.btl-log {overflow:auto;overflow-wrap:anywhere}
.btl-log p{opacity:1;color:#495579}
.btl-log p.good{color:#146338}.btl-log p.bad{color:#a1212e}
.btl-log p:last-child{color:#1c2e5c}
.btl-hearts,.btl-hearts small{color:#a22f59}
.btl .btl-field{max-width:calc(100% - 665px);flex-wrap:wrap;justify-content:center}
.btl-menu .history-page{padding:4px 7px;overflow:auto;display:flex;flex-direction:column;gap:5px;flex:1;min-height:0;color:#334467;font:700 14px/1.4 var(--font)}
.btl-menu .history-page p{margin:0}
.btl-menu .history-actions{display:flex;gap:8px;margin:5px}
.btl-menu .history-actions button{font-size:13px;padding:6px 10px}
@media(max-width:1050px),(max-height:670px){
  .btl .btl-field{top:6px;right:10px;left:auto;transform:none;max-width:45vw}
  .btl .btl-plate{padding:7px 10px;max-width:43vw}
  .btl .btl-plate.me{bottom:calc(var(--panel) + 22px);right:10px}
  .btl .btl-plate.foe{left:10px;top:8px}
  .btl-menu .btl-info{height:3.9em;font-size:12px}
  .btl-menu h3{margin-bottom:2px;font-size:12px;letter-spacing:.3px}
  .btl-hint{font-size:11px;margin-top:2px}
  .btl-menu .btl-b{padding-block:5px}.btl-grid .btl-b.main{font-size:15px}
}
@media(max-width:850px){
  .btl .btl-log p:not(:last-child){display:none}
  .btl .btl-bottom{flex-direction:column;gap:6px;bottom:10px}
  .btl .btl-log{flex:none;max-height:3.8em;padding:6px 10px;font-size:13px}
  .btl .btl-log p.big{font-size:14px}
  .btl .btl-menu{min-height:0;flex:1;padding:6px 9px}
  .btl .btl-plate.foe{max-width:32vw}
  .btl .btl-plate .nm{font-size:15px}
  .btl .btl-info{height:2.8em}
  .btl .btl-grid .btl-b.main.slim{min-height:25px;padding-block:3px}
  .btl .btl-grid{gap:5px}
  .btl .btl-b.main{font-size:14px}
  .btl .btl-b small{font-size:11px}
}
@media(max-height:530px){
 .btl .btl-plate{max-width:37vw;padding:4px 8px}
 .btl .btl-plate.foe{max-width:34vw}
 .btl .btl-plate .chips{margin-block:2px}
 .btl .btl-plate .btl-hp{height:8px}
 .btl .btl-plate .btl-hearts{margin-top:0;font-size:12px}
 .btl .btl-b{font-size:13px}
}
@media(prefers-reduced-motion:reduce){.btl *{transition:none!important;animation:none!important}}
`;
let cssDone = false;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const hasDom = () => typeof document !== 'undefined' && !!document.getElementById?.('ui') && !document.__qaStub;
export const typeChip = (t) => {
  const L=typeLook(t);
  return `<span class="btl-chip lt" style="color:#1c2442;background:${hex(L.light)};box-shadow:inset 3px 0 ${hex(L.c)}">${esc(L.glyph)} ${esc(L.label)}</span>`;
};
export const statusChip = (s) => { if (!s) return ''; const L = statusLook(s); return `<span class="btl-chip st" style="border-color:${hex(L.c)};color:#303a57">${esc(L.label)}</span>`; };
export const hpClass = (f) => (f <= 0.2 ? 'low' : f <= 0.5 ? 'mid' : '');
const effWord = (m) => (m == null ? '' : m === 0 ? '<span class="eff none">No effect</span>' : m > 1 ? `<span class="eff strong">Strong${m >= 4 ? ' x4' : ''}</span>` : m < 1 ? '<span class="eff weak">Weak</span>' : '');

export function createBattleHud() {
  const H = { ok: hasDom(), root: null, nav: null, pending: null, logLines: [], view: null, busyOn: false };
  if (H.ok && !cssDone) { cssDone = true; const s = document.createElement('style'); s.id = 'btl-css'; s.textContent = CSS; document.head.append(s); }
  let foe, me, field, log, menu, wipeEl, onKey = null, layoutObserver;
  H.panelFraction=0;
  // A taller viewport can also produce taller rows. After a reflow or
  // returning from History, keep the chosen card inside the decision
  // area. Scrolling this list alone leaves the rest of the page still.
  function revealChoice(){
    const button=document.activeElement, grid=button?.parentElement;
    if(!grid?.classList.contains('btl-grid') || !menu.contains(grid) || !grid.clientHeight)return;
    const clip=grid.getBoundingClientRect(), card=button.getBoundingClientRect();
    const pad=Math.min(5,(clip.height-card.height)/2);
    if(card.top<clip.top+pad)grid.scrollTop+=card.top-clip.top-pad;
    else if(card.bottom>clip.bottom-pad)grid.scrollTop+=card.bottom-clip.bottom+pad;
  }
  function build() {
    if (!H.ok || H.root) return;
    H.root = el('div', 'btl off');
    foe = el('div', 'btl-plate foe'); me = el('div', 'btl-plate me'); field = el('div', 'btl-field');
    const bottom = el('div', 'btl-bottom'); log = el('div', 'btl-log'); menu = el('div', 'btl-menu'); bottom.append(log, menu);
    log.setAttribute('role','log');menu.setAttribute('role','dialog');
    wipeEl = el('div', 'btl-wipe'); wipeEl.style.display = 'none';
    H.root.append(foe, me, field, bottom, wipeEl);
    document.getElementById('ui').append(H.root);
    // The decision area changes size with CSS and browser zoom. Tell the
    // camera only on layout changes, so aiming never forces a reflow.
    if (typeof ResizeObserver==='function') {
      layoutObserver=new ResizeObserver(()=>{
        const h=H.root?.clientHeight;
        if(h){
          H.panelFraction=Math.min(.65,Math.max(0,1-bottom.offsetTop/h));
          revealChoice();
        }
      });
      layoutObserver.observe(H.root);layoutObserver.observe(bottom);
    }
  }
  H.open = (o = {}) => {
    H.wild = !!o.wild; H.logLines = []; if (!H.ok) return; build();
    H.root.classList.remove('off'); log.innerHTML = ''; menu.innerHTML = ''; menu.style.visibility = 'hidden';
  };
  H.close = () => { stopNav(); if (H.pending) { const p = H.pending; H.pending = null; p.res({ type: 'cancel' }); } if (H.root) H.root.classList.add('off'); };
  H.dispose = () => { layoutObserver?.disconnect(); H.clearWipe(); H.close(); try { H.root?.remove(); } catch (e) {} H.root = null; };
  // ------------------------------------------------------------------ plates
  function plate(elp, s, mine) {
    const p = s?.pet; if (!p) { elp.style.visibility = 'hidden'; return; }
    elp.style.visibility = '';
    const f = p.maxHp ? Math.max(0, p.hp / p.maxHp) : 0;
    const tags = (p.tags || []).map((t) => `<span class="btl-chip tag">${esc(t.name || t.id)}${t.stacks > 1 ? ' x' + t.stacks : ''}${t.turns ? ' ' + t.turns : ''}</span>`).join('');
    const st = Object.entries(p.stages || {}).filter(([, v]) => v).map(([k, v]) => `<em class="${v < 0 ? 'dn' : ''}">${esc(STAT_NAMES[k] || k)} ${v > 0 ? '\u25b2'.repeat(Math.min(3, v)) : '\u25bc'.repeat(Math.min(3, -v))}</em>`).join('');
    const pips = (s.party || []).map((q) => `<span class="${q.ko ? 'ko' : q.hurt ? 'hurt' : ''}"></span>`).join('') + (s.party && s.party.length < 6 && mine ? '<span class="none"></span>'.repeat(6 - s.party.length) : '');
    const species=p.species && p.name!==p.species ? '<span class="btl-chip tag">'+esc(p.species)+'</span>':'';
    const key = JSON.stringify([p.name, p.species, p.lvl, p.types, p.status, tags, st, pips, p.shimmer, s.hearts]);
    if (elp._k !== key) {
      elp._k = key;elp.title=p.name;
      elp.innerHTML = `<div class="nm"><b>${esc(p.name)}${p.shimmer ? ' \u2728' : ''}</b><i>Lv ${p.lvl}</i></div>
        <div class="chips">${species}${(p.types || []).map(typeChip).join('')}${statusChip(p.status)}${tags}</div>
        <div class="btl-hp"><s></s><u></u></div><div class="btl-hpn"><span class="hpt"></span><span class="btl-pips">${pips}</span></div>
        <div class="btl-stages">${st}</div>${s.hearts != null ? `<div class="btl-hearts">${'\u2665'.repeat(Math.floor(s.hearts))}${s.hearts % 1 >= 0.5 ? '\u2661' : ''}<small>${(s.hearts).toFixed(1)} / 3 hearts</small></div>` : ''}`;
    }
    const bar = elp.querySelector('.btl-hp'); bar.className = 'btl-hp ' + hpClass(f);
    bar.querySelector('u').style.width = (f * 100).toFixed(1) + '%'; bar.querySelector('s').style.width = (f * 100).toFixed(1) + '%';
    elp.querySelector('.hpt').textContent = mine ? `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp} HP` : `${Math.max(0,Math.ceil(p.hp))} / ${p.maxHp} HP · ${Math.ceil(f * 100)}%`;
  }
  H.update = (v) => {
    H.view = v; if (!H.ok || !H.root) return;
    plate(me, v.sides[0], true); plate(foe, v.sides[1], false);
    const F = v.field || {}; const parts = [];
    if (v.turn) parts.push(`Turn ${v.turn}`);
    if (v.inverse) parts.push('Inverse types');
    if (F.sky) parts.push(`<span>\u2601 ${esc(F.sky.name || F.sky.id)}${F.sky.turns ? ' ' + F.sky.turns : ''}</span>`);
    if (F.ground) parts.push(`<span>\u25a6 ${esc(F.ground.name || F.ground.id)}${F.ground.turns ? ' ' + F.ground.turns : ''}</span>`);
    for (let i = 0; i < 2; i++) { const s = v.sides[i]; const xs = [...(s.hazards || []).map((h) => esc(h.name || h.id) + (h.layers > 1 ? ' x' + h.layers : '')), ...(s.screens || []).map((h) => esc(h.name || h.id) + (h.turns ? ' ' + h.turns : ''))]; if (xs.length) parts.push(`<span style="color:${i ? '#c83a3a' : '#2f6fd0'}">${i ? 'Foe' : 'You'}: ${xs.join(', ')}</span>`); }
    const html = parts.join('<i class="sep"></i>');
    if (field._h !== html) { field._h = html; field.innerHTML = html; }
  };
  H.log = (text, kind = '') => {
    if (!text) return; H.logLines.push({ text, kind }); if (H.logLines.length > 60) H.logLines.shift();
    if (!H.ok || !log) return;
    const p = el('p', kind); p.textContent = text; log.append(p);
    while (log.children.length > 4) log.firstChild.remove();
    log.scrollTop=log.scrollHeight;
  };
  H.busy = (on) => { H.busyOn = !!on; if (menu) menu.classList.toggle('busy', !!on); };
  // ------------------------------------------------------------------ effects
  H.float = (pt, text, color = '#ffffff', big = false) => {
    if (!H.ok || !H.root || !pt) return;
    const f = el('div', 'btl-float' + (big ? ' big' : '')); f.textContent = text; f.style.left = pt.x + 'px'; f.style.top = pt.y + 'px'; f.style.color = color;
    H.root.append(f); setTimeout(() => f.remove(), 1100);
  };
  H.stamp = (text, color = '#ffd23f') => { if (!H.ok || !H.root) return; const s = el('div', 'btl-stamp'); s.textContent = text; s.style.color = color; H.root.append(s); setTimeout(() => s.remove(), 950); };
  H.banner = (title, sub = '', color = '#2a3252', secs = 2) => {
    if (!H.ok || !H.root) return;
    H.root.querySelector('.btl-banner')?.remove();
    const b = el('div', 'btl-banner', `<b style="color:${esc(color)}">${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`); H.root.append(b);
    setTimeout(() => b.remove(), secs * 1000);
  };
  let finishWipe=null;
  H.wipe = (closing, secs = 0.6) => new Promise((res) => {
    if (!H.ok || !wipeEl || !H.root) return res();
    finishWipe?.();
    let frame;
    finishWipe=()=>{cancelAnimationFrame(frame);finishWipe=null;res()};
    wipeEl.style.display = ''; const t0 = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / (secs * 1000)); const r = closing ? 150 * (1 - k) : 150 * k;
      wipeEl.style.setProperty('--r', r.toFixed(1) + '%');
      if (k < 1) frame=requestAnimationFrame(tick);
      else { if (!closing) wipeEl.style.display = 'none'; finishWipe(); }
    };
    frame=requestAnimationFrame(tick);
  });
  H.clearWipe = () => { finishWipe?.(); if (wipeEl) wipeEl.style.display = 'none'; };

  // ------------------------------------------------------------------ menus
  function stopNav() { try { H.nav?.stop(); } catch (e) {} H.nav = null; if (onKey) { removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); onKey = null; } }
  function startNav(onBack, start, onMove) {
    stopNav();
    H.nav = domNav(menu, { id: 'battle-menu', immediate: true, pad:true, focusButtons:true,
      selector: 'button:not([disabled])', onBack, start, pointer: true, onMove,
      onPadChange:pad=>{
        const hb=menu.querySelector('.btl-hint');
        if(hb)hb.innerHTML=pad?'D-pad to move · A to choose'+(onBack?' · B to go back':''):hb.dataset.keyboard;
      }
    });
    onKey = (e) => {
      if (!H.nav) return;
      if (e.type === 'keydown' && /^Digit[1-6]$/.test(e.code) && !e.repeat) {
        const n = +e.code.slice(5); const b = menu.querySelector(`button.btl-b[data-n="${n}"]:not([disabled])`);
        if (b) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); return; }
      }
      if (H.nav.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  }
  // render a page: title, info line, buttons [{label, sub, cls, n, disabled, style, html, on()}], footer hints, back()
  function historyPage(reopen) {
    const rows=H.logLines.length?H.logLines:[{text:'The battle is just beginning.'}];
    menu.setAttribute('aria-label','Battle history');
    const title=el('h3',null,'Battle history'), list=el('div','history-page');
    for (const {text} of rows) list.append(el('p',null,esc(text)));
    const bar=el('div','history-actions');
    for(const [label,fn] of [['Back to decision',reopen],['Older',()=>list.scrollBy(0,-list.clientHeight*.75)],['Newer',()=>list.scrollBy(0,list.clientHeight*.75)]]){
      const b=el('button','btl-b',label); b.onclick=fn;bar.append(b);
    }
    menu.replaceChildren(title,list,bar);list.scrollTop=list.scrollHeight;
    startNav(reopen,bar.firstChild);
  }
  function page(options) {
    const { title, right = '', info = '', grid = 'g2', items, back, hints, start = 0 }=options;
    if (!H.ok) return;
    menu.style.visibility = ''; menu.innerHTML = '';
    const h = el('h3', null, `<span>${esc(title)}</span><span>${right}</span>`); menu.append(h);
    menu.setAttribute('aria-label',title);
    const history=el('button','history','History');
    let current=start;
    history.onclick=()=>historyPage(()=>page({...options,start:current}));
    h.append(history);
    if (info) menu.append(el('div', 'btl-info', info));
    const g = el('div', 'btl-grid ' + grid); menu.append(g);
    const btns = items.map((it, i) => {
      const b = el('button', 'btl-b ' + (it.cls || ''), it.html || `${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}`);
      if (it.n) { b.dataset.n = it.n; b.insertAdjacentHTML('beforeend', `<span class="k">${it.n}</span>`); }
      if (it.style) b.setAttribute('style', it.style);
      if (it.disabled) b.disabled = true;
      if (it.title) b.title = it.title;
      b.addEventListener('click', (e) => { e.preventDefault(); if (!b.disabled) it.on?.(); });
      const preview=()=>{
        if(!it.disabled)current=i;
        const inf=menu.querySelector('.btl-info');
        if(inf && it.info!=null){inf.innerHTML=it.info;inf.scrollTop=0}
      };
      b.addEventListener('mouseenter',preview);b.addEventListener('focus',preview);
      g.append(b); void i; return b;
    });
    const hb = el('div', 'btl-hint'); try { hb.innerHTML = hintHTML(hints || [['confirm', 'Choose'], back ? ['back', 'Back'] : null]); } catch (e) {} menu.append(hb);
    hb.dataset.keyboard=hb.innerHTML;
    const showInfo = (elx) => { const k = btns.indexOf(elx); const it = items[k]; if (it?.info != null) { const inf = menu.querySelector('.btl-info'); if (inf) inf.innerHTML = it.info; } };
    const s0 = btns[Math.min(start, btns.length - 1)];
    startNav(back || null, s0 && !s0.disabled ? s0 : btns.find((b) => !b.disabled), showInfo);
    revealChoice();
  }
  const answer = (a) => { const p = H.pending; if (!p) return; H.pending = null; stopNav(); if (H.ok && menu) { menu.style.visibility = 'hidden'; } p.res(a); };

  // spec (from service.js):
  //  main:    { kind:'main', wild, canFlee, canBefriend, moves:[{index, id, name, type, cat, pp, maxPp, power, acc, desc, eff, disabled}],
  //             party:[{index, name, lvl, hp, maxHp, status, types, active, fainted, canSwitch}], bag:[{id, name, count, desc, target}],
  //             tools:[{id, name, count, hearts, desc}], hearts }
  //  replace: { kind:'replace', party, canCancel }   learn: { kind:'learn', pet, move, moves }   confirm: { kind:'confirm', title, text, yes, no }
  //  pick:    { kind:'pick', title, info, items:[{label, sub, value, disabled, info}], back }
  H.ask = (spec) => new Promise((res) => {
    if (H.pending) H.pending.res({ type: 'cancel' });
    // Replacement, lessons and evolution can interrupt a busy turn too.
    // Every decision needs the same pointer and keyboard access.
    H.busy(false);
    H.pending = { res, spec };
    if (!H.ok) return; // headless: the service answers through H.pending (tests) or auto-picks
    if (spec.kind === 'main') mainPage(spec);
    else if (spec.kind === 'replace') partyPage(spec, true);
    else if (spec.kind === 'learn') learnPage(spec);
    else if (spec.kind === 'confirm') page({ title: spec.title || 'Are you sure?', info: esc(spec.text || ''), grid: 'g2', start:spec.noFirst?1:0, items: [{ label: spec.yes || 'Yes', on: () => answer(true) }, { label: spec.no || 'No', on: () => answer(false) }], back: () => answer(false) });
    else if (spec.kind === 'pick') page({ title: spec.title, info: esc(spec.info || ''), grid: spec.grid || 'list', items: spec.items.map((it, i) => ({ ...it, n: i < 6 ? i + 1 : 0, on: () => answer(it.value) })), back: spec.back === false ? null : () => answer(null) });
  });
  H.answer = answer;
  function mainPage(spec, start = 0) {
    const items = [
      { label: 'Fight', sub: 'Choose a move', cls: 'main fight', n: 1, on: () => movesPage(spec) },
      { label: 'Bag', sub: spec.bag.length ? `${spec.bag.reduce((a, b) => a + b.count, 0)} usable` : spec.noItems?'Items disabled':'Nothing usable now', cls: 'main bag', n: 2, disabled: !spec.bag.length, on: () => bagPage(spec) },
      { label: 'Party', sub: 'Check or switch pets', cls: 'main party', n: 3, on: () => partyPage(spec, false) },
    ];
    if (spec.wild) {
      const mood=spec.wariness>2?'Ready to flee':spec.wariness?'Wary':'Curious';
      const reason=spec.full?'Party and boxes full':spec.noItems?'Items disabled':spec.friendBlocked?'Unavailable here':!spec.tools?.length?'No tools left':'Needs a special quest';
      items.push({ label: 'Befriend', sub:spec.canBefriend?`${spec.hearts.toFixed(1)} / 3 hearts · ${mood}`:reason, cls: 'main friend', n:spec.canBefriend?4:0, disabled:!spec.canBefriend, on: () => toolsPage(spec) });
      items.push({ label: 'Run away', sub: spec.canFlee ? '' : 'Cannot escape!', cls: 'main run slim', n:spec.canBefriend?5:4, disabled: !spec.canFlee, on: () => answer({ type: 'flee' }) });
    } else items.push({ label: 'Run', sub: 'No running from a trainer!', cls: 'main run', n: 4, disabled: true });
    page({ title: `What will ${spec.petName || 'your pet'} do?`, grid: 'g2', items, start, hints: [['confirm', 'Choose'], [spec.canBefriend ? '#1-5' : '#1-4', 'Quick pick']] });
  }
  function movesPage(spec) {
    const fallback=spec.struggle || !spec.moves.length;
    const items = spec.moves.map((m, i) => {
      const L = typeLook(m.type), C = CAT_LOOK[m.cat] || CAT_LOOK.U;
      const why=m.reason||(m.pp?'Blocked this turn':'Out of uses');
      if(fallback)return {
        cls:'btl-mv',style:'--tc:'+hex(L.c),disabled:true,
        label:m.name,sub:why+' · PP '+m.pp+'/'+m.maxPp,title:m.desc||''
      };
      return {
        cls: 'btl-mv', n: i + 1, style: `--tc:${hex(L.c)}`, disabled: m.disabled, title: m.desc || '',
        html: `<span>${esc(m.name)}</span><span class="row"><b>${esc(L.label)}</b> ${C.glyph} ${esc(C.label)} \u00b7 ${m.power ? 'Pow ' + m.power : '\u2014'} \u00b7 PP ${m.pp}/${m.maxPp} ${m.disabled?esc(why):effWord(m.eff)}</span>`,
        info: `<b>${esc(m.name)}</b>: ${esc(m.desc || '')}${m.acc ? ` <i>(${m.acc}% accurate)</i>` : ''}`,
        on: () => answer({ type: 'move', index: m.index }),
      };
    });
    if(fallback){
      const p=spec.party?.find(a=>a.active),risk=spec.recoil;
      const cost=risk?'Recoil on hit · '+risk+' HP'+(p && p.hp<=risk?' · May faint':''):'Recoil on hit';
      items.unshift({cls:'rescue',label:'Desperate Tackle',sub:cost,n:1,on:()=>answer({type:'move',index:-1})});
    }
    page({title:fallback?'No moves available':'Moves',grid:fallback?'g2 fallback':'g2',info:items[0]?.info||'',
      items,back:()=>mainPage(spec,0),hints:[['confirm','Use'],[fallback?'#1':'#1-4','Quick pick'],['back','Back']]});
  }
  function monHtml(p) {
    const f = p.maxHp ? Math.max(0, p.hp / p.maxHp) : 0; const L = typeLook(p.types?.[0]);
    return `<span class="btl-mon"><span class="dot" style="background:${hex(L.c)}"></span><span class="col"><div><span>${esc(p.name)}</span><small>Lv ${p.lvl}</small></div>
      <div class="btl-hp ${hpClass(f)}"><s style="width:${f * 100}%"></s><u style="width:${f * 100}%"></u></div><small>${p.fainted ? 'Fainted' : `${Math.ceil(p.hp)}/${p.maxHp} HP`}${p.status ? ' \u00b7 ' + esc(statusLook(p.status).label) : ''}${p.active ? ' \u00b7 in battle' : ''}</small></span></span>`;
  }
  function partyPage(spec, forced) {
    const party = spec.party || [];
    const items = party.map((p, i) => ({
      n: i + 1, html: monHtml(p), disabled: forced ? !p.canSwitch : false,
      info: `${(p.types || []).map(typeChip).join(' ')} ${esc(p.moves?.map((m) => m.name).join(' \u00b7 ') || '')}`,
      on: () => {
        if (forced) return answer({ type: 'switch', to: p.index });
        if (!p.canSwitch) { const inf = menu.querySelector('.btl-info'); if (inf) inf.innerHTML = p.active ? `${esc(p.name)} is already in battle.` : p.fainted ? `${esc(p.name)} has fainted.` : `${esc(p.name)} can't switch in right now.`; return; }
        page({ title: `Send out ${p.name}?`, info: `${(p.types || []).map(typeChip).join(' ')} ${esc(p.moves?.map((m) => m.name).join(' \u00b7 ') || '')}`, grid: 'g2', items: [{ label: 'Switch in', n: 1, on: () => answer({ type: 'switch', to: p.index }) }, { label: 'Back', n: 2, on: () => partyPage(spec, false) }], back: () => partyPage(spec, false) });
      },
    }));
    page({ title: forced ? (spec.title || 'Choose who goes in next') : 'Your party', info: items[0]?.info || '', grid: 'g2', items, back: forced ? (spec.canCancel ? () => answer({ type: 'cancel' }) : null) : () => mainPage(spec, 2), hints: [['confirm', forced ? 'Send out' : 'Choose'], ['#1-6', 'Quick pick'], forced && !spec.canCancel ? null : ['back', 'Back']] });
  }
  function bagPage(spec) {
    const items = spec.bag.map((b, i) => ({ n: i < 6 ? i + 1 : 0, label: `${b.name}  x${b.count}`, sub: b.desc || '', info: esc(b.desc || ''), on: () => {
      if (!b.target) return answer({ type: 'bag', id: b.id });
      const party = (spec.party || []).map((p) => ({ ...p, canSwitch:b.targets?b.targets.includes(p.index):b.kind === 'revive' ? p.fainted : !p.fainted }));
      page({ title: `Use ${b.name} on...`, grid: 'g2', items: party.map((p, k) => ({ n: k + 1, html: monHtml(p), disabled: !p.canSwitch, on: () => answer({ type: 'bag', id: b.id, target: p.index }) })), back: () => bagPage(spec) });
    } }));
    page({ title: 'Bag', grid: 'list', info: items[0]?.info || '', items, back: () => mainPage(spec, 1) });
  }
  function toolsPage(spec) {
    const items = spec.tools.map((t,i)=>{
      const count=t.reusable?'Reusable':t.count+' left';
      const total=t.after??Math.min(3,spec.hearts+t.hearts);
      const gain='+'+Math.max(0,total-spec.hearts).toFixed(2);
      const result=gain+' → '+(total>=3?'Joins '+spec.destination:total.toFixed(2)+' / 3 hearts');
      return {n:i<6?i+1:0, label:t.name+' · '+count,sub:(t.favourite?'Favourite · ':'')+result,
        info:esc(t.desc||'')+' '+esc(total>=3?'Ready to join '+spec.destination+'.':'May run away after this turn.'),
        disabled:!(t.count>0 && t.hearts>0),on:()=>answer({type:'befriend',tool:t.id})};
    });
    page({title:'Befriend · '+spec.hearts.toFixed(1)+' / 3 · '+spec.destination, info:items[0]?.info||'Choose a tool.', grid:'list',items,back:()=>mainPage(spec,3)});
  }
  function learnPage(spec,start=0) {
    const mv=spec.move;
    const brief=(m,showAccuracy=true)=>[typeLook(m.type).label,m.power?'Pow '+m.power:'Support',
      'PP '+(m.maxPp!=null?m.pp+'/'+m.maxPp:m.pp),
      ...(showAccuracy && m.acc? [m.acc+'% accurate']:[])].map(esc).join(' · ');
    const incoming='<b>'+esc(mv.name)+'</b> · '+brief(mv)+'<br>'+esc(mv.desc || 'Choose a move to replace.');
    const compare=(m,i)=>{
      const back=()=>learnPage(spec,i);
      const choice=(verb,move,on)=>({
        cls:'btl-mv',style:'--tc:'+hex(typeLook(move.type).c),on,
        html:'<strong>'+verb+' '+esc(move.name)+'</strong><span class="row">'+brief(move)+
          '</span><small>'+esc(move.desc||'')+'</small>'
      });
      page({title:'Replace '+m.name+' with '+mv.name+'?',grid:'g2 comparison',items:[
        choice('Keep',m,back),choice('Learn',mv,()=>answer({forget:i}))
      ],back});
    };
    const items=spec.moves.map((m,i)=>({
      cls:'btl-mv',n:i+1,style:'--tc:'+hex(typeLook(m.type).c),
      html:'<span>'+esc(m.name)+'</span><span class="row">'+brief(m,false)+'</span>',
      title:m.desc||'',on:()=>compare(m,i)
    }));
    const keep=()=>answer({forget:-1});
    items.push({label:'Keep these four moves',cls:'keep',n:5,on:keep});
    page({title:spec.pet+' wants to learn '+mv.name,info:incoming,grid:'g2 lessons',items,start,
      back:keep,hints:[['confirm','Compare'],['back','Keep all']]});
  }
  return H;
}
export const ALL_TYPES = Object.keys(TYPE_LOOK);
