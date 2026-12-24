// SUM MONS prototype: the screens. Picking a team, setting it out, playing, puzzles.
import { MONS, THINGS, ITEMS, CARDS, COLOURS, describe, beatenBy } from './data.js';
import { newBattle, startRound, act, clone, unit, movesOf, targets, area, reach, costOf, canUse, usesLeft, cowerCost, vimCap, at, waiting, atHome, patch, burstPower, monsOf, rng, dealMap, CFG } from './rules.js';
import { plan, choose } from './brain.js';
import { PUZZLES, startPuzzle } from './puzzles.js';
import { createBoard } from './board.js';

const $ = (id) => document.getElementById(id), IDS = Object.keys(MONS), KINDS = { weapon: 'Weapon', spell: 'Spell', technique: 'Technique' };
const save = (() => { try { return JSON.parse(localStorage.getItem('summons.proto')) || {}; } catch { return {}; } })();
const keep = () => { try { localStorage.setItem('summons.proto', JSON.stringify({ team, kit, opt })); } catch {} };
let team = (save.team || ['ramrod', 'tumblet', 'deckcrab', 'flit', 'heximp']).filter((k) => MONS[k]), kit = save.kit || { tumblet: { item: 'bun' }, heximp: { item: 'bomb' }, ramrod: { moves: [0, 1, 'mallet', 3] } };
const opt = { level: 'gentle', mode: 'speed', size: '5', map: 'meadow', ...save.opt };
let look = team[0], rivals = null, pics = {}, S = null, phase = 'pick', aim = null, hover = null, busy = false, undo = [], fast = false, seed = (Date.now() % 1e6) | 0, held = null, run = 0, firstTeam = 0;
const tips = new Set(); const board = createBoard($('c'), $('tags'));
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const col = (c) => (c ? COLOURS[c].hex : '#8d7a66'), deep = (c) => (c ? COLOURS[c].deep : '#5f503f'), dot = (c) => `<i class="dot" style="background:${col(c)}"></i>`;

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
  const u = { x: c, y: c, sp: 'wobbler', team: 0, kind: 'mon' }, blank = { n, units: [u], items: [], ground: new Uint8Array(81) }, r = Math.min(4, m.r || 1);
  if (['line', 'beam', 'dash', 'pull'].includes(m.shape)) for (const d of D) for (let i = 1; i <= r; i++) add(on, c + d[0] * i, c + d[1] * i); else if (m.shape === 'diag') for (const d of X) for (let i = 1; i <= r; i++) add(on, c + d[0] * i, c + d[1] * i);
  else if (['touch', 'fan', 'flip', 'hurl'].includes(m.shape)) for (const d of D) add(on, c + d[0], c + d[1]); else if (['swap', 'aid', 'build'].includes(m.shape)) { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.abs(x - c) + Math.abs(y - c); if (d && d <= m.r) add(on, x, y); } } else for (const [x, y] of targets(blank, u, m)) add(on, x, y);
  const ex = { line: [c, c - r], diag: [c + r, c - r], beam: [c, c - 1], touch: [c, c - 1], fan: [c, c - 1], lob: [c + 1, c - Math.max(1, (m.max || 1) - 1)], leap: [c + 1, c - 2], ring: [c, c] }[m.shape]; if (ex) for (const [x, y] of area(blank, u, { ...m, r }, ...ex)) add(hit, x, y);
  let o = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = k(x, y), f = x === c && y === c ? '#3a2c1e' : hit.has(q) ? col(m.colour) : on.has(q) ? (m.colour ? COLOURS[m.colour].light : '#cbb693') : '#fffaf0'; o += `<rect x="${x * 10 + 1}" y="${y * 10 + 1}" width="8" height="8" rx="2" fill="${f}"/>`; }
  if (['flip', 'hurl', 'pull'].includes(m.shape)) { const p = { flip: 'M55 45V35M35 45', hurl: '', pull: '' }; void p; const a = m.shape === 'flip' ? [45, 35, 45, 58] : m.shape === 'hurl' ? [45, 35, 45, 8] : [45, 12, 45, 34], s = a[3] > a[1] ? -1 : 1; o += `<path d="M${a[0]} ${a[1]}V${a[3]}M${a[0] - 5} ${a[3] + 6 * s}L${a[0]} ${a[3]}L${a[0] + 5} ${a[3] + 6 * s}" fill="none" stroke="#e8364f" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`; }
  return `<svg viewBox="0 0 90 90" aria-hidden="true">${o}</svg>`;
}

