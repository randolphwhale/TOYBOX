// V1-09 Game front end: shared look and plumbing for TitleScreen, FileSelect, WorldMap, LevelClear, Credits and StoryCard.
//   mountScreen(cls) -> element under #ui (z above the HUD and its win card, below the travel curtain)
//   navLoop(fn(nav, dt), { id?, el? }) -> stop()   one MenuNav (src/input/MenuNav.js) polled once per animation frame (never per
//                                      substep). F2: the screen is a pointer modal of src/input/uiStack.js while its loop runs (the
//                                      cursor shows, play input is neutral, Esc arrives as nav.back for the TOP screen only)
//   uiSound(name, pitch?)              menu sounds through the shared Sfx
//   logoHTML(titleScreen), particlesHTML(kind, n), esc(text), hex(color), starsHTML(got, max, {fresh})
// Every screen works with a controller (input/padKeys.js), with keyboard only (arrows / WASD, Enter / Space, Esc / Backspace, Q / E tabs) and with the mouse
// (hover selects, click confirms). Node-safe: with no DOM every opener returns an inert handle.
import { createMenuNav, createKeyState } from '../../input/MenuNav.js';
import { padKeys } from '../../input/padKeys.js';
import { openModal } from '../../input/uiStack.js';
import { sfx } from '../../audio/Sfx.js';
import { mirror, units } from '../handheld/mirror.js';

