// SUM MONS prototype: the rules. State in, state out; no drawing, no dice after the board is dealt (gifts are shown a round ahead).
// `log` (an array) receives what happened, for the animations; searches pass null.
import { MONS, THINGS, ITEMS, CARDS, COLOURS } from './data.js';

export const CFG = { size: 9, coward: 0.5, repeat: 1, burst: 2, burstBig: 6, burstHuge: 12, bump: 2, homeVim: 1, homeStep: 0, passFee: false, keepsakeVim: 4, stormRound: 9, capRounds: 3 };
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const DIAG = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
const RING = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const KNIGHT = [[1, -2], [2, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2]];
export const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export const inside = (s, x, y) => x >= 0 && y >= 0 && x < s.n && y < s.n;
export const at = (s, x, y) => { for (const u of s.units) if (u.x === x && u.y === y && !u.dead) return u; return null; };
export const defOf = (u) => (u.kind === 'mon' ? MONS[u.sp] : THINGS[u.sp]);
export const nameOf = (u) => defOf(u).name;
export const monsOf = (s, team) => s.units.filter((u) => u.kind === 'mon' && u.team === team && !u.dead);
export const unit = (s, id) => s.units.find((u) => u.id === id);
const flies = (u) => u.kind === 'mon' && !!MONS[u.sp].fly;
export const movesOf = (u) => u.moves.map((m) => (typeof m === 'number' ? MONS[u.sp].moves[m] : CARDS[m]));
export const vimCap = (u) => MONS[u.sp].vim * CFG.capRounds;

export function clone(s) {
  return { ...s, ground: s.ground.slice(), units: s.units.map((u) => (u.kind === 'mon' ? { ...u, used: u.used.slice(), built: u.built, uses: u.uses } : { ...u })), items: s.items.slice(), order: s.order, acted: s.acted.slice() };
}

// ---------- a new battle. party: [{ sp, moves: [0, 'sword', 2, 3], item, x, y }]
export function newBattle({ seed = 1, map = 'meadow', parties, mode = 'speed', first = 0 }) {
  const n = CFG.size, s = { n, ground: new Uint8Array(n * n), units: [], items: [], order: [], acted: [], turn: 0, round: 0, mode, first, side: first, active: null, over: null, nextId: 1, gift: null, seed, bag: seed * 7919 };
  dealMap(s, map, seed);
  parties.forEach((p, team) => p.forEach((c) => {
    const d = MONS[c.sp];
    s.units.push({ id: s.nextId++, kind: 'mon', sp: c.sp, team, x: c.x, y: c.y, hp: d.hp, max: d.hp, vim: 0, item: c.item || null, moves: c.moves || [0, 1, 2, 3], used: [0, 0, 0, 0], uses: {}, built: 0, cower: false, streak: 0, passes: 0, shield: 0 });
  }));
  return s;
}
function roll(s) { const r = rng(s.bag); s.bag = (s.bag * 31 + 17) | 0; r(); return r(); }
const GIFTS = ['bun', 'fizz', 'bomb', 'pot'];
export function dealMap(s, map, seed) {
  const r = rng(seed * 101 + 7), n = s.n, thing = (sp, x, y, o = {}) => { if (!at(s, x, y)) s.units.push({ id: s.nextId++, kind: 'thing', sp, team: -1, x, y, hp: THINGS[sp].hp, max: THINGS[sp].hp, ...o }); };
  const both = (f, x, y) => { f(x, y); f(n - 1 - x, n - 1 - y); }, mid = () => [Math.floor(r() * n), 3 + Math.floor(r() * 2)];
  const rocks = map === 'open' ? 1 : map === 'quarry' ? 4 : 2;
  for (let i = 0; i < rocks; i++) { const [x, y] = mid(); if (x === 4 && y === 4) { i--; continue; } both((a, b) => thing('rock', a, b), x, y); }
  for (let i = 0; i < (map === 'open' ? 0 : 1); i++) { let [x, y] = mid(), k = 0; while ((at(s, x, y) || (x === 4 && y === 4)) && k++ < 20) [x, y] = mid(); const it = GIFTS[Math.floor(r() * 4)]; both((a, b) => thing('crate', a, b, { holds: it }), x, y); }
  if (map === 'garden') for (let c = 1; c <= 4; c++) { const [x, y] = mid(); both((a, b) => { for (const [dx, dy] of [[0, 0], ...DIRS]) if (inside(s, a + dx, b + dy) && b + dy > 1 && b + dy < n - 2) s.ground[(b + dy) * n + a + dx] = c; }, x, y); }
}