// ---------- picking a team
const size = () => +opt.size, kitOf = (sp) => (kit[sp] ||= {}), movesFor = (sp) => (kitOf(sp).moves || [0, 1, 2, 3]).map((m) => (typeof m === 'number' ? { ...MONS[sp].moves[m], own: false } : { ...CARDS[m], card: m }));
const partyMoves = (sp) => kitOf(sp).moves || [0, 1, 2, 3];
function rollRivals() { const r = rng(++seed * 13), pool = IDS.slice(), out = [], cards = Object.keys(CARDS), items = Object.keys(ITEMS); while (out.length < size()) { const sp = pool.splice(Math.floor(r() * pool.length), 1)[0], m = [0, 1, 2, 3]; if (opt.level !== 'gentle' && r() < 0.5) m[Math.floor(r() * 4)] = cards.splice(Math.floor(r() * cards.length), 1)[0]; out.push({ sp, moves: m, item: r() < 0.6 ? items[Math.floor(r() * 4)] : null }); } rivals = out; }
function pickScreen() {
  phase = 'pick'; run++; $('play').hidden = true; $('tags').hidden = true; $('pick').hidden = false; if (team.length > size()) team.length = size(); if (!rivals || rivals.length !== size()) rollRivals();
  const top = $('pick').scrollTop, d = MONS[look], k = kitOf(look), left = size() - team.length, usedCards = Object.fromEntries(Object.entries(kit).filter(([sp]) => team.includes(sp) && sp !== look).flatMap(([sp, q]) => (q.moves || []).filter((m) => typeof m !== 'number').map((m) => [m, sp])));
  void usedCards;
  const sel = (id, label, o) => `<label><span>${label}</span><select id="o-${id}" aria-label="${label}">${Object.entries(o).map(([v, t]) => `<option value="${v}"${opt[id] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  $('pick').innerHTML = `<h1>Sum Mons</h1><p class="sub">Choose ${size()} creatures. Knock out all of the rival’s. Tap a creature to read about it; tap again to take it along or leave it.</p>
  <div class="team"><div><div class="grid">${IDS.map((sp) => { const n = team.indexOf(sp); return `<button class="card${n >= 0 ? ' in' : ''}${sp === look ? ' look' : ''}" data-sp="${sp}" aria-pressed="${n >= 0}">${dot(MONS[sp].colour)}${n >= 0 ? `<span class="no">${n + 1}</span>` : ''}<img src="${pics[sp]}" alt="">${MONS[sp].name}</button>`; }).join('')}</div>
  <div class="rival"><b>The rival brings</b>${rivals.map((r) => `<span class="chip f" title="${MONS[r.sp].name}"><img src="${pics[r.sp]}" alt="${MONS[r.sp].name}"></span>`).join('')}<button class="mid" id="reroll">Another rival</button></div></div>
  <div class="pane"><h2>${dot(d.colour)}${d.name}</h2><p class="q">${d.line}</p><div class="nums"><span>${d.hp} HP</span><span>${d.vim} vim a round</span><span>Speed ${d.speed}</span><span>Cower blocks ${d.cower}</span>${d.fly ? '<span>Flies: ground does nothing to it</span>' : ''}${d.step ? '<span>Steps cost 2</span>' : ''}</div>
  <div class="ml">${movesFor(look).map((m, i) => `<div class="row">${shapePic(m)}<div><b>${m.name}${m.card ? ` <small style="display:inline">(${KINDS[m.kind]}${m.uses ? `, ${m.uses} uses` : ''})</small>` : ''}</b><small>${describe(m)}</small></div><div><span class="cost"><span class="dia"></span>${m.cost}</span><button class="swap" data-slot="${i}">Swap</button></div></div>`).join('')}</div>
  <div class="row" style="margin-top:7px;grid-template-columns:66px minmax(0,1fr) auto"><div class="slot" style="width:66px;height:56px">${k.item ? `<img src="${pics[k.item]}" alt="">` : ''}</div><div><b>${k.item ? ITEMS[k.item].name : 'No item'}</b><small>${k.item ? ITEMS[k.item].line : 'Items cost no vim and work once.'}</small></div><button class="swap" id="itemswap">Change</button></div>
  <div class="acts" style="margin-top:12px"><button class="mid" id="take" style="background:${team.includes(look) ? '#f0dfb2' : 'var(--gold)'}" ${!team.includes(look) && !left ? 'disabled' : ''}>${team.includes(look) ? `Leave ${d.name} behind` : left ? `Bring ${d.name}` : `You already have ${size()}`}</button></div></div></div>
  <div class="foot">${sel('level', 'Rival', { gentle: 'Gentle rival', fair: 'Fair rival', sharp: 'Sharp rival' })}${sel('mode', 'Turns', { speed: 'Fastest goes first', choose: 'You choose who goes' })}${sel('size', 'Teams', { 5: '5 against 5', 3: '3 against 3' })}${sel('map', 'Board', { meadow: 'Meadow', open: 'Open field', quarry: 'Quarry', garden: 'Painted garden' })}<span class="sp"></span><button class="mid" id="how">How to play</button><button class="mid" id="puz">Puzzles</button><button class="big" id="start" ${left ? 'disabled' : ''}>${left ? `Pick ${left} more` : 'Play'}</button></div>`;
  $('pick').scrollTop = top;
  $('pick').querySelectorAll('[data-sp]').forEach((b) => { b.onclick = () => { const sp = b.dataset.sp, i = team.indexOf(sp); if (sp === look) { if (i >= 0) team.splice(i, 1); else if (team.length < size()) team.push(sp); } look = sp; sound('ui'); keep(); pickScreen(); $('pick').querySelector(`[data-sp="${sp}"]`).focus({ preventScroll: true }); }; });
  $('take').onclick = () => { const i = team.indexOf(look); if (i >= 0) team.splice(i, 1); else team.push(look); keep(); pickScreen(); };
  $('pick').querySelectorAll('[data-slot]').forEach((b) => { b.onclick = () => cardMenu(look, +b.dataset.slot); }); $('itemswap').onclick = () => itemMenu(look);
  for (const id of ['level', 'mode', 'size', 'map']) $('o-' + id).onchange = (e) => { opt[id] = e.target.value; if (id === 'size' || id === 'level') rivals = null; keep(); pickScreen(); $('o-' + id).focus(); };
  $('reroll').onclick = () => { rollRivals(); pickScreen(); }; $('how').onclick = howTo; $('puz').onclick = puzzleMenu; $('start').onclick = () => setOut();
}
function modal(html) { $('modal').innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; $('modal').hidden = false; const b = $('modal').querySelector('button'); b?.focus({ preventScroll: true }); }
const shut = () => { $('modal').hidden = true; }; $('modal').onclick = (e) => { if (e.target === $('modal') && phase !== 'over') shut(); };
function cardMenu(sp, slot) {
  const mine = partyMoves(sp), own = MONS[sp].moves, kindsUsed = mine.filter((m, i) => i !== slot && typeof m !== 'number').map((m) => CARDS[m].kind), who = {}; for (const t of team) if (t !== sp) for (const m of partyMoves(t)) if (typeof m !== 'number') who[m] = t;
  modal(`<h2>${MONS[sp].name}, move ${slot + 1}</h2><p style="margin:0">A card replaces one of its own moves. Each creature carries at most one weapon, one spell and one technique, and you own one of each card.</p><div class="picks"><button data-c="own" class="${typeof mine[slot] === 'number' ? 'on' : ''}"><b>${own[slot].name}</b><small>Its own move. ${describe(own[slot])}</small></button>${Object.values(CARDS).map((c) => { const taken = who[c.id], same = kindsUsed.includes(c.kind); return `<button data-c="${c.id}" class="${mine[slot] === c.id ? 'on' : ''}" ${taken || same ? 'disabled' : ''}><b>${dot(c.colour)} ${c.name}</b><small>${KINDS[c.kind]}, ${c.cost} vim${c.uses ? `, ${c.uses} uses` : ''}. ${taken ? `With ${MONS[taken].name}.` : same ? `Already has a ${c.kind}.` : describe(c)}</small></button>`; }).join('')}</div><button class="mid" id="x">Close</button>`);
  $('modal').querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { const m = partyMoves(sp).slice(); m[slot] = b.dataset.c === 'own' ? slot : b.dataset.c; kitOf(sp).moves = m; keep(); shut(); pickScreen(); }; }); $('x').onclick = shut;
}
function itemMenu(sp) { modal(`<h2>What does ${MONS[sp].name} carry?</h2><div class="picks"><button data-c=""><b>Nothing</b><small>Leaves a hand free for the first gift.</small></button>${Object.entries(ITEMS).map(([k, i]) => `<button data-c="${k}" class="${kitOf(sp).item === k ? 'on' : ''}"><b>${i.name}</b><small>${i.line}</small></button>`).join('')}</div><button class="mid" id="x">Close</button>`); $('modal').querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { kitOf(sp).item = b.dataset.c || null; keep(); shut(); pickScreen(); }; }); $('x').onclick = shut; }
function welcome() {
  modal(`<h2>Welcome to Sum Mons</h2><p style="margin:0">Five creatures against five on a board. Knock out all of theirs.</p><div class="rules two">
  <div><b>Spend vim</b>Every round each creature gets vim. Walk, attack and build in any order until it runs out, or keep some for a bigger turn later.</div>
  <div><b>See before you act</b>Pick a move, then point at a target: the exact result is shown. There is no luck, and you can undo until your turn ends.</div>
  <div><b>Colour the ground</b>Coloured moves leave their Colour behind. A creature walks free on its own Colour.</div>
  <div><b>Burst the ground</b>Hit ground your Colour beats and the whole patch bursts, hurting everyone on it. The wheel shows what beats what.</div></div>
  <div class="acts"><button class="big" id="x">Learn with a puzzle</button><button class="mid" id="y">Straight to picking a team</button></div>`);
  $('x').onclick = () => { shut(); beginPuzzle(0); }; $('y').onclick = shut;
}
function howTo() {
  modal(`<h2>How to play</h2><div class="rules">
  <div><b>Vim is everything</b>Each creature gets vim every round. Walking, attacking and building all spend it, in any order, as often as you can pay. What you don’t spend, you keep, up to three rounds’ worth.</div>
  <div><b>Attacks have shapes</b>Rook lines, bishop diagonals, knight jumps, lobs over walls. Hold the pointer over a target to see exactly what will happen. Nothing is left to luck.</div>
  <div><b>Colour lives on the ground</b>A Coloured move leaves its Colour where it lands. On its own Colour a creature walks free, and starts its turn with 1 more vim.</div>
  <div><b>Burst it</b>Red beats green, green beats yellow, yellow beats blue, blue beats red. Hit ground your Colour beats and the whole joined-up patch bursts: 2 damage to everyone on it, 3 if it is 6 tiles or more, 4 from 12.</div>
  <div><b>Shoves hurt</b>Push somebody into a wall, a boulder or a friend and both take 2.</div>
  <div><b>Build</b>A building spreads its Colour every round and helps you: it heals, shields, shoots, burns or hands out vim. Each one a creature builds costs 1 more.</div>
  <div><b>Cower</b>Pay half a round’s vim to end your turn braced: every hit is weaker and nobody can move you. Costs more if you do it again next turn.</div>
  <div><b>Gifts and keepsakes</b>The dashed ring shows where the next item will land. A fallen friend leaves a star: another friend who reaches it gets 4 vim.</div>
  <div><b>Don’t dawdle</b>From round ${CFG.stormRound} a storm hurts everyone each round.</div></div>
  <p style="margin:0 0 12px">Keys: 1 to 4 for moves, R item, C cower, E end turn, Z undo, Q turn the board, arrows and Enter to aim, Esc to cancel.</p>
  <div class="acts"><button class="big" id="x">Got it</button><button class="mid" id="toP">Try a puzzle</button>${phase !== 'pick' ? '<button class="mid" id="quit">Leave this battle</button>' : ''}</div>`);
  $('x').onclick = shut; $('toP').onclick = puzzleMenu; if ($('quit')) $('quit').onclick = () => { shut(); pickScreen(); };
}
function puzzleMenu() { modal(`<h2>One-turn puzzles</h2><div class="picks">${PUZZLES.map((p, i) => `<button data-c="${i}"><b>${p.name}</b><small>${p.goal}</small></button>`).join('')}</div><button class="mid" id="x">Close</button>`); $('modal').querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { shut(); beginPuzzle(+b.dataset.c); }; }); $('x').onclick = shut; }

