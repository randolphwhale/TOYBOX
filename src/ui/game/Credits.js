// V1-09 Credits roll (PLAN3 3.7, editor_ux 12.7): the game's logo, the maker's sections of names, an auto "Made with Toybox" block,
// the player's results (play time, stars, completion; gold border at 100 %), then "The End".
//   openCredits({ game, results: {playtime, stars, starsMax, percent, + W5a I7: deaths, kinds [{label, icon, n}], favMove, clears}, onDone() })
//   -> { el, close() }. With results (not from the title) a stats page comes first (Enter / click or 7 s moves on to the roll), and the
//   end card wears a "100 %" stamp when the game is complete.
// Hold Enter / Space (or the mouse button) to roll faster; Esc skips to the end card; Enter on the end card finishes.
import { mountScreen, navLoop, esc, uiSound, addCss, hasDom, INERT, logoHTML, particlesHTML } from './common.js';

const CSS = `
.tbg.credits{background:radial-gradient(ellipse at 50% 120%,#3b2370 0,#0a0618 70%);animation:tbgFade .8s both}
.tbg.credits .roll{position:absolute;left:0;right:0;top:62%;display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;will-change:transform}
.tbg.credits .roll .logo{margin-bottom:40px}
.tbg.credits h2{margin:44px 0 10px;font:900 15px var(--font,system-ui);letter-spacing:.22em;text-transform:uppercase;color:#ffd23f;text-shadow:0 2px 0 #0008}
.tbg.credits .n{font:900 28px var(--font,system-ui);text-shadow:0 3px 0 #0008;line-height:1.35}
.tbg.credits .res{margin-top:46px;padding:20px 34px;border-radius:24px;background:#ffffff10;box-shadow:inset 0 0 0 3px #ffffff22;display:flex;gap:30px}
.tbg.credits .res.gold{box-shadow:inset 0 0 0 4px #ffd23f,0 0 40px #ffd23f66}
.tbg.credits .res div{display:flex;flex-direction:column;gap:2px} .tbg.credits .res b{font:900 26px var(--font,system-ui)} .tbg.credits .res small{font:800 12px var(--font,system-ui);color:#ffffff99;text-transform:uppercase;letter-spacing:.06em}
.tbg.credits .end{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:18px}
.tbg.credits .end.on{display:flex;animation:tbgFade 1s both}
.tbg.credits .end b{font:900 clamp(54px,8vw,104px) Georgia,'Times New Roman',serif;font-style:italic;color:#fff6dc;text-shadow:0 5px 0 #ff5a7a,0 10px 0 #0007}
.tbg.credits .end small{font:900 18px var(--font,system-ui);color:#ffffffc0;animation:tbgPulse 1.4s ease-in-out infinite}
.tbg.credits .sp{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;animation:tbgFade .6s both}
.tbg.credits .sp h1{margin:0;font:900 clamp(30px,4vw,46px) var(--font,system-ui);text-shadow:0 4px 0 #0008}
.tbg.credits .sp .grid{display:grid;grid-template-columns:repeat(3,minmax(150px,1fr));gap:12px;width:min(720px,90vw)}
.tbg.credits .sp .grid div{display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px 10px;border-radius:18px;background:#ffffff12;box-shadow:inset 0 0 0 2px #ffffff1f;animation:tbgPop .45s cubic-bezier(.2,1.6,.4,1) backwards}
.tbg.credits .sp .grid b{font:900 26px var(--font,system-ui)} .tbg.credits .sp .grid small{font:800 12px var(--font,system-ui);color:#ffffff99;text-transform:uppercase;letter-spacing:.06em}
.tbg.credits .sp > small{font:900 16px var(--font,system-ui);color:#ffffffb0;animation:tbgPulse 1.4s ease-in-out infinite}
.tbg.credits .stamp{padding:8px 26px;border:5px solid #ffd23f;border-radius:16px;font:900 44px var(--font,system-ui);color:#ffd23f;transform:rotate(-8deg);text-shadow:0 3px 0 #0008;box-shadow:0 0 30px #ffd23f66;animation:tbgPop .6s cubic-bezier(.2,1.8,.4,1) .4s backwards}
`;

