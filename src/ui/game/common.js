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

export const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const hex = (c, d = '#ffc61a') => (typeof c === 'number' && Number.isFinite(c) ? '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6) : typeof c === 'string' && c ? c : d);
export const INERT = { el: null, close() {}, update() {}, get open() { return false; } };
export function uiSound(name, pitch = 1, volume = 1) { try { sfx.unlock?.(); sfx.play(name, { pitch, volume }); } catch (e) {} }
export function fmtTime(t) { if (!(t > 0)) return '--:--'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; }

const CSS = `
.tbg{position:absolute;inset:0;pointer-events:auto;z-index:88;font-family:var(--font,system-ui,sans-serif);color:#fff;user-select:none;-webkit-user-select:none;overflow:hidden}
.tbg *{box-sizing:border-box}
.tbg button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;padding:0}
.tbg .vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 42%,transparent 0,transparent 38%,#0a0618aa 100%)}
.tbg .fadein{animation:tbgFade .5s ease both}
.tbg kbd{display:inline-grid;place-items:center;min-width:24px;height:22px;padding:0 6px;border-radius:7px;background:#2a3252;box-shadow:0 2px 0 #12182e,inset 0 1px 0 #ffffff29;font:800 11.5px var(--font,system-ui);color:#fff;margin:0 2px;vertical-align:1px}
.tbg .hints{position:absolute;left:0;right:0;bottom:0;height:46px;display:flex;align-items:center;justify-content:center;gap:22px;font:800 13px var(--font,system-ui);color:#fff;text-shadow:0 1px 0 #0006;background:linear-gradient(180deg,#141e5000,#141e5066)}
.tbg .hints span{display:flex;align-items:center;gap:4px}
@keyframes tbgFade{from{opacity:0}to{opacity:1}}
@keyframes tbgPop{0%{opacity:0;transform:scale(.6) translateY(30px)}60%{opacity:1;transform:scale(1.06) translateY(-4px)}100%{transform:none}}
@keyframes tbgLetter{0%{opacity:0;transform:translateY(-120px) rotate(-12deg) scale(.4)}55%{opacity:1;transform:translateY(10px) rotate(4deg) scale(1.08)}75%{transform:translateY(-6px) rotate(-2deg)}100%{transform:none}}
@keyframes tbgBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes tbgPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.55;transform:scale(.97)}}
@keyframes tbgShine{0%{background-position:-160% 0}60%,100%{background-position:260% 0}}
@keyframes tbgShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-9px)}40%{transform:translateX(8px)}60%{transform:translateX(-6px)}80%{transform:translateX(4px)}}
@keyframes tbgFall{0%{transform:translate3d(0,-10vh,0) rotate(0)}100%{transform:translate3d(var(--dx,40px),112vh,0) rotate(var(--rot,360deg))}}
@keyframes tbgRise{0%{transform:translate3d(0,0,0) scale(.6);opacity:0}10%{opacity:.9}100%{transform:translate3d(var(--dx,20px),-112vh,0) scale(1.1);opacity:0}}
@keyframes tbgTwinkle{0%,100%{opacity:.15;transform:scale(.6)}50%{opacity:1;transform:scale(1.15)}}
@keyframes tbgStarIn{0%{transform:scale(0) rotate(-200deg);opacity:0}70%{transform:scale(1.35) rotate(10deg);opacity:1}100%{transform:scale(1) rotate(0)}}
@keyframes tbgRoll{from{transform:translateY(0)}to{transform:translateY(var(--roll,-2000px))}}
@keyframes tbgCursor{0%,100%{transform:translateX(0) rotate(0)}50%{transform:translateX(5px) rotate(14deg)}}
.tbg .pt{position:absolute;top:0;pointer-events:none;will-change:transform;text-shadow:0 0 8px currentColor}
.tbg .pt.fall{animation:tbgFall linear infinite}
.tbg .pt.rise{top:auto;bottom:-4vh;animation:tbgRise linear infinite}
.tbg .pt.tw{animation:tbgTwinkle ease-in-out infinite}
/* logo */
.tbg .logo{font-weight:900;line-height:.92;letter-spacing:.01em;text-align:center;white-space:normal;max-width:92vw;margin-left:auto;margin-right:auto;overflow-wrap:normal}
.tbg .logo .w{display:inline-block;white-space:nowrap;margin:0 .14em}
.tbg .logo .l{display:inline-block;animation:tbgLetter .8s cubic-bezier(.2,1.4,.4,1) both}
.tbg .logo.chunky .l{color:var(--c1);-webkit-text-stroke:.06em #2b1636;paint-order:stroke fill;text-shadow:0 .07em 0 #2b1636,0 .14em 0 color-mix(in srgb,var(--c2) 80%,#000),0 .2em .1em #0007}
.tbg .logo.rounded .l{color:#fff;text-shadow:0 .05em 0 var(--c1),0 .1em 0 var(--c2),0 .16em .08em #0006;border-radius:.2em}
.tbg .logo.neon .l{color:#fff;text-shadow:0 0 .05em #fff,0 0 .15em var(--c1),0 0 .35em var(--c1),0 0 .7em var(--c2)}
.tbg .logo.carved .l{color:color-mix(in srgb,var(--c1) 70%,#7a4e2c);text-shadow:-.02em -.02em 0 #fff7,.03em .04em 0 #3a2210,0 .1em .08em #0008;letter-spacing:.03em}
.tbg .logo.paper .l{color:var(--c1);background:#fff;padding:.02em .08em;margin:0 .02em;border-radius:.08em;box-shadow:0 .06em 0 var(--c2),0 .12em .12em #0005}
.tbg .logo.paper .l:nth-child(odd){transform:rotate(-3deg)} .tbg .logo.paper .l:nth-child(even){transform:rotate(2.5deg)}
.tbg .logo.stencil .l{color:var(--c1);letter-spacing:.06em;text-shadow:.05em .05em 0 var(--c2),.1em .1em 0 #0006;font-style:italic}
.tbg .logo.storybook .l{color:#fff6dc;font-family:Georgia,'Times New Roman',serif;font-style:italic;text-shadow:0 .04em 0 var(--c1),0 .09em 0 var(--c2),0 .14em .1em #0007}
.tbg .logo.pixel .l{color:var(--c1);font-family:'Courier New',monospace;text-shadow:.06em 0 0 var(--c2),0 .06em 0 var(--c2),.06em .06em 0 #2b1636,.12em .12em 0 #0006}
.tbg .logo .shine{background:linear-gradient(100deg,transparent 30%,#ffffffb0 45%,transparent 60%) no-repeat;background-size:60% 100%;-webkit-background-clip:text;background-clip:text;animation:tbgShine 4.5s ease-in-out 1.4s infinite}
/* shared menu list (W5a-FRONT restyle: the front end's yellow keyboard-focus ring, keycaps and bottom hint strip; same Esc = back) */
.tbg .menu{display:flex;flex-direction:column;align-items:center;gap:8px}
.tbg .mi{position:relative;min-width:290px;padding:11px 46px;border-radius:999px;font:900 23px var(--font,system-ui);text-align:center;color:#ffffffd8;background:#1b0f2c80;box-shadow:inset 0 0 0 3px #ffffff1f;transition:transform .14s cubic-bezier(.2,1.6,.4,1),background .14s,color .14s,box-shadow .14s;text-shadow:0 2px 0 #0007}
.tbg .mi.sel{color:#2b1636;background:linear-gradient(180deg,#fff7c2,var(--acc,#ffc61a));box-shadow:0 5px 0 color-mix(in srgb,var(--acc,#ffc61a) 60%,#000),0 0 0 4px #fff,0 0 26px 6px color-mix(in srgb,var(--acc,#ffc61a) 70%,transparent);transform:scale(1.07);text-shadow:none}
.tbg .mi.sel,.tbg button.sel{outline:3px solid #ffc61a;outline-offset:3px}
.tbg .mi.sel:before{content:'★';position:absolute;left:12px;top:50%;margin-top:-.62em;font-size:20px;color:#ff5a7a;animation:tbgCursor .7s ease-in-out infinite}
.tbg .mi.off{opacity:.45}
.tbg .panel{background:linear-gradient(180deg,#2a1846f2,#1a0f2ef2);border-radius:32px;box-shadow:0 0 0 4px #ffffff22,0 10px 0 #0006,0 24px 60px #0008}
.tbg .chip{display:inline-flex;align-items:center;gap:5px;padding:4px 11px;border-radius:999px;background:#ffffff1c;font:900 13px var(--font,system-ui)}
.tbg .stars{display:inline-flex;gap:3px;letter-spacing:0}
.tbg .stars i{font-style:normal;color:#ffffff38;text-shadow:none}
.tbg .stars i.on{color:#ffd23f;text-shadow:0 2px 0 #b06a00,0 0 10px #ffd23f88}
.tbg .stars i.fresh{animation:tbgStarIn .6s cubic-bezier(.2,1.5,.4,1) both}
.tbg .shake{animation:tbgShake .38s ease}
`;
let cssOn = false;
export function ensureCss() { if (cssOn || !hasDom()) return; cssOn = true; const s = document.createElement('style'); s.id = 'tbg-css'; s.textContent = CSS; document.head.append(s); }
export function addCss(id, text) { if (!hasDom() || document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = text; document.head.append(s); }
export function mountScreen(cls) {
  ensureCss();
  const el = document.createElement('div'); el.className = 'tbg ' + (cls || '');
  (document.getElementById('ui') || document.body).append(el);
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
  const words = t.split(/\s+/).filter(Boolean).map((w) => `<span class="w">${[...w].map((ch) => `<span class="l" style="animation-delay:${(0.15 + 0.055 * k++).toFixed(3)}s">${esc(ch)}</span>`).join('')}</span>`).join(' ');
  // Long titles wrap between words (the logo is capped at 92vw); the size is also capped so the longest single word fits the width.
  const longest = Math.max(1, ...t.split(/\s+/).map((w) => [...w].length));
  const base = t.length > 22 ? 'clamp(34px,5.6vw,76px)' : t.length > 12 ? 'clamp(44px,7vw,98px)' : 'clamp(56px,9vw,128px)';
  const size = `min(${base},${(80 / (longest * 0.78 + 0.3)).toFixed(2)}vw)`;
  return `<div class="logo ${esc(style)}" style="--c1:${hex(ts.color, '#ffc61a')};--c2:${hex(ts.color2, '#ff5a7a')};font-size:${size}">${words}</div>`;
}
const P_GLYPH = { leaves: ['❦', '❧', '✿'], snow: ['❄', '❅', '•'], stars: ['✦', '★', '✧'], confetti: ['■', '●', '▲', '◆'], bubbles: ['○', '◯', '°'] };
const P_COL = { leaves: ['#ffb347', '#ff7a45', '#9bd65a', '#e8c547'], snow: ['#ffffff', '#dff3ff'], stars: ['#fff6b0', '#ffd23f', '#ffffff'], confetti: ['#ff5a7a', '#ffc61a', '#4fb4ff', '#52c76a', '#9b6bff'], bubbles: ['#bff0ff', '#ffffff'] };
export function particlesHTML(kind, n = 26, seed = 7) {
  if (!kind || kind === 'none' || !P_GLYPH[kind]) return '';
  let s = seed >>> 0; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const g = P_GLYPH[kind], c = P_COL[kind]; let out = '';
  for (let i = 0; i < n; i++) {
    const x = (r() * 100).toFixed(1), size = (kind === 'snow' ? 8 + r() * 14 : 9 + r() * 16).toFixed(0), dur = (kind === 'stars' ? 1.6 + r() * 2.4 : 7 + r() * 9).toFixed(1), del = (-r() * 14).toFixed(1);
    const cls = kind === 'stars' ? 'tw' : kind === 'bubbles' ? 'rise' : 'fall';
    const top = kind === 'stars' ? `top:${(r() * 92).toFixed(1)}%;` : '';
    out += `<i class="pt ${cls}" style="left:${x}%;${top}font-size:${size}px;color:${c[i % c.length]};animation-duration:${dur}s;animation-delay:${del}s;--dx:${((r() - 0.5) * 180).toFixed(0)}px;--rot:${((r() - 0.5) * 900).toFixed(0)}deg;opacity:${(0.45 + r() * 0.5).toFixed(2)}">${g[i % g.length]}</i>`;
  }
  return `<div class="pts" style="position:absolute;inset:0;pointer-events:none;overflow:hidden">${out}</div>`;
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