// ---------- rounds and turns
export function startRound(s, log) {
  s.round++; s.turn = 0; s.acted = [];
  log?.push({ t: 'round', n: s.round });
  // buildings first: spread, then act
  for (const b of s.units.slice()) if (b.kind === 'thing' && !b.dead && THINGS[b.sp].colour) {
    const c = THINGS[b.sp].colour, tiles = [[b.x, b.y], ...DIRS.map(([dx, dy]) => [b.x + dx, b.y + dy])].filter(([x, y]) => inside(s, x, y));
    for (const [x, y] of tiles) s.ground[y * s.n + x] = c;
    log?.push({ t: 'spread', id: b.id, tiles, c });
    if (b.team < 0) continue;
    if (b.sp === 'seedling') {
      let best = null, bd = 5; for (const u of s.units) if (u.kind === 'mon' && !u.dead && u.team !== b.team) { const d = Math.abs(u.x - b.x) + Math.abs(u.y - b.y); if (d < bd || (d === bd && best && u.hp < best.hp)) { bd = d; best = u; } }
      if (best) { log?.push({ t: 'shot', from: [b.x, b.y], to: [best.x, best.y], c }); hurt(s, best, 2, log); }
      continue;
    }
    for (const [dx, dy] of DIRS) {
      const u = at(s, b.x + dx, b.y + dy); if (!u || u.kind !== 'mon') continue;
      if (b.sp === 'campfire' && u.team !== b.team) hurt(s, u, 2, log);
      if (u.team !== b.team) continue;
      if (b.sp === 'sprout') heal(s, u, 2, log); if (b.sp === 'castle') { u.shield = Math.max(u.shield, 1); log?.push({ t: 'shield', id: u.id, n: 1 }); } if (b.sp === 'rod') vim(s, u, 2, log);
    }
  }
  if (s.round >= CFG.stormRound) { log?.push({ t: 'storm' }); for (const u of s.units.slice()) if (u.kind === 'mon' && !u.dead) hurt(s, u, 1 + Math.floor((s.round - CFG.stormRound) / 2), log, true); }
  // the gift that was promised lands, the next is promised
  if (s.gift) { if (!s.items.some((i) => i.x === s.gift.x && i.y === s.gift.y)) { s.items.push(s.gift); log?.push({ t: 'gift', ...s.gift }); const u = at(s, s.gift.x, s.gift.y); if (u) pick(s, u, log); } s.gift = null; }
  const row = s.round % 2 ? 4 : roll(s) < 0.5 ? 3 : 5; let x = Math.floor(roll(s) * s.n), k = 0;
  while (k++ < 9 && (at(s, x, row)?.kind === 'thing' || s.items.some((i) => i.x === x && i.y === row))) x = (x + 4) % s.n;
  s.gift = { x, y: row, item: GIFTS[Math.floor(roll(s) * 4)] };
  for (const u of s.units) if (u.kind === 'mon' && !u.dead) {
    const home = atHome(s, u); vimSet(u, u.vim + MONS[u.sp].vim + (home ? CFG.homeVim : 0));
  }
  if (s.mode === 'speed') s.order = s.units.filter((u) => u.kind === 'mon' && !u.dead).sort((a, b) => MONS[b.sp].speed - MONS[a.sp].speed || ((a.team + s.round + s.first) % 2) - ((b.team + s.round + s.first) % 2) || a.id - b.id).map((u) => u.id);
  else { s.side = (s.first + s.round + 1) % 2; }
  checkOver(s, log); if (!s.over) advance(s, log);
}
export const atHome = (s, u) => u.kind === 'mon' && !flies(u) && s.ground[u.y * s.n + u.x] === MONS[u.sp].colour;
export const waiting = (s, team) => monsOf(s, team).filter((u) => !s.acted.includes(u.id));
// who acts next. speed: the order says. choose: the side is set and s.active stays null until chosen with activate().
function advance(s, log) {
  s.active = null;
  if (s.mode === 'speed') { while (s.turn < s.order.length) { const u = unit(s, s.order[s.turn]); if (u && !u.dead) { activate(s, u.id, log); return; } s.turn++; } if (s.puzzle) { s.over = { winner: 1 }; log?.push({ t: 'over', winner: 1 }); return; } startRound(s, log); return; }
  const a = waiting(s, s.side).length, b = waiting(s, 1 - s.side).length;
  if (!a && !b) { startRound(s, log); return; }
  if (!a) s.side = 1 - s.side;
}
export function activate(s, id, log) { const u = unit(s, id); s.active = id; s.side = u.team; u.cower = false; u.used = [0, 0, 0, 0]; log?.push({ t: 'turn', id }); }
export function endTurn(s, log, cowered = false) {
  const u = unit(s, s.active);
  if (u && !cowered) { u.streak = 0; if (CFG.passFee && u.vim > 0) { u.passes++; u.vim = Math.max(0, u.vim - u.passes); } }
  s.acted.push(s.active); s.turn++; s.active = null;
  if (s.over) return; if (s.mode !== 'speed') s.side = 1 - s.side; advance(s, log);
}

