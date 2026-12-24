// W3-07 Home: the decorate-mode bar (bottom of the screen) and its input. createDecorUi(D, H) -> { keys(dt), render(), dispose() }
// A modal of input/uiStack (through menunav.panelNav): the mouse is free, the hero waits, Esc leaves. Keys come from the player's
// bindings (menu context + the tiptoe action for free placement); every hint is drawn with the glyph helpers.
// Mouse on the game canvas: point = move the piece, left = place / pick up, right = pick up / put away, wheel = turn.
import { mirror, units } from '../handheld/mirror.js';
import { panelNav, hintHTML, actionKbd } from '../hud/menunav.js';
import { getBindings } from '../../input/Bindings.js';
import { makeThumbnail, peekThumbnail } from '../../gfx/thumbnails.js';
import { HOME_SETS, SET_NAME, COLLECTIONS } from '../../parts/kit_home.js';

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const HOME_UI_CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.hm-over{position:fixed;inset:0;z-index:40;pointer-events:none} .hm-dec{position:absolute;left:0;right:0;bottom:4u;margin:0 auto;width:min(620u,98vw);color:#5b3a2b;pointer-events:auto;padding:8u 13u 9u;user-select:none;-webkit-user-select:none;--hh:sheet gold paper 0} .hm-dec *{box-sizing:border-box} .hm-dec button{border:0;background:none;color:inherit;cursor:pointer}
.hm-dec .hd{display:flex;gap:9u;align-items:center;font-size:14.5u} .hm-dec .tt{font-weight:800;font-size:17u} .hm-dec .pill{color:#8f6d5b} .hm-dec .pill b{font-weight:400;color:#5b3a2b} .hm-dec .msg{margin-left:auto;color:#c4283f} .hm-dec .tabs{display:flex;gap:3u;margin:4u 0 3u;overflow-x:auto} .hm-dec .tabs button{padding:2u 8u 6u;font-size:14u;white-space:nowrap;flex:none;--hh:btn #f3dfb6 6} .hm-dec .tabs button.on{color:#fff;--hh:btn pink 6}
.hm-dec .strip{display:flex;gap:4u;overflow-x:auto;padding:2u 2u 3u;min-height:62u} .hm-dec .it{flex:none;width:58u;padding:3u 3u 6u;cursor:pointer;text-align:center;position:relative;font-size:12.5u;line-height:1;height:60u;overflow:hidden;--hh:card #fffaf0 paper 6} .hm-dec .it.on{--hh:card #ffe8a8 paper 6 | chosen gold 6} .hm-dec .it img{width:50u;height:36u;display:block;margin:0 auto 1u;object-fit:contain} .hm-dec .it img.sw{object-fit:cover} .hm-dec .it .n{position:absolute;top:1u;right:1u;min-width:15u;height:15u;display:grid;place-items:center;font-size:12.5u;color:#fff;--hh:badge pink} .hm-dec .empty{padding:18u;font-size:15u;color:#8f6d5b}
.hm-dec .ft{display:flex;gap:3u 4u;align-items:center;flex-wrap:wrap} .hm-dec .ft button{padding:3u 9u 7u;font-size:14u;color:#fff;--hh:btn leaf 6} .hm-dec .ft button.alt{color:#5b3a2b;--hh:btn #f3dfb6 6} .hm-dec .ft button:disabled{opacity:.45;cursor:default} .hm-dec .ft .kh{width:100%;font-size:13u;color:#8f6d5b;display:flex;gap:11u} .hm-dec .ft .kh .tb-hintbar{justify-content:flex-start;gap:2u 10u;font-size:13u} .hm-dec .ft .kh>span{white-space:nowrap}
`;
export function ensureHomeCss(d = document) { if (!d.getElementById('hm-css')) { const s = d.createElement('style'); s.id = 'hm-css'; s.textContent = units(HOME_UI_CSS + (globalThis.__hmExtraCss || '')); d.head?.appendChild(s); } }

export function createDecorUi(D, H) {
  const ctx = H.ctx;
  const nav = panelNav({ input: () => ctx.input, id: 'homeDecor', pointer: true, pause: false });
  // free placement: held tiptoe (or crouch), minus any key the menu context already uses (X is "put away" there by default)
  let fineCodes = [], fineAct = 'tiptoe';
  try {
    const B = getBindings(); const used = new Set();
    for (const a of ['confirm', 'back', 'alt1', 'alt2', 'tabPrev', 'tabNext', 'pagePrev', 'pageNext', 'menuUp', 'menuDown', 'menuLeft', 'menuRight']) for (const c of B.codesFor(a, 'menu') || []) used.add(c);
    for (const a of ['tiptoe', 'crouch']) { const cs = (B.codesFor(a, 'foot') || []).filter((c) => !used.has(c)); if (cs.length) { fineCodes = cs; fineAct = a; break; } }
  } catch (e) {}
  const api = { root: null, keys: null, render() {}, dispose() {} };
  // keys (works headless too: panelNav reads play/Input's raw key map)
  api.keys = (dt) => {
    const k = nav.update(dt) || {};
    const pr = (a) => { try { return nav.pressed(a, 'menu'); } catch (e) { return false; } };
    return { dx: k.dx || 0, dy: k.dy || 0, confirm: !!k.confirm, back: !!k.back, tabPrev: !!k.tabPrev, tabNext: !!k.tabNext,
      pagePrev: pr('pagePrev'), pageNext: pr('pageNext'), undo: pr('alt1'), store: pr('alt2'), fine: fineCodes.some((c) => nav.keys?.isDown?.(c)) };
  };
  if (!hasDom()) { nav.open({ pointer: true, pause: false }); api.dispose = () => { nav.close(); nav.dispose?.(); }; return api; }

  const d = document; ensureHomeCss(d);
  const root = d.createElement('div'); root.className = 'hm-dec'; root.setAttribute('data-home', 'decorate');
  const over = d.createElement('div'); over.className = 'hm-over'; over.append(root); (d.getElementById('ui') || d.body).appendChild(over); const drawn = mirror(over);
  api.root = root;
  nav.open({ pointer: true, pause: false, el: root });
  const canvas = ctx.worldRef?.deps?.dom || d.querySelector('canvas');
  // ---- pointer on the canvas
  const ndc = (e) => { const r = canvas.getBoundingClientRect(); D.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1; D.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1; D.pointer.has = true; };
  const onMove = (e) => { if (e.target === canvas) ndc(e); };
  const onDown = (e) => { if (e.target !== canvas) return; ndc(e); e.preventDefault(); e.stopPropagation(); D.click(e.button === 2 ? 2 : 0); };
  const onWheel = (e) => { if (e.target !== canvas) return; e.preventDefault(); e.stopPropagation(); D.rotate(e.deltaY > 0 ? 1 : -1); };
  const onCtx = (e) => { if (e.target === canvas) e.preventDefault(); };
  const onLeave = () => { D.pointer.has = false; };
  globalThis.addEventListener('pointermove', onMove, true); globalThis.addEventListener('pointerdown', onDown, true);
  globalThis.addEventListener('wheel', onWheel, { capture: true, passive: false }); globalThis.addEventListener('contextmenu', onCtx, true);
  canvas?.addEventListener('pointerleave', onLeave);

  // ---- thumbnails, a few per frame
  const want = new Set(); let thumbT = 0;
  const thumbOf = (f) => { const def = ctx.registry?.getDef?.(f.part); if (!def) return ''; const u = peekThumbnail(def.id); if (u !== undefined) return u; want.add(def); return ''; };
  const pump = () => { if (!want.size || !root.isConnected) return; let n = 0; for (const def of [...want]) { want.delete(def); try { const u = makeThumbnail(def, null); const img = root.querySelector(`img[data-t="${def.id}"]`); if (img && u) img.src = u; } catch (e) {} if (++n >= 2) break; } };
  const timer = setInterval(pump, 60);

  // ---- render
  let lastStrip = '';
  api.render = () => {
    if (!root.isConnected) return;
    const z = D.zone; if (!z) return;
    const list = D.stripList(); const free = D.freeMode(); const n = z.data().items.length;
    const tabs = [['storage', free ? 'Everything' : 'Storage'], ['finishes', 'Finishes']].concat(free ? Object.keys(COLLECTIONS).map(id=>[id,SET_NAME[id]]) : []).concat(free ? HOME_SETS.map((s) => [s[0], s[2]]) : []).concat(free ? [['base', SET_NAME.base]] : []);
    const hand = D.hand; const handName = hand ? (hand.f?.label || hand.fin?.name) : '';
    const stripKey = D.tab + '|' + list.map((x) => x.id + ':' + x.n).join(',') + '|' + D.sel + '|' + (hand?.id || '');
    root.innerHTML = `<div class="hd"><span class="tt">Decorating ${esc(z.key)}</span><span class="pill">${n} / ${D.maxItems()} pieces</span>
      <span class="pill">✦ ${Math.round(H.sparks || 0)}</span>${hand ? `<span class="pill">Holding <b>${esc(handName)}</b>${hand.src === 'world' ? ' (moving)' : ''}</span>` : ''}
      <span class="msg">${esc(D.msg || D.why || '')}</span></div>
      <div class="tabs">${tabs.map(([id, l]) => `<button data-tab="${id}" class="${D.tab === id ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>
      <div class="strip">${list.length ? list.map((x, i) => `<div class="it ${hand && hand.id === x.id ? 'on' : ''}" data-i="${i}" title="${esc(x.f?.desc || x.name)}">${x.fi ? `<img class="sw" alt="" src="${H.data?.finishSwatch?.(x.fi.id) || BLANK}">` : `<img data-t="${esc(x.f.part)}" alt="" src="${thumbOf(x.f) || BLANK}">`}${Number.isFinite(x.n) ? `<span class="n">${x.n}</span>` : ''}${esc(x.name)}</div>`).join('')
        : `<div class="empty">${D.tab === 'finishes' ? 'No wallpaper or flooring yet: buy some at a finishes shop.' : 'Storage is empty. Buy furniture at a shop, or pick pieces up from the room.'}</div>`}</div>
      <div class="ft"><button data-a="undo" class="alt" ${D.undo.length ? '' : 'disabled'}>Undo</button><button data-a="redo" class="alt" ${D.redo.length ? '' : 'disabled'}>Redo</button>
      <button data-a="rotL" class="alt">Turn left</button><button data-a="rotR" class="alt">Turn right</button><button data-a="store" class="alt">${hand?.src === 'world' ? 'Put away' : 'Pick up'}</button>
      <button data-a="view" class="alt">Turn view</button>${z.kind === 'room' ? `<button data-a="clrW" class="alt">Plain walls</button>` : ''}<button data-a="clrF" class="alt">Plain floor</button><button data-a="done">Done</button>
      <span class="kh">${hintHTML([[['up', 'down', 'left', 'right'], 'move'], ['confirm', 'place / pick up'], [['tabPrev', 'tabNext'], 'turn'], [['pagePrev', 'pageNext'], 'choose'], ['alt1', 'undo'], ['alt2', 'put away'], ['back', 'done']])} <span>${actionKbd(fineAct)} place freely</span></span></div>`;
    if (stripKey !== lastStrip) { lastStrip = stripKey; const on = root.querySelector('.it.on'); try { on?.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
  };
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab],[data-i],[data-a]'); if (!t) return;
    if (t.dataset.tab) D.setTab(t.dataset.tab);
    else if (t.dataset.i != null) D.pick(+t.dataset.i);
    else ({ undo: D.doUndo, redo: D.doRedo, rotL: () => D.rotate(-1), rotR: () => D.rotate(1), store: D.store, view: () => D.turnView(1), clrW: () => D.clearFinish('wall'), clrF: () => D.clearFinish('floor'), done: D.close }[t.dataset.a])?.();
    api.render();
  });
  root.addEventListener('wheel', (e) => { const s = root.querySelector('.strip'); if (s && s.contains(e.target)) { s.scrollLeft += e.deltaY; e.preventDefault(); } e.stopPropagation(); }, { passive: false });
  api.dispose = () => {
    clearInterval(timer); nav.close(); nav.dispose?.();
    globalThis.removeEventListener('pointermove', onMove, true); globalThis.removeEventListener('pointerdown', onDown, true);
    globalThis.removeEventListener('wheel', onWheel, { capture: true }); globalThis.removeEventListener('contextmenu', onCtx, true); canvas?.removeEventListener('pointerleave', onLeave);
    drawn.stop(); over.remove();
  };
  api.render();
  return api;
}
