// W3-05 overworld pet screens: party (summary, stats, moves, reorder), storage boxes (8 x 24: deposit, withdraw, swap, release) and
// the starter picker. DOM modals under #ui through the shared domNav (keyboard only or keyboard + mouse; tabs = Q / R; Esc closes).
// Each returns a Promise that resolves when the screen closes (the starter picker resolves with the chosen species or null).
// Headless (no DOM): every screen resolves at once (the starter picker with the first option).
import { domNav, hintHTML, menuGlyph } from '../hud/menunav.js';
import { typeLook, hex, statusLook, STAT_NAMES } from '../../kits/battle/world/look.js';
import { typeChip, statusChip, hpClass } from './battleHud.js';
import { PARTY_MAX, BOXES, BOX_SIZE } from '../../kits/battle/world/store.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hasDom = () => typeof document !== 'undefined' && !!document.getElementById?.('ui') && !document.__qaStub;
const CSS = `
.bts { position: absolute; inset: 0; background: rgba(18,22,44,.55); display: flex; align-items: center; justify-content: center; pointer-events: auto; font-family: var(--font); color: #2a3252; z-index: 30; }
.bts-card { width: min(1120px, 94vw); height: min(640px, 90vh); border-radius: 22px; background: #fbfcff; box-shadow: 0 10px 0 rgba(20,24,48,.25); display: flex; flex-direction: column; padding: 16px 18px; gap: 10px; }
.bts-top { display: flex; align-items: center; gap: 10px; } .bts-top h2 { margin: 0; font: 900 24px var(--font); flex: 1; } .bts-top .sub { font: 800 13px var(--font); color: #8f97b8; }
.bts-body { flex: 1; min-height: 0; display: flex; gap: 14px; }
.bts-col { display: flex; flex-direction: column; gap: 7px; min-height: 0; } .bts-col.party { width: 300px; flex: none; } .bts-col.main { flex: 1; min-width: 0; }
.bts-b { border: 0; border-radius: 13px; padding: 8px 10px; background: #eef1fa; font: 800 15px var(--font); color: #2a3252; cursor: pointer; text-align: left; box-shadow: 0 3px 0 rgba(20,24,48,.12); display: flex; align-items: center; gap: 8px; outline: none; }
.bts-b:hover, .bts-b.tb-navfocus { box-shadow: 0 0 0 3px #4d8dff, 0 3px 0 rgba(20,24,48,.12); } .bts-b.sel { background: #dbe8ff; } .bts-b[disabled] { opacity: .45; cursor: default; }
.bts-b .dot { width: 30px; height: 30px; border-radius: 50%; flex: none; box-shadow: inset 0 -3px 0 rgba(0,0,0,.2); position: relative; }
.bts-b .dot.sh::after { content: '\\2728'; position: absolute; right: -6px; top: -6px; font-size: 12px; }
.bts-b .c { flex: 1; min-width: 0; } .bts-b .c > div { display: flex; justify-content: space-between; gap: 6px; } .bts-b small { font: 700 11.5px var(--font); color: #5b6488; }
.bts-hp { height: 6px; border-radius: 4px; background: #e3e8f5; overflow: hidden; margin-top: 3px; } .bts-hp u { display: block; height: 100%; background: #34c768; } .bts-hp.mid u { background: #ffc61a; } .bts-hp.low u { background: #ff4d4d; }
.bts-tabs { display: flex; gap: 6px; flex-wrap: wrap; } .bts-tabs .bts-b { padding: 6px 10px; font-size: 13px; } .bts-tabs .bts-b.on { background: #2a3252; color: #fff; }
.bts-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; overflow-y: auto; }
.bts-grid .bts-b { flex-direction: column; align-items: center; justify-content: center; text-align: center; height: 76px; padding: 4px; font-size: 12px; gap: 3px; }
.bts-grid .bts-b.empty { background: #f4f6fb; box-shadow: inset 0 0 0 2px #e3e8f5; color: #b8bfd6; }
.bts-detail { border-radius: 16px; background: #fff; box-shadow: inset 0 0 0 2px #e9edf7; padding: 12px 14px; overflow-y: auto; font: 700 13px/1.45 var(--font); color: #5b6488; }
.bts-detail h3 { margin: 0 0 4px; font: 900 20px var(--font); color: #2a3252; display: flex; justify-content: space-between; align-items: baseline; }
.bts-detail .chips { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 6px; }
.bts-stats { display: grid; grid-template-columns: 70px 1fr 34px; gap: 2px 8px; align-items: center; margin: 6px 0; } .bts-stats i { height: 8px; border-radius: 4px; background: #e3e8f5; overflow: hidden; display: block; } .bts-stats i b { display: block; height: 100%; background: #4d8dff; }
.bts-moves { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 6px; } .bts-moves div { border-left: 6px solid var(--tc); background: #f4f6fb; border-radius: 9px; padding: 5px 8px; } .bts-moves b { color: #2a3252; display: block; }
.bts-actions { display: flex; gap: 8px; flex-wrap: wrap; } .bts-actions .bts-b { font-size: 14px; }
.bts-foot { font: 700 12px var(--font); color: #8f97b8; display: flex; justify-content: space-between; }
.bts-starters { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; flex: 1; }
.bts-starters .bts-b { flex-direction: column; align-items: stretch; justify-content: flex-start; padding: 16px; gap: 8px; font-size: 22px; }
.bts-starters .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; margin-top: 4px; }
.bts-starters .st { display: grid; grid-template-columns: 52px 1fr 26px; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: #5a6380; }
.bts-starters .st i { height: 8px; border-radius: 4px; background: #dfe4ef; overflow: hidden; display: block; }
.bts-starters .st i b { display: block; height: 100%; border-radius: 4px; }
.bts-starters .st em { font-style: normal; text-align: right; }
.bts-starters .mvs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
.bts-starters .mv { font-size: 12px; font-weight: 700; padding: 3px 8px; border: 2px solid; border-radius: 999px; color: #2a3150; background: #fff; }
.bts-starters .cta { min-height: 18px; margin-top: auto; }
.bts-starters .orb { height: 170px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 64px; color: #fff; text-shadow: 0 3px 0 rgba(0,0,0,.2); }
.bts-starters p { margin: 0; font: 700 13px/1.4 var(--font); color: #5b6488; }
`;
let cssDone = false;
function shell(title, sub) {
  if (!cssDone) { cssDone = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
  const back = document.createElement('div'); back.className = 'bts';
  back.innerHTML = `<div class="bts-card"><div class="bts-top"><h2>${esc(title)}</h2><span class="sub">${esc(sub || '')}</span></div><div class="bts-body"></div><div class="bts-foot"></div></div>`;
  document.getElementById('ui').append(back);
  return { back, body: back.querySelector('.bts-body'), foot: back.querySelector('.bts-foot'), sub: back.querySelector('.sub') };
}
function runNav(root, o) {
  let nav = null;
  const onKey = (e) => {
    if (!nav) return;
    if (e.type === 'keydown' && /^Digit[1-6]$/.test(e.code) && !e.repeat && o.digit) { if (o.digit(+e.code.slice(5))) { e.preventDefault(); e.stopImmediatePropagation(); return; } }
    if (nav.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  nav = domNav(root, { id: o.id, selector: 'button.bts-b:not([disabled])', onBack: o.onBack, onTab: o.onTab, start: o.start, immediate: o.id === 'battle-starter', pause: true });
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  return { get nav() { return nav; }, stop() { removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); try { nav?.stop(); } catch (e) {} nav = null; } };
}
const btn = (cls, html, on, o = {}) => { const b = document.createElement('button'); b.className = 'bts-b ' + cls; b.innerHTML = html; if (o.disabled) b.disabled = true; if (o.title) b.title = o.title; b.addEventListener('click', (e) => { e.preventDefault(); if (!b.disabled) on?.(); }); return b; };

// ------------------------------------------------------------------ shared pet bits
function info(B, rec) {
  const E = B.engine; const sp = B.speciesFor(rec.species) || { name: rec.species, types: ['paper'] };
  let max = rec.hp; try { max = E.maxHp(rec); } catch (e) {}
  return { sp, name: rec.nickname || sp.name, types: (sp.types || []).map((t) => String(t).toLowerCase()), hp: rec.hp ?? max, max: max || 1, lvl: rec.lvl || 1 };
}
function petBtnHtml(B, rec, small = false) {
  const I = info(B, rec); const f = Math.max(0, I.hp / I.max);
  const c = hex(typeLook(I.types[0]).c);
  if (small) return `<span class="dot${rec.shimmer ? ' sh' : ''}" style="background:${c}"></span><span>${esc(I.name)}</span><small>Lv ${I.lvl}</small>`;
  return `<span class="dot${rec.shimmer ? ' sh' : ''}" style="background:${c}"></span><span class="c"><div><span>${esc(I.name)}</span><small>Lv ${I.lvl}</small></div><div class="bts-hp ${hpClass(f)}"><u style="width:${(f * 100).toFixed(0)}%"></u></div><small>${I.hp <= 0 ? 'Fainted' : `${Math.ceil(I.hp)}/${I.max} HP`}${rec.status ? ' \u00b7 ' + esc(statusLook(rec.status).label) : ''}</small></span>`;
}
function detailHtml(B, rec) {
  if (!rec) return '<p>Pick a pet to see its summary.</p>';
  const E = B.engine; const I = info(B, rec);
  let st = null; try { st = E.calcStats(rec); } catch (e) { st = null; }
  let need = 0; try { need = E.xpNeed(I.lvl); } catch (e) {}
  const ab = (() => { try { return E.getAbility?.(rec.ability); } catch (e) { return null; } })();
  const top = st ? Math.max(20, ...Object.values(st).map((v) => +v || 0)) * 1.15 : 1;
  const stats = st ? Object.entries(st).map(([k, v]) => `<span>${esc(STAT_NAMES[k] || k)}</span><i><b style="width:${Math.min(100, Math.round((v / top) * 100))}%"></b></i><span>${v}</span>`).join('') : '';
  const moves = (rec.moves || []).map((m) => { const mv = E.getMove?.(m.id || m) || { name: m.id, type: 'paper' }; return `<div style="--tc:${hex(typeLook(mv.type).c)}"><b>${esc(mv.name)}</b>${esc(typeLook(mv.type).label)} \u00b7 ${mv.power ? 'Pow ' + mv.power : 'Support'} \u00b7 PP ${m.pp ?? mv.pp}/${mv.pp}</div>`; }).join('');
  const up = rec.upbringing ? Object.entries(rec.upbringing).filter(([, v]) => v > 0).map(([k, v]) => `${esc(k)} ${Math.round(v)}`).join(' \u00b7 ') : '';
  return `<h3><span>${esc(I.name)}${rec.shimmer ? ' \u2728' : ''}</span><small>Lv ${I.lvl} \u00b7 ${esc(I.sp.name)}</small></h3>
    <div class="chips">${I.types.map(typeChip).join('')}${statusChip(rec.status)}</div>
    <div>XP ${Math.floor(rec.xp || 0)} / ${need || '?'} to next level${ab ? ` \u00b7 Ability <b>${esc(ab.name)}</b>: ${esc(ab.desc || '')}` : ''}</div>
    <div class="bts-stats">${stats}</div><div class="bts-moves">${moves}</div>
    ${I.sp.entry ? `<p><i>${esc(I.sp.entry)}</i></p>` : ''}${up ? `<p>Upbringing: ${up}</p>` : ''}`;
}

// ------------------------------------------------------------------ party
export function openPartyScreen(B) {
  return new Promise((resolve) => {
    if (!hasDom()) return resolve();
    const S = B.store; let sel = 0;
    const ui = shell('Your party', `${S.party.length} / ${PARTY_MAX} pets \u00b7 badges ${S.badges.length} \u00b7 almanac ${Object.keys(S.almanac.owned).length} befriended, ${Object.keys(S.almanac.seen).length} seen`);
    let nav = null;
    const close = () => { nav?.stop(); ui.back.remove(); B.save(); resolve(); };
    const render = (focusSel = true) => {
      ui.body.innerHTML = '';
      const left = document.createElement('div'); left.className = 'bts-col party';
      const right = document.createElement('div'); right.className = 'bts-col main';
      const det = document.createElement('div'); det.className = 'bts-detail'; det.style.flex = '1';
      const acts = document.createElement('div'); acts.className = 'bts-actions';
      let first = null;
      S.party.forEach((r, i) => { const b = btn(i === sel ? 'sel' : '', petBtnHtml(B, r), () => { sel = i; render(); }); b.dataset.i = i; b.addEventListener('mouseenter', () => { det.innerHTML = detailHtml(B, r); }); left.append(b); if (i === sel) first = b; });
      if (!S.party.length) left.innerHTML = '<p>No pets yet.</p>';
      det.innerHTML = detailHtml(B, S.party[sel]);
      const r = S.party[sel];
      if (r) {
        acts.append(btn('', '\u25b2 Move up', () => { if (sel > 0) { [S.party[sel - 1], S.party[sel]] = [S.party[sel], S.party[sel - 1]]; sel--; render(); } }, { disabled: sel === 0 }));
        acts.append(btn('', '\u25bc Move down', () => { if (sel < S.party.length - 1) { [S.party[sel + 1], S.party[sel]] = [S.party[sel], S.party[sel + 1]]; sel++; render(); } }, { disabled: sel >= S.party.length - 1 }));
        acts.append(btn('', 'Lead the party', () => { const [x] = S.party.splice(sel, 1); S.party.unshift(x); sel = 0; render(); }, { disabled: sel === 0 }));
      }
      acts.append(btn('', 'Close', close));
      right.append(det, acts); ui.body.append(left, right);
      ui.foot.innerHTML = hintHTML([['confirm', 'Choose'], ['#1-6', 'Quick pick'], ['back', 'Close']]);
      nav?.stop(); nav = runNav(ui.back, { id: 'battle-party', onBack: close, start: focusSel ? first : null, digit: (n) => { if (n <= S.party.length) { sel = n - 1; render(); return true; } return false; } });
    };
    render();
  });
}

// ------------------------------------------------------------------ storage boxes
export function openStorageScreen(B) {
  return new Promise((resolve) => {
    if (!hasDom()) return resolve();
    const S = B.store; let box = 0, pick = null; // pick = {from:'party'|'box', i}
    const ui = shell('Pet storage', 'Nothing is ever lost: move pets between your party and 8 boxes');
    let nav = null, confirmRel = false;
    const close = () => { nav?.stop(); ui.back.remove(); B.save(); resolve(); };
    const recOf = (p) => (p ? (p.from === 'party' ? S.party[p.i] : S.boxes[box][p.i]) : null);
    const msg = (t) => { const d = ui.body.querySelector('.bts-detail'); if (d) d.innerHTML = t; };
    const act = (to) => {
      // second click: move / swap between the two spots
      const a = pick, b = to;
      if (!a) { pick = to; confirmRel = false; render(to); return; }
      if (a.from === b.from && a.i === b.i) { pick = null; render(to); return; }
      const listA = a.from === 'party' ? S.party : S.boxes[box], listB = b.from === 'party' ? S.party : S.boxes[box];
      const ra = listA[a.i], rb = listB[b.i];
      if (!ra) { pick = to; render(to); return; }
      if (a.from === 'party' && b.from === 'box' && !rb && S.party.length <= 1) { msg('Keep at least one pet in your party.'); return; }
      if (rb) { listA[a.i] = rb; listB[b.i] = ra; }
      else { listA.splice(a.i, 1); if (b.from === 'party') { if (S.party.length >= PARTY_MAX) { listA.splice(a.i, 0, ra); msg('Your party is full (6).'); return; } S.party.push(ra); } else { if (S.boxes[box].length >= BOX_SIZE) { listA.splice(a.i, 0, ra); msg('This box is full.'); return; } S.boxes[box].push(ra); } }
      pick = null; B.save(); render(to);
    };
    const render = (focus) => {
      ui.body.innerHTML = '';
      const left = document.createElement('div'); left.className = 'bts-col party';
      const right = document.createElement('div'); right.className = 'bts-col main';
      const tabs = document.createElement('div'); tabs.className = 'bts-tabs';
      const grid = document.createElement('div'); grid.className = 'bts-grid';
      const det = document.createElement('div'); det.className = 'bts-detail'; det.style.minHeight = '150px';
      const acts = document.createElement('div'); acts.className = 'bts-actions';
      let start = null;
      const head = document.createElement('div'); head.style.cssText = 'font:900 13px var(--font);color:#8f97b8;text-transform:uppercase;letter-spacing:.8px'; head.textContent = `Party ${S.party.length}/${PARTY_MAX}`; left.append(head);
      for (let i = 0; i < PARTY_MAX; i++) {
        const r = S.party[i]; const me = { from: 'party', i };
        const b = btn((pick?.from === 'party' && pick.i === i ? 'sel ' : '') + (r ? '' : 'empty'), r ? petBtnHtml(B, r) : '<small>Empty slot</small>', () => act(me), { disabled: !r && !pick });
        b.addEventListener('mouseenter', () => { if (r) det.innerHTML = detailHtml(B, r); });
        left.append(b); if (focus?.from === 'party' && focus.i === i) start = b;
      }
      for (let k = 0; k < BOXES; k++) { const t = btn(k === box ? 'on' : '', `${esc(S.boxNames[k])} <small>${S.boxes[k].length}</small>`, () => { box = k; if (pick?.from === 'box') pick = null; render(); }); tabs.append(t); }
      for (let i = 0; i < BOX_SIZE; i++) {
        const r = S.boxes[box][i]; const me = { from: 'box', i };
        const b = btn((pick?.from === 'box' && pick.i === i ? 'sel ' : '') + (r ? '' : 'empty'), r ? petBtnHtml(B, r, true) : '', () => act(me), { disabled: !r && !pick });
        b.addEventListener('mouseenter', () => { if (r) det.innerHTML = detailHtml(B, r); });
        grid.append(b); if (focus?.from === 'box' && focus.i === i) start = b;
      }
      const pr = recOf(pick);
      det.innerHTML = pr ? detailHtml(B, pr) + '<p><b>Now pick where it goes</b> (another pet swaps places, an empty slot moves it).</p>' : 'Pick a pet, then pick where it should go. Party pets heal at healing stations; boxed pets rest.';
      if (pr) {
        acts.append(btn('', confirmRel ? `Really release ${esc(pr.nickname || B.speciesFor(pr.species)?.name || 'it')}? It goes back to the wild` : 'Release...', () => {
          if (!confirmRel) { confirmRel = true; render(pick); return; }
          if (pick.from === 'party' && S.party.length <= 1) { msg('Keep at least one pet in your party.'); return; }
          (pick.from === 'party' ? S.party : S.boxes[box]).splice(pick.i, 1); pick = null; confirmRel = false; B.save(); render();
        }));
        acts.append(btn('', 'Cancel move', () => { pick = null; confirmRel = false; render(); }));
      }
      acts.append(btn('', 'Close', close));
      right.append(tabs, grid, det, acts); ui.body.append(left, right);
      ui.foot.innerHTML = hintHTML([['confirm', 'Pick / place'], ['tabPrev', 'Box'], ['tabNext', ''], ['back', pick ? 'Cancel' : 'Close']]);
      nav?.stop(); nav = runNav(ui.back, { id: 'battle-storage', onBack: () => { if (pick) { pick = null; confirmRel = false; render(); } else close(); }, onTab: (d) => { box = (box + d + BOXES) % BOXES; if (pick?.from === 'box') pick = null; render(); }, start: start || undefined });
    };
    render();
  });
}

// ------------------------------------------------------------------ starter picker
export function openStarterPicker(B, sps, level = 5, o = {}) {
  return new Promise((resolve) => {
    if (!hasDom()) return resolve(sps[0] || null);
    const E = B.engine;
    const ui = shell(o.title || 'Choose your first pet', `Choose the same pet twice to confirm. It joins you at level ${level}.`);
    let nav = null, chosen = null; const cards = [];
    const done = (v) => { nav?.stop(); ui.back.remove(); resolve(v); };
    const STATS = ['hp', 'mgt', 'grd', 'flr', 'wil', 'zip'];
    const pick = (i) => {
      const sp = sps[i]; if (!sp) return false;
      if (chosen === sp) { done(sp); return true; }
      chosen = sp;
      cards.forEach((c, j) => { c.b.classList.toggle('sel', j === i); c.cta.innerHTML = j === i ? `<b>Press ${esc(menuGlyph('confirm'))} again to choose ${esc(sp.name)}!</b>` : ''; });
      return true;
    };
    const wrap = document.createElement('div'); wrap.className = 'bts-starters';
    sps.forEach((sp, i) => {
      const ty = (sp.types || []).map((t) => String(t).toLowerCase()); const L = typeLook(ty[0]);
      const base = sp.base || {};
      const bars = STATS.map((k) => `<div class="st"><span>${esc(E.STAT_NAMES?.[k] || k)}</span><i><b style="width:${Math.min(100, Math.round(((base[k] || 0) / 120) * 100))}%;background:${hex(L.c)}"></b></i><em>${base[k] ?? '?'}</em></div>`).join('');
      let moves = []; try { moves = (o.offers?.get(sp.id) || B.starterMoves?.(sp.id, level) || []).map((id) => E.MOVES?.[id]).filter(Boolean); } catch (e) {}
      const mv = moves.map((m) => `<span class="mv" style="border-color:${hex(typeLook(m.type).c)}">${esc(typeLook(m.type).glyph)} ${esc(m.name)}</span>`).join('');
      const b = btn('', `<span class="orb" style="background:linear-gradient(160deg, ${hex(L.c)}, ${hex(L.dark)})">${esc(L.glyph)}</span><span>${esc(sp.name)}</span><span class="chips">${ty.map(typeChip).join(' ')}</span><p>${esc(sp.entry || L.label + ' type')}</p><div class="stats">${bars}</div><div class="mvs">${mv}</div><p class="cta"></p>`, () => pick(i));
      wrap.append(b); cards.push({ b, cta: b.querySelector('.cta') });
    });
    ui.body.append(wrap);
    ui.foot.innerHTML = hintHTML([[['left', 'right'], 'Look'], ['confirm', 'Choose'], ['#1-3', 'Quick pick'], ['back', 'Not yet']]);
    nav = runNav(ui.back, { id: 'battle-starter', onBack: () => done(null), start: cards[0].b, digit: (n) => pick(n - 1) });
  });
}
