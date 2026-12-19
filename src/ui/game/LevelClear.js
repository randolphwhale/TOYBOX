// V1-09 Level-clear card (PLAN3 3.7, mech_world 11.4): banner, star slots that fill one by one, a count-up of time / coins /
// treasures with "New record!" ribbons, unlock news, then the choices.
//   openLevelClear({ title, levelName, color, stars: {got, max, fresh}, time, best, newTime, coins, newCoins, got, gotMax, gotFresh,
//                    news: [text], buttons: [{id, label}], onChoose(id), + W5a: kinds [{kind, label, icon, got, max}] (I3),
//                    medal {name: 'Gold'|'Silver'|'Bronze', fresh} (I5) }) -> { el, close() }
// Enter on the first beat skips the count-up; after it, ↑/↓ pick a button and Enter confirms.
import { mountScreen, navLoop, esc, uiSound, addCss, hasDom, INERT, hex, starsHTML, fmtTime, particlesHTML } from './common.js';

const CSS = `
.tbg.clear{display:grid;place-items:center;background:radial-gradient(ellipse at 50% 45%,#2a184680 0,#0b0620d8 75%);animation:tbgFade .35s both}
.tbg.clear .card{position:relative;width:min(560px,92vw);padding:30px 34px 24px;text-align:center;animation:tbgPop .55s cubic-bezier(.2,1.4,.4,1) .1s backwards}
.tbg.clear .ban{position:absolute;left:0;right:0;margin:0 auto;width:max-content;top:-38px;transform:rotate(-2deg);white-space:nowrap;padding:12px 40px;border-radius:18px;font:900 clamp(30px,4vw,44px) var(--font,system-ui);color:#2b1636;
  background:linear-gradient(180deg,#fff7c2,var(--acc));box-shadow:0 6px 0 color-mix(in srgb,var(--acc) 55%,#000),0 0 0 5px #fff,0 0 40px 6px color-mix(in srgb,var(--acc) 60%,transparent);animation:tbgPop .5s cubic-bezier(.2,1.6,.4,1) .25s backwards}
.tbg.clear .ban:before,.tbg.clear .ban:after{content:'★';position:absolute;top:50%;margin-top:-.55em;font-size:.6em;color:#ff5a7a}
.tbg.clear .ban:before{left:14px} .tbg.clear .ban:after{right:14px}
.tbg.clear .lvl{margin-top:26px;font:900 22px var(--font,system-ui);text-shadow:0 2px 0 #0008}
.tbg.clear .bigstars{margin:14px 0 6px;font-size:58px;line-height:1}
.tbg.clear .bigstars .stars{gap:10px}
.tbg.clear .rows{display:flex;flex-direction:column;gap:8px;margin:16px 0 4px}
.tbg.clear .row{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;border-radius:14px;background:#ffffff12;font:800 16px var(--font,system-ui);opacity:0;transform:translateX(-24px);transition:opacity .25s,transform .3s cubic-bezier(.2,1.5,.4,1)}
.tbg.clear .row.in{opacity:1;transform:none}
.tbg.clear .row b{font:900 22px var(--font,system-ui);font-variant-numeric:tabular-nums}
.tbg.clear .rec{margin-left:10px;padding:3px 9px;border-radius:999px;background:linear-gradient(180deg,#ff8fb0,#ff4f7f);font:900 11px var(--font,system-ui);text-transform:uppercase;letter-spacing:.05em;box-shadow:0 2px 0 #0005;animation:tbgPop .4s cubic-bezier(.2,1.6,.4,1) backwards,tbgPulse 1.2s ease-in-out .4s infinite}
.tbg.clear .news{margin-top:12px;display:flex;flex-direction:column;gap:6px}
.tbg.clear .news div{padding:10px 14px;border-radius:14px;background:linear-gradient(90deg,#4fd1ff33,#9b6bff33);box-shadow:inset 0 0 0 2px #bff0ff55;font:900 16px var(--font,system-ui);color:#e6fbff;animation:tbgPop .45s cubic-bezier(.2,1.6,.4,1) backwards}
.tbg.clear .news div:before{content:'✦ ';color:#ffd23f}
.tbg.clear .menu{margin-top:18px;gap:7px;opacity:0;transition:opacity .25s}
.tbg.clear .menu.in{opacity:1}
.tbg.clear .mi{min-width:260px;font-size:20px;padding:9px 46px}
`;