// ---------- setting out, then the battle
function openBoard() { $('pick').hidden = true; $('play').hidden = false; $('tags').hidden = false; aim = null; hover = null; undo = []; held = null; busy = false; board.active = null; layout(); }
function spots(list, side) { const n = CFG.size, xs = list.length === 5 ? [0, 2, 4, 6, 8] : [2, 4, 6], order = [2, 1, 3, 0, 4].filter((i) => i < list.length), front = list.map((c, i) => i).sort((a, b) => 'front mid back'.indexOf(MONS[list[a].sp].role) - 'front mid back'.indexOf(MONS[list[b].sp].role)), out = []; front.forEach((i, k) => { const c = list[i], r = MONS[c.sp].role, y = r === 'front' ? 2 : r === 'mid' ? 1 : 1; out[i] = { ...c, x: xs[order[k]], y: side ? y : n - 1 - y }; }); return out; }
function setOut() {
  run++; phase = 'place'; firstTeam ^= 1; tips.clear();
  const mine = team.map((sp) => ({ sp, moves: partyMoves(sp).slice(), item: kitOf(sp).item || null }));
  S = newBattle({ seed: ++seed, map: opt.map, parties: [spots(mine, 0), spots(rivals, 1)], mode: opt.mode, first: firstTeam }); board.clear(); board.sync(S); openBoard(); refresh();
}
async function begin() { const r = run; phase = 'play'; busy = true; refresh(); const log = []; startRound(S, log); await board.play(log, hooks); if (r !== run) return; board.sync(S); next(); }
function beginPuzzle(i) { run++; phase = 'play'; S = startPuzzle(PUZZLES[i]); S.puzzleNo = i; board.clear(); board.sync(S); openBoard(); next(); }
const mineTurn = () => phase === 'play' && !busy && !S.over && S.side === 0;
async function next() { // whoever is up
  const r = run; undo = []; aim = null; busy = false; if (S.over) return finish();
  board.active = S.active; refresh();
  if (S.side === 0) { if (S.active != null) face(); return; }
  busy = true; refresh(); await board.wait(fast ? 60 : 260); if (r !== run) return;
  if (S.active == null) { const id = choose(S, opt.level); act(S, { t: 'pickMon', id }, null); board.active = id; refresh(); await board.wait(250); if (r !== run) return; }
  const id = S.active, p = plan(S, opt.level); for (const a of p.acts) { if (S.over || S.active !== id) break; const log = []; act(S, a, log); await board.play(log, hooks); if (r !== run) return; refresh(); }
  if (!S.over && S.active === id) act(S, { t: 'end' }, null); board.sync(S); next();
}
function face() { const u = unit(S, S.active), f = monsOf(S, 1).sort((a, b) => Math.abs(a.x - u.x) + Math.abs(a.y - u.y) - Math.abs(b.x - u.x) - Math.abs(b.y - u.y))[0]; if (f) board.face(u.id, f.x - u.x, f.y - u.y); }
async function doAct(a) {
  if (!mineTurn()) return; const r = run, id = S.active, log = [], before = clone(S); if (!act(S, a, log)) return;
  if (a.t === 'pickMon') { undo = []; board.active = S.active; sound('ui'); refresh(); return; }
  undo.push(before); aim = null; hover = null; busy = true; mark(); refresh(); await board.play(log, hooks); if (r !== run) return; board.sync(S); busy = false;
  if (S.over || S.active !== id) next(); else refresh();
}
function undoAct() { if (!undo.length || busy || S.over) return; S = undo.pop(); aim = null; board.sync(S); board.active = S.active; sound('ui'); refresh(); }
function finish() {
  phase = 'over'; busy = false; board.active = null; const w = S.over.winner, pz = S.puzzle; refresh(); board.cheer(w); sound(w === 0 ? 'win' : 'lose');
  setTimeout(() => { if (phase !== 'over') return;
    if (pz) modal(`<h2>${w === 0 ? 'Solved!' : 'Not this time'}</h2><p>${w === 0 ? pz.tip : 'It can be done in this one turn. ' + pz.tip}</p>${w === 0 ? '' : `<details style="margin-bottom:14px"><summary style="cursor:pointer">Show me how</summary><p>${pz.answer}</p></details>`}<div class="acts">${w === 0 && S.puzzleNo < PUZZLES.length - 1 ? '<button class="big" id="n">Next puzzle</button>' : ''}<button class="${w === 0 ? 'mid' : 'big'}" id="a">${w === 0 ? 'Play it again' : 'Try again'}</button><button class="mid" id="b">Pick a team</button></div>`);
    else modal(`<h2>${w === 0 ? 'You win!' : w === 1 ? 'The rival wins' : 'Everybody is out: a draw'}</h2><p>${S.round} rounds. ${w === 0 ? `${monsOf(S, 0).length} of your ${size()} creatures are still standing.` : w === 1 ? `The rival has ${monsOf(S, 1).length} left.` : ''}</p><div class="acts"><button class="big" id="a">Play again</button><button class="mid" id="r">New rival</button><button class="mid" id="b">Change team</button></div>`);
    const i = S.puzzleNo; if ($('n')) $('n').onclick = () => { shut(); beginPuzzle(i + 1); }; $('a').onclick = () => { shut(); pz ? beginPuzzle(i) : setOut(); }; if ($('r')) $('r').onclick = () => { shut(); rollRivals(); setOut(); }; $('b').onclick = () => { shut(); pickScreen(); };
  }, 1100);
}

