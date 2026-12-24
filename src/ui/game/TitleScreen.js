// V1-09 Title screen of a played game (PLAN3 3.7, editor_ux 12.5). The game's own level turns slowly behind it (GameRunner drives
// the camera); this module draws the logo, subtitle, press-start prompt, particles and the main menu.
//   openTitleScreen({ game, canContinue, onPlay(), onContinue?(), onCredits(), onQuit(), skipPress }) -> { el, close() }
// Flow: logo bounces in -> "Press Enter" pulses (any confirm key or a click) -> menu: Continue (if a save exists) · Play · Credits · Quit.
import { mountScreen, navLoop, logoHTML, particlesHTML, esc, uiSound, listNav, addCss, hasDom, INERT, hex } from './common.js';

const CSS = `
.tbg.title{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8u}
.tbg.title .sub{padding:6u 28u 9u 16u;font-size:16u;--hh:ribbon var(--acc2)}
.tbg.title .slot{min-height:150u;padding-top:22u;display:flex;justify-content:center;align-items:flex-start}
.tbg.title .press{padding:10u 24u 14u;font-size:20u;color:#5b3a2b;--hh:patch gold stars 14;animation:tbgBob 1.6s ease-in-out infinite}
.tbg.title .menu{animation:tbgPop .25s ease-out backwards}
.tbg.title .foot{position:absolute;left:10u;bottom:8u;font-size:13u;--hh-text:bare}
`;

export function openTitleScreen(o = {}) {
  if (!hasDom()) return INERT;
  addCss('tbg-title-css', CSS);
  const g = o.game || {}; const ts = g.titleScreen || {};
  const el = mountScreen('title');
  const sub = ts.sub || (g.author ? `A Toybox game by ${g.author}` : 'A Toybox game');
  el.innerHTML = `${particlesHTML(ts.particles, ts.particles === 'stars' ? 38 : 28)}
    <div class="lg">${logoHTML(ts, ts.logo || g.title)}</div><div class="sub">${esc(sub)}</div>
    <div class="slot"></div><div class="foot">Made with Toybox</div>`;
  el.style.setProperty('--acc2', hex(ts.color2, '#ff5a7a'));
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
  const toMenu = () => { state = 'menu'; uiSound('powerup', 1.15, 0.8); render(); };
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
