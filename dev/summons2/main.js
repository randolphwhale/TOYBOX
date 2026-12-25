// SUM MONS, second prototype: the screens. Picking a team, setting it out, playing, puzzles.
import { MONS, THINGS, ITEMS, CARDS, COLOURS, GEAR, SYMBOLS, describe, beatenBy } from './data.js';
import { newBattle, startRound, act, clone, unit, movesOf, targets, area, reach, costOf, canUse, usesLeft, cowerCost, vimCap, at, waiting, atHome, patch, burstPower, monsOf, rng, dealMap, CFG, setSize, view, unseen, firstPicks, impact, SHOTS, whyNot, isSpell, bagSize, canCower, canBuy, nextCrate, nextItem, speedOf, dodgeOf } from './rules.js';
import { plan, choose } from './brain.js';
import { PUZZLES, startPuzzle } from './puzzles.js';
import { createBoard } from './board.js';

const $ = (id) => document.getElementById(id), IDS = Object.keys(MONS), KINDS = { weapon: 'Weapon', spell: 'Spell', technique: 'Technique' };
const save = (() => { try { return JSON.parse(localStorage.getItem('summons.proto2')) || {}; } catch { return {}; } })();
const keep = () => { try { localStorage.setItem('summons.proto2', JSON.stringify({ team, kit, opt })); } catch {} };
let team = (save.team || ['flurry', 'slime', 'gloomp', 'robinette', 'gumbo']).filter((k) => MONS[k]), kit = save.kit || { slime: { items: ['pasta'], gear: 'battery' }, flurry: { moves: [0, 1, 'hammer', 3], gear: 'collar' }, gloomp: { gear: 'cloak', items: ['snare'] }, robinette: { gear: 'shoes', items: ['bomb'] }, gumbo: { moves: [0, 1, 2, 'barrier'], gear: 'scarf' } };
const opt = { level: 'gentle', mode: 'speed', size: '5', map: 'garden', board: '9', cower: 'some', pass: 'free', rows: '3', match: '0', dodge: 'on', ...save.opt };
const V = () => view(S, 0); // only what your side is allowed to know
const hiddenIds = () => new Set(S.units.filter((u) => u.team === 1 && unseen(S, u)).map((u) => u.id)), show = () => board.sync(S, hiddenIds());
function houseRules() { setSize(+opt.board); Object.assign(CFG, { coward: opt.cower === 'full' ? 1 : 0.7, passFee: opt.pass === 'fee', match: +opt.match, dodge: opt.dodge === 'on' }); }
let look = team[0], rivals = null, pics = {}, S = null, phase = 'pick', aim = null, hover = null, busy = false, undo = [], fast = false, seed = (Date.now() % 1e6) | 0, held = null, run = 0, firstTeam = 0;
const tips = new Set(); const board = createBoard($('c'), $('tags'));
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const col = (c) => (c ? COLOURS[c].hex : '#8d7a66'), deep = (c) => (c ? COLOURS[c].deep : '#5f503f'), dot = (c) => `<i class="dot${c === 6 ? ' w' : ''}" style="background:${col(c)}"></i>`, ink = (c) => (c === 6 ? '#8fb4d2' : col(c)), pale = (c) => (c === 6 ? '#d3e6f3' : COLOURS[c].light);

// ---------- sound: a few made-up blips
let ac = null, mute = false;
const note = (f, t = 0, d = 0.12, type = 'triangle', g = 0.12, to = f) => { if (!ac) return; const o = ac.createOscillator(), a = ac.createGain(), n = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(30, to), n + d); a.gain.setValueAtTime(g, n); a.gain.exponentialRampToValueAtTime(0.0008, n + d); o.connect(a).connect(ac.destination); o.start(n); o.stop(n + d + 0.02); };
const SOUND = { step: () => note(300 + Math.random() * 60, 0, 0.05, 'triangle', 0.05), hit: () => note(210, 0, 0.13, 'square', 0.07, 90), big: () => { note(160, 0, 0.24, 'square', 0.1, 50); note(90, 0.02, 0.25, 'sawtooth', 0.06, 40); }, burst: () => { for (let i = 0; i < 5; i++) note(380 + i * 130, i * 0.035, 0.22, 'triangle', 0.09); note(110, 0, 0.35, 'sawtooth', 0.08, 40); }, paint: () => note(520, 0, 0.09, 'sine', 0.06, 760), whoosh: () => note(240, 0, 0.16, 'sine', 0.07, 620), throw: () => note(420, 0, 0.2, 'sine', 0.07, 800), jump: () => note(280, 0, 0.25, 'sine', 0.09, 760), bump: () => note(130, 0, 0.14, 'square', 0.09, 60), heal: () => { note(620, 0, 0.12); note(930, 0.09, 0.16); }, cower: () => note(340, 0, 0.22, 'triangle', 0.08, 180), gift: () => { note(780, 0, 0.09); note(1040, 0.07, 0.14); }, build: () => { note(260, 0, 0.08, 'square', 0.05); note(390, 0.09, 0.12, 'square', 0.05); }, out: () => note(540, 0, 0.5, 'triangle', 0.12, 80), round: () => { note(523, 0, 0.12); note(784, 0.12, 0.2); }, win: () => [523, 659, 784, 1046].forEach((f, i) => note(f, i * 0.13, 0.26)), lose: () => [440, 370, 311].forEach((f, i) => note(f, i * 0.2, 0.32)), ui: () => note(660, 0, 0.05, 'sine', 0.05) };
const sound = (n) => { if (!mute) SOUND[n]?.(); };
addEventListener('pointerdown', () => { try { ac ||= new AudioContext(); ac.resume(); } catch {} }, true);
let sayT = 0; const say = (t, u, c) => { const e = $('say'); e.hidden = false; e.innerHTML = u ? `${esc(MONS[u.sp]?.name || '')}: <span style="color:${deep(c)}">${esc(t)}</span>` : esc(t); clearTimeout(sayT); sayT = setTimeout(() => { e.hidden = true; }, 1700); };
let banT = 0; const banner = (t, c = '#fff', small = false) => { const e = $('ban'); e.textContent = t; e.style.color = c === '#fff' ? c : '#fff'; e.style.webkitTextStrokeColor = c === '#fff' ? '' : c; e.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => e.classList.remove('on'), small ? 900 : 1000); };
const hooks = { sound, say, banner };

// ---------- little pictures of what a move reaches
function shapePic(m) {
  const n = 9, c = 4, on = new Set(), hit = new Set(), k = (x, y) => y * n + x, add = (s, x, y) => { if (x >= 0 && y >= 0 && x < n && y < n) s.add(k(x, y)); }, D = [[0, -1], [1, 0], [0, 1], [-1, 0]], X = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
  const u = { x: c, y: c, sp: 'wobbler', team: 0, kind: 'mon', bag: ['bun'], goo: 0 }, blank = { n, units: [u], items: [], traps: [], barriers: [], order: [], turn: 0, mode: 'speed', ground: new Uint8Array(81).fill(m.shape === 'blink' ? 5 : 0) }, r = Math.min(4, m.r || 1);
  if (['line', 'beam', 'dash', 'pull'].includes(m.shape)) for (const d of D) for (let i = 1; i <= r; i++) add(on, c + d[0] * i, c + d[1] * i); else if (m.shape === 'diag') for (const d of X) for (let i = 1; i <= r; i++) add(on, c + d[0] * i, c + d[1] * i);
  else if (['touch', 'fan', 'flip', 'hurl', 'step', 'suplex'].includes(m.shape)) for (const d of D) add(on, c + d[0], c + d[1]); else if (['swap', 'aid', 'build', 'trap', 'call', 'spy'].includes(m.shape)) { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.abs(x - c) + Math.abs(y - c); if (d && d <= m.r) add(on, x, y); } } else if (m.shape === 'hop') for (const d of D) add(on, c + d[0] * 2, c + d[1] * 2); else for (const [x, y] of targets(blank, u, m)) add(on, x, y);
  const ex = { line: [c, c - r], diag: [c + r, c - r], beam: [c, c - 1], touch: [c, c - 1], fan: [c, c - 1], lob: [c + 1, c - Math.max(1, (m.max || 1) - 1)], leap: [c + 1, c - 2], ring: [c, c], barrier: [c + 1, c - 1], step: [c, c - 1] }[m.shape]; if (ex) for (const [x, y] of area(blank, u, { ...m, r }, ...ex)) add(hit, x, y);
  let o = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = k(x, y), f = x === c && y === c ? '#3a2c1e' : hit.has(q) ? ink(m.colour) : on.has(q) ? (m.colour ? pale(m.colour) : '#cbb693') : '#fffaf0'; o += `<rect x="${x * 10 + 1}" y="${y * 10 + 1}" width="8" height="8" rx="2" fill="${f}"/>`; }
  if (['flip', 'hurl', 'pull'].includes(m.shape)) { const p = { flip: 'M55 45V35M35 45', hurl: '', pull: '' }; void p; const a = m.shape === 'flip' ? [45, 35, 45, 58] : m.shape === 'hurl' ? [45, 35, 45, 8] : [45, 12, 45, 34], s = a[3] > a[1] ? -1 : 1; o += `<path d="M${a[0]} ${a[1]}V${a[3]}M${a[0] - 5} ${a[3] + 6 * s}L${a[0]} ${a[3]}L${a[0] + 5} ${a[3] + 6 * s}" fill="none" stroke="#e8364f" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`; }
  return `<svg viewBox="0 0 90 90" aria-hidden="true">${o}</svg>`;
}