// ---------- what the pointer would do
const curMove = () => { const u = unit(S, S.active); return !aim || !u ? null : aim.kind === 'item' ? ITEMS[u.item] : movesOf(u)[aim.i]; };
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
function actionAt(t) {
  if (!mineTurn() || !t) return null;
  if (S.active == null) { const u = at(S, ...t); return u && waiting(S, 0).includes(u) ? { t: 'pickMon', id: u.id } : null; }
  const u = unit(S, S.active), m = curMove();
  if (!m) { const e = reach(S, u).get(t[1] * S.n + t[0]); return e && !e.pass ? { t: 'walk', x: t[0], y: t[1] } : null; }
  let ok = targets(S, u, m), hit = ok.find((q) => same(q, t));
  if (!hit && m.shape !== 'lob') { // clicking anywhere along or inside what it would hit counts too
    hit = ok.find(([x, y]) => area(S, u, m, x, y).some((q) => same(q, t))) || (['line', 'diag'].includes(m.shape) ? ok.find(([x, y]) => { const dx = Math.sign(x - u.x), dy = Math.sign(y - u.y); for (let a = u.x + dx, b = u.y + dy; ; a += dx, b += dy) { if (a === t[0] && b === t[1]) return true; if (a === x && b === y) return false; } }) : null); }
  return hit ? { ...(aim.kind === 'item' ? { t: 'item' } : { t: 'move', i: aim.i }), x: hit[0], y: hit[1] } : null;
}
function mark() {
  document.querySelectorAll('.tag u').forEach((e) => e.remove()); const list = [], arrows = [];
  if (phase === 'place') { const free = []; for (let y = S.n - 3; y < S.n; y++) for (let x = 0; x < S.n; x++) { const o = at(S, x, y); if (!o || o.kind === 'mon') free.push([x, y]); } list.push({ kind: 'place', tiles: free }); if (held) { const u = unit(S, held); list.push({ kind: 'sel', tiles: [[u.x, u.y]] }); } }
  const a = hover && actionAt(hover), over = hover && at(S, ...hover);
  if (mineTurn()) {
    if (S.active == null) list.push({ kind: 'sel', tiles: waiting(S, 0).map((u) => [u.x, u.y]) });
    else {
      const u = unit(S, S.active), m = curMove(); list.push({ kind: 'sel', tiles: [[u.x, u.y]] });
      if (m) list.push({ kind: 'aim', tiles: m.shape === 'ring' ? area(S, u, m, u.x, u.y) : m.shape === 'beam' ? targets(S, u, m).flatMap(([x, y]) => area(S, u, m, x, y)) : targets(S, u, m) }); else if (over?.team !== 1) list.push({ kind: 'walk', tiles: [...reach(S, u)].filter(([, e]) => !e.pass).map(([k]) => [k % S.n, (k / S.n) | 0]) });
      if (a && m) { // try it on a copy and show the difference
        list.push({ kind: 'hit', tiles: m.shape === 'leap' ? [[a.x, a.y], ...area(S, u, m, a.x, a.y)] : area(S, u, m, a.x, a.y) }); const s = clone(S), log = []; act(s, a, log);
        for (const e of log) if (e.t === 'burst') list.push({ kind: 'hit', tiles: e.tiles });
        for (const o of S.units) { if (o.dead) continue; const q = unit(s, o.id), dh = q.hp - o.hp, tag = board.tagOf(o.id); if (tag && (dh || q.shield > (o.shield || 0) || (o.kind === 'mon' && o !== u && q.vim !== o.vim))) { const e = document.createElement('u'); tag.hidden = false; e.textContent = q.dead ? 'Out!' : dh ? (dh > 0 ? `+${dh}` : `−${-dh}`) : q.shield > (o.shield || 0) ? `shield ${q.shield}` : `${q.vim - o.vim > 0 ? '+' : '−'}${Math.abs(q.vim - o.vim)} vim`; if (dh > 0 || (!dh && q.vim >= (o.vim || 0))) e.className = 'good'; tag.append(e); } if (o.id !== u.id && (q.x !== o.x || q.y !== o.y)) arrows.push([[o.x, o.y], [q.x, q.y]]); }
        const q = unit(s, u.id); if (q.x !== u.x || q.y !== u.y) arrows.push([[u.x, u.y], [q.x, q.y]]);
      }
    }
  }
  if (over && over.kind === 'mon' && !aim && phase !== 'place' && over.id !== S.active) { const g = clone(S), u = unit(g, over.id); if (over.team === 1 || !mineTurn()) { u.vim = Math.min(vimCap(u), u.vim + (S.acted.includes(u.id) || S.mode !== 'speed' ? MONS[u.sp].vim : 0)); list.push({ kind: 'foe', tiles: [...reach(g, u)].filter(([, e]) => !e.pass).map(([k]) => [k % S.n, (k / S.n) | 0]) }); } }
  if (hover) list.push({ kind: 'cursor', tiles: [hover] });
  board.mark(list, arrows, phase === 'play' ? S.gift : null); info(over, a);
}
function info(u, a) {
  const e = $('info'); let h = '';
  if (u && u.kind === 'mon') { const d = MONS[u.sp]; h = `<h3>${dot(d.colour)}${d.name}</h3><p>${u.hp} of ${u.max} HP, ${u.vim} vim saved, +${d.vim} a round${u.shield ? `, shield ${u.shield}` : ''}${u.cower ? `. Cowering: hits do ${d.cower} less` : ''}${u.item ? `. Carries ${ITEMS[u.item].name}` : ''}.${atHome(S, u) ? ' On its own Colour.' : ''}</p><ul>${movesOf(u).map((m) => `<li>${dot(m.colour)}<span><b>${m.name}</b> (${m.cost}) ${describe(m)}</span></li>`).join('')}</ul>`; }
  else if (u) { const t = THINGS[u.sp]; h = `<h3>${dot(t.colour)}${t.name}</h3><p>${u.team === 0 ? 'Yours. ' : u.team === 1 ? 'The rival’s. ' : ''}${t.line} ${u.hp} HP.</p>`; }
  else if (hover && S.items.some((i) => same([i.x, i.y], hover))) { const i = S.items.find((q) => same([q.x, q.y], hover)); h = i.star != null ? `<h3>Keepsake star</h3><p>${MONS[i.who].name} left it. ${i.star === 0 ? 'Your' : 'The rival’s'} creatures get ${CFG.keepsakeVim} vim for stepping on it.</p>` : `<h3>${ITEMS[i.item].name}</h3><p>${ITEMS[i.item].line} Walk over it with nothing in hand.</p>`; }
  else if (hover && phase === 'play' && S.gift && same([S.gift.x, S.gift.y], hover)) h = `<h3>Next gift: ${ITEMS[S.gift.item].name}</h3><p>${ITEMS[S.gift.item].line} It lands here when the next round starts.</p>`;
  if (hover && !u) { const g = S.ground[hover[1] * S.n + hover[0]]; if (g) { const n = patch(S, ...hover).length, b = beatenBy(g); h += `<h3>${dot(g)}${COLOURS[g].ground[0].toUpperCase() + COLOURS[g].ground.slice(1)}</h3><p>${n} tile${n > 1 ? 's' : ''} joined up. A ${COLOURS[b].name.toLowerCase()} move bursts all of it for ${burstPower(n)}.</p>`; } }
  e.hidden = !h || (aim && innerWidth <= 1000); e.className = hover && hover[1] > 4 ? 'up' : ''; if (h && e.innerHTML !== h) e.innerHTML = h; void a;
}
const G = { walk: '<svg viewBox="0 0 24 24"><path d="M4 12h14M13 6l6 6-6 6"/></svg>', cower: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/></svg>', end: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 6"/></svg>' };
function coach(u) {
  if (S.puzzle) return `<b>${S.puzzle.goal}</b> ${S.puzzle.tip}`; if (!u) return 'Your side is up. Choose who goes.';
  const m = curMove(); if (m) return `<b>${m.name}.</b> ${m.line || describe(m)}`; if (hover) { const a = actionAt(hover); if (a?.t === 'walk') { const c = reach(S, u).get(a.y * S.n + a.x).cost; return `Walk here for ${c || 'no'} vim. ${u.vim - c} left.`; } }
  if (atHome(S, u) && !tips.has('home')) { tips.add('home'); return `${MONS[u.sp].name} is on its own Colour: steps along it are free.`; }
  const foes = monsOf(S, 1); for (const f of foes) { const g = S.ground[f.y * S.n + f.x]; if (g && !MONS[f.sp].fly && movesOf(u).some((q) => q.colour && COLOURS[q.colour].beats === g)) return `${MONS[f.sp].name} stands on ${COLOURS[g].ground}. ${MONS[u.sp].name} can burst that.`; }
  if (S.round === 1) return 'Click a white spot to walk, or choose a move to see where it reaches.'; if (u.vim > MONS[u.sp].vim * 2) return 'Plenty of vim saved up: this is a turn for something big.'; return MONS[u.sp].line;
}
function panel() {
  const e = $('act');
  if (phase === 'place') { e.innerHTML = '<p class="help" style="min-height:0"><b>Set out your team.</b> Tap a creature, then a tile in your first three rows. Heavy ones do well in front.</p><div class="acts"><button class="big" id="go">Start</button><button class="mid" id="back">Back</button></div>'; $('go').onclick = begin; $('back').onclick = pickScreen; return; }
  if (S.side === 1 && phase === 'play' || S.over) { const u = S.active != null && unit(S, S.active); e.innerHTML = `<div class="stats">${u ? `<div class="slot"><img src="${pics[u.sp]}" alt=""></div>` : ''}<div class="bars"><b>${S.over ? 'The battle is over' : u ? `${MONS[u.sp].name} is thinking` : 'The rival is choosing'}</b></div></div>`; return; }
  const u = S.active != null && unit(S, S.active);
  if (!u) { e.innerHTML = `<p class="help"><b>Your side is up.</b> Choose who goes.</p><div class="acts">${waiting(S, 0).map((q) => `<button class="chip" data-id="${q.id}" aria-label="${MONS[q.sp].name}"><img src="${pics[q.sp]}" alt=""></button>`).join('')}</div>`; e.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => doAct({ t: 'pickMon', id: +b.dataset.id }); }); return; }
  const d = MONS[u.sp], cap = vimCap(u), M = movesOf(u), wait = busy, w = u.moves.find((m) => CARDS[m]?.kind === 'weapon'), m = curMove(), spend = hover && !m ? (() => { const a = actionAt(hover); return a?.t === 'walk' ? reach(S, u).get(a.y * S.n + a.x).cost : 0; })() : aim?.kind === 'move' ? costOf(S, u, aim.i) : 0;
  void w;
  e.innerHTML = `<div class="stats"><div class="bars"><div class="bar">HP<span><b style="width:${100 * u.hp / u.max}%;background:var(--red)"></b></span><output>${u.hp}/${u.max}</output></div><div class="bar">Vim<span><b style="width:${100 * (u.vim - spend) / cap}%;background:var(--gold)"></b><b style="width:${100 * u.vim / cap}%;background:var(--gold)"></b></span><output>${u.vim}/${cap}</output></div></div><div class="slot">${u.item ? `<img src="${pics[u.item]}" alt="${ITEMS[u.item].name}">` : ''}</div></div>
  <p class="help" id="coach">${coach(u)}</p>
  <div class="quad">${M.map((q, i) => { const c = costOf(S, u, i), left = usesLeft(u, i); return `<button class="mv${q.colour === 3 ? ' y' : ''}${aim?.kind === 'move' && aim.i === i ? ' on' : ''}" style="--c:${col(q.colour)};--d:${deep(q.colour)}" data-m="${i}" ${wait || !canUse(S, u, i) || !targets(S, u, q).length ? 'disabled' : ''}><span class="n">${q.name}</span><span class="v"><span class="dia"></span>${c}<small>(…${c + CFG.repeat + (q.what ? 1 : 0)})${left < 99 ? ` ${left} left` : ''}</small></span></button>`; }).join('')}
  <div class="hub"><button id="h-walk" class="${aim ? '' : 'on'}" aria-label="Walk" title="Walk">${G.walk}</button><button id="h-cow" aria-label="Cower for ${cowerCost(u)} vim" title="Cower for ${cowerCost(u)} vim (C)" ${wait || cowerCost(u) > u.vim ? 'disabled' : ''}>${G.cower}</button><button id="h-end" aria-label="End turn" title="End turn, keep ${u.vim} vim (E)" ${wait ? 'disabled' : ''}>${G.end}</button><button id="h-item" class="${aim?.kind === 'item' ? 'on' : ''}" aria-label="${u.item ? 'Use ' + ITEMS[u.item].name : 'No item'}" title="${u.item ? ITEMS[u.item].name + ': ' + ITEMS[u.item].line : 'No item'} (R)" ${wait || !u.item ? 'disabled' : ''}>${u.item ? `<img src="${pics[u.item]}" alt="">` : 'item'}</button></div></div>
  <div class="rib"><button class="un" id="h-undo" ${wait || !undo.length ? 'disabled' : ''}>Undo</button><b>${d.name}</b><button class="un" id="h-end2" ${wait ? 'disabled' : ''}>${u.vim ? `Keep ${u.vim} vim` : 'Done'}</button></div>`;
  e.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => choosePower({ kind: 'move', i: +b.dataset.m }); });
  $('h-walk').onclick = () => { aim = null; refresh(); }; $('h-cow').onclick = () => doAct({ t: 'cower' }); $('h-end').onclick = $('h-end2').onclick = () => doAct({ t: 'end' }); $('h-item').onclick = () => choosePower({ kind: 'item' }); $('h-undo').onclick = undoAct;
}
function choosePower(p) {
  if (!mineTurn() || S.active == null) return; const u = unit(S, S.active); if (p.kind === 'item' ? !u.item : !canUse(S, u, p.i)) return;
  const on = aim && aim.kind === p.kind && aim.i === p.i, m = p.kind === 'item' ? ITEMS[u.item] : movesOf(u)[p.i];
  if (on && ['ring', 'self'].includes(m.shape)) { doAct(p.kind === 'item' ? { t: 'item', x: u.x, y: u.y } : { t: 'move', i: p.i, x: u.x, y: u.y }); return; }
  aim = on ? null : p; hover = !on && ['ring', 'self'].includes(m.shape) ? [u.x, u.y] : null; sound('ui'); refresh();
}
function order() {
  const l = S.mode === 'speed' ? S.order.map((id) => unit(S, id)) : [...monsOf(S, 0), ...monsOf(S, 1)]; $('round').textContent = S.puzzle ? 'Puzzle' : phase === 'place' ? 'Set out' : `Round ${S.round}`;
  const html = l.filter(Boolean).map((u) => `<div class="chip${u.team ? ' f' : ''}${u.dead ? ' gone' : ''}${S.acted.includes(u.id) ? ' done' : ''}${u.id === S.active ? ' now' : ''}"><img src="${pics[u.sp]}" alt="${MONS[u.sp].name}"></div>`).join(''); if ($('order').innerHTML !== html) $('order').innerHTML = html;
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
  if (phase === 'place') { const u = at(S, ...t); if (held) { const h = unit(S, held); if (t[1] >= S.n - 3 && (!u || u.kind === 'mon')) { if (u && u !== h) { u.x = h.x; u.y = h.y; } h.x = t[0]; h.y = t[1]; held = null; board.sync(S); sound('bump'); } else if (u?.team === 0 && u.kind === 'mon') held = u.id; } else if (u?.team === 0 && u.kind === 'mon') { held = u.id; sound('ui'); } mark(); return; }
  hover = t; const a = actionAt(t); if (a) doAct(a); else mark();
}
addEventListener('keydown', (e) => {
  if (!$('modal').hidden) { if (e.key === 'Escape' && phase !== 'over') shut(); return; } if (phase === 'pick' || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), onButton = document.activeElement?.tagName === 'BUTTON';
  const D = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[k];
  if (D) { e.preventDefault(); const u = S.active != null ? unit(S, S.active) : monsOf(S, 0)[0], h = hover || [u.x, u.y]; hover = [Math.max(0, Math.min(S.n - 1, h[0] + D[0])), Math.max(0, Math.min(S.n - 1, h[1] + D[1]))]; mark(); const c = $('coach'); if (c && mineTurn() && S.active != null) c.innerHTML = coach(u); document.activeElement?.blur?.(); return; }
  if (k === 'enter' && !onButton) { if (hover) press(hover); else if (phase === 'place') begin(); return; }
  if (k >= '1' && k <= '4') choosePower({ kind: 'move', i: +k - 1 }); else if (k === 'r') choosePower({ kind: 'item' }); else if (k === 'c' && mineTurn()) doAct({ t: 'cower' }); else if (k === 'e' && mineTurn() && S.active != null) doAct({ t: 'end' }); else if (k === 'z') undoAct(); else if (k === 'escape') { aim = null; held = null; hover = null; refresh(); } else if (k === 'q') $('b-turn').click(); else if (k === 'f') $('b-fast').click(); else if (k === 'm') $('b-snd').click();
});
$('b-turn').onclick = () => board.spin(1); $('b-menu').onclick = howTo; $('b-fast').onclick = () => { fast = !fast; board.speed = fast ? 2.4 : 1; $('b-fast').style.background = fast ? 'var(--gold)' : ''; }; $('b-snd').onclick = () => { mute = !mute; $('snd-on').style.display = mute ? 'none' : ''; $('b-snd').style.opacity = mute ? 0.6 : 1; };
$('wheel').innerHTML = (() => { const P = [[60, 18, 1], [102, 60, 2], [60, 102, 3], [18, 60, 4]]; let o = '<rect x="0" y="0" width="120" height="120" rx="60" fill="#fffaf0" opacity=".9"/>'; for (let i = 0; i < 4; i++) { const [x, y, c] = P[i], [a, b] = P[(i + 1) % 4], q = Math.atan2(b - y, a - x), x1 = x + Math.cos(q) * 19, y1 = y + Math.sin(q) * 19, x2 = a - Math.cos(q) * 19, y2 = b - Math.sin(q) * 19; o += `<circle cx="${x}" cy="${y}" r="13" fill="${COLOURS[c].hex}"/><path d="M${x1} ${y1}L${x2} ${y2}M${x2 - Math.cos(q - 0.6) * 9} ${y2 - Math.sin(q - 0.6) * 9}L${x2} ${y2}L${x2 - Math.cos(q + 0.6) * 9} ${y2 - Math.sin(q + 0.6) * 9}" fill="none" stroke="#3a2c1e" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`; } return `<svg viewBox="0 0 120 120" role="img" aria-label="Red beats green, green beats yellow, yellow beats blue, blue beats red">${o}<text x="60" y="64" text-anchor="middle" fill="#3a2c1e">beats</text></svg>`; })();

