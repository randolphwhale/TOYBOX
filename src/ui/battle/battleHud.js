// W3-05 battle UI (docs/design/battle.md 16.3). One DOM overlay under #ui, driven by src/kits/battle/world/service.js.
// Keyboard only or keyboard + mouse: every control is a button navigated by the shared domNav (src/ui/hud/menunav.js: arrows /
// WASD move, confirm / back from the bindings, tap = 1 step, held repeat timed by MenuNav), hover focuses, click picks. Number keys
// 1-6 quick-pick the visible cards (moves 1-4, party 1-6). The panel is a uiStack modal while a question is open (cursor free,
// Esc = Back to the previous menu, play input neutral).
//
// createBattleHud() -> hud
//   hud.open({ wild, title }) / hud.close()
//   hud.update(view)        nameplates (name, level, type chips, HP bar + numbers for your pet, status, tags, stat arrows), party
//                           pips, field strip (sky / ground / hazards / screens), befriend hearts, turn counter
//   hud.log(text, kind?)    message log (last 3 lines; Tab-free: the full log scrolls in the expanded box)
//   hud.ask(spec) -> Promise<answer>   menus: spec.kind 'main' | 'replace' | 'learn' | 'confirm' | 'pick' (see service.js)
//   hud.float(pt, text, color, big?)   damage / heal numbers at a screen point;  hud.stamp(text, color)  "Strong!" stamp
//   hud.banner(title, sub, color, seconds);  hud.wipe(on) -> Promise (iris wipe);  hud.busy(on) (dims the menu while a turn plays)
import { mirror, units } from '../handheld/mirror.js';
import { domNav, hintHTML } from '../hud/menunav.js';
import { TYPE_LOOK, typeLook, statusLook, hex, CAT_LOOK, STAT_NAMES } from '../../kits/battle/world/look.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.btl { --panel: 136u; position: absolute; inset: 0; pointer-events: none; color: #5b3a2b; } .btl * { box-sizing: border-box; } .btl.off { display: none; } .btl button { border: 0; background: none; cursor: pointer; }
.btl-wipe { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 50% 50%, transparent var(--r, 150%), #1c2450 calc(var(--r, 150%) + .5%)); z-index: 5; }
.btl-plate { position: absolute; width: 176u; padding: 7u 13u 12u; } .btl-plate.foe { top: 8u; left: 8u; --hh: strip red; } .btl-plate.me { right: 8u; bottom: calc(var(--panel) + 14u); --hh: strip teal; }
.btl-plate .nm { display: flex; align-items: baseline; gap: 5u; font-size: 18u; white-space: nowrap; overflow: hidden; } .btl-plate .nm b { font-weight: 800; } .btl-plate .nm i { margin-left: auto; font-style: normal; font-size: 15u; color: #8f6d5b; } .btl-plate .chips { display: flex; flex-wrap: wrap; gap: 3u; margin: 4u 0; }
.btl-chip { display: inline-flex; align-items: center; padding: 2u 7u 4u; font-size: 14u; color: #fff; white-space: nowrap; --hh: btn bg 6; --hh-text: rim bg; } .btl-chip.lt { color: #5b3a2b; --hh-text: plain; } .btl-chip.st { background: none !important; --hh: card #ffffff paper 5; --hh-text: plain; } .btl-chip.tag { color: #5b3a2b; --hh: card #f0dcb0 paper 5; --hh-text: plain; }
.btl-hp { position: relative; height: 11u; --hh: sunk #ecd8ae 5; } .btl-hp > s { position: absolute; inset: 0 auto 0 0; transition: width .8s ease .25s; --hh: plain #ffb3a8 5; } .btl-hp > u { position: absolute; inset: 0 auto 0 0; transition: width .35s ease; --hh: plain leaf 5; } .btl-hp.mid > u { --hh: plain gold 5; } .btl-hp.low > u { --hh: plain red 5; }
.btl-hpn { margin-top: 4u; font-size: 15u; display: flex; justify-content: space-between; align-items: center; } .btl-plate.foe .hpt { visibility: hidden; } .btl-pips { display: flex; gap: 2u; } .btl-pips span { width: 12u; height: 12u; --hh: badge leaf; } .btl-pips span.hurt { --hh: badge gold; } .btl-pips span.ko { --hh: badge #b7a68c; } .btl-pips span.none { --hh: hollow; }
.btl-stages { font-size: 14u; } .btl-stages em { font-style: normal; color: #2c7a2a; margin-right: 6u; } .btl-stages em.dn { color: #c4283f; } .btl-hearts { margin-top: 3u; font-size: 18u; color: #d1335b; } .btl-hearts small { display: none; }
.btl-field { position: absolute; top: 9u; right: 10u; display: flex; gap: 10u; align-items: center; font-size: 16u; color: #fff; --hh-text: bare; } .btl-field * { --hh-text: bare; } .btl-field .sep { display: none; }
.btl-bottom { position: absolute; left: 8u; right: 8u; bottom: 6u; height: var(--panel); display: flex; gap: 8u; align-items: flex-end; } .btl-log { min-width: 0; flex: 1 1 40%; max-height: 100%; padding: 9u 14u 14u; font-size: 17u; line-height: 1.12; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; gap: 2u; --hh: strip teal; } .btl-log:empty { visibility: hidden; } .btl-log p { margin: 0; color: #a48a78; } .btl-log p:nth-last-child(n+4) { display: none; } .btl-log p:last-child { color: #5b3a2b; } .btl-log p.good:last-child { color: #2c7a2a; } .btl-log p.bad:last-child { color: #c4283f; } .btl-log p.big { font-weight: 800; }
.btl-menu { min-width: 0; flex: 0 0 58%; height: 100%; position: relative; pointer-events: auto; display: flex; flex-direction: column; padding: 8u 12u 11u; --hh: sheet teal dots 0; } .btl-menu.busy { opacity: .6; pointer-events: none; } .btl-menu h3 { margin: 0 2u 4u; font-size: 16u; font-weight: 800; display: flex; justify-content: space-between; flex-shrink: 0; }
.btl-grid { overflow-y: auto; padding: 2u; display: grid; grid-auto-rows: minmax(min-content, 1fr); gap: 5u; flex: 1; min-height: 0; } .btl-grid.g2 { grid-template-columns: repeat(2,minmax(0,1fr)); } .btl-grid.g3 { grid-template-columns: repeat(3,minmax(0,1fr)); } .btl-grid.list { grid-template-columns: 1fr; grid-auto-rows: min-content; padding-right: 14u; }
.btl-b { position: relative; min-width: 0; padding: 4u 8u 7u; font-size: 17u; text-align: left; display: flex; flex-direction: column; justify-content: center; gap: 2u; --hh: card #fffaf0 paper 7; } .btl-b:hover, .btl-b.tb-navfocus, .btl-b.nav-focus { --hh: card #ffe8a8 paper 7 | chosen gold 7; } .btl-b[disabled] { opacity: .45; cursor: default; } .btl-b small { font-size: 14u; color: #8f6d5b; } .btl-b .k { display: none; }
.btl-b.main { font-size: 20u; font-weight: 800; color: #fff; align-items: center; text-align: center; --kk: #e3344f; --hh: patch var(--kk) knit 8; --hh-text: rim var(--kk); } .btl-b.main small { display: none; } .btl-b.main.bag { --kk: #f7893b; } .btl-b.main.party { --kk: #5fb648; } .btl-b.main.friend { --kk: #f06ca6; } .btl-b.main.run { --kk: #7a8fd0; } .btl-b.main:hover, .btl-b.main.tb-navfocus { --hh: patch var(--kk) knit 8 | chosen gold 8; } .btl-b.main.slim { grid-column: 1 / -1; font-size: 16u; }
.btl-mv { --hh: card #fffaf0 paper 7; } .btl-mv > span:first-child { white-space: nowrap; overflow: hidden; } .btl-mv .row { display: flex; gap: 5u; align-items: center; font-size: 13u; color: #8f6d5b; white-space: nowrap; overflow: hidden; } .btl-mv .row b { font-weight: 400; padding: 1u 6u 3u; color: #fff; --hh: btn var(--tc) 5; --hh-text: rim var(--tc); } .btl-mv .eff { padding: 1u 6u 3u; color: #fff; } .eff.strong { --hh: btn leaf 5; } .eff.weak { --hh: btn orange 5; } .eff.none { --hh: btn #8f7f9c 5; }
.btl-mon { display: flex; align-items: center; gap: 6u; } .btl-mon .dot { width: 27u; height: 27u; flex: none; --hh: badge bg; } .btl-mon .col { flex: 1; min-width: 0; font-size: 15u; } .btl-mon .col > div { display: flex; justify-content: space-between; } .btl-mon .btl-hp { height: 8u; margin: 3u 0; }
.btl-hint { display: none; } .btl-info { margin: 0 2u 4u; font-size: 14u; line-height: 1.08; color: #8f6d5b; max-height: 31u; overflow: hidden; flex-shrink: 0; } .btl-info i { font-style: normal; } .btl-info .btl-chip { font-size: 13u; }
.btl.tight .btl-log { flex-basis: 30%; } .btl.tight .btl-menu { flex-basis: 68%; }
.btl-float { position: absolute; transform: translate(-50%, -50%); font-size: 23u; font-weight: 800; color: #fff; animation: btlFloat 1s ease-out forwards; pointer-events: none; white-space: nowrap; --hh-text: bare; } .btl-float.big { font-size: 32u; } @keyframes btlFloat { 0% { opacity: 0; transform: translate(-50%, -20%); } 15% { opacity: 1; transform: translate(-50%, -70%); } 70% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -170%); } }
.btl-stamp { position: absolute; left: 50%; top: 32%; transform: translate(-50%, -50%); font-size: 46u; font-weight: 800; color: #fff; white-space: nowrap; animation: btlStamp .9s ease-out forwards; pointer-events: none; --hh-text: bare; } @keyframes btlStamp { 0% { opacity: 0; transform: translate(-50%, -90%); } 18%, 75% { opacity: 1; transform: translate(-50%, -50%); } 100% { opacity: 0; transform: translate(-50%, -60%); } }
.btl-banner { position: absolute; left: 50%; top: 26%; transform: translateX(-50%); padding: 8u 24u 13u; text-align: center; white-space: nowrap; animation: btlBan .3s ease-out; --hh: strip gold; } .btl-banner b { display: block; font-size: 25u; font-weight: 800; } .btl-banner small { display: block; margin-top: 3u; font-size: 16u; color: #8f6d5b; } @keyframes btlBan { from { opacity: 0; transform: translate(-50%, -12u); } to { opacity: 1; transform: translate(-50%, 0); } }
.btl-learn { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 5u; }
`;
let cssDone = false;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const hasDom = () => typeof document !== 'undefined' && !!document.getElementById?.('ui') && !document.__qaStub;
export const typeChip = (t) => { const L = typeLook(t); const light = ['paper', 'frost', 'gale', 'spark', 'sand'].includes(String(t).toLowerCase()); return `<span class="btl-chip${light ? ' lt' : ''}" style="background:${hex(L.c)}">${esc(L.label)}</span>`; };
export const statusChip = (s) => { if (!s) return ''; const L = statusLook(s); return `<span class="btl-chip st" style="color:${hex(L.c)}">${esc(L.short)}</span>`; };
export const hpClass = (f) => (f <= 0.2 ? 'low' : f <= 0.5 ? 'mid' : '');
const effWord = (m) => (m == null ? '' : m === 0 ? '<span class="eff none">No effect</span>' : m > 1 ? `<span class="eff strong">Strong${m >= 4 ? ' x4' : ''}</span>` : m < 1 ? '<span class="eff weak">Weak</span>' : '');

export function createBattleHud() {
  const H = { ok: hasDom(), root: null, nav: null, pending: null, logLines: [], view: null, busyOn: false };
  if (H.ok && !cssDone) { cssDone = true; const s = document.createElement('style'); s.id = 'btl-css'; s.textContent = units(CSS); document.head.append(s); }
  let foe, me, field, log, menu, wipeEl, onKey = null;
  function build() {
    if (!H.ok || H.root) return;
    H.root = el('div', 'btl off play-only');
    foe = el('div', 'btl-plate foe'); me = el('div', 'btl-plate me'); field = el('div', 'btl-field');
    const bottom = el('div', 'btl-bottom'); log = el('div', 'btl-log'); menu = el('div', 'btl-menu'); bottom.append(log, menu);
    wipeEl = el('div', 'btl-wipe hh-keep'); wipeEl.style.display = 'none';
    H.root.append(foe, me, field, bottom, wipeEl);
    document.getElementById('ui').append(H.root); H.drawn = mirror(H.root);
  }
  H.open = (o = {}) => {
    H.wild = !!o.wild; H.logLines = []; if (!H.ok) return; build();
    H.root.classList.remove('off'); log.innerHTML = ''; menu.innerHTML = ''; menu.style.visibility = 'hidden';
  };
  H.close = () => { stopNav(); if (H.pending) { const p = H.pending; H.pending = null; p.res({ type: 'cancel' }); } if (H.root) H.root.classList.add('off'); };
  H.dispose = () => { H.close(); try { H.drawn?.stop(); H.root?.remove(); } catch (e) {} H.root = null; };
  // ------------------------------------------------------------------ plates
  function plate(elp, s, mine) {
    const p = s?.pet; if (!p) { elp.style.visibility = 'hidden'; return; }
    elp.style.visibility = '';
    const f = p.maxHp ? Math.max(0, p.hp / p.maxHp) : 0;
    const tags = (p.tags || []).map((t) => `<span class="btl-chip tag">${esc(t.name || t.id)}${t.stacks > 1 ? ' x' + t.stacks : ''}${t.turns ? ' ' + t.turns : ''}</span>`).join('');
    const st = Object.entries(p.stages || {}).filter(([, v]) => v).map(([k, v]) => `<em class="${v < 0 ? 'dn' : ''}">${esc(STAT_NAMES[k] || k)} ${v > 0 ? '\u25b2'.repeat(Math.min(3, v)) : '\u25bc'.repeat(Math.min(3, -v))}</em>`).join('');
    const pips = (s.party || []).map((q) => `<span class="${q.ko ? 'ko' : q.hurt ? 'hurt' : ''}"></span>`).join('') + (s.party && s.party.length < 6 && mine ? '<span class="none"></span>'.repeat(6 - s.party.length) : '');
    const key = JSON.stringify([p.name, p.lvl, p.types, p.status, tags, st, pips, p.shimmer, s.hearts]);
    if (elp._k !== key) {
      elp._k = key;
      elp.innerHTML = `<div class="nm"><b>${esc(p.name)}${p.shimmer ? ' \u2728' : ''}</b><i>Lv ${p.lvl}</i></div>
        <div class="chips">${(p.types || []).map(typeChip).join('')}${statusChip(p.status)}${tags}</div>
        <div class="btl-hp"><s></s><u></u></div><div class="btl-hpn"><span class="hpt"></span><span class="btl-pips">${pips}</span></div>
        <div class="btl-stages">${st}</div>${s.hearts != null ? `<div class="btl-hearts">${'\u2665'.repeat(Math.floor(s.hearts))}${s.hearts % 1 >= 0.5 ? '\u2661' : ''}<small>${(s.hearts).toFixed(1)} / 3 hearts</small></div>` : ''}`;
    }
    const bar = elp.querySelector('.btl-hp'); bar.className = 'btl-hp ' + hpClass(f);
    bar.querySelector('u').style.width = (f * 100).toFixed(1) + '%'; bar.querySelector('s').style.width = (f * 100).toFixed(1) + '%';
    elp.querySelector('.hpt').textContent = mine ? `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp} `.trim() : `${Math.ceil(f * 100)}%`;
  }
  H.update = (v) => {
    H.view = v; if (!H.ok || !H.root) return;
    plate(me, v.sides[0], true); plate(foe, v.sides[1], false);
    const F = v.field || {}; const parts = [];
    if (v.turn) parts.push(`Turn ${v.turn}`);
    if (F.sky) parts.push(`<span>\u2601 ${esc(F.sky.name || F.sky.id)}${F.sky.turns ? ' ' + F.sky.turns : ''}</span>`);
    if (F.ground) parts.push(`<span>\u25a6 ${esc(F.ground.name || F.ground.id)}${F.ground.turns ? ' ' + F.ground.turns : ''}</span>`);
    for (let i = 0; i < 2; i++) { const s = v.sides[i]; const xs = [...(s.hazards || []).map((h) => esc(h.name || h.id) + (h.layers > 1 ? ' x' + h.layers : '')), ...(s.screens || []).map((h) => esc(h.name || h.id) + (h.turns ? ' ' + h.turns : ''))]; if (xs.length) parts.push(`<span style="color:${i ? '#c83a3a' : '#2f6fd0'}">${i ? 'Foe' : 'You'}: ${xs.join(', ')}</span>`); }
    const html = parts.join('<i class="sep"></i>');
    if (field._h !== html) { field._h = html; field.innerHTML = html; }
  };
  H.log = (text, kind = '') => {
    if (!text) return; H.logLines.push({ text, kind }); if (H.logLines.length > 60) H.logLines.shift();
    if (!H.ok || !log) return;
    const p = el('p', kind); p.textContent = text; log.append(p);
    while (log.children.length > 4) log.firstChild.remove();
  };
  H.busy = (on) => { H.busyOn = !!on; if (menu) menu.classList.toggle('busy', !!on); };
  // ------------------------------------------------------------------ effects
  H.float = (pt, text, color = '#ffffff', big = false) => {
    if (!H.ok || !H.root || !pt) return;
    const f = el('div', 'btl-float' + (big ? ' big' : '')); f.textContent = text; f.style.left = pt.x + 'px'; f.style.top = pt.y + 'px'; f.style.color = color;
    H.root.append(f); setTimeout(() => f.remove(), 1100);
  };
  H.stamp = (text, color = '#ffd23f') => { if (!H.ok || !H.root) return; const s = el('div', 'btl-stamp'); s.textContent = text; s.style.color = color; H.root.append(s); setTimeout(() => s.remove(), 950); };
  H.banner = (title, sub = '', color = '#5b3a2b', secs = 2) => {
    if (!H.ok || !H.root) return;
    H.root.querySelector('.btl-banner')?.remove();
    const b = el('div', 'btl-banner', `<b style="color:${esc(color)}">${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`); H.root.append(b);
    setTimeout(() => b.remove(), secs * 1000);
  };
  H.wipe = (closing, secs = 0.6) => new Promise((res) => {
    if (!H.ok || !wipeEl) return res();
    wipeEl.style.display = ''; const t0 = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / (secs * 1000)); const r = closing ? 150 * (1 - k) : 150 * k;
      wipeEl.style.setProperty('--r', r.toFixed(1) + '%');
      if (k < 1) requestAnimationFrame(tick); else { if (!closing) wipeEl.style.display = 'none'; res(); }
    };
    requestAnimationFrame(tick);
  });
  H.clearWipe = () => { if (wipeEl) wipeEl.style.display = 'none'; };

  // ------------------------------------------------------------------ menus
  function stopNav() { try { H.nav?.stop(); } catch (e) {} H.nav = null; if (onKey) { removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); onKey = null; } }
  function startNav(onBack, start, onMove) {
    stopNav();
    H.nav = domNav(menu, { id: 'battle-menu', immediate: true, selector: 'button.btl-b:not([disabled])', onBack, start, pointer: true, onMove });
    onKey = (e) => {
      if (!H.nav) return;
      if (e.type === 'keydown' && /^Digit[1-6]$/.test(e.code) && !e.repeat) {
        const n = +e.code.slice(5); const b = menu.querySelector(`button.btl-b[data-n="${n}"]:not([disabled])`);
        if (b) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); return; }
      }
      if (H.nav.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  }
  // render a page: title, info line, buttons [{label, sub, cls, n, disabled, style, html, on()}], footer hints, back()
  function page({ title, right = '', info = '', grid = 'g2', items, back, hints, start = 0 }) {
    if (!H.ok) return;
    menu.style.visibility = ''; menu.innerHTML = '';
    const h = el('h3', null, `<span>${esc(title)}</span><span>${right}</span>`); menu.append(h);
    if (info) menu.append(el('div', 'btl-info', info));
    const g = el('div', 'btl-grid ' + grid); menu.append(g);
    const btns = items.map((it, i) => {
      const b = el('button', 'btl-b ' + (it.cls || ''), it.html || `${esc(it.label)}${it.sub ? `<small>${it.sub}</small>` : ''}`);
      if (it.n) { b.dataset.n = it.n; b.insertAdjacentHTML('beforeend', `<span class="k">${it.n}</span>`); }
      if (it.style) b.setAttribute('style', it.style);
      if (it.disabled) b.disabled = true;
      if (it.title) b.title = it.title;
      b.addEventListener('click', (e) => { e.preventDefault(); if (!b.disabled) it.on?.(); });
      b.addEventListener('mouseenter', () => { if (it.info != null) { const inf = menu.querySelector('.btl-info'); if (inf) inf.innerHTML = it.info; } });
      g.append(b); void i; return b;
    });
    const hb = el('div', 'btl-hint'); try { hb.innerHTML = hintHTML(hints || [['confirm', 'Choose'], back ? ['back', 'Back'] : null]); } catch (e) {} menu.append(hb);
    const showInfo = (elx) => { const k = btns.indexOf(elx); const it = items[k]; if (it?.info != null) { const inf = menu.querySelector('.btl-info'); if (inf) inf.innerHTML = it.info; } };
    const s0 = btns[Math.min(start, btns.length - 1)];
    startNav(back || null, s0 && !s0.disabled ? s0 : btns.find((b) => !b.disabled), showInfo);
  }
  const answer = (a) => { const p = H.pending; if (!p) return; H.pending = null; stopNav(); if (H.ok && menu) { menu.style.visibility = 'hidden'; } p.res(a); };

  // spec (from service.js):
  //  main:    { kind:'main', wild, canFlee, canBefriend, moves:[{index, id, name, type, cat, pp, maxPp, power, acc, desc, eff, disabled}],
  //             party:[{index, name, lvl, hp, maxHp, status, types, active, fainted, canSwitch}], bag:[{id, name, count, desc, target}],
  //             tools:[{id, name, count, hearts, desc}], hearts }
  //  replace: { kind:'replace', party, canCancel }   learn: { kind:'learn', pet, move, moves }   confirm: { kind:'confirm', title, text, yes, no }
  //  pick:    { kind:'pick', title, info, items:[{label, sub, value, disabled, info}], back }
  H.ask = (spec) => new Promise((res) => {
    if (H.pending) H.pending.res({ type: 'cancel' });
    H.pending = { res, spec };
    if (!H.ok) return; // headless: the service answers through H.pending (tests) or auto-picks
    if (spec.kind === 'main') mainPage(spec);
    else if (spec.kind === 'replace') partyPage(spec, true);
    else if (spec.kind === 'learn') learnPage(spec);
    else if (spec.kind === 'confirm') page({ title: spec.title || 'Are you sure?', info: esc(spec.text || ''), grid: 'g2', items: [{ label: spec.yes || 'Yes', on: () => answer(true) }, { label: spec.no || 'No', on: () => answer(false) }], back: () => answer(false) });
    else if (spec.kind === 'pick') page({ title: spec.title, info: spec.info || '', grid: spec.grid || 'list', items: spec.items.map((it, i) => ({ ...it, n: i < 6 ? i + 1 : 0, on: () => answer(it.value) })), back: spec.back === false ? null : () => answer(null) });
  });
  H.answer = answer;
  function mainPage(spec, start = 0) {
    const items = [
      { label: 'Fight', sub: 'Choose a move', cls: 'main fight', n: 1, on: () => movesPage(spec) },
      { label: 'Bag', sub: spec.bag.length ? `${spec.bag.reduce((a, b) => a + b.count, 0)} items` : 'Empty', cls: 'main bag', n: 2, disabled: !spec.bag.length, on: () => bagPage(spec) },
      { label: 'Party', sub: 'Check or switch pets', cls: 'main party', n: 3, on: () => partyPage(spec, false) },
    ];
    if (spec.wild) {
      if (spec.canBefriend) {
        items.push({ label: 'Befriend', sub: `${spec.hearts.toFixed(1)} / 3 hearts`, cls: 'main friend', n: 4, on: () => toolsPage(spec) });
        items.push({ label: 'Run away', sub: spec.canFlee ? '' : 'Cannot escape!', cls: 'main run slim', n: 5, disabled: !spec.canFlee, on: () => answer({ type: 'flee' }) });
      } else items.push({ label: 'Run', sub: 'Get away safely', cls: 'main run', n: 4, disabled: !spec.canFlee, on: () => answer({ type: 'flee' }) });
    } else items.push({ label: 'Run', sub: 'No running from a trainer!', cls: 'main run', n: 4, disabled: true });
    page({ title: `What will ${spec.petName || 'your pet'} do?`, grid: 'g2', items, start, hints: [['confirm', 'Choose'], [items.length > 4 ? '#1-5' : '#1-4', 'Quick pick']] });
  }
  function movesPage(spec) {
    const items = spec.moves.map((m, i) => {
      const L = typeLook(m.type), C = CAT_LOOK[m.cat] || CAT_LOOK.U;
      return {
        cls: 'btl-mv', n: i + 1, style: `--tc:${hex(L.c)}`, disabled: m.disabled, title: m.desc || '',
        html: `<span>${esc(m.name)}</span><span class="row"><b>${esc(L.label)}</b> ${m.power ? 'Pow ' + m.power : '\u2014'} \u00b7 PP ${m.pp}/${m.maxPp} ${effWord(m.eff)}</span>`,
        info: `<b>${esc(m.name)}</b>: ${esc(m.desc || '')}${m.acc ? ` <i>(${m.acc}% accurate)</i>` : ''}`,
        on: () => answer({ type: 'move', index: m.index }),
      };
    });
    if (!items.length) items.push({ label: 'Struggle on', sub: 'No moves left', n: 1, on: () => answer({ type: 'move', index: 0 }) });
    page({ title: 'Moves', grid: 'g2', info: items[0]?.info || '', items, back: () => mainPage(spec, 0), hints: [['confirm', 'Use'], ['#1-4', 'Quick pick'], ['back', 'Back']] });
  }
  function monHtml(p) {
    const f = p.maxHp ? Math.max(0, p.hp / p.maxHp) : 0; const L = typeLook(p.types?.[0]);
    return `<span class="btl-mon"><span class="dot" style="background:${hex(L.c)}"></span><span class="col"><div><span>${esc(p.name)}</span><small>Lv ${p.lvl}</small></div>
      <div class="btl-hp ${hpClass(f)}"><s style="width:${f * 100}%"></s><u style="width:${f * 100}%"></u></div><small>${p.fainted ? 'Fainted' : `${Math.ceil(p.hp)}/${p.maxHp} HP`}${p.status ? ' \u00b7 ' + esc(statusLook(p.status).label) : ''}${p.active ? ' \u00b7 in battle' : ''}</small></span></span>`;
  }
  function partyPage(spec, forced) {
    const party = spec.party || [];
    const items = party.map((p, i) => ({
      n: i + 1, html: monHtml(p), disabled: forced ? !p.canSwitch : false,
      info: `${(p.types || []).map(typeChip).join(' ')} ${esc(p.moves?.map((m) => m.name).join(' \u00b7 ') || '')}`,
      on: () => {
        if (forced) return answer({ type: 'switch', to: p.index });
        if (!p.canSwitch) { const inf = menu.querySelector('.btl-info'); if (inf) inf.innerHTML = p.active ? `${esc(p.name)} is already in battle.` : p.fainted ? `${esc(p.name)} has fainted.` : `${esc(p.name)} can't switch in right now.`; return; }
        page({ title: `Send out ${p.name}?`, info: `${(p.types || []).map(typeChip).join(' ')} ${esc(p.moves?.map((m) => m.name).join(' \u00b7 ') || '')}`, grid: 'g2', items: [{ label: 'Switch in', n: 1, on: () => answer({ type: 'switch', to: p.index }) }, { label: 'Back', n: 2, on: () => partyPage(spec, false) }], back: () => partyPage(spec, false) });
      },
    }));
    page({ title: forced ? (spec.title || 'Choose who goes in next') : 'Your party', info: items[0]?.info || '', grid: 'g2', items, back: forced ? (spec.canCancel ? () => answer({ type: 'cancel' }) : null) : () => mainPage(spec, 2), hints: [['confirm', forced ? 'Send out' : 'Choose'], ['#1-6', 'Quick pick'], forced && !spec.canCancel ? null : ['back', 'Back']] });
  }
  function bagPage(spec) {
    const items = spec.bag.map((b, i) => ({ n: i < 6 ? i + 1 : 0, label: `${b.name}  x${b.count}`, sub: esc(b.desc || ''), info: esc(b.desc || ''), on: () => {
      if (!b.target) return answer({ type: 'bag', id: b.id });
      const party = (spec.party || []).map((p) => ({ ...p, canSwitch: b.kind === 'revive' ? p.fainted : !p.fainted }));
      page({ title: `Use ${b.name} on...`, grid: 'g2', items: party.map((p, k) => ({ n: k + 1, html: monHtml(p), disabled: !p.canSwitch, on: () => answer({ type: 'bag', id: b.id, target: p.index }) })), back: () => bagPage(spec) });
    } }));
    page({ title: 'Bag', grid: 'list', info: items[0]?.info || '', items, back: () => mainPage(spec, 1) });
  }
  function toolsPage(spec) {
    const items = spec.tools.map((t, i) => ({ n: i + 1, label: `${t.name}${t.count === Infinity || t.reusable ? '' : '  x' + t.count}`, sub: `+${t.hearts.toFixed(2)} hearts now \u00b7 ${esc(t.desc || '')}`, info: esc(t.desc || ''), disabled: !(t.count > 0), on: () => answer({ type: 'befriend', tool: t.id }) }));
    items.push({ label: 'Run', sub: 'Get away safely', n: Math.min(6, items.length + 1), disabled: !spec.canFlee, on: () => answer({ type: 'flee' }) });
    page({ title: `Befriend \u00b7 ${spec.hearts.toFixed(1)} / 3 hearts`, info: 'Weaker, dozing or snared pets warm up faster. Its favourite treat counts double.', grid: 'list', items, back: () => mainPage(spec, 3) });
  }
  function learnPage(spec) {
    const mv = spec.move; const L = typeLook(mv.type);
    const card = (m, n) => ({ cls: 'btl-mv', n, style: `--tc:${hex(typeLook(m.type).c)}`, html: `<span>${esc(m.name)}</span><span class="row"><b>${esc(typeLook(m.type).label)}</b> ${m.power ? 'Pow ' + m.power : '\u2014'} \u00b7 PP ${m.maxPp ?? m.pp}</span>`, info: `<b>${esc(m.name)}</b>: ${esc(m.desc || '')}`, on: () => answer({ forget: n - 1 }) });
    const items = spec.moves.map((m, i) => card(m, i + 1));
    items.push({ label: `Don't learn ${mv.name}`, sub: 'Keep the four it knows', n: 5, on: () => answer({ forget: -1 }) });
    page({ title: `${spec.pet} wants to learn ${mv.name}`, info: `<span style="color:${hex(L.dark)}"><b>${esc(mv.name)}</b> (${esc(L.label)}${mv.power ? ', Pow ' + mv.power : ''}): ${esc(mv.desc || '')}</span><br>Pick a move to forget.`, grid: 'g2', items, back: () => answer({ forget: -1 }), hints: [['confirm', 'Forget this one'], ['back', 'Keep all']] });
  }
  return H;
}
export const ALL_TYPES = Object.keys(TYPE_LOOK);