// ---------- picking a team
const size = () => +opt.size, kitOf = (sp) => (kit[sp] ||= {}), movesFor = (sp) => (kitOf(sp).moves || [0, 1, 2, 3]).map((m) => (typeof m === 'number' ? { ...MONS[sp].moves[m], own: false } : { ...CARDS[m], card: m }));
const partyMoves = (sp) => kitOf(sp).moves || [0, 1, 2, 3], itemsOf = (sp) => (kitOf(sp).items || []).filter((i) => ITEMS[i]).slice(0, MONS[sp].bag || 1), gearOf = (sp) => (GEAR[kitOf(sp).gear] ? kitOf(sp).gear : null);
// why this creature can't have a card in this slot ('' if it can)
function cardNo(sp, c, slot, mine) { const d = MONS[sp], k = CARDS[c], others = mine.filter((m, i) => i !== slot && typeof m !== 'number').map((m) => CARDS[m]); if (k.kind === 'weapon') { const used = others.filter((o) => o.kind === 'weapon').reduce((n, o) => n + (o.two ? 2 : 1), 0), need = k.two ? 2 : 1; return !d.hands ? 'It has no hands.' : need > d.hands ? 'Needs two hands.' : used + need > d.hands ? 'Its hands are full.' : ''; } if (!d.learns.includes(c)) return 'It can’t learn this.'; const max = k.kind === 'spell' ? d.spells || 1 : 1; return others.filter((o) => o.kind === k.kind).length >= max ? `Already has a ${k.kind}.` : ''; }
function rollRivals() {
  const r = rng(++seed * 13), pool = IDS.slice(), out = [], own = new Set(), rich = { gentle: 0.25, fair: 0.6, sharp: 0.9 }[opt.level], one = (l) => { const f = l.filter((c) => !own.has(c)), c = f[Math.floor(r() * f.length)]; if (c) own.add(c); return c; }, items = Object.keys(ITEMS);
  while (out.length < size()) { const sp = pool.splice(Math.floor(r() * pool.length), 1)[0], d = MONS[sp], m = [0, 1, 2, 3], slots = [1, 2, 3], put = (c) => { if (c) m[slots.splice(Math.floor(r() * slots.length), 1)[0]] = c; };
    if (r() < rich * 0.7) put(one(d.learns)); if (d.hands && r() < rich * 0.6) put(one(Object.keys(CARDS).filter((c) => CARDS[c].kind === 'weapon' && (!CARDS[c].two || d.hands > 1)))); out.push({ sp, moves: m, items: r() < 0.6 ? [items[Math.floor(r() * items.length)]] : [], gear: r() < rich ? one(Object.keys(GEAR)) : null }); }
  rivals = out;
}
function pickScreen() {
  phase = 'pick'; run++; houseRules(); $('play').hidden = true; $('tags').hidden = true; $('pick').hidden = false; if (team.length > size()) team.length = size(); if (!rivals || rivals.length !== size()) rollRivals();
  const top = $('pick').scrollTop, d = MONS[look], left = size() - team.length, bag = itemsOf(look), g = gearOf(look), hands = ['No hands', 'One hand', 'Two hands'][d.hands];
  const sel = (id, label, o) => `<label><span>${label}</span><select id="o-${id}" aria-label="${label}">${Object.entries(o).map(([v, t]) => `<option value="${v}"${opt[id] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  $('pick').innerHTML = `<h1>Sum Mons</h1><p class="sub">Second prototype. Choose ${size()} creatures and knock out all of the rival’s. Tap a creature to read about it; tap again to take it along or leave it.</p>
  <div class="team"><div><div class="grid">${IDS.map((sp) => { const n = team.indexOf(sp); return `<button class="card${n >= 0 ? ' in' : ''}${sp === look ? ' look' : ''}" data-sp="${sp}" aria-pressed="${n >= 0}">${dot(MONS[sp].colour)}${n >= 0 ? `<span class="no">${n + 1}</span>` : ''}<img src="${pics[sp]}" alt="">${MONS[sp].name}</button>`; }).join('')}</div>
  <div class="rival"><b>The rival brings</b>${rivals.map((r) => `<span class="chip f" title="${esc(MONS[r.sp].name + (r.gear && r.gear !== 'cloak' ? ', ' + GEAR[r.gear].name : ''))}"><img src="${pics[r.sp]}" alt="${MONS[r.sp].name}"></span>`).join('')}<button class="mid" id="reroll">Another rival</button></div></div>
  <div class="pane"><h2>${dot(d.colour)}${d.name}</h2><p class="q">${d.line}</p><div class="nums"><span>${Math.round(d.hp * CFG.hp)} HP</span><span>${d.vim} vim a round</span><span>Speed ${d.speed}</span><span>Cower blocks ${d.cower}</span>${d.fly ? '<span>Flies: ground does nothing to it</span>' : ''}${d.step ? '<span>Steps cost 2</span>' : ''}${d.eva ? `<span>Dodges the first shot each round${d.eva > 1 ? ', corners too' : ''}</span>` : ''}<span>${hands}</span>${d.spells ? `<span>Up to ${d.spells} spells</span>` : ''}${d.tags.includes('animal') ? '<span>Quick through tall grass</span>' : ''}${d.tags.includes('fire') ? '<span>Water hurts it</span>' : ''}${d.tags.includes('ice') ? '<span>Sure-footed on ice</span>' : ''}</div>
  <div class="ml">${movesFor(look).map((m, i) => `<div class="row">${shapePic(m)}<div><b>${m.name}${m.card ? ` <small style="display:inline">(${KINDS[m.kind]}${m.uses ? `, ${m.uses} uses` : ''})</small>` : ''}</b><small>${describe(m)}</small></div><div><span class="cost">${isSpell(m) ? '<span class="mana"></span>' : '<span class="dia"></span>'}${m.cost}</span><button class="swap" data-slot="${i}">Swap</button></div></div>`).join('')}</div>
  ${d.other ? `<p class="q" style="margin:8px 2px">In ${d.stances[1]} stance: ${d.other.slice(1).map((m) => `<b>${m.name}</b> (${m.cost}). ${describe(m)}`).join(' ')}</p>` : ''}
  ${Array.from({ length: d.bag || 1 }, (_, i) => `<div class="row" style="margin-top:7px"><div class="slot" style="width:66px;height:56px">${bag[i] ? `<img src="${pics[bag[i]]}" alt="">` : ''}</div><div><b>${bag[i] ? ITEMS[bag[i]].name : 'No item'}</b><small>${bag[i] ? ITEMS[bag[i]].line : 'Items cost no vim and work once.'}</small></div><button class="swap" data-bag="${i}">Change</button></div>`).join('')}
  <div class="row" style="margin-top:7px"><div class="slot" style="width:66px;height:56px"><svg viewBox="0 0 24 24" class="gicon" style="${g && GEAR[g].pen ? `color:${col(GEAR[g].pen)}` : ''}"><path d="M8 4l4 2 4-2 5 4-3 4-1.500-1v9H7.500v-9L6 12 3 8z"/></svg></div><div><b>${g ? GEAR[g].name : 'No gear'}</b><small>${g ? GEAR[g].line : 'Gear is always on and never runs out.'}</small></div><button class="swap" id="gearswap">Change</button></div>
  <div class="acts" style="margin-top:12px"><button class="mid" id="take" style="background:${team.includes(look) ? '#f0dfb2' : 'var(--gold)'}" ${!team.includes(look) && !left ? 'disabled' : ''}>${team.includes(look) ? `Leave ${d.name} behind` : left ? `Bring ${d.name}` : `You already have ${size()}`}</button></div></div></div>
  <div class="foot">${sel('level', 'Rival', { gentle: 'Gentle rival', fair: 'Fair rival', sharp: 'Sharp rival' })}${sel('mode', 'Turns', { speed: 'Fastest first', choose: 'You choose who goes' })}${sel('size', 'Teams', { 5: '5 against 5', 3: '3 against 3' })}${sel('map', 'Board', { meadow: 'Meadow', open: 'Open field', quarry: 'Quarry', garden: 'Painted garden', wood: 'Wood', rink: 'Ice rink' })}<button class="mid" id="rules">House rules</button><span class="sp"></span><button class="mid" id="how">How to play</button><button class="mid" id="puz">Puzzles</button><button class="big" id="start" ${left ? 'disabled' : ''}>${left ? `Pick ${left} more` : 'Play'}</button></div>`;
  $('pick').scrollTop = top;
  $('pick').querySelectorAll('[data-sp]').forEach((b) => { b.onclick = () => { const sp = b.dataset.sp, i = team.indexOf(sp); if (sp === look) { if (i >= 0) team.splice(i, 1); else if (team.length < size()) team.push(sp); } look = sp; sound('ui'); keep(); pickScreen(); $('pick').querySelector(`[data-sp="${sp}"]`).focus({ preventScroll: true }); }; });
  $('take').onclick = () => { const i = team.indexOf(look); if (i >= 0) team.splice(i, 1); else team.push(look); keep(); pickScreen(); };
  $('pick').querySelectorAll('[data-slot]').forEach((b) => { b.onclick = () => cardMenu(look, +b.dataset.slot); }); $('pick').querySelectorAll('[data-bag]').forEach((b) => { b.onclick = () => itemMenu(look, +b.dataset.bag); }); $('gearswap').onclick = () => gearMenu(look); $('rules').onclick = rulesMenu;
  for (const id of ['level', 'mode', 'size', 'map']) $('o-' + id).onchange = (e) => { opt[id] = e.target.value; if (id === 'size' || id === 'level') rivals = null; keep(); pickScreen(); $('o-' + id).focus(); };
  $('reroll').onclick = () => { rollRivals(); pickScreen(); }; $('how').onclick = howTo; $('puz').onclick = puzzleMenu; $('start').onclick = () => setOut();
}
function modal(html) { $('modal').innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; $('modal').hidden = false; const b = $('modal').querySelector('button'); b?.focus({ preventScroll: true }); }
const shut = () => { $('modal').hidden = true; }; $('modal').onclick = (e) => { if (e.target === $('modal') && phase !== 'over') shut(); };
function cardMenu(sp, slot) {
  const mine = partyMoves(sp), d = MONS[sp], own = d.moves, who = {}; for (const t of team) if (t !== sp) for (const m of partyMoves(t)) if (typeof m !== 'number') who[m] = t;
  const L = Object.values(CARDS).filter((c) => c.kind === 'weapon' || d.learns.includes(c.id)).map((c) => ({ c, no: who[c.id] ? `With ${MONS[who[c.id]].name}.` : cardNo(sp, c.id, slot, mine) })).sort((a, b) => !!a.no - !!b.no);
  modal(`<h2>${d.name}, move ${slot + 1}</h2><p style="margin:0">A card replaces one of its own moves. A weapon needs a free hand (${d.hands ? `it has ${d.hands}` : 'it has none'}). It can carry ${d.spells || 1} spell${d.spells ? 's' : ''} and 1 technique, from the ones it can learn. Spells are paid from your side’s shared mana. You own one of each card.</p><div class="picks"><button data-c="own" class="${typeof mine[slot] === 'number' ? 'on' : ''}"><b>${own[slot].name}</b><small>Its own move. ${describe(own[slot])}</small></button>${L.map(({ c, no }) => `<button data-c="${c.id}" class="${mine[slot] === c.id ? 'on' : ''}" ${no ? 'disabled' : ''}><b>${dot(c.colour)} ${c.name}</b><small>${KINDS[c.kind]}, ${c.cost} ${isSpell(c) ? 'mana' : 'vim'}${c.uses ? `, ${c.uses} uses` : ''}${c.two ? ', two hands' : ''}. ${no || describe(c)}</small></button>`).join('')}</div><button class="mid" id="x">Close</button>`);
  $('modal').querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { const m = partyMoves(sp).slice(); m[slot] = b.dataset.c === 'own' ? slot : b.dataset.c; kitOf(sp).moves = m; keep(); shut(); pickScreen(); }; }); $('x').onclick = shut;
}
const choice = (title, text, list, on, done) => { modal(`<h2>${title}</h2>${text ? `<p style="margin:0">${text}</p>` : ''}<div class="picks">${list.map(([k, n, l, no, c]) => `<button data-c="${k}" class="${on === k ? 'on' : ''}" ${no ? 'disabled' : ''}><b>${c ? dot(c) + ' ' : ''}${n}</b><small>${no ? no + ' ' : ''}${l}</small></button>`).join('')}</div><button class="mid" id="x">Close</button>`); $('modal').querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { shut(); done(b.dataset.c || null); }; }); $('x').onclick = shut; };
function itemMenu(sp, i) { choice(`What does ${MONS[sp].name} carry?`, '', [['', 'Nothing', 'Leaves room for the first gift.'], ...Object.entries(ITEMS).map(([k, q]) => [k, q.name, q.line])], itemsOf(sp)[i] || '', (k) => { const l = itemsOf(sp); if (k) l[i] = k; else l.splice(i, 1); kitOf(sp).items = l.filter(Boolean); keep(); pickScreen(); }); }
function gearMenu(sp) { const who = {}; for (const t of team) if (t !== sp && gearOf(t)) who[gearOf(t)] = t; choice(`Gear for ${MONS[sp].name}`, 'One piece each, and you own one of each. A penumbra is a big gift with a big price.', [['', 'No gear', 'Travel light.'], ...Object.entries(GEAR).map(([k, q]) => [k, q.name, q.line, who[k] ? `With ${MONS[who[k]].name}.` : '', q.pen])], gearOf(sp) || '', (k) => { kitOf(sp).gear = k; keep(); pickScreen(); }); }
function rulesMenu() {
  const R = [['board', 'Board', { 9: '9 by 9', 12: '12 by 12', 16: '16 by 16' }], ['rows', 'Starting place', { 3: 'Anywhere in three rows', 1: 'The back row only' }], ['cower', 'Cowering costs', { some: 'Most of a round’s vim', full: 'All of a round’s vim' }], ['pass', 'Passing', { free: 'Is free', fee: 'Costs vim, more each time' }], ['match', 'Hitting the Colour yours beats', { 0: 'No extra damage', 1: '1 extra damage' }], ['dodge', 'Dodging', { on: 'On', off: 'Off' }]];
  modal(`<h2>House rules</h2><p style="margin:0 0 10px">These are the places where your outline and the first prototype differed. Try either, or mix them. Bigger boards give free steps every turn.</p><div class="acts" style="margin-bottom:12px"><button class="mid" id="pa">As I would have it</button><button class="mid" id="pb">As in your outline</button></div><div class="opts">${R.map(([k, n, o]) => `<label><span>${n}</span><select data-k="${k}">${Object.entries(o).map(([v, t]) => `<option value="${v}"${String(opt[k]) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}</div><button class="big" id="x">Done</button>`);
  const set = (o) => { Object.assign(opt, o); keep(); rulesMenu(); }; $('pa').onclick = () => set({ board: '9', rows: '3', cower: 'some', pass: 'free', match: '0', dodge: 'on' }); $('pb').onclick = () => set({ board: '12', rows: '1', cower: 'full', pass: 'fee', match: '0', dodge: 'on' });
  $('modal').querySelectorAll('[data-k]').forEach((e) => { e.onchange = () => { opt[e.dataset.k] = e.value; keep(); }; }); $('x').onclick = () => { shut(); pickScreen(); };
}
function welcome() {
  modal(`<h2>Sum Mons, second prototype</h2><p style="margin:0">Knock out all of theirs. New since the first one:</p><div class="rules two">
  <div><b>Black, white and pink</b>Shadow hides whoever stands in it from anyone far away. Ice makes you slide. Gum holds you fast.</div>
  <div><b>Things stop shots</b>A shot flies in a true straight line and hits whatever is in the way. Hide behind crates, or build some.</div>
  <div><b>Dodging</b>Nimble creatures hop away from the first shot each round. Box them in first and it does double.</div>
  <div><b>Secrets</b>Traps and an invisibility cloak. Everything else is still shown before you do it, and you can undo.</div></div>
  <div class="acts"><button class="big" id="x">Learn with a puzzle</button><button class="mid" id="y">Straight to picking a team</button></div>`);
  $('x').onclick = () => { shut(); beginPuzzle(0); }; $('y').onclick = shut;
}
function howTo() {
  modal(`<h2>How to play</h2><div class="rules">
  <div><b>Vim and mana</b>Each creature gets vim every round for walking, attacking and building. What you don’t spend you keep, up to three rounds’ worth. Spells use your side’s shared mana instead: ${CFG.manaRound} more every round.</div>
  <div><b>Colour lives on the ground</b>A Coloured move leaves its Colour where it lands. On its own Colour a creature walks free, and gets 1 more vim a round.</div>
  <div><b>Burst it</b>The wheel shows what beats what. Hit ground your Colour beats and the whole joined-up patch bursts: 2 damage to everyone on it, 3 from 6 tiles, 4 from 12.</div>
  <div><b>Ground does things</b>${[2, 4, 5, 6, 7].map((c) => `${dot(c)} ${COLOURS[c].special}`).join('<br>')}</div>
  <div><b>Shots need a clear line</b>Things and barriers stop a shot, at any angle. Creatures stop only straight and diagonal shots; a thrown one goes over their heads. Arrow Rain falls from above.</div>
  <div><b>Dodging</b>Nimble creatures hop from the first shot aimed at them each round, unless they stand on grass, ice or gum that isn’t their Colour. With nowhere to hop, the hit does double.</div>
  <div><b>Shoves hurt</b>Push somebody into a wall, a boulder or a friend and both take 2. A frozen creature slides until it hits something.</div>
  <div><b>Cower</b>Brace until your next turn: every hit is weaker, and nobody can move you.</div>
  <div><b>Traps and cloaks</b>You can’t see the rival’s traps, only the dust where one might be. A cloaked creature shows itself when it acts, and on ice or gum.</div>
  <div><b>Things on the board</b>The dashed ring shows where the next gift lands. Symbols work when stepped on. A fallen friend’s star gives 4 vim.</div>
  <div><b>Don’t dawdle</b>From round ${CFG.stormRound} a storm hurts everyone each round.</div></div>
  <p style="margin:0 0 12px">Keys: 1 to 4 for moves, R item (again for the next one), C cower, E end turn, Z undo, Q turn the board, arrows and Enter to aim, Esc to cancel.</p>
  <div class="acts"><button class="big" id="x">Got it</button><button class="mid" id="toP">Try a puzzle</button>${phase !== 'pick' ? '<button class="mid" id="quit">Leave this battle</button>' : ''}</div>`);
  $('x').onclick = shut; $('toP').onclick = puzzleMenu; if ($('quit')) $('quit').onclick = () => { shut(); pickScreen(); };
}
function puzzleMenu() { modal(`<h2>One-turn puzzles</h2><div class="picks">${PUZZLES.map((p, i) => `<button data-c="${i}"><b>${p.name}</b><small>${p.goal}</small></button>`).join('')}</div><button class="mid" id="x">Close</button>`); $('modal').querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { shut(); beginPuzzle(+b.dataset.c); }; }); $('x').onclick = shut; }