// ---------- size and frame
let lay = ''; function layout() { const w = innerWidth, h = innerHeight, small = w <= 1000, dock = small && phase !== 'pick' ? Math.max($('act').offsetHeight, phase === 'play' && !S?.over ? Math.min(330, h * 0.45) : 100) : 0, top = w <= 620 ? 112 : 78, p = small ? { top, right: 6, bottom: dock + 8, left: 6 } : { top, right: 400, bottom: 12, left: 14 }, k = JSON.stringify([w, h, p]); document.documentElement.style.setProperty('--dock', dock + 'px'); document.documentElement.style.setProperty('--panel', $('act').offsetHeight + 'px'); if (k !== lay) { lay = k; board.resize(w, h, p); } }
addEventListener('resize', () => { lay = ''; layout(); });
let was = performance.now(); function loop(now) { const dt = Math.min(0.05, (now - was) / 1000); was = now; if (phase !== 'pick' && !document.hidden) board.frame(dt); requestAnimationFrame(loop); }
layout(); setTimeout(() => { pics = board.portraits(); pickScreen(); requestAnimationFrame(loop); if (!save.team && $('modal').hidden) welcome(); }, 30);
addEventListener('unhandledrejection', (e) => console.error(e.reason));
void dealMap; // a door for the test scripts
window.__summons = { bestBurst() { const u = unit(S, S.active); let best = null; movesOf(u).forEach((m, i) => { if (canUse(S, u, i)) for (const [x, y] of targets(S, u, m)) { const s = clone(S), log = []; act(s, { t: 'move', i, x, y }, log); const b = log.filter((e) => e.t === 'burst').reduce((n, e) => n + e.tiles.length, 0), v = b ? b + 3 * s.units.filter((q, k) => q.team === 1 && S.units[k] && q.hp < S.units[k].hp).length : 0; if (v > (best?.v || 0)) best = { v, i, x, y }; } }); return best; }, get S() { return S; }, set S(v) { S = v; }, get phase() { return phase; }, get busy() { return busy; }, board, plan, doAct, begin, setOut, refresh, act, beginPuzzle, opt, setHover(t) { hover = t; mark(); }, choosePower };
