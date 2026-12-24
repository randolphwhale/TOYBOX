// V1-09 Level-clear card (PLAN3 3.7, mech_world 11.4), in Lad's clothes (ui/handheld/result.js): his scarf with the title, star slots that fill
// one by one, time / coins / treasures as pictures and numbers with "New record!" labels, unlock news, then the choices.
//   openLevelClear({ title, levelName, stars: {got, max, fresh}, time, best, newTime, coins, newCoins, got, gotMax, gotFresh,
//                    news: [text], buttons: [{id, label}], onChoose(id), + W5a: kinds [{kind, label, icon, got, max}] (I3),
//                    medal {name: 'Gold'|'Silver'|'Bronze', fresh} (I5) }) -> { el, close() }
// Enter on the first beat skips the count-up; after it, up / down pick a line and Enter confirms (keys, mouse or controller).
import { mountScreen, navLoop, esc, uiSound, addCss, hasDom, INERT, fmtTime } from './common.js';
import { Result } from '../handheld/result.js';

const CSS = `
.tbg.clear{animation:tbgFade .35s both}
.tbg.clear .menu{display:contents}
.tbg.clear .mi{position:absolute;min-width:0;padding:0;margin:0;opacity:0;transform:none;outline:0;box-shadow:none;background:none}
`;

export function openLevelClear(o = {}) {
  if (!hasDom()) return INERT;
  addCss('tbg-clear-css', CSS);
  const el = mountScreen('clear', { drawn: false }), st = o.stars || { got: 1, max: 1, fresh: 0 }, kinds = (o.kinds || []).filter((k) => k.max);
  const slower = !o.newTime && o.best > 0 && Math.abs(o.best - o.time) > 0.004; // the best time only when it is another one
  const items = [{ kind: 'time', text: fmtTime(o.time), note: slower ? 'best ' + fmtTime(o.best) : '', tag: o.newTime ? 'New record!' : '' }, { kind: 'coin', text: String(o.coins | 0), tag: o.newCoins ? 'Most ever!' : '' }];
  if (o.medal) items.push({ kind: 'medal', text: o.medal.name, tag: o.medal.fresh ? 'New!' : '' });
  const all = kinds.reduce((n, k) => n + k.max, 0); // what was found: each kind by itself, or all of it together; never the stars a second time
  if (all < (o.gotMax || 0) && !(o.gotMax === st.max && o.got === st.got)) items.push({ kind: 'chest', text: `${o.got | 0}/${o.gotMax}`, tag: o.gotFresh ? `+${o.gotFresh}` : '' });
  for (const k of kinds) if (k.kind !== 'star') items.push({ kind: k.kind === 'coin' ? 'coin' : 'k', icon: k.icon || k.label?.[0] || '\u2605', text: `${k.got | 0}/${k.max}`, label: k.label });
  const buttons = o.buttons?.length ? o.buttons : [{ id: 'continue', label: 'Continue' }], news = o.news || [];
  el.innerHTML = `<div class="hh-text">${esc([o.title || 'Level Clear!', o.levelName, `${st.got}/${st.max} stars`, ...items.map((i) => [i.label, i.text, i.note, i.tag].filter(Boolean).join(' ')), ...news].filter(Boolean).join('. '))}</div>
    <div class="menu">${buttons.map((b, i) => `<button class="mi${i === 0 ? ' sel' : ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div>`;
  const btns = [...el.querySelectorAll('.mi')], menu = el.querySelector('.menu');
  const card = new Result(el, { title: o.title || 'Level Clear!', name: o.levelName || '', stars: st, items, news, buttons: btns.map((b, i) => ({ el: b, label: buttons[i].label })) });
  let sel = 0, ready = false, closed = false; const timers = [], later = (ms, f) => timers.push(setTimeout(() => { if (!closed && !ready) f(); }, ms));
  const arrive = () => { ready = true; menu.classList.add('in'); card.show({ stars: st.fresh || 0, items: items.length, news: news.length, menu: true }); };
  for (let k = 0; k < (st.fresh || 0); k++) later(600 + k * 250, () => { card.show({ stars: k + 1 }); uiSound('star', 1 + k * 0.08, 0.7); });
  items.forEach((it, i) => later(800 + i * 200, () => { card.show({ items: i + 1 }); uiSound('blip', 1.1 + i * 0.1); if (it.tag) uiSound('oneup', 1.1, 0.6); }));
  const tNews = 800 + items.length * 200 + 150;
  news.forEach((_, i) => later(tNews + i * 300, () => { card.show({ news: i + 1 }); uiSound('key', 1, 0.7); }));
  later(tNews + news.length * 300 + 100, arrive);
  const pick = (i) => { sel = i; uiSound('blip'); btns.forEach((b, j) => b.classList.toggle('sel', j === sel)); card.show({ sel }); };
  const choose = () => { if (closed) return; uiSound('coin', 1.1); o.onChoose?.(buttons[sel].id); };
  btns.forEach((b, i) => { b.onmouseenter = () => { if (ready && i !== sel) pick(i); }; b.onclick = (e) => { e.stopPropagation(); if (!ready) { arrive(); return; } sel = i; choose(); }; });
  el.addEventListener('click', () => { if (!ready) arrive(); });
  let arm = 0.5;
  const stop = navLoop((n, dt) => {
    if (closed) return; if (arm > 0) { arm -= dt; return; }
    if (!ready) { if (n.confirm || n.back) arrive(); return; }
    if (n.dy) pick((sel + n.dy + buttons.length) % buttons.length);
    if (n.confirm) choose();
  }, { el, id: 'game-levelclear' });
  return { el, get open() { return !closed; }, close() { if (closed) return; closed = true; timers.forEach(clearTimeout); stop(); el.style.transition = 'opacity .25s'; el.style.opacity = '0'; setTimeout(() => { card.close(); el.remove(); }, 260); } };
}