// ---------- setting out, then the battle
function openBoard() { $('pick').hidden = true; $('play').hidden = false; $('tags').hidden = false; aim = null; hover = null; undo = []; held = null; busy = false; board.active = null; layout(); }
function spots(list, side) { const n = CFG.size, xs = list.map((_, i) => Math.round((i + 0.5) * n / list.length - 0.5)), order = [2, 1, 3, 0, 4].filter((i) => i < list.length), front = list.map((c, i) => i).sort((a, b) => 'front mid back'.indexOf(MONS[list[a].sp].role) - 'front mid back'.indexOf(MONS[list[b].sp].role)), out = []; front.forEach((i, k) => { const c = list[i], r = MONS[c.sp].role, y = +opt.rows === 1 ? 0 : r === 'front' ? 2 : 1; out[i] = { ...c, x: xs[order[k]], y: side ? y : n - 1 - y }; }); return out; }
function setOut() {
  run++; phase = 'place'; firstTeam ^= 1; tips.clear(); houseRules();
  const mine = team.map((sp) => ({ sp, moves: partyMoves(sp).slice(), items: itemsOf(sp), gear: gearOf(sp) }));
  S = newBattle({ seed: ++seed, map: opt.map, parties: [spots(mine, 0), spots(rivals, 1)], mode: opt.mode, first: firstTeam }); board.clear(); show(); openBoard(); refresh();
}
async function begin() { const r = run; phase = 'play'; busy = true; refresh(); const log = []; startRound(S, log); await board.play(log, hooks); if (r !== run) return; show(); next(); }
function beginPuzzle(i) { run++; phase = 'play'; setSize(9); Object.assign(CFG, { coward: 0.7, passFee: false, match: 0, dodge: true }); S = startPuzzle(PUZZLES[i]); S.puzzleNo = i; board.clear(); show(); openBoard(); next(); }
const mineTurn = () => phase === 'play' && !busy && !S.over && S.side === 0;
async function next() { // whoever is up
  const r = run; undo = []; aim = null; busy = false; if (S.over) return finish();
  board.active = S.active; refresh();
  if (S.side === 0) { if (S.active != null) face(); return; }
  busy = true; refresh(); await board.wait(fast ? 60 : 260); if (r !== run) return;
  if (S.active == null) { const id = choose(S, opt.level); act(S, { t: 'pickMon', id }, null); board.active = id; refresh(); await board.wait(250); if (r !== run) return; }
  const id = S.active, p = plan(S, opt.level); for (const a of p.acts) { if (S.over || S.active !== id) break; const log = []; if (!act(S, a, log)) continue;  await board.play(log, hooks); if (r !== run) return; refresh(); }
  if (!S.over && S.active === id) act(S, { t: 'end' }, null); show(); next();
}
function face() { const u = unit(S, S.active), f = monsOf(S, 1).sort((a, b) => Math.abs(a.x - u.x) + Math.abs(a.y - u.y) - Math.abs(b.x - u.x) - Math.abs(b.y - u.y))[0]; if (f) board.face(u.id, f.x - u.x, f.y - u.y); }
async function doAct(a) {
  if (!mineTurn()) return; if (a.t === 'pre') { aim.pre = [a.x, a.y]; sound('ui'); refresh(); return; }
  const r = run, id = S.active, log = [], before = clone(S); if (!act(S, a, log)) return;
  if (a.t === 'pickMon') { undo = []; board.active = S.active; sound('ui'); refresh(); return; }
  if (S.rolled !== before.rolled) undo = []; else undo.push(before); aim = null; hover = null; busy = true; mark(); refresh(); await board.play(log, hooks); if (r !== run) return; show(); busy = false;
  if (S.over || S.active !== id) next(); else refresh();
}
function undoAct() { if (!undo.length || busy || S.over) return; S = undo.pop(); aim = null; show(); board.active = S.active; sound('ui'); refresh(); }
function finish() {
  phase = 'over'; busy = false; board.active = null; const w = S.over.winner, pz = S.puzzle; refresh(); board.cheer(w); sound(w === 0 ? 'win' : 'lose');
  setTimeout(() => { if (phase !== 'over') return;
    if (pz) modal(`<h2>${w === 0 ? 'Solved!' : 'Not this time'}</h2><p>${w === 0 ? pz.tip : 'It can be done in this one turn. ' + pz.tip}</p>${w === 0 ? '' : `<details style="margin-bottom:14px"><summary style="cursor:pointer">Show me how</summary><p>${pz.answer}</p></details>`}<div class="acts">${w === 0 && S.puzzleNo < PUZZLES.length - 1 ? '<button class="big" id="n">Next puzzle</button>' : ''}<button class="${w === 0 ? 'mid' : 'big'}" id="a">${w === 0 ? 'Play it again' : 'Try again'}</button><button class="mid" id="b">Pick a team</button></div>`);
    else modal(`<h2>${w === 0 ? 'You win!' : w === 1 ? 'The rival wins' : 'Everybody is out: a draw'}</h2><p>${S.round} rounds. ${w === 0 ? `${monsOf(S, 0).length} of your ${size()} creatures are still standing.` : w === 1 ? `The rival has ${monsOf(S, 1).length} left.` : ''}</p><div class="acts"><button class="big" id="a">Play again</button><button class="mid" id="r">New rival</button><button class="mid" id="b">Change team</button></div>`);
    const i = S.puzzleNo; if ($('n')) $('n').onclick = () => { shut(); beginPuzzle(i + 1); }; $('a').onclick = () => { shut(); pz ? beginPuzzle(i) : setOut(); }; if ($('r')) $('r').onclick = () => { shut(); rollRivals(); setOut(); }; $('b').onclick = () => { shut(); pickScreen(); };
  }, 1100);
}