// ---------- small effects
function vimSet(u, v) { u.vim = Math.max(0, Math.min(vimCap(u), v)); }
function vim(s, u, n, log) { vimSet(u, u.vim + n); log?.push({ t: 'vim', id: u.id, n }); }
function heal(s, u, n, log) { const k = Math.min(n, u.max - u.hp); if (k > 0) { u.hp += k; log?.push({ t: 'heal', id: u.id, n: k }); } }
export function hurt(s, u, n, log, raw = false) {
  if (u.dead || n <= 0) return 0;
  if (!raw && u.cower) n = Math.max(0, n - MONS[u.sp].cower);
  if (!raw && u.shield) { const k = Math.min(u.shield, n); u.shield -= k; n -= k; }
  u.hp -= n; log?.push({ t: 'hurt', id: u.id, n, x: u.x, y: u.y });
  if (u.hp <= 0) {
    u.hp = 0; u.dead = true; log?.push({ t: 'out', id: u.id, x: u.x, y: u.y });
    if (u.holds) { s.items.push({ x: u.x, y: u.y, item: u.holds }); log?.push({ t: 'drop', x: u.x, y: u.y, item: u.holds }); }
    if (u.kind === 'mon') { if (u.item) s.items.push({ x: u.x, y: u.y, item: u.item }); s.items = s.items.filter((i) => !(i.star != null && i.x === u.x && i.y === u.y)); s.items.push({ x: u.x, y: u.y, star: u.team, who: u.sp }); log?.push({ t: 'drop', x: u.x, y: u.y, star: u.team }); checkOver(s, log); }
  }
  return n;
}
function checkOver(s, log) { if (s.over) return; const a = monsOf(s, 0).length, b = monsOf(s, 1).length; if (a && b) return; s.over = { winner: a ? 0 : b ? 1 : -1 }; log?.push({ t: 'over', winner: s.over.winner }); }
function pick(s, u, log) {
  if (u.kind !== 'mon' || u.dead) return;
  for (const i of s.items.slice()) if (i.x === u.x && i.y === u.y) {
    if (i.star != null) { if (i.star !== u.team) continue; s.items.splice(s.items.indexOf(i), 1); log?.push({ t: 'take', id: u.id, star: true, x: i.x, y: i.y }); vim(s, u, CFG.keepsakeVim, log); }
    else if (!u.item) { u.item = i.item; s.items.splice(s.items.indexOf(i), 1); log?.push({ t: 'take', id: u.id, item: i.item, x: i.x, y: i.y }); }
  }
}
export function patch(s, x, y) { // the joined-up ground of one Colour
  const c = s.ground[y * s.n + x], seen = new Set([y * s.n + x]), q = [[x, y]]; if (!c) return [];
  for (let i = 0; i < q.length; i++) for (const [dx, dy] of DIRS) { const a = q[i][0] + dx, b = q[i][1] + dy, k = b * s.n + a; if (inside(s, a, b) && s.ground[k] === c && !seen.has(k)) { seen.add(k); q.push([a, b]); } }
  return q;
}
export const burstPower = (size) => CFG.burst + (size >= CFG.burstBig ? 1 : 0) + (size >= CFG.burstHuge ? 1 : 0);
// a Coloured move lands on a tile: burst the ground it beats, then leave its own Colour
function land(s, x, y, colour, log, done) {
  if (!colour || !inside(s, x, y)) return;
  const k = y * s.n + x, g = s.ground[k];
  if (g && COLOURS[colour].beats === g) {
    const tiles = patch(s, x, y), n = burstPower(tiles.length);
    log?.push({ t: 'burst', c: g, by: colour, tiles, n, x, y });
    for (const [a, b] of tiles) s.ground[b * s.n + a] = 0;
    for (const [a, b] of tiles) { const u = at(s, a, b); if (u && !flies(u)) hurt(s, u, n, log); }
  }
  s.ground[k] = colour; log?.push({ t: 'paint', x, y, c: colour });
}
export function shove(s, u, dx, dy, n, log) {
  if (u.dead || !n || (!dx && !dy)) return;
  if (u.cower || u.sp === 'rock' && n < 2) { log?.push({ t: 'firm', id: u.id }); return; }
  const from = [u.x, u.y]; let k = 0;
  while (k < n) {
    const x = u.x + dx, y = u.y + dy, o = inside(s, x, y) ? at(s, x, y) : null;
    if (!inside(s, x, y) || o) { if (k || n) { log?.push({ t: 'push', id: u.id, from, to: [u.x, u.y], bump: [x, y] }); if (o) hurt(s, o, CFG.bump, log); hurt(s, u, CFG.bump, log); } if (!u.dead) pick(s, u, log); return; }
    u.x = x; u.y = y; k++;
  }
  log?.push({ t: 'push', id: u.id, from, to: [u.x, u.y] }); pick(s, u, log);
}