export const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const hex = (c, d = '#ffc61a') => (typeof c === 'number' && Number.isFinite(c) ? '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6) : typeof c === 'string' && c ? c : d);
export const INERT = { el: null, close() {}, update() {}, get open() { return false; } };
export function uiSound(name, pitch = 1, volume = 1) { try { sfx.unlock?.(); sfx.play(name, { pitch, volume }); } catch (e) {} }
export function fmtTime(t) { if (!(t > 0)) return '--:--'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; }

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.tbg{position:absolute;inset:0;pointer-events:auto;z-index:88;user-select:none;-webkit-user-select:none;overflow:hidden;color:#fff}
.tbg *{box-sizing:border-box}
.tbg button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;padding:0}
.tbg :is(h1,h2,h3,p){margin:0;font-size:inherit;font-weight:inherit} .tbg i{font-style:normal}
.tbg kbd{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-width:18u;height:19u;padding:0 5u 2u;margin:0 1u;font-size:14u;color:#fff;--hh:key;--hh-text:plain}
.tbg .hints{position:absolute;left:0;right:0;bottom:4u;height:22u;display:flex;align-items:center;justify-content:center;gap:16u;font-size:14u}
.tbg .hints span{display:flex;align-items:center;gap:3u;--hh-text:bare}
@keyframes tbgFade{from{opacity:0}to{opacity:1}}
@keyframes tbgPop{from{transform:translateY(14u)}to{transform:none}}
@keyframes tbgLetter{0%{transform:translateY(-130u)}55%{transform:translateY(8u)}78%{transform:translateY(-3u)}100%{transform:none}}
@keyframes tbgBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4u)}}
@keyframes tbgShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6u)}40%{transform:translateX(5u)}60%{transform:translateX(-4u)}80%{transform:translateX(2u)}}
@keyframes tbgFall{0%{transform:translate(0,-20u)}100%{transform:translate(var(--dx,40px),104vh)}}
@keyframes tbgRise{0%{transform:translate(0,0)}100%{transform:translate(var(--dx,20px),-108vh)}}
@keyframes tbgTwinkle{0%,100%{opacity:.1}50%{opacity:1}}
.tbg .pt{position:absolute;top:0;pointer-events:none}
.tbg .pt.fall{animation:tbgFall linear infinite} .tbg .pt.rise{top:auto;bottom:-20u;animation:tbgRise linear infinite} .tbg .pt.tw{animation:tbgTwinkle ease-in-out infinite}
/* the game's own name, cut from felt in the maker's style (mirror.js letter) */
.tbg .logo{font-weight:400;line-height:1.22;text-align:center;max-width:94vw;margin:0 auto}
.tbg .logo .w{display:inline-block;white-space:nowrap;margin:0 .12em}
.tbg .logo .l{display:inline-block;height:1.2em;min-width:.4em;padding:0 .045em;--hh-text:none;animation:tbgLetter .6s ease-out both}
/* shared menu list */
.tbg .menu{display:flex;flex-direction:column;align-items:center;gap:5u}
.tbg .mi{position:relative;min-width:190u;padding:7u 24u 11u;font-size:19u;text-align:center;color:#5b3a2b;--hh:btn cream 8 paper}
.tbg .mi.sel{color:#fffaf0;--hh:band} .tbg .mi.off{opacity:.45}
.tbg .panel{color:#5b3a2b;--hh:card #fffaf0 paper 8}
.tbg .chip{display:inline-flex;align-items:center;gap:4u;padding:3u 9u;font-size:14u;--hh:sunk #f3dfb6 6}
.tbg .stars{display:inline-flex;gap:1u} .tbg .stars i{width:14u;height:14u;--hh:star;--hh-text:none} .tbg .stars i.on{--hh:star on}
.tbg .shake{animation:tbgShake .38s ease}
@media (prefers-reduced-motion:reduce){.tbg .logo .l,.tbg .pt.fall,.tbg .pt.rise{animation:none}} html[data-tb-reduce-motion] .tbg .l{animation:none}
`;
let cssOn = false;
export function ensureCss() { if (cssOn || !hasDom()) return; cssOn = true; const s = document.createElement('style'); s.id = 'tbg-css'; s.textContent = units(CSS); document.head.append(s); }
export function addCss(id, text) { if (!hasDom() || document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = units(text); document.head.append(s); }
export function mountScreen(cls, o = {}) { // o.drawn === false: the screen draws itself (LevelClear)
  ensureCss();
  const el = document.createElement('div'); el.className = 'tbg ' + (cls || '');
  (document.getElementById('ui') || document.body).append(el); if (o.drawn !== false) mirror(el);
  return el;
}

// One MenuNav per open screen, polled per animation frame. fn returns nothing; stop() ends the loop and frees the key state.
let screenSeq = 0;
export function navLoop(fn, o = {}) {
  if (!hasDom()) return () => {};
  const keys = createKeyState(window); const nav = createMenuNav({ keys }), pad = padKeys((c, on) => keys.feed(c, on)); nav.reset();
  let raf = 0, last = performance.now(), alive = true, pendingBack = false;
  const modal = openModal(o.id || 'game-screen-' + ++screenSeq, { pointer: true, block: true, el: o.el || null, kind: 'game-screen', back: () => { pendingBack = true; } });
  const tick = (now) => {
    if (!alive) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    if (modal.isTop) pad.poll(); else pad.reset();
    const r = nav.update(dt);
    if (modal.open && !modal.isTop) { pendingBack = false; if (alive) raf = requestAnimationFrame(tick); return; } // a modal on top owns the keys
    if (pendingBack) { pendingBack = false; r.back = true; }
    try { fn(r, dt); } catch (e) { console.error('[game ui]', e); }
    if (alive) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  // keys the screen handles itself must not leak to the page (Space scrolling, Tab moving the focus, Backspace leaving play)
  const block = (e) => { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace', 'Enter'].includes(e.code) && !/INPUT|TEXTAREA/.test(e.target?.tagName || '')) { e.preventDefault(); if (e.code === 'Tab') e.stopImmediatePropagation(); } };
  addEventListener('keydown', block, true);
  return () => { alive = false; cancelAnimationFrame(raf); removeEventListener('keydown', block, true); modal.close(); nav.dispose(); keys.dispose(); };
}

export function logoHTML(ts = {}, text) {
  const t = String(text ?? ts.logo ?? 'Toybox');
  const style = ts.style || 'chunky';
  let k = 0;
  const words = t.split(/\s+/).filter(Boolean).map((w) => `<span class="w">${[...w].map((ch) => `<span class="l" style="--hh:letter ${hex(ts.color, '#ffc61a')} ${hex(ts.color2, '#ff5a7a')} ${esc(style)};animation-delay:${(0.15 + 0.055 * k++).toFixed(3)}s">${esc(ch)}</span>`).join('')}</span>`).join(' ');
  // Long titles wrap between words (the logo is capped at 92vw); the size is also capped so the longest single word fits the width.
  const longest = Math.max(1, ...t.split(/\s+/).map((w) => [...w].length));
  const base = t.length > 22 ? '7vw' : t.length > 12 ? '8.4vw' : '12vw';
  const size = `min(${base},${(84 / (longest * 0.72 + 0.3)).toFixed(2)}vw,24vh)`;
  return `<div class="logo ${esc(style)}" style="font-size:${size}">${words}</div>`;
}
const P_KIND = { leaves: 'leaf', snow: 'snow', stars: 'star', confetti: 'paper', bubbles: 'bubble' };
const P_COL = { leaves: ['#ffb347', '#ff7a45', '#9bd65a', '#e8c547'], snow: ['#ffffff', '#dff3ff'], stars: ['#fff6b0', '#ffd23f', '#ffffff'], confetti: ['#ff5a7a', '#ffc61a', '#4fb4ff', '#52c76a', '#9b6bff'], bubbles: ['#bff0ff', '#ffffff'] };
export function particlesHTML(kind, n = 26, seed = 7) {
  if (!kind || kind === 'none' || !P_KIND[kind]) return '';
  let s = seed >>> 0; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const c = P_COL[kind]; let out = '';
  for (let i = 0; i < n; i++) {
    const x = (r() * 100).toFixed(1), size = (kind === 'snow' ? 8 + r() * 14 : 9 + r() * 16).toFixed(0), dur = (kind === 'stars' ? 1.6 + r() * 2.4 : 7 + r() * 9).toFixed(1), del = (-r() * 14).toFixed(1);
    const cls = kind === 'stars' ? 'tw' : kind === 'bubbles' ? 'rise' : 'fall';
    const top = kind === 'stars' ? `top:${(r() * 92).toFixed(1)}%;` : '';
    out += `<i class="pt ${cls}" style="left:${x}%;${top}--hh:bit ${P_KIND[kind]} ${c[i % c.length]} ${i};width:${size}u;height:${size}u;animation-duration:${dur}s;animation-delay:${del}s;--dx:${((r() - 0.5) * 180).toFixed(0)}px;--rot:${((r() - 0.5) * 900).toFixed(0)}deg;opacity:${(0.45 + r() * 0.5).toFixed(2)}"></i>`;
  }
  return units(`<div class="pts" style="position:absolute;inset:0;pointer-events:none;overflow:hidden">${out}</div>`);
}
export function starsHTML(got, max, o = {}) {
  let s = ''; const fresh = o.fresh || 0;
  for (let i = 0; i < max; i++) s += `<i class="${i < got ? 'on' : ''}${i >= got - fresh && i < got && fresh ? ' fresh' : ''}" style="${fresh ? `animation-delay:${(o.delay || 0) + (i - (got - fresh)) * 0.25}s` : ''}">★</i>`;
  return `<span class="stars">${s}</span>`;
}
// a vertical / horizontal list helper: keeps sel in range, plays the blip, toggles .sel
export function listNav(items, sel, d, { wrap = true, sound = true } = {}) {
  const n = items.length; if (!n || !d) return sel;
  let ns = sel + d; if (wrap) ns = (ns + n) % n; else ns = Math.max(0, Math.min(n - 1, ns));
  if (ns !== sel && sound) uiSound('blip', 1 + ns * 0.03);
  return ns;
}