export function openLevelClear(o = {}) {
  if (!hasDom()) return INERT;
  addCss('tbg-clear-css', CSS);
  const el = mountScreen('clear'); el.style.setProperty('--acc', hex(o.color, '#ffc61a'));
  const st = o.stars || { got: 1, max: 1, fresh: 0 };
  const rows = [['time', 'Time', fmtTime(o.time), o.newTime ? 'New record!' : ''], ['best', 'Best time', fmtTime(o.best), ''], ['coins', 'Coins', String(o.coins | 0), o.newCoins ? 'Most ever!' : '']];
  if (o.gotMax) rows.push(['got', 'Treasures', `${o.got | 0} / ${o.gotMax}`, o.gotFresh ? `+${o.gotFresh} new` : '']);
  for (const k of o.kinds || []) if (k.max) rows.push(['k-' + k.kind, esc(`${k.icon || ''} ${k.label}`.trim()), `${k.got | 0} / ${k.max}`, '']); // W5a I3
  if (o.medal) rows.push(['medal', 'Medal', o.medal.name, o.medal.fresh ? 'New medal!' : '']); // W5a I5
  const buttons = o.buttons?.length ? o.buttons : [{ id: 'continue', label: 'Continue' }];
  el.innerHTML = `${particlesHTML('confetti', 34, 11)}<div class="card panel"><div class="ban">${esc(o.title || 'Level Clear!')}</div>
    <div class="lvl">${esc(o.levelName || '')}</div><div class="bigstars">${starsHTML(st.got, st.max, { fresh: st.fresh, delay: 0.7 })}</div>
    <div class="rows">${rows.map(([id, l, v, rec]) => `<div class="row" data-r="${id}"><span>${l}</span><span><b>${esc(v)}</b>${rec ? `<span class="rec" style="display:none">${esc(rec)}</span>` : ''}</span></div>`).join('')}</div>
    <div class="news">${(o.news || []).map((t, i) => `<div style="animation-delay:${1.6 + i * 0.3}s;display:none">${esc(t)}</div>`).join('')}</div>
    <div class="menu">${buttons.map((b, i) => `<button class="mi${i === 0 ? ' sel' : ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
  let sel = 0, ready = false, closed = false; const timers = [];
  const later = (ms, f) => timers.push(setTimeout(() => { if (!closed) f(); }, ms));
  // star sounds in time with the CSS pop-ins
  for (let k = 0; k < (st.fresh || 0); k++) later(700 + k * 250, () => uiSound('star', 1 + k * 0.08, 0.7));
  const rowEls = [...el.querySelectorAll('.row')];
  const showAll = () => {
    rowEls.forEach((r) => { r.classList.add('in'); const rec = r.querySelector('.rec'); if (rec) rec.style.display = ''; });
    el.querySelectorAll('.news div').forEach((d) => { d.style.display = ''; d.style.animationDelay = '0s'; });
    el.querySelector('.menu').classList.add('in'); ready = true;
  };
  rowEls.forEach((r, i) => later(900 + i * 220, () => { r.classList.add('in'); uiSound('blip', 1.1 + i * 0.1); const rec = r.querySelector('.rec'); if (rec) later(160, () => { rec.style.display = ''; uiSound('oneup', 1.1, 0.6); }); }));
  const tNews = 900 + rowEls.length * 220 + 200;
  el.querySelectorAll('.news div').forEach((d, i) => later(tNews + i * 300, () => { d.style.display = ''; d.style.animationDelay = '0s'; uiSound('key', 1, 0.7); }));
  later(tNews + (o.news?.length || 0) * 300 + 150, () => { el.querySelector('.menu').classList.add('in'); ready = true; });
  const paint = () => el.querySelectorAll('.mi').forEach((b, i) => b.classList.toggle('sel', i === sel));
  const choose = () => { if (closed) return; uiSound('coin', 1.1); o.onChoose?.(buttons[sel].id); };
  el.querySelectorAll('.mi').forEach((b) => { b.onmouseenter = () => { if (!ready) return; const i = +b.dataset.i; if (i !== sel) { sel = i; uiSound('blip'); paint(); } }; b.onclick = (e) => { e.stopPropagation(); if (!ready) { showAll(); return; } sel = +b.dataset.i; choose(); }; });
  el.addEventListener('click', () => { if (!ready) showAll(); });
  let arm = 0.5;
  const stop = navLoop((n, dt) => {
    if (closed) return; if (arm > 0) { arm -= dt; return; }
    if (!ready) { if (n.confirm || n.back) showAll(); return; }
    if (n.dy) { sel = (sel + n.dy + buttons.length) % buttons.length; uiSound('blip'); paint(); }
    if (n.confirm) choose();
  }, { el, id: 'game-levelclear' });
  return { el, get open() { return !closed; }, close() { if (closed) return; closed = true; timers.forEach(clearTimeout); stop(); el.style.transition = 'opacity .25s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 260); } };
}