export function openCredits(o = {}) {
  if (!hasDom()) { o.onDone?.(); return INERT; }
  addCss('tbg-credits-css', CSS);
  const g = o.game || {}; const r = o.results || {};
  const el = mountScreen('credits');
  const secs = (g.credits?.sections || []).filter((s) => s.names?.length);
  if (!secs.length && g.author) secs.push({ title: 'Made by', names: [g.author] });
  const block = (t, names) => `<h2>${esc(t)}</h2>${names.map((n) => `<div class="n">${esc(n)}</div>`).join('')}`;
  const pct = Math.round(r.percent || 0);
  el.innerHTML = `${particlesHTML('stars', 46, 23)}<div class="roll">${logoHTML({ ...(g.titleScreen || {}), style: g.titleScreen?.style || 'chunky' }, g.titleScreen?.logo || g.title)}
    ${secs.map((s) => block(s.title || 'Thanks', s.names)).join('')}
    ${block('Built with', ['Toybox Builder'])}${block('Starring', ['You!'])}
    <div class="res${pct >= 100 ? ' gold' : ''}"><div><b>${esc(r.playtime || '0:00')}</b><small>Play time</small></div><div><b>★ ${r.stars | 0}${r.starsMax ? ' / ' + r.starsMax : ''}</b><small>Stars</small></div><div><b>${pct}%</b><small>Complete</small></div></div>
    <div style="height:30vh"></div></div><div class="end"><b>The End</b>${pct >= 100 ? '<div class="stamp">100 %</div>' : ''}<small>Thanks for playing! Press Enter</small></div>`;
  // W5a I7: the stats page first (only after a real finish, never from the title's Credits button)
  let stats = null;
  if (r.playtime) {
    const cells = [[r.playtime, 'Play time'], [`★ ${r.stars | 0}${r.starsMax ? ' / ' + r.starsMax : ''}`, 'Stars'], [`${pct}%`, 'Complete'], [String(r.deaths | 0), 'Tumbles'],
      ...(r.favMove ? [[r.favMove, 'Favourite move']] : []), ...(r.kinds || []).map((k) => [`${k.icon || ''} ${k.n}`.trim(), k.label])];
    stats = document.createElement('div'); stats.className = 'sp';
    stats.innerHTML = `<h1>Your adventure</h1><div class="grid">${cells.map(([v, l], i) => `<div style="animation-delay:${0.2 + i * 0.12}s"><b>${esc(v)}</b><small>${esc(l)}</small></div>`).join('')}</div><small>Press Enter for the credits</small>`;
    el.appendChild(stats); el.querySelector('.roll').style.visibility = 'hidden';
  }
  const roll = el.querySelector('.roll'); const end = el.querySelector('.end');
  let y = 0, closed = false, done = false, fast = false;
  const H = () => roll.offsetHeight + (el.clientHeight || 720) * 0.62;
  const finish = () => { if (done) return; done = true; roll.style.display = 'none'; end.classList.add('on'); uiSound('win', 1, 0.8); };
  let statsT = 7; const leaveStats = () => { if (!stats) return; stats.remove(); stats = null; roll.style.visibility = ''; arm = 0.4; };
  el.addEventListener('pointerdown', () => { fast = true; }); el.addEventListener('pointerup', () => { fast = false; });
  el.addEventListener('click', () => { if (stats) { leaveStats(); return; } if (done) { o.onDone?.(); } });
  // raw held state for "hold to speed up" (MenuNav reports edges only)
  const heldKeys = new Set(); const navKeys = ['Enter', 'Space'];
  const kd = (e) => heldKeys.add(e.code), ku = (e) => heldKeys.delete(e.code);
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  let arm = 0.6;
  const stop = navLoop((n, dt) => {
    if (closed) return;
    if (arm > 0) arm -= dt;
    if (stats) { statsT -= dt; if (statsT <= 0 || ((n.confirm || n.back) && arm <= 0)) leaveStats(); return; }
    const held = navKeys.some((k) => heldKeys.has(k));
    if (!done) {
      y += dt * (fast || held ? 260 : 52); roll.style.transform = `translateY(${-y}px)`;
      if (y > H()) finish();
      if (n.back && arm <= 0) finish();
    } else if ((n.confirm || n.back) && arm <= 0) { o.onDone?.(); }
  }, { el, id: 'game-credits' });
  return { el, get open() { return !closed; }, close() { if (closed) return; closed = true; stop(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); el.style.transition = 'opacity .4s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 420); } };
}
