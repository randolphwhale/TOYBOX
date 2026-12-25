// V1-09 Story pages (GameProject.story.intro / outro): a storybook card with a typewriter line per page, shown after a new game
// starts and before the credits.
//   openStoryCard({ pages: [{text, who?}], color, onDone() }) -> { el, close() }
// Enter / Space / click: finish the line, then next page · Esc: skip all.
import { mountScreen, navLoop, esc, uiSound, addCss, hasDom, INERT, hex } from './common.js';

const CSS = `
.tbg.story{display:grid;place-items:center;--hh:veil #2a2140 .5}
.tbg.story .book{position:relative;width:min(500u,94vw);min-height:190u;padding:26u 38u 42u;color:#5b3a2b;--hh:sheet var(--acc) stars .004}
.tbg.story .who{display:inline-block;font-size:16u;color:#fffaf0;margin:-42u 0 14u -24u;padding:7u 26u 11u 14u;--hh:ribbon var(--acc)} .tbg.story .who:empty{visibility:hidden}
.tbg.story .txt{font-size:19u;line-height:1.3;min-height:3em;white-space:pre-wrap}
.tbg.story .pg{position:absolute;left:0;right:0;bottom:20u;display:flex;justify-content:center;gap:6u} .tbg.story .pg i{width:9u;height:9u;--hh:sunk #ecd8ae 5} .tbg.story .pg i.on{--hh:plain var(--acc) 5}
.tbg.story .nx{position:absolute;right:26u;bottom:15u;font-size:15u;animation:tbgBob 1.2s ease-in-out infinite}
`;

export function openStoryCard(o = {}) {
  const pages = (o.pages || []).filter((p) => p?.text);
  if (!hasDom() || !pages.length) { o.onDone?.(); return INERT; }
  addCss('tbg-story-css', CSS);
  const el = mountScreen('story'); el.style.setProperty('--acc', hex(o.color, '#ffb21a'));
  let i = 0, shown = 0, closed = false;
  const render = () => {
    const p = pages[i];
    el.innerHTML = `<div class="book"><div class="who">${esc(p.who || '')}</div><div class="txt"></div><div class="pg">${pages.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><div class="nx" style="visibility:hidden">${i < pages.length - 1 ? 'Next' : 'Begin'} <kbd>Enter</kbd></div></div>`;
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
