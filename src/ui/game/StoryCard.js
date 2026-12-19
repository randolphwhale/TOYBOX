// V1-09 Story pages (GameProject.story.intro / outro): a storybook card with a typewriter line per page, shown after a new game
// starts and before the credits.
//   openStoryCard({ pages: [{text, who?}], color, onDone() }) -> { el, close() }
// Enter / Space / click: finish the line, then next page · Esc: skip all.
import { mountScreen, navLoop, esc, uiSound, addCss, hasDom, INERT, hex } from './common.js';

const CSS = `
.tbg.story{display:grid;place-items:center;background:radial-gradient(ellipse at 50% 50%,#3b2a1acc,#0b0620f0 80%);animation:tbgFade .4s both}
.tbg.story .book{position:relative;width:min(760px,90vw);min-height:300px;padding:44px 56px 64px;border-radius:18px 28px 28px 18px;background:linear-gradient(90deg,#efe0bf 0,#fff6df 6%,#fff6df 94%,#e9d6ae 100%);color:#3a2616;
  box-shadow:0 0 0 6px var(--acc),0 0 0 10px #2b1636,0 18px 0 #0008,0 30px 60px #000a;animation:tbgPop .5s cubic-bezier(.2,1.4,.4,1) backwards}
.tbg.story .who{font:900 15px var(--font,system-ui);letter-spacing:.14em;text-transform:uppercase;color:color-mix(in srgb,var(--acc) 70%,#3a2616);margin-bottom:12px}
.tbg.story .txt{font:600 clamp(20px,2.2vw,27px)/1.5 Georgia,'Times New Roman',serif;min-height:3em;white-space:pre-wrap}
.tbg.story .txt:first-letter{font-size:2.1em;font-weight:900;color:color-mix(in srgb,var(--acc) 80%,#3a2616);float:left;line-height:.9;margin:6px 8px 0 0}
.tbg.story .pg{position:absolute;left:0;right:0;bottom:18px;display:flex;justify-content:center;gap:8px}
.tbg.story .pg i{width:10px;height:10px;border-radius:50%;background:#3a261633} .tbg.story .pg i.on{background:var(--acc);transform:scale(1.3)}
.tbg.story .nx{position:absolute;right:24px;bottom:16px;font:900 14px var(--font,system-ui);color:#3a2616aa;animation:tbgPulse 1.2s ease-in-out infinite}
`;

export function openStoryCard(o = {}) {
  const pages = (o.pages || []).filter((p) => p?.text);
  if (!hasDom() || !pages.length) { o.onDone?.(); return INERT; }
  addCss('tbg-story-css', CSS);
  const el = mountScreen('story'); el.style.setProperty('--acc', hex(o.color, '#ffb21a'));
  let i = 0, shown = 0, closed = false;
  const render = () => {
    const p = pages[i];
    el.innerHTML = `<div class="book"><div class="who">${esc(p.who || '')}</div><div class="txt"></div><div class="pg">${pages.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><div class="nx" style="visibility:hidden">${i < pages.length - 1 ? 'Next ▸' : 'Begin ▸'} <kbd style="background:#3a261622;color:#3a2616">Enter</kbd></div></div>`;
    shown = 0;
  };
  const full = () => shown >= pages[i].text.length;
  const next = () => {
    if (!full()) { shown = pages[i].text.length; return; }
    if (i < pages.length - 1) { i++; uiSound('door', 1.6, 0.5); render(); } else { uiSound('coin', 1.1); o.onDone?.(); }
  };
  el.addEventListener('click', () => next());
  render();
  let arm = 0.3, acc = 0;
  const stop = navLoop((n, dt) => {
    if (closed) return;
    const t = pages[i].text;
    if (shown < t.length) { acc += dt * 46; const k = Math.floor(acc); if (k) { acc -= k; const before = shown; shown = Math.min(t.length, shown + k); if (Math.floor(before / 3) !== Math.floor(shown / 3) && /\S/.test(t[shown - 1] || '')) uiSound('blip', 1.6, 0.25); } }
    const tx = el.querySelector('.txt'); if (tx && tx.textContent.length !== shown) tx.textContent = t.slice(0, shown);
    const nx = el.querySelector('.nx'); if (nx) nx.style.visibility = full() ? 'visible' : 'hidden';
    if (arm > 0) { arm -= dt; return; }
    if (n.confirm) next(); else if (n.back) { uiSound('ui', 0.8); o.onDone?.(); }
  }, { el, id: 'game-storycard' });
  return { el, get open() { return !closed; }, close() { if (closed) return; closed = true; stop(); el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); } };
}