// ---------- walking
export function reach(s, u) { // tile key -> { cost, from }
  const n = s.n, step = MONS[u.sp].step || 1, me = MONS[u.sp].colour, fly = flies(u), occ = new Map(), best = new Map([[u.y * n + u.x, { cost: 0, from: -1 }]]), done = new Set();
  for (const o of s.units) if (!o.dead && o !== u) occ.set(o.y * n + o.x, o);
  for (;;) {
    let k = -1, c = 1e9; for (const [q, v] of best) if (!done.has(q) && v.cost < c) { c = v.cost; k = q; } if (k < 0) break; done.add(k);
    const x = k % n, y = (k / n) | 0;
    for (const [dx, dy] of DIRS) {
      const a = x + dx, b = y + dy, q = b * n + a; if (!inside(s, a, b)) continue;
      const o = occ.get(q); if (o && !fly && !(o.kind === 'mon' && o.team === u.team)) continue;
      const w = c + (!fly && s.ground[q] === me ? CFG.homeStep : step); if (w > u.vim) continue; const p = best.get(q); if (!p || w < p.cost) best.set(q, { cost: w, from: k });
    }
  }
  best.delete(u.y * n + u.x); for (const k of [...best.keys()]) if (occ.has(k)) best.get(k).pass = true;
  return best;
}
export function walk(s, x, y, log, map = null) {
  const u = unit(s, s.active), r = map || reach(s, u), k = y * s.n + x, e = r.get(k); if (!e || e.pass) return false;
  const path = [k]; let q = e.from; while (q !== u.y * s.n + u.x && q >= 0) { path.unshift(q); q = r.get(q)?.from ?? -1; }
  log?.push({ t: 'walk', id: u.id, path: [[u.x, u.y], ...path.map((p) => [p % s.n, (p / s.n) | 0])] });
  u.vim -= e.cost; for (const p of path) { u.x = p % s.n; u.y = (p / s.n) | 0; if (s.items.length) pick(s, u, log); } return true;
}