// ---------- what the pointer would do
const curMove = () => { const u = S.active != null && unit(S, S.active); return !aim || !u ? null : aim.kind === 'item' ? ITEMS[u.bag[aim.k]] : movesOf(u, V())[aim.i]; };
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
function actionAt(t) {
  if (!mineTurn() || !t) return null;
  if (S.active == null) { const u = at(S, ...t); return u && waiting(S, 0).includes(u) ? { t: 'pickMon', id: u.id } : null; }
  const v = V(), u = unit(v, S.active), m = curMove();
  if (!m) { if (canBuy(v, u, ...t)) return { t: 'buy', x: t[0], y: t[1] }; const e = reach(v, u).get(t[1] * v.n + t[0]); return e && !e.pass ? { t: 'walk', x: t[0], y: t[1] } : null; }
  const pre = !u.frozen && aim.kind === 'move' && firstPicks(v, u, m); if (pre && !aim.pre) return pre.some((q) => same(q, t)) ? { t: 'pre', x: t[0], y: t[1] } : null;
  let ok = targets(v, u, m, aim.pre), hit = ok.find((q) => same(q, t));
  if (!hit && !['lob', 'fling', 'suplex'].includes(m.shape)) { // clicking anywhere along or inside what it would hit counts too
    hit = ok.find(([x, y]) => area(v, u, m, x, y).some((q) => same(q, t))) || (['line', 'diag'].includes(m.shape) ? ok.find(([x, y]) => { const dx = Math.sign(x - u.x), dy = Math.sign(y - u.y); for (let a = u.x + dx, b = u.y + dy; ; a += dx, b += dy) { if (a === t[0] && b === t[1]) return true; if (a === x && b === y) return false; } }) : null); }
  return hit ? { ...(aim.kind === 'item' ? { t: 'item', k: aim.k } : { t: 'move', i: aim.i }), x: hit[0], y: hit[1], ...(aim.pre ? { pre: aim.pre } : {}) } : null;
}
function mark() {
  document.querySelectorAll('.tag u').forEach((e) => e.remove()); const list = [], arrows = [], shots = [], v = V();
  if (phase === 'place') { const free = []; for (let y = S.n - opt.rows; y < S.n; y++) for (let x = 0; x < S.n; x++) { const o = at(S, x, y); if (!o || o.kind === 'mon') free.push([x, y]); } list.push({ kind: 'place', tiles: free }); if (held) { const u = unit(S, held); list.push({ kind: 'sel', tiles: [[u.x, u.y]] }); } }
  const a = hover && actionAt(hover), over = hover && at(v, ...hover);
  if (mineTurn()) {
    if (S.active == null) list.push({ kind: 'sel', tiles: waiting(S, 0).map((u) => [u.x, u.y]) });
    else {
      const u = unit(v, S.active), m = curMove(); list.push({ kind: 'sel', tiles: [[u.x, u.y]] });
      const pre = m && !u.frozen && aim.kind === 'move' && firstPicks(v, u, m), T = m ? (pre && !aim.pre ? pre : targets(v, u, m, aim.pre)) : null; if (aim?.pre) list.push({ kind: 'first', tiles: [aim.pre] });
      if (m) list.push({ kind: 'aim', tiles: m.shape === 'ring' ? area(v, u, m, u.x, u.y) : m.shape === 'beam' ? T.flatMap(([x, y]) => area(v, u, m, x, y)) : m.shape === 'barrier' ? T.flatMap(([x, y]) => area(v, u, m, x, y)) : T }); else if (over?.team !== 1 || u.under) list.push({ kind: 'walk', tiles: [...reach(v, u)].filter(([, e]) => !e.pass).map(([k]) => [k % v.n, (k / v.n) | 0]) });
      if (a && (m || a.t === 'walk') && a.t !== 'pre') { // try it on a copy and show the difference
        const w = m && !u.frozen ? impact(v, u, m, a.x, a.y) : a, s = clone(v), log = []; if (m) { if (SHOTS.includes(m.shape) && !m.sky && (w.x !== u.x || w.y !== u.y)) { const far = m.shape === 'line' || m.shape === 'diag' ? (hover[0] !== w.x || hover[1] !== w.y) && Math.hypot(hover[0] - u.x, hover[1] - u.y) > Math.hypot(w.x - u.x, w.y - u.y) + 0.3 ? hover : null : w.x !== a.x || w.y !== a.y ? [a.x, a.y] : null; shots.push([[u.x, u.y], [w.x, w.y], far]); } list.push({ kind: 'hit', tiles: ['leap', 'blink'].includes(m.shape) ? [[a.x, a.y], ...area(v, u, m, a.x, a.y)] : area(v, u, m, w.x, w.y) }); } act(s, a, log);
        for (const e of log) if (e.t === 'burst') list.push({ kind: 'hit', tiles: e.tiles });
        const said = {}; for (const e of log) if (e.t === 'dodge') said[e.id] = 'dodges'; else if (e.t === 'parry') said[e.id] = 'parries'; else if (e.t === 'freeze') said[e.id] = 'frozen'; else if (e.t === 'note' && e.text.includes('see')) said[e.id] = 'hidden';
        for (const o of v.units) { if (o.dead) continue; const q = unit(s, o.id), dh = q.hp - o.hp, tag = board.tagOf(o.id), sh = q.shield > (o.shield || 0), dv = o.kind === 'mon' && o.id !== u.id && q.vim !== o.vim, ice = o.frozen && q.frozen !== o.frozen; if (tag && (dh || sh || dv || ice || said[o.id])) { const e = document.createElement('u'); tag.hidden = false; e.textContent = q.dead ? 'Out!' : dh ? (dh > 0 ? `+${dh}` : `−${-dh}`) + (log.some((k) => k.t === 'hurt' && k.id === o.id && k.crit) ? ' double' : '') : said[o.id] || (ice ? (q.frozen > 0 ? `ice ${Math.ceil(q.frozen)}` : 'free') : sh ? `shield ${q.shield}` : `${q.vim - o.vim > 0 ? '+' : '−'}${Math.abs(q.vim - o.vim)} vim`); if (dh > 0 || (!dh && !said[o.id] && q.vim >= (o.vim || 0))) e.className = 'good'; tag.append(e); } if (o.id !== u.id && (q.x !== o.x || q.y !== o.y)) arrows.push([[o.x, o.y], [q.x, q.y]]); }
        const q = unit(s, u.id); if (m ? q.x !== u.x || q.y !== u.y : q.x !== a.x || q.y !== a.y) arrows.push([[u.x, u.y], [q.x, q.y]]);
      }
    }
  }
  if (over && over.kind === 'mon' && !aim && phase !== 'place' && over.id !== S.active && !(mineTurn() && S.active != null && unit(S, S.active).under)) { const g = clone(v), u = unit(g, over.id); if (over.team === 1 || !mineTurn()) { u.vim = Math.min(vimCap(u), u.vim + (S.acted.includes(u.id) || S.mode !== 'speed' ? MONS[u.sp].vim : 0)); list.push({ kind: 'foe', tiles: [...reach(g, u)].filter(([, e]) => !e.pass).map(([k]) => [k % S.n, (k / S.n) | 0]) }); } }
  if (hover) list.push({ kind: 'cursor', tiles: [hover] });
  board.mark(list, arrows, phase === 'play' ? S.gift : null, shots); info(over, a);
}
function info(u, a) {
  const e = $('info'); let h = '';
  if (u && u.kind === 'mon') { const d = MONS[u.sp]; h = `<h3>${dot(d.colour)}${d.name}</h3><p>${u.hp} of ${u.max} HP, ${u.vim} vim saved, +${d.vim} a round${u.shield ? `, shield ${u.shield}` : ''}${u.cower ? `. Cowering: hits do ${d.cower} less` : ''}${u.bag.length ? `. Carries ${u.bag.map((i) => ITEMS[i].name).join(', ')}` : ''}.${atHome(S, u) ? ' On its own Colour.' : ''}${u.frozen ? ` Frozen: ${Math.ceil(u.frozen)} ice left. Hits break the ice, and red melts it.` : ''}${u.atk ? ` +${u.atk} attack.` : ''}${u.def ? ` +${u.def} defence.` : ''}${d.eva && CFG.dodge ? (u.dodged ? ' Has dodged this round.' : dodgeOf(S, u, { shape: 'line', dmg: 1 }, u.x, u.y + 3) ? ' Will dodge the next shot.' : ' Can’t dodge just now.') : ''}</p>${u.gear ? `<p><b>${GEAR[u.gear].name}.</b> ${GEAR[u.gear].line}</p>` : ''}<ul>${movesOf(u, V()).map((m) => `<li>${dot(m.colour)}<span><b>${m.name}</b> (${m.cost}) ${describe(m)}</span></li>`).join('')}</ul>`; }
  else if (u) { const t = THINGS[u.sp]; h = `<h3>${dot(t.colour)}${t.name}</h3><p>${u.team === 0 ? 'Yours. ' : u.team === 1 ? 'The rival’s. ' : ''}${t.line} ${u.hp} HP.${u.sp === 'vending' ? ` Next: ${ITEMS[nextItem(S)].name}.` : ''}${u.sp === 'chest' ? ` Inside: ${u.holds.map((i) => ITEMS[i].name).join(', ')}.` : ''}</p>`; }
  else if (hover && S.items.some((i) => same([i.x, i.y], hover))) { const i = S.items.find((q) => same([q.x, q.y], hover)); h = i.star != null ? `<h3>Keepsake star</h3><p>${MONS[i.who].name} left it. ${i.star === 0 ? 'Your' : 'The rival’s'} creatures get ${CFG.keepsakeVim} vim for stepping on it.</p>` : `<h3>${ITEMS[i.item].name}</h3><p>${ITEMS[i.item].line} Walk over it with room to carry it.</p>`; }
  else if (hover && S.traps.some((i) => i.team === 0 && same([i.x, i.y], hover))) h = `<h3>Your trap</h3><p>${CFG.trap} damage to whoever steps here, friend or foe, and they stop. The rival can’t see it.</p>`;
  else if (hover && S.symbols.some((i) => same([i.x, i.y], hover))) { const i = S.symbols.find((q) => same([q.x, q.y], hover)); h = `<h3>${SYMBOLS[i.kind][0]}</h3><p>For whoever steps on it first.</p>`; }
  else if (hover && phase === 'play' && S.gift && same([S.gift.x, S.gift.y], hover)) h = `<h3>Next gift: ${ITEMS[S.gift.item].name}</h3><p>${ITEMS[S.gift.item].line} It lands here when the next round starts.</p>`;
  if (hover && !u) { const g = S.ground[hover[1] * S.n + hover[0]]; if (g) { const n = patch(S, ...hover).length, b = beatenBy(g); h += `<h3>${dot(g)}${COLOURS[g].ground[0].toUpperCase() + COLOURS[g].ground.slice(1)}</h3><p>${n} tile${n > 1 ? 's' : ''} joined up. A ${COLOURS[b].name.toLowerCase()} move bursts all of it for ${burstPower(n)}.${COLOURS[g].special ? ' ' + COLOURS[g].special : ''}</p>`; } }
  e.hidden = !h || (aim && innerWidth <= 1000); e.className = hover && hover[1] > 4 ? 'up' : ''; if (h && e.innerHTML !== h) e.innerHTML = h; void a;
}
const G = { walk: '<svg viewBox="0 0 24 24"><path d="M4 12h14M13 6l6 6-6 6"/></svg>', cower: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/></svg>', end: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 6"/></svg>' };
function coach(u) {
  if (S.puzzle) return `<b>${S.puzzle.goal}</b> ${S.puzzle.tip}`; if (!u) return 'Your side is up. Choose who goes.';
  const m = curMove(), v = V(); if (m?.shape === 'suplex') return `<b>${m.name}.</b> ${aim.pre ? 'Now pick where to throw them.' : 'First pick a neighbour to throw.'}`; if (m && hover && SHOTS.includes(m.shape) && !m.sky && !u.frozen) { const a = actionAt(hover), w = a && a.t !== 'pre' && impact(v, unit(v, u.id), m, a.x, a.y), o = w && (w.x !== hover[0] || w.y !== hover[1]) && Math.hypot(hover[0] - u.x, hover[1] - u.y) > Math.hypot(w.x - u.x, w.y - u.y) && (w.barrier ? 'A barrier' : at(v, w.x, w.y) && (at(v, w.x, w.y).kind === 'thing' ? 'The ' + THINGS[at(v, w.x, w.y).sp].name.toLowerCase() : MONS[at(v, w.x, w.y).sp].name)); if (o) return `<b>${o} is in the way</b> and takes the hit.`; }
  if (m) return `<b>${m.name}.</b> ${m.line || describe(m)}${m.shape === 'make' ? ` Next: ${THINGS[nextCrate(S)].name}.` : ''}${m.shape === 'find' ? ` Next: ${ITEMS[nextItem(S)].name}.` : ''}`; if (hover) { const a = actionAt(hover); if (a?.t === 'buy') return `Buy the next item for 3 vim: ${ITEMS[nextItem(S)].name}.`; if (a?.t === 'walk') { const c = reach(v, unit(v, u.id)).get(a.y * S.n + a.x).cost; return `Walk here for ${c || 'no'} vim. ${u.vim - c} left.`; } }
  if (u.frozen) return `${MONS[u.sp].name} is frozen. Its attacks chip the ice from inside.`; if (u.under) return `${MONS[u.sp].name} is underground. Walk under anything, then use Burrow again or end the turn to pop up.`;
  if (S.units.some((q) => q.team === 1 && unseen(S, q)) && !tips.has('cloak')) { tips.add('cloak'); return 'One of theirs is wearing a cloak. It is out there somewhere.'; }
  if (atHome(S, u) && !tips.has('home')) { tips.add('home'); return `${MONS[u.sp].name} is on its own Colour: steps along it are free.`; }
  const foes = monsOf(S, 1); for (const f of foes) { const g = S.ground[f.y * S.n + f.x]; if (g && !MONS[f.sp].fly && !unseen(S, f) && movesOf(u, v).some((q) => q.colour && COLOURS[q.colour].beats === g)) return `${MONS[f.sp].name} stands on ${COLOURS[g].ground}. ${MONS[u.sp].name} can burst that.`; }
  if (S.round === 1) return 'Click a white spot to walk, or choose a move to see where it reaches.'; if (u.vim > MONS[u.sp].vim * 2) return 'Plenty of vim saved up: this is a turn for something big.'; return MONS[u.sp].line;
}
function panel() {
  const e = $('act');
  if (phase === 'place') { e.innerHTML = `<p class="help" style="min-height:0"><b>Set out your team.</b> Tap a creature, then a tile in your ${+opt.rows === 1 ? 'back row' : 'first three rows'}. Heavy ones do well in front.</p><div class="acts"><button class="big" id="go">Start</button><button class="mid" id="back">Back</button></div>`; $('go').onclick = begin; $('back').onclick = pickScreen; return; }
  if (S.side === 1 && phase === 'play' || S.over) { const u = S.active != null && unit(S, S.active); e.innerHTML = `<div class="stats">${u && !unseen(S, u) ? `<div class="slot"><img src="${pics[u.sp]}" alt=""></div>` : ''}<div class="bars"><b>${S.over ? 'The battle is over' : u ? `${unseen(S, u) ? 'Somebody' : MONS[u.sp].name} is thinking` : 'The rival is choosing'}</b></div></div>`; return; }
  const u = S.active != null && unit(S, S.active);
  if (!u) { e.innerHTML = `<p class="help"><b>Your side is up.</b> Choose who goes.</p><div class="acts">${waiting(S, 0).map((q) => `<button class="chip" data-id="${q.id}" aria-label="${MONS[q.sp].name}"><img src="${pics[q.sp]}" alt=""></button>`).join('')}</div>`; e.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => doAct({ t: 'pickMon', id: +b.dataset.id }); }); return; }
  const d = MONS[u.sp], cap = vimCap(u), v = V(), me = unit(v, u.id), M = movesOf(u, v), wait = busy, m = curMove(), bagAt = aim?.kind === 'item' ? aim.k : 0, spend = hover && !m ? (() => { const a = actionAt(hover); return a?.t === 'walk' ? reach(v, me).get(a.y * S.n + a.x).cost : 0; })() : aim?.kind === 'move' && !isSpell(m) ? costOf(v, me, aim.i) : 0;
  e.innerHTML = `<div class="stats"><div class="bars"><div class="bar">HP<span><b style="width:${100 * u.hp / u.max}%;background:var(--red)"></b></span><output>${u.hp}/${u.max}</output></div><div class="bar">Vim<span><b style="width:${100 * (u.vim - spend) / cap}%;background:var(--gold)"></b><b style="width:${100 * u.vim / cap}%;background:var(--gold)"></b></span><output>${u.vim}/${cap}</output></div><div class="bar">Mana<span class="stars">${Array.from({ length: CFG.manaMax }, (_, i) => `<i class="${i < S.mana[0] ? 'f' : ''}"></i>`).join('')}</span><output>${S.mana[0]}</output></div></div><div class="bag">${Array.from({ length: bagSize(u) }, (_, k) => `<button class="slot${aim?.kind === 'item' && aim.k === k ? ' on' : ''}" data-k="${k}" ${wait || !u.bag[k] ? 'disabled' : ''} aria-label="${u.bag[k] ? 'Use ' + ITEMS[u.bag[k]].name : 'Empty'}" title="${u.bag[k] ? esc(ITEMS[u.bag[k]].name + ': ' + ITEMS[u.bag[k]].line) : 'Empty'}">${u.bag[k] ? `<img src="${pics[u.bag[k]]}" alt="">` : ''}</button>`).join('')}</div></div>
  <p class="help" id="coach">${coach(u)}</p>
  <div class="quad">${M.map((q, i) => { const c = costOf(v, me, i), left = usesLeft(u, i), no = whyNot(v, me, i), T = no ? [] : firstPicks(v, me, q) || targets(v, me, q); return `<button class="mv${[3, 6, 7].includes(q.colour) ? ' y' : ''}${aim?.kind === 'move' && aim.i === i ? ' on' : ''}" style="--c:${col(q.colour)};--d:${deep(q.colour)}" data-m="${i}" ${wait || !T.length ? 'disabled' : ''} title="${esc(no || (T.length ? describe(q) : 'Nothing in reach.'))}"><span class="n">${q.name}</span><span class="v"><span class="${isSpell(q) ? 'mana' : 'dia'}"></span>${c}<small>(…${c + CFG.repeat + (q.what ? 1 : 0)})${left < 99 ? ` ${left} left` : ''}</small></span></button>`; }).join('')}
  <div class="hub"><button id="h-walk" class="${aim ? '' : 'on'}" aria-label="Walk" title="Walk">${G.walk}</button><button id="h-cow" aria-label="Cower for ${cowerCost(u)} vim" title="Cower for ${cowerCost(u)} vim (C)" ${wait || !canCower(u) ? 'disabled' : ''}>${G.cower}</button><button id="h-end" aria-label="End turn" title="End turn, keep ${u.vim} vim (E)" ${wait ? 'disabled' : ''}>${G.end}</button><button id="h-item" class="${aim?.kind === 'item' ? 'on' : ''}" aria-label="${u.bag.length ? 'Use ' + ITEMS[u.bag[bagAt]].name : 'No item'}" ${wait || !u.bag.length || u.under || u.frozen ? 'disabled' : ''}>${u.bag.length ? `<img src="${pics[u.bag[bagAt]]}" alt="">` : 'item'}</button></div></div>
  <div class="rib"><button class="un" id="h-undo" ${wait || !undo.length ? 'disabled' : ''}>Undo</button><b>${d.name}</b><button class="un" id="h-end2" ${wait ? 'disabled' : ''}>${u.vim ? `Keep ${u.vim} vim` : 'Done'}</button></div>`;
  e.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => choosePower({ kind: 'move', i: +b.dataset.m }); });
  $('h-walk').onclick = () => { aim = null; refresh(); }; $('h-cow').onclick = () => doAct({ t: 'cower' }); $('h-end').onclick = $('h-end2').onclick = () => doAct({ t: 'end' }); $('h-item').onclick = nextBag; e.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => choosePower({ kind: 'item', k: +b.dataset.k }); }); $('h-undo').onclick = undoAct;
}
const ONCE = ['ring', 'self', 'stance', 'goo', 'find', 'burrow', 'spy'];
const nextBag = () => { const u = S.active != null && unit(S, S.active); if (!u?.bag.length) return; const k = aim?.kind === 'item' ? aim.k + 1 : 0; if (ONCE.includes(curMove()?.shape) || k >= u.bag.length) choosePower({ kind: 'item', k: aim.k }); else choosePower({ kind: 'item', k }); };
function choosePower(p) {
  if (!mineTurn() || S.active == null) return; const v = V(), u = unit(v, S.active); if (p.kind === 'item' ? !u.bag[p.k] || u.under || u.frozen : !canUse(v, u, p.i)) return;
  const on = aim && aim.kind === p.kind && aim.i === p.i && aim.k === p.k, m = p.kind === 'item' ? ITEMS[u.bag[p.k]] : movesOf(u, v)[p.i], once = ONCE.includes(m.shape) || (u.frozen && p.kind === 'move');
  if (on && once) { doAct(p.kind === 'item' ? { t: 'item', k: p.k, x: u.x, y: u.y } : { t: 'move', i: p.i, x: u.x, y: u.y }); return; }
  aim = on ? null : p; hover = !on && once ? [u.x, u.y] : null; sound('ui'); refresh();
}
function order() {
  const l = S.mode === 'speed' ? S.order.map((id) => unit(S, id)) : [...monsOf(S, 0), ...monsOf(S, 1)]; $('round').textContent = S.puzzle ? 'Puzzle' : phase === 'place' ? 'Set out' : `Round ${S.round}`;
  const html = l.filter(Boolean).map((u) => `${unseen(S, u) && u.team ? `<div class="chip f q${u.id === S.active ? ' now' : ''}${S.acted.includes(u.id) ? ' done' : ''}">?</div>` : ''}<div class="chip${unseen(S, u) && u.team ? ' gone' : ''}${u.team ? ' f' : ''}${u.dead ? ' gone' : ''}${S.acted.includes(u.id) ? ' done' : ''}${u.id === S.active ? ' now' : ''}"><img src="${pics[u.sp]}" alt="${MONS[u.sp].name}"></div>`).join(''); if ($('order').innerHTML !== html) $('order').innerHTML = html;
}
function refresh() { if (phase === 'pick') return; panel(); order(); mark(); if (phase !== 'pick') layout(); }

