// V1-09 Title screen of a played game (PLAN3 3.7, editor_ux 12.5). The game's own level turns slowly behind it (GameRunner drives
// the camera); this module draws the logo, subtitle, press-start prompt, particles and the main menu.
//   openTitleScreen({ game, canContinue, onPlay(), onContinue?(), onCredits(), onQuit(), skipPress }) -> { el, close() }
// Flow: logo bounces in -> "Press Enter" pulses (any confirm key or a click) -> menu: Continue (if a save exists) · Play · Credits · Quit.
import { mountScreen, navLoop, logoHTML, particlesHTML, esc, uiSound, listNav, addCss, hasDom, INERT, hex } from './common.js';

const CSS = `
.tbg.title{display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(180deg,#0b062055 0,transparent 35%,transparent 60%,#0b0620b0 100%)}
.tbg.title .lg{margin-top:-6vh;animation:tbgBob 4s ease-in-out 1.6s infinite;filter:drop-shadow(0 10px 18px #0006)}
.tbg.title .sub{margin-top:18px;font:900 clamp(15px,1.7vw,22px) var(--font,system-ui);color:#fff;letter-spacing:.04em;text-shadow:0 2px 0 #0008;opacity:0;animation:tbgFade .6s ease 1.1s both}
.tbg.title .press{margin-top:9vh;font:900 clamp(18px,2vw,26px) var(--font,system-ui);color:#fff;text-shadow:0 3px 0 #0008,0 0 18px #fff6;animation:tbgFade .5s ease 1.4s both,tbgPulse 1.4s ease-in-out 1.9s infinite;letter-spacing:.06em}
.tbg.title .menu{margin-top:6vh;animation:tbgPop .45s cubic-bezier(.2,1.4,.4,1) backwards}
.tbg.title .foot{position:absolute;left:18px;bottom:14px;font:800 12px var(--font,system-ui);color:#ffffffa0;text-shadow:0 1px 0 #0008}
.tbg.title .flash{position:absolute;inset:0;background:#fff;pointer-events:none;opacity:0}
.tbg.title .flash.go{animation:tbgFlash .45s ease-out}
@keyframes tbgFlash{0%{opacity:.75}100%{opacity:0}}
`;

export function openTitleScreen(o = {}) {
  if (!hasDom()) return INERT;
  addCss('tbg-title-css', CSS);
  const g = o.game || {}; const ts = g.titleScreen || {};
  const el = mountScreen('title');
  const sub = ts.sub || (g.author ? `A Toybox game by ${g.author}` : 'A Toybox game');
  el.innerHTML = `${particlesHTML(ts.particles, ts.particles === 'stars' ? 38 : 28)}<div class="vig"></div>
    <div class="lg">${logoHTML(ts, ts.logo || g.title)}</div><div class="sub">${esc(sub)}</div>
    <div class="slot"></div><div class="foot">Made with Toybox</div><div class="flash"></div>`;
  el.style.setProperty('--acc', hex(ts.color, '#ffc61a'));
  const slot = el.querySelector('.slot');
  const items = [];
  if (o.canContinue && o.onContinue) items.push({ id: 'continue', label: 'Continue' });
  items.push({ id: 'play', label: g.saveSlots === 0 ? 'Play' : o.canContinue ? 'Choose a file' : 'Start game' });
  items.push({ id: 'credits', label: 'Credits' });
  if (o.onQuit) items.push({ id: 'quit', label: 'Leave game' });
  let state = ts.pressStart === false || o.skipPress ? 'menu' : 'press', sel = 0, closed = false, armT = 0.35;
  const render = () => {
    if (state === 'press') { slot.innerHTML = `<div class="press">${esc(ts.prompt || 'Press Enter')}</div>`; return; }
    slot.innerHTML = `<div class="menu">${items.map((it, i) => `<button class="mi${i === sel ? ' sel' : ''}" data-i="${i}">${esc(it.label)}</button>`).join('')}</div>`;
    slot.querySelectorAll('.mi').forEach((b) => {
      b.onmouseenter = () => { const i = +b.dataset.i; if (i !== sel) { sel = i; uiSound('blip', 1 + i * 0.03); paint(); } };
      b.onclick = (e) => { e.stopPropagation(); sel = +b.dataset.i; choose(); };
    });
  };
  const paint = () => slot.querySelectorAll('.mi').forEach((b, i) => b.classList.toggle('sel', i === sel));
  const toMenu = () => { state = 'menu'; uiSound('powerup', 1.15, 0.8); const f = el.querySelector('.flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); render(); };
  const choose = () => {
    const it = items[sel]; if (!it || closed) return;
    uiSound(it.id === 'quit' ? 'ui' : 'coin', 1.1);
    if (it.id === 'continue') o.onContinue?.(); else if (it.id === 'play') o.onPlay?.(); else if (it.id === 'credits') o.onCredits?.(); else if (it.id === 'quit') o.onQuit?.();
  };
  el.addEventListener('click', () => { if (state === 'press' && armT <= 0) toMenu(); });
  render();
  const stop = navLoop((n, dt) => {
    if (closed) return; if (armT > 0) { armT -= dt; return; }
    if (state === 'press') { if (n.confirm) toMenu(); else if (n.back && o.onQuit) { uiSound('ui'); o.onQuit(); } return; }
    if (n.dy) { sel = listNav(items, sel, n.dy); paint(); }
    if (n.confirm) choose();
    else if (n.back) { if (ts.pressStart !== false && !o.skipPress) { state = 'press'; uiSound('ui', 0.8); render(); } }
  }, { el, id: 'game-titlescreen' });
  return { el, get open() { return !closed; }, close() { if (closed) return; closed = true; stop(); el.style.transition = 'opacity .25s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 260); } };
}
