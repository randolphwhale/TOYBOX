// Achievements as the player sees them: the book (two-page spreads whose pages turn) and the pop-up when one is earned. What they are and
// who has earned them: ctx.achievements (game/achievements.js). Every export does nothing without a DOM (node tests).
//   openStickerBook({ ctx, of, page, onClose }) -> { next(), prev(), goto(i), close(), isOpen } or null without a DOM
//       ctx: opened by a piece in play, whose npc panel reads the keys. Without it (the pause menu) the book reads them itself.
//       of: the achievements to show, when not those of ctx or of the level being played
//       Mouse: corner arrows, stickers on the first page, X. Keys: arrows / WASD / E / R / PageUp / PageDown turn (shared MenuNav
//       timing), Home first page, Esc / Q / Enter close.
//   closeStickerBook(), isStickerBookOpen()
//   showStickerToast(achievement, ctx)   the pop-up; several wait for each other
import { blocksInput, onChange } from '../../input/uiStack.js';
import { mirror, units } from '../handheld/mirror.js';
import { Sign } from '../handheld/sign.js';
import { sticker, stickerSize } from '../handheld/notices.js';
import { pic } from '../handheld/icons.js';
import { stickerSVG } from '../stickerArt.js';
import { sfx } from '../../audio/Sfx.js';
import { panelNav, manualKeys, domLoop, hintHTML, MENU_ACTIONS, menuCodes, registerPanelOpener } from './menunav.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ------------------------------------------------------------------ CSS
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.stkb{position:fixed;inset:0;z-index:95;display:grid;place-items:center;pointer-events:auto;opacity:0;transition:opacity .22s;--hh:veil #2a2140 .5}.stkb.on{opacity:1} .stkb *{box-sizing:border-box} .stkb button{border:0;background:none;padding:0;cursor:pointer}
.stkb .book{position:relative;width:min(560u,calc(100vw - 70u));height:min(306u,calc(100vh - 44u));margin:0 26u 18u 0;perspective:1200px}
.stkb .cover{position:absolute;inset:-6u -7u -8u;--hh:patch #d1335b hearts 11} .stkb .edge{display:none}
.stkb .pg{position:absolute;top:0;bottom:0;width:50%;padding:12u 14u 18u;overflow:hidden} .stkb .pg.l{left:0;--hh:page l} .stkb .pg.r{right:0;--hh:page r}
.stkb .leaf{position:absolute;top:0;bottom:0;width:50%;transform-style:preserve-3d;transition:transform .6s ease-in-out;z-index:5} .stkb .leaf.fwd{right:0;transform-origin:0 50%} .stkb .leaf.back{left:0;transform-origin:100% 50%} .stkb .leaf .pg{width:100%;left:0;right:0} .stkb .leaf .pg *{visibility:hidden} .stkb .leaf .shade{display:none}
.stkb .bar{height:8u;margin-bottom:9u;--hh:sunk #ecd8ae 4} .stkb .bar i{display:block;height:100%;min-width:8u;--hh:plain var(--c) 4}
.stkb .list{display:grid;grid-auto-rows:44u;gap:1.5u} .stkb .cell{display:grid;grid-template-columns:40u minmax(0,1fr);align-items:center;column-gap:7u} .stkb .cell .says{display:flex;flex-direction:column;gap:1u;min-width:0} .stkb .cell .art{width:40u;height:40u} .stkb .cell .art svg{width:100%;height:100%;display:block} .stkb .cell.lk .art{--hh:hollow}
.stkb .cell b{font-weight:400;font-size:16u;line-height:1.05;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .stkb .cell em{font-style:normal;font-size:12.5u;line-height:1.05;max-height:26.5u;color:#8f6d5b;overflow:hidden} .stkb .cell.counts em{max-height:13.5u}
.stkb .cell.lk b{color:#8f6d5b} .stkb .cell.new b{color:#d1335b} .stkb .cell .to{display:flex;align-items:center;gap:6u} .stkb .cell .pr{flex:1;max-width:120u;height:6u;--hh:sunk #ecd8ae 3} .stkb .cell .pr i{display:block;height:100%;--hh:plain goldMid 3} .stkb .cell .num{font-size:12u;line-height:1}
.stkb .all{--z:calc(var(--u) * var(--s));display:grid;grid-template-columns:repeat(var(--n),var(--z));gap:3u;justify-content:center} .stkb .all .art{display:block;width:var(--z);height:var(--z);cursor:pointer} .stkb .all .art svg{width:100%;height:100%;display:block} .stkb .all .lk{--hh:hollow}
.stkb.tight .book{width:calc(100vw - 48u);height:calc(100vh - 40u);margin-right:22u} .stkb.tight .pg{padding:10u 11u 12u} .stkb.tight .tsub{font-size:12.5u} .stkb.tight .all{--z:calc(var(--u) * var(--s) * .66)} .stkb.tight .list{grid-auto-rows:30u;gap:1u} .stkb.tight .cell{grid-template-columns:27u minmax(0,1fr)} .stkb.tight .cell .says{gap:0} .stkb.tight .cell .art{width:27u;height:27u} .stkb.tight .cell b{font-size:13.5u} .stkb.tight .cell em{font-size:11u;max-height:12u} .stkb.tight .cell .to{display:none}
.stkb .title{font-weight:800;font-size:24u;text-align:center;margin:0 0 3u} .stkb .tsub{text-align:center;font-size:14u;color:#8f6d5b;margin-bottom:5u}
.stkb .endp{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8u} .stkb .endp svg{width:80u;height:80u} .stkb .endp b{font-weight:800;font-size:19u} .stkb .endp i{font-style:normal;font-size:15u;line-height:1.1;color:#8f6d5b;max-width:80%} .stkb .pno{display:none}
.stkb .nav{position:absolute;bottom:-4u;width:28u;height:28u;font-size:24u;line-height:20u;text-align:center;--hh:badge gold;z-index:9} .stkb .nav:disabled{opacity:.4} .stkb .nav.p{left:-18u} .stkb .nav.n{right:-18u} .stkb .x{position:absolute;top:-14u;right:-16u;width:26u;height:26u;font-size:15u;color:#fff;--hh:badge red;z-index:9}
.stkb .hint{position:absolute;bottom:-31u;left:0;right:-26u;color:#fff} .stkb .hint .tb-hintbar>span{--hh-text:bare}
.stkt{position:fixed;right:18px;top:96px;z-index:70;display:flex;flex-direction:column;gap:10px;pointer-events:none;font-family:var(--font,system-ui,sans-serif)}
`;
const doc = () => globalThis.document;
function ensureCss() { const d = doc(); if (!d?.head || d.getElementById('stk-style')) return; const s = d.createElement('style'); s.id = 'stk-style'; s.textContent = units(CSS); d.head.appendChild(s); }
const host = () => doc().getElementById('ui') || doc().body;

function chirp(kind, ctx) {
  try { if (ctx?.audio?.play) { ctx.audio.play(kind === 'flip' ? 'ui' : 'unlock', { pitch: kind === 'flip' ? 0.7 : 1.2, volume: 0.5 }); return; } } catch (e) {}
  sfx.play(kind === 'flip' ? 'ui' : 'unlock', { pitch: kind === 'flip' ? 0.7 : 1.2, volume: 0.5, bus: 'ui' }); // the editor has no ctx.audio; its own AudioContext here ignored mute and never closed
}

// ------------------------------------------------------------------ page content
const PER_PAGE = 6; // more than six on a page and their lines no longer fit in Handheld
const NONE = { list: [], has: () => false, count: () => 0, earned: () => 0, fresh: new Set() };
const pagesOf = (A) => [{ first: true }, ...Array.from({ length: Math.ceil(A.list.length / PER_PAGE) }, (_, k) => ({ list: A.list.slice(k * PER_PAGE, (k + 1) * PER_PAGE), k }))];
const hidden = (A, a) => a.secret && !A.has(a.id);
const art = (A, a) => stickerSVG(a, { locked: !A.has(a.id), secret: hidden(A, a) });
const bar = (part) => `<div class="bar" style="--c:#ff7a59"><i style="width:${(part * 100).toFixed(1)}%"></i></div>`;
function pageHTML(A, page) {
  const all = A.list.length, got = A.earned();
  if (!page) return `<div class="endp">${stickerSVG({ id: 'end', icon: 'trophy', shape: 'burst', color: 0xffd23f, accent: 0xff7a59 })}<b>${all && got === all ? 'You have them all!' : `${all - got} still to earn`}</b></div>`;
  if (page.first) { // every sticker at once, as big as they fit
    let cols = 5; while (cols < 20 && cols * Math.floor(200 / (232 / cols)) < all) cols++;
    const size = Math.floor(232 / cols) - 3;
    return `<div class="title">Achievements</div><div class="tsub">${all ? `${got} of ${all} earned` : 'There are none here'}</div>${all ? bar(got / all) : ''}
<div class="all" style="--n:${Math.min(cols, Math.max(1, all))};--s:${size}">${A.list.map((a, i) => `<span class="art ${A.has(a.id) ? '' : 'lk'}" data-go="${1 + Math.floor(i / PER_PAGE)}" title="${esc(hidden(A, a) ? 'Secret' : a.name)}">${art(A, a)}</span>`).join('')}</div>`;
  }
  return `<div class="list">${page.list.map((a) => {
    const has = A.has(a.id), secret = hidden(A, a), n = A.count(a.id), name = secret ? '???' : a.name, says = secret ? 'A secret one' : a.text, counts = !has && !secret && a.goal;
    return `<div class="cell ${has ? '' : 'lk'} ${counts ? 'counts' : ''} ${has && A.fresh.has(a.id) ? 'new' : ''}" title="${esc(name)}${says ? ': ' + esc(says) : ''}"><span class="art">${art(A, a)}</span><span class="says">
<b>${esc(name)}</b><em>${esc(says)}</em>${counts ? `<div class="to"><div class="pr"><i style="width:${((n / a.goal) * 100).toFixed(0)}%"></i></div><span class="num">${Math.floor(n)} / ${a.goal}</span></div>` : ''}</span></div>`;
  }).join('')}</div>`;
}

// ------------------------------------------------------------------ the book
let BOOK = null;
export const isStickerBookOpen = () => !!BOOK;
export function closeStickerBook() { BOOK?.close(); }
export function openStickerBook(opts = {}) {
  const d = doc(); if (!d?.createElement) return null;
  if (BOOK) { if (opts.page != null) BOOK.goto(opts.page); return BOOK; }
  ensureCss();
  const ctx = opts.ctx || null, A = opts.of || (ctx || globalThis.app?.world?.ctx)?.achievements || NONE;
  const pages = pagesOf(A), spreads = Math.ceil(pages.length / 2);
  let sp = 0;
  if (Number.isFinite(opts.page)) sp = Math.max(0, Math.min(spreads - 1, Math.floor(opts.page / 2)));
  const el = d.createElement('div'); el.className = 'stkb';
  el.innerHTML = `<div class="book"><div class="cover"></div><div class="edge l"></div><div class="edge r"></div>
<div class="pg l"></div><div class="pg r"></div>
<button class="nav p" aria-label="Previous page">&#8249;</button><button class="nav n" aria-label="Next page">&#8250;</button><button class="x" aria-label="Close">&#10005;</button>
<div class="hint">${opts.ctx ? hintHTML([[['left', 'right'], 'turn pages'], ['#1-9', 'jump'], ['confirm', 'close']]) : hintHTML([[['left', 'right'], 'turn pages'], ['back', 'close']])}</div></div>`;
  const book = el.querySelector('.book'), L = el.querySelector('.pg.l'), R = el.querySelector('.pg.r');
  const bp = el.querySelector('.nav.p'), bn = el.querySelector('.nav.n');
  const render = () => {
    L.innerHTML = pageHTML(A, pages[sp * 2]); R.innerHTML = pageHTML(A, pages[sp * 2 + 1]);
    bp.disabled = sp <= 0; bn.disabled = sp >= spreads - 1;
  };
  let busy = false;
  const turn = (to) => {
    to = Math.max(0, Math.min(spreads - 1, to)); if (to === sp || busy) return;
    const fwd = to > sp; busy = true; chirp('flip', ctx);
    const leaf = d.createElement('div'); leaf.className = 'leaf ' + (fwd ? 'fwd' : 'back');
    const front = fwd ? pages[sp * 2 + 1] : pages[sp * 2], back = fwd ? pages[to * 2] : pages[to * 2 + 1];
    leaf.innerHTML = `<div class="pg ${fwd ? 'r' : 'l'} fr">${pageHTML(A, front)}</div><div class="pg ${fwd ? 'l' : 'r'} bk">${pageHTML(A, back)}</div><div class="shade"></div>`;
    // the page under the leaf shows the destination; the other side keeps the old page until the leaf lands
    if (fwd) R.innerHTML = pageHTML(A, pages[to * 2 + 1]); else L.innerHTML = pageHTML(A, pages[to * 2]);
    book.appendChild(leaf);
    void leaf.offsetWidth; leaf.classList.add('turning'); leaf.style.transform = `rotateY(${fwd ? -180 : 180}deg)`;
    const done = () => { if (!leaf.parentNode) return; leaf.remove(); sp = to; render(); busy = false; };
    leaf.addEventListener('transitionend', (e) => { if (e.propertyName === 'transform') done(); });
    setTimeout(done, 900);
  };
  const onClick = (e) => {
    const t = e.target;
    if (t.closest?.('.x')) return api.close();
    if (t.closest?.('.nav.p')) return api.prev();
    if (t.closest?.('.nav.n')) return api.next();
    const g = t.closest?.('[data-go]'); if (g) return api.goto(+g.dataset.go);
    if (t === el) api.close();
  };
  // V1-12: in play the npc panel feeds us through the shared MenuNav (A/D, W/S, E / R, 1-9, Q / Enter / Space / Esc). In the editor the
  // book runs its own MenuNav (manual key state fed here, ticked by domLoop): tap = one page, hold = 320 ms then a page every 110 ms
  // (the flip animation sets the real pace). F2: either way the book is a modal of src/input/uiStack.js (the npc hub's panel in play,
  // this panelNav in the editor): the stack frees the pointer, routes Esc to it (never to the pause menu) and restores the pointer.
  let navMoves = 0;
  const mk = opts.ctx ? null : manualKeys(), mnav = mk ? panelNav({ keys: mk, id: 'stickerBook', el }) : null;
  const navLoop = mnav ? domLoop((dt) => {
    const k = mnav.update(dt); if (!k.any) return;
    if (k.back || k.confirm) { api.close(); return; }
    if (k.dx > 0 || k.dy > 0 || k.tabNext) { navMoves++; api.next(); } else if (k.dx < 0 || k.dy < 0 || k.tabPrev) { navMoves++; api.prev(); }
  }) : null;
  mnav?.open();
  if (navLoop) navLoop.rec.info = () => ({ index: sp, n: spreads, moves: navMoves, label: 'spread ' + sp });
  const NAVK = new Set(MENU_ACTIONS.flatMap((a) => menuCodes(a)));
  const onKey = (e) => {
    if (opts.ctx) return; // in play the npc hub's MenuNav reads the keys
    if (e.code === 'Home') { api.goto(0); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!NAVK.has(e.code)) return;
    if (!e.repeat) mk.set(e.code, true);
    e.preventDefault(); e.stopImmediatePropagation();
  };
  const onKeyUp = (e) => { if (mk && NAVK.has(e.code)) mk.set(e.code, false); };
  el.addEventListener('click', onClick);
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKeyUp, true);
  // P3: a book opened in play never outlives its play session (restart, exit, level travel)
  let watch = 0; const born = Date.now();
  if (opts.ctx) {
    watch = setInterval(() => {
      const app = globalThis.app, hub = ctx?._npcHub;
      const gone = (app && (app.mode !== 'play' || !app.world || app.world.ctx !== ctx)) || (Date.now() - born > 600 && hub && hub.panel?.kind !== 'stickers');
      if (gone) api.close();
    }, 250);
  }
  const onWheel = (e) => { if (Math.abs(e.deltaY) > 20) { e.deltaY > 0 ? api.next() : api.prev(); } };
  el.addEventListener('wheel', onWheel, { passive: true });
  const api = {
    get isOpen() { return BOOK === api; },
    get spread() { return sp; },
    next() { turn(sp + 1); }, prev() { turn(sp - 1); },
    goto(i) { turn(Math.floor((+i || 0) / 2)); },
    close() {
      if (BOOK !== api) return; BOOK = null;
      removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKeyUp, true); el.classList.remove('on');
      try { navLoop?.stop(); mnav?.dispose(); } catch (e) {}
      if (watch) { clearInterval(watch); watch = 0; }
      chirp('flip', ctx); A.fresh.clear();
      setTimeout(() => { drawn.stop(); el.remove(); }, 260);
      try { opts.onClose?.(); } catch (e) { console.error(e); }
    },
  };
  BOOK = api;
  const drawn = mirror(el); render(); (opts.ctx ? host() : d.body).appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  chirp('flip', ctx);
  return api;
}

// ------------------------------------------------------------------ unlock toasts
let TOASTS = null; const queue = []; let showing = 0;
export function showStickerToast(a, ctx = null) {
  const d = doc(); if (!d?.createElement || !a) return;
  ensureCss();
  if (!TOASTS || !TOASTS.isConnected) { TOASTS = d.createElement('div'); TOASTS.className = 'stkt'; host().appendChild(TOASTS); }
  if (TOASTS.parentNode !== host()) host().appendChild(TOASTS);
  queue.push({ a, ctx }); pump();
}
function pump() {
  if (TOASTS) TOASTS.style.visibility = blocksInput() ? 'hidden' : ''; // not over an open shop, wardrobe or menu: they wait until it closes
  if (showing >= 3 || !queue.length || blocksInput()) return;
  const { a, ctx } = queue.shift(); showing++;
  const d = doc();
  const sign = new Sign('t', 'div', false), t = sign.el, s = stickerSize(a.name);
  sign.draw(s.w, s.h, a.id, (g) => sticker(g, a.name, (c, x, y, k) => { const p = pic('sticker-' + a.id, () => sign.pane.again(), '', stickerSVG(a)); if (p) { c.imageSmoothingQuality = 'high'; c.drawImage(p, x - k / 2, y - k / 2, k, k); } }), `Achievement! ${a.name}`);
  t.classList.add('play-only'); // it does not follow him into the editor
  TOASTS.appendChild(t); chirp('pop', ctx);

  setTimeout(() => { t.classList.add('off'); setTimeout(() => { t.remove(); showing--; pump(); }, 420); }, 3400);
  setTimeout(pump, 650); // stagger several unlocks
}
onChange(() => { if (TOASTS) pump(); });
registerPanelOpener('stickerBook', openStickerBook); // V1-12: dev/qa/menu.nav.mjs opens it in the browser