// ---------- pointer and keys
let lastTap = null;
$('c').addEventListener('pointermove', (e) => { if (phase === 'pick' || e.pointerType === 'touch') return; const t = board.pickTile(e.clientX, e.clientY); if (same(t, hover) || (!t && !hover)) return; hover = t; mark(); const c = $('coach'); if (c && mineTurn() && S.active != null) { c.innerHTML = coach(unit(S, S.active)); } $('c').style.cursor = actionAt(hover) || phase === 'place' ? 'pointer' : 'default'; });
$('c').addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && hover && phase !== 'pick') { hover = null; mark(); } });
$('c').addEventListener('pointerup', (e) => { if (phase === 'pick') return; const t = board.pickTile(e.clientX, e.clientY); if (!t) { if (aim) { aim = null; hover = null; refresh(); } return; }
  if (e.pointerType === 'touch' && phase === 'play' && mineTurn() && S.active != null && aim) { if (!same(t, lastTap)) { lastTap = t; hover = t; mark(); const a = actionAt(t), c = $('coach'); if (c && a) c.innerHTML = '<b>Tap the same spot again to do it.</b>'; return; } }
  lastTap = null; press(t); });
function press(t) {
  if (phase === 'place') { const u = at(S, ...t), team0 = u?.team === 0; void team0; if (held) { const h = unit(S, held); if (t[1] >= S.n - opt.rows && (!u || u.kind === 'mon')) { if (u && u !== h) { u.x = h.x; u.y = h.y; } h.x = t[0]; h.y = t[1]; held = null; show(); sound('bump'); } else if (u?.team === 0 && u.kind === 'mon') held = u.id; } else if (u?.team === 0 && u.kind === 'mon') { held = u.id; sound('ui'); } mark(); return; }
  hover = t; const a = actionAt(t); if (a) doAct(a); else mark();
}
addEventListener('keydown', (e) => {
  if (!$('modal').hidden) { if (e.key === 'Escape' && phase !== 'over') shut(); return; } if (phase === 'pick' || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), onButton = document.activeElement?.tagName === 'BUTTON';
  const D = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[k];
  if (D) { e.preventDefault(); const u = S.active != null ? unit(S, S.active) : monsOf(S, 0)[0], h = hover || [u.x, u.y]; hover = [Math.max(0, Math.min(S.n - 1, h[0] + D[0])), Math.max(0, Math.min(S.n - 1, h[1] + D[1]))]; mark(); const c = $('coach'); if (c && mineTurn() && S.active != null) c.innerHTML = coach(u); document.activeElement?.blur?.(); return; }
  if (k === 'enter' && !onButton) { if (hover) press(hover); else if (phase === 'place') begin(); return; }
  if (k >= '1' && k <= '4') choosePower({ kind: 'move', i: +k - 1 }); else if (k === 'r') nextBag(); else if (k === 'c' && mineTurn()) doAct({ t: 'cower' }); else if (k === 'e' && mineTurn() && S.active != null) doAct({ t: 'end' }); else if (k === 'z') undoAct(); else if (k === 'escape') { aim = null; held = null; hover = null; refresh(); } else if (k === 'q') $('b-turn').click(); else if (k === 'f') $('b-fast').click(); else if (k === 'm') $('b-snd').click();
});
$('b-turn').onclick = () => board.spin(1); $('b-menu').onclick = howTo; $('b-fast').onclick = () => { fast = !fast; board.speed = fast ? 2.4 : 1; $('b-fast').style.background = fast ? 'var(--gold)' : ''; }; $('b-snd').onclick = () => { mute = !mute; $('snd-on').style.display = mute ? 'none' : ''; $('b-snd').style.opacity = mute ? 0.6 : 1; };
$('wheel').innerHTML = (() => {
  const ring = (P, cy, r) => P.map((c, i) => { const n = P.length, at2 = (k) => { const a = -Math.PI / 2 + k / n * 6.2832; return [60 + Math.cos(a) * r, cy + Math.sin(a) * r]; }, [x, y] = at2(i), [a, b] = at2(i + 1), q = Math.atan2(b - y, a - x), x1 = x + Math.cos(q) * 18, y1 = y + Math.sin(q) * 18, x2 = a - Math.cos(q) * 18, y2 = b - Math.sin(q) * 18; return `<circle cx="${x}" cy="${y}" r="12.500" fill="${COLOURS[c].hex}" stroke="${COLOURS[c].deep}" stroke-width="2"/><path d="M${x1} ${y1}L${x2} ${y2}M${x2 - Math.cos(q - 0.6) * 8} ${y2 - Math.sin(q - 0.6) * 8}L${x2} ${y2}L${x2 - Math.cos(q + 0.6) * 8} ${y2 - Math.sin(q + 0.6) * 8}" fill="none" stroke="#3a2c1e" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/>`; }).join('');
  return `<svg viewBox="0 0 120 226" role="img" aria-label="Red beats green, green beats yellow, yellow beats blue, blue beats red. Black beats pink, pink beats white, white beats black."><rect width="120" height="226" rx="56" fill="#fffaf0" opacity=".92"/>${ring([1, 2, 3, 4], 60, 40)}<text x="60" y="64" text-anchor="middle" fill="#3a2c1e">beats</text>${ring([5, 7, 6], 168, 34)}</svg>`; })();