// ---------- moves
export function costOf(s, u, i) { const m = movesOf(u)[i]; return m.cost + u.used[i] * CFG.repeat + (m.what ? u.built : 0); }
export function usesLeft(u, i) { const id = u.moves[i], c = CARDS[id]; return c?.uses ? c.uses - (u.uses[id] || 0) : Infinity; }
export const canUse = (s, u, i) => costOf(s, u, i) <= u.vim && usesLeft(u, i) > 0;
const scan = (s, u, dx, dy, r) => { const o = []; for (let k = 1; k <= r; k++) { const x = u.x + dx * k, y = u.y + dy * k; if (!inside(s, x, y)) break; const h = at(s, x, y); o.push([x, y, h]); if (h) break; } return o; };
const dirTo = (u, x, y) => [Math.sign(x - u.x), Math.sign(y - u.y)];
// every tile this move may be aimed at
export function targets(s, u, m) {
  const o = [], add = (x, y) => { if (inside(s, x, y)) o.push([x, y]); };
  switch (m.shape) {
    case 'self': case 'ring': o.push([u.x, u.y]); break;
    case 'touch': case 'fan': for (const [dx, dy] of DIRS) add(u.x + dx, u.y + dy); break;
    case 'line': case 'diag': for (const [dx, dy] of m.shape === 'diag' ? DIAG : DIRS) { const l = scan(s, u, dx, dy, m.r); if (l.length) add(l[l.length - 1][0], l[l.length - 1][1]); } break;
    case 'beam': for (const [dx, dy] of DIRS) add(u.x + dx, u.y + dy); break;
    case 'pull': for (const [dx, dy] of DIRS) { const l = scan(s, u, dx, dy, m.r), e = l[l.length - 1]; if (e?.[2] && l.length > 1) add(e[0], e[1]); } break;
    case 'dash': for (const [dx, dy] of DIRS) for (const [x, y] of scan(s, u, dx, dy, m.r)) add(x, y); break;
    case 'leap': for (const [dx, dy] of KNIGHT) if (inside(s, u.x + dx, u.y + dy) && !at(s, u.x + dx, u.y + dy)) add(u.x + dx, u.y + dy); break;
    case 'lob': for (let y = 0; y < s.n; y++) for (let x = 0; x < s.n; x++) { const d = Math.abs(x - u.x) + Math.abs(y - u.y); if (d >= m.min && d <= m.max) o.push([x, y]); } break;
    case 'flip': for (const [dx, dy] of DIRS) { const h = inside(s, u.x + dx, u.y + dy) && at(s, u.x + dx, u.y + dy); if (h && !h.cower && inside(s, u.x - dx, u.y - dy) && !at(s, u.x - dx, u.y - dy)) add(h.x, h.y); } break;
    case 'hurl': for (const [dx, dy] of DIRS) { const h = inside(s, u.x + dx, u.y + dy) && at(s, u.x + dx, u.y + dy); if (h && !h.cower && hurlTo(s, u, dx, dy, m.r)) add(h.x, h.y); } break;
    case 'swap': for (const h of monsOf(s, u.team)) if (h !== u && Math.abs(h.x - u.x) + Math.abs(h.y - u.y) <= m.r) add(h.x, h.y); break;
    case 'aid': for (const h of monsOf(s, u.team)) if ((h !== u || !m.notSelf) && Math.abs(h.x - u.x) + Math.abs(h.y - u.y) <= m.r) add(h.x, h.y); break;
    case 'build': for (let y = u.y - m.r; y <= u.y + m.r; y++) for (let x = u.x - m.r; x <= u.x + m.r; x++) if (inside(s, x, y) && Math.abs(x - u.x) + Math.abs(y - u.y) <= m.r && !at(s, x, y) && !s.items.some((i) => i.x === x && i.y === y)) add(x, y); break;
  }
  return o;
}
function hurlTo(s, u, dx, dy, r) { for (let k = r; k >= 1; k--) { const x = u.x + dx * (1 + k), y = u.y + dy * (1 + k); if (inside(s, x, y) && !at(s, x, y)) return [x, y]; } return null; }
// the tiles a move touches when aimed at (x, y)
export function area(s, u, m, x, y) {
  const [dx, dy] = dirTo(u, x, y), f = (l) => l.filter(([a, b]) => inside(s, a, b));
  switch (m.shape) {
    case 'ring': return f(RING.map(([a, b]) => [u.x + a, u.y + b]));
    case 'fan': return f(dx ? [[x, y], [x, y - 1], [x, y + 1]] : [[x, y], [x - 1, y], [x + 1, y]]);
    case 'beam': { const o = []; for (let k = 1; k <= m.r; k++) o.push([u.x + dx * k, u.y + dy * k]); return f(o); }
    case 'lob': return f([[x, y], ...(m.square ? RING : m.plus ? DIRS : []).map(([a, b]) => [x + a, y + b])]);
    case 'leap': return f(DIRS.map(([a, b]) => [x + a, y + b]));
    default: return [[x, y]];
  }
}
function strike(s, u, m, tiles, colour, log, pushDir, dmg = m.dmg) {
  // who stands where is settled before anything moves; far ones are shoved first so a row does not trip over itself
  const hits = tiles.map(([x, y]) => at(s, x, y)).filter((h) => h && h !== u);
  for (const h of hits) if (m.heal && h.kind === 'mon' && h.team === u.team) heal(s, h, m.heal, log); else if (dmg) hurt(s, h, dmg, log);
  for (const h of hits) if (m.startle && h.kind === 'mon' && !h.dead) vim(s, h, -2, log);
  for (const [x, y] of tiles) land(s, x, y, colour, log);
  if (m.push) for (const h of hits.reverse()) { if (h.dead) continue; const [dx, dy] = pushDir || [Math.sign(h.x - u.x), Math.sign(h.y - u.y)]; shove(s, h, dx, dy, m.push, log); }
}
function perform(s, u, m, x, y, log) {
  const c = m.own ? MONS[u.sp].colour : m.colour || 0, [dx, dy] = dirTo(u, x, y);
  log?.push({ t: 'use', id: u.id, name: m.name, shape: m.shape, c, to: [x, y], tiles: area(s, u, m, x, y), dir: [dx, dy] });
  switch (m.shape) {
    case 'self': if (m.heal) heal(s, u, m.heal, log); if (m.vim) vim(s, u, m.vim, log); break;
    case 'aid': { const h = at(s, x, y); if (m.heal) heal(s, h, m.heal, log); if (m.vim) vim(s, h, m.vim, log); if (m.shield) { h.shield = Math.max(h.shield, m.shield); log?.push({ t: 'shield', id: h.id, n: m.shield }); } break; }
    case 'swap': { const h = at(s, x, y); log?.push({ t: 'swap', a: u.id, b: h.id, pa: [u.x, u.y], pb: [h.x, h.y] }); h.x = u.x; h.y = u.y; u.x = x; u.y = y; pick(s, u, log); pick(s, h, log); break; }
    case 'build': { const b = { id: s.nextId++, kind: 'thing', sp: m.what, team: u.team, x, y, hp: THINGS[m.what].hp, max: THINGS[m.what].hp }; s.units.push(b); u.built++; log?.push({ t: 'build', id: b.id, sp: m.what, x, y, team: u.team }); land(s, x, y, c, log); break; }
    case 'leap': { log?.push({ t: 'leap', id: u.id, from: [u.x, u.y], to: [x, y] }); u.x = x; u.y = y; pick(s, u, log); land(s, x, y, c, log); if (m.dmg && !u.dead) strike(s, u, m, area(s, u, m, x, y), 0, log); break; }
    case 'pull': { const h = at(s, x, y); if (m.dmg) hurt(s, h, m.dmg, log); land(s, x, y, c, log); if (!h.dead) { if (h.cower || h.sp === 'rock') log?.push({ t: 'firm', id: h.id }); else { const from = [h.x, h.y]; h.x = u.x + dx; h.y = u.y + dy; log?.push({ t: 'push', id: h.id, from, to: [h.x, h.y] }); pick(s, h, log); } } break; }
    case 'flip': case 'hurl': { const h = at(s, x, y), to = m.shape === 'flip' ? [u.x - dx, u.y - dy] : hurlTo(s, u, dx, dy, m.r); log?.push({ t: 'throw', id: h.id, from: [h.x, h.y], to }); h.x = to[0]; h.y = to[1]; hurt(s, h, m.dmg, log); pick(s, h, log); break; }
    case 'dash': {
      const h = at(s, x, y), path = [[u.x, u.y]], len = Math.abs(x - u.x) + Math.abs(y - u.y), n = h ? len - 1 : len; for (let k = 1; k <= n; k++) path.push([u.x + dx * k, u.y + dy * k]);
      log?.push({ t: 'dash', id: u.id, path, hit: h ? [x, y] : null }); u.x = path[n][0]; u.y = path[n][1];
      if (m.trail) for (const [a, b] of path) land(s, a, b, c, log); else if (!h) land(s, u.x, u.y, c, log);
      if (!u.dead) for (const [a, b] of path) if (s.items.some((i) => i.x === a && i.y === b)) { const px = u.x, py = u.y; u.x = a; u.y = b; pick(s, u, log); u.x = px; u.y = py; }
      if (h && !h.dead) strike(s, u, m, [[x, y]], c, log, [dx, dy], m.dmg + (m.run ? Math.floor(n / 2) : 0));
      break;
    }
    default: strike(s, u, m, area(s, u, m, x, y), c, log, m.shape === 'lob' ? null : m.shape === 'ring' ? null : [dx, dy]);
  }
}
export function useMove(s, i, x, y, log) {
  const u = unit(s, s.active), m = movesOf(u)[i]; u.vim -= costOf(s, u, i); u.used[i]++;
  const id = u.moves[i]; if (CARDS[id]?.uses) u.uses = { ...u.uses, [id]: (u.uses[id] || 0) + 1 };
  perform(s, u, m, x, y, log);
}
export function useItem(s, x, y, log) { const u = unit(s, s.active), m = ITEMS[u.item]; u.item = null; perform(s, u, m, x, y, log); if (!u.dead) pick(s, u, log); }
export const cowerCost = (u) => Math.ceil(MONS[u.sp].vim * CFG.coward) + u.streak * Math.ceil(MONS[u.sp].vim * 0.5);
export function cower(s, log) { const u = unit(s, s.active); u.vim -= cowerCost(u); u.cower = true; u.streak++; log?.push({ t: 'cower', id: u.id }); endTurn(s, log, true); }

// ---------- one door for players, the computer and replays
export function act(s, a, log) {
  if (s.over) return false;
  if (a.t === 'pickMon') { activate(s, a.id, log); return true; }
  const u = unit(s, s.active);
  if (a.t === 'end') { endTurn(s, log); return true; }
  if (a.t === 'cower') { if (cowerCost(u) > u.vim) return false; cower(s, log); return true; }
  if (a.t === 'walk') { if (!walk(s, a.x, a.y, log)) return false; }
  else if (a.t === 'move') { if (!canUse(s, u, a.i) || !targets(s, u, movesOf(u)[a.i]).some(([x, y]) => x === a.x && y === a.y)) return false; useMove(s, a.i, a.x, a.y, log); }
  else if (a.t === 'item') { if (!u.item || !targets(s, u, ITEMS[u.item]).some(([x, y]) => x === a.x && y === a.y)) return false; useItem(s, a.x, a.y, log); }
  if (u.dead && !s.over) endTurn(s, log);
  return true;
}