// ---------- size and frame
let lay = ''; function layout() { const w = innerWidth, h = innerHeight, small = w <= 1000, dock = small && phase !== 'pick' ? Math.max($('act').offsetHeight, phase === 'play' && !S?.over ? Math.min(330, h * 0.45) : 100) : 0, top = w <= 620 ? 112 : 78, p = small ? { top, right: 6, bottom: dock + 8, left: 6 } : { top, right: 400, bottom: 12, left: 14 }, k = JSON.stringify([w, h, p]); document.documentElement.style.setProperty('--dock', dock + 'px'); document.documentElement.style.setProperty('--panel', $('act').offsetHeight + 'px'); if (k !== lay) { lay = k; board.resize(w, h, p); } }
addEventListener('resize', () => { lay = ''; layout(); });
let was = performance.now(); function loop(now) { const dt = Math.min(0.05, (now - was) / 1000); was = now; if (phase !== 'pick' && !document.hidden) board.frame(dt); requestAnimationFrame(loop); }
layout(); setTimeout(() => { pics = board.portraits(); pickScreen(); requestAnimationFrame(loop); if (!save.team && $('modal').hidden) welcome(); }, 30);
addEventListener('unhandledrejection', (e) => console.error(e.reason));
void dealMap; void speedOf; // a door for the test scripts
window.__summons = { bestBurst() { const S = V(), u = unit(S, S.active); let best = null; movesOf(u, S).forEach((m, i) => { if (canUse(S, u, i) && !firstPicks(S, u, m)) for (const [x, y] of targets(S, u, m)) { const s = clone(S), log = []; act(s, { t: 'move', i, x, y }, log); const b = log.filter((e) => e.t === 'burst').reduce((n, e) => n + e.tiles.length, 0), v = b ? b + 3 * s.units.filter((q, k) => q.team === 1 && S.units[k] && q.hp < S.units[k].hp).length : 0; if (v > (best?.v || 0)) best = { v, i, x, y }; } }); return best; }, get S() { return S; }, set S(v) { S = v; }, get phase() { return phase; }, get busy() { return busy; }, board, plan, doAct, show, houseRules, begin, setOut, refresh, act, beginPuzzle, opt, setHover(t) { hover = t; mark(); }, choosePower };
