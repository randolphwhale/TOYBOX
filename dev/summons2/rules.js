// SUM MONS, second prototype: the rules. State in, state out; no drawing.
// Nothing is rolled during a turn: what comes next (gifts, crates, items) is always shown first. The only secrets are traps and cloaks;
// `rolled` counts them coming to light, so the screen can forbid undoing that. Copies for thinking and previews have sim = true. view() gives a side only what it is allowed to see.
import { MONS, THINGS, ITEMS, CARDS, GEAR, SYMBOLS, COLOURS, RED, GREEN, YELLOW, BLUE, BLACK, WHITE, PINK } from './data.js';

export const CFG = { size: 9, coward: 0.7, repeat: 1, burst: 2, burstBig: 6, burstHuge: 12, bump: 2, homeVim: 1, passFee: false, keepsakeVim: 4, stormRound: 9, capRounds: 3, pace: 0, match: 0, hp: 0.93, dodge: true, mana: 3, manaRound: 2, manaMax: 12, trap: 3, cube: 1 };
export const setSize = (n) => Object.assign(CFG, { size: n, pace: n > 14 ? 5 : n > 10 ? 2 : 0, stormRound: n > 14 ? 13 : n > 10 ? 11 : 9 });
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const DIAG = [[1, -1], [1, 1], [-1, 1], [-1, -1]], RING = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]], KNIGHT = [[1, -2], [2, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2]];
export const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const next = (s) => { const r = rng(s.bag); s.bag = (s.bag * 31 + 17) | 0; r(); return r(); };
const CRATES = ['crate', 'crate', 'steel', 'crate', 'oil', 'crate', 'steel', 'vending', 'crate', 'iceblock'];
export const nextCrate = (s) => CRATES[(s.seed + s.made) % CRATES.length], nextItem = (s) => GIFTS[(s.seed * 3 + s.found * 7) % GIFTS.length];

export const inside = (s, x, y) => x >= 0 && y >= 0 && x < s.n && y < s.n;
export const at = (s, x, y) => { for (const u of s.units) if (u.x === x && u.y === y && !u.dead && !u.under) return u; return null; };
export const defOf = (u) => (u.kind === 'mon' ? MONS[u.sp] : THINGS[u.sp]);
export const nameOf = (u) => defOf(u).name;
export const monsOf = (s, team) => s.units.filter((u) => u.kind === 'mon' && u.team === team && !u.dead);
export const unit = (s, id) => s.units.find((u) => u.id === id);
const flies = (u) => u.kind === 'mon' && !!MONS[u.sp].fly, tag = (u, t) => u.kind === 'mon' && MONS[u.sp].tags.includes(t), key = (s, x, y) => y * s.n + x, gap = (a, x, y) => Math.abs(a.x - x) + Math.abs(a.y - y);
export const groundAt = (s, u) => s.ground[u.y * s.n + u.x];
export const vimCap = (u) => MONS[u.sp].vim * CFG.capRounds;
export const bagSize = (u) => MONS[u.sp].bag || 1;
export const speedOf = (u) => MONS[u.sp].speed;
export const barrierAt = (s, x, y) => { const k = y * s.n + x; return s.barriers.find((b) => b.tiles.includes(k)) || null; };
// unseen by the other side: cloaked, and nothing underfoot gives it away
export const unseen = (s, u) => u.kind === 'mon' && u.cloak && !u.dead && (flies(u) || ![WHITE, PINK].includes(groundAt(s, u)));
const NEAR = (s, u) => s && s.units.some((e) => e.kind === 'mon' && !e.dead && e.team !== u.team && gap(e, u.x, u.y) === 1);
const FIXED = { Move: 1 };
// the moves a creature has right now: stance, a neighbour, gear and cards all count
export function movesOf(u, s = null) {
  const d = MONS[u.sp], own = u.stance && d.other ? d.other : d.moves;
  return u.moves.map((id) => {
    let m = typeof id === 'number' ? own[id] : CARDS[id];
    if (m.near && NEAR(s, u)) m = m.near;
    if (u.gear === 'robe' && m.kind === 'spell') m = { ...m, cost: Math.max(1, m.cost - 1), dmg: m.dmg ? m.dmg + 1 : 0 };
    if (u.gear === 'muscle') { if (m.kind === 'technique') m = { ...m, cost: Math.max(0, m.cost - 1), dmg: m.dmg ? m.dmg + 1 : 0 }; if (m.dmg && !m.what) m = { ...m, push: 0, startle: false, pierce: false, freeze: 0, heal: 0, trail: false }; }
    return m;
  });
}
void FIXED;

export function clone(s) { return { ...s, ground: s.ground.slice(), units: s.units.map((u) => ({ ...u })), items: s.items.slice(), acted: s.acted.slice(), barriers: s.barriers.map((b) => ({ ...b })), traps: s.traps.slice(), symbols: s.symbols.slice(), mana: s.mana.slice() }; }
export function view(s, team) { const v = clone(s); v.sim = true; v.traps = v.traps.filter((t) => t.team === team); v.ghosts = 0; v.units = v.units.filter((u) => { if (u.team !== 1 - team || !unseen(s, u)) return true; v.ghosts++; return false; }); return v; }

// ---------- a new battle. party: [{ sp, moves: [0, 'sword', 2, 3], items: [], gear, x, y }]
export function newBattle({ seed = 1, map = 'meadow', parties, mode = 'speed', first = 0 }) {
  const n = CFG.size, s = { n, ground: new Uint8Array(n * n), units: [], items: [], barriers: [], traps: [], symbols: [], mana: [CFG.mana, CFG.mana], order: [], acted: [], turn: 0, round: 0, mode, first, side: first, active: null, over: null, nextId: 1, gift: null, seed, bag: seed * 7919, rolled: 0, made: 0, found: 0, sim: false };
  if (map !== 'none') dealMap(s, map, seed);
  parties.forEach((p, team) => p.forEach((c) => {
    const d = MONS[c.sp];
    s.units.push({ id: s.nextId++, kind: 'mon', sp: c.sp, team, x: c.x, y: c.y, hp: Math.round(d.hp * CFG.hp), max: Math.round(d.hp * CFG.hp), vim: 0, bag: (c.items || []).filter(Boolean).slice(0, d.bag || 1), gear: c.gear || null, cloak: c.gear === 'cloak', moves: c.moves || [0, 1, 2, 3], used: [0, 0, 0, 0], uses: {}, built: 0, cower: false, streak: 0, passes: 0, shield: 0, stance: 0, atk: 0, def: 0, frozen: 0, heals: 0, dodged: false });
  }));
  return s;
}
export const GIFTS = ['bun', 'fizz', 'bomb', 'pot', 'pasta', 'burger', 'ether', 'snare', 'glass', 'whistle'];
export function dealMap(s, map, seed) {
  const r = rng(seed * 101 + 7), n = s.n, c = (n - 1) / 2, thing = (sp, x, y, o = {}) => { if (!at(s, x, y)) addThing(s, sp, -1, x, y, o); };
  const both = (f, x, y) => { f(x, y); f(n - 1 - x, n - 1 - y); }, half = Math.ceil(n / 2) - 3, spot = () => { for (let k = 0; ; k++) { const x = Math.floor(r() * n), y = 3 + Math.floor(r() * half); if (k > 30 || (!at(s, x, y) && !(Math.abs(x - c) < 1 && Math.abs(y - c) < 1))) return [x, y]; } }, scale = n > 14 ? 3 : n > 10 ? 2 : 1;
  const rocks = { open: 1, quarry: 4, wood: 1 }[map] ?? 2;
  for (let i = 0; i < rocks * scale; i++) both((a, b) => thing(map === 'quarry' && i % 3 === 2 ? 'steel' : 'rock', a, b), ...spot());
  for (let i = 0; i < (map === 'wood' ? 3 : map === 'open' ? 0 : 1) * scale; i++) both((a, b) => thing('tree', a, b), ...spot());
  if (map !== 'open') { const it = GIFTS[Math.floor(r() * GIFTS.length)]; both((a, b) => thing('crate', a, b, { holds: [it] }), ...spot()); }
  if (map === 'quarry') both((a, b) => thing('oil', a, b), ...spot());
  if (n % 2 && map !== 'open' && !at(s, c, c)) thing('chest', c, c, { holds: [0, 1, 2].map(() => GIFTS[Math.floor(r() * GIFTS.length)]) });
  const paint = map === 'garden' ? [1, 2, 3, 4, 5, 6, 7] : map === 'wood' ? [2, 5, 2] : map === 'rink' ? [6, 6, 6, 7] : [];
  for (const q of paint) both((a, b) => { for (const [dx, dy] of [[0, 0], ...DIRS]) if (inside(s, a + dx, b + dy) && b + dy > 1 && b + dy < n - 2) s.ground[(b + dy) * n + a + dx] = q; }, ...spot());
}
function addThing(s, sp, team, x, y, o = {}) { const b = { id: s.nextId++, kind: 'thing', sp, team, x, y, hp: THINGS[sp].hp, max: THINGS[sp].hp, ...o }; s.units.push(b); return b; }
const setGround = (s, x, y, c, log) => { const k = key(s, x, y); if (s.ground[k] !== c) { s.ground[k] = c; log?.push({ t: 'paint', x, y, c }); } };
const freeAt = (s, x, y) => inside(s, x, y) && !at(s, x, y);
function freeNear(s, x, y, max = 3, dx = 0, dy = 0) { // the nearest empty tile, going on in the direction given if it can
  for (let d = 1; d <= max; d++) { const l = []; for (let b = y - d; b <= y + d; b++) for (let a = x - d; a <= x + d; a++) if (Math.max(Math.abs(a - x), Math.abs(b - y)) === d && freeAt(s, a, b)) l.push([a, b]); if (l.length) return l.sort((p, q) => Math.hypot(p[0] - x - dx, p[1] - y - dy) - Math.hypot(q[0] - x - dx, q[1] - y - dy))[0]; } return null;
}

// ---------- rounds and turns
export function startRound(s, log) {
  s.round++; s.turn = 0; s.acted = []; log?.push({ t: 'round', n: s.round });
  for (let t = 0; t < 2; t++) s.mana[t] = Math.min(CFG.manaMax, s.mana[t] + CFG.manaRound); log?.push({ t: 'mana', mana: s.mana.slice() });
  for (const b of s.units.slice()) if (b.kind === 'thing' && !b.dead && THINGS[b.sp].colour) { // buildings: spread, then act
    const c = THINGS[b.sp].colour, tiles = [[b.x, b.y], ...DIRS.map(([dx, dy]) => [b.x + dx, b.y + dy])].filter(([x, y]) => inside(s, x, y));
    for (const [x, y] of tiles) s.ground[key(s, x, y)] = c;
    log?.push({ t: 'spread', id: b.id, tiles, c }); if (b.team < 0) continue;
    if (b.sp === 'seedling') {
      let best = null, bd = 5; for (const u of s.units) if (u.kind === 'mon' && !u.dead && u.team !== b.team && !unseen(s, u) && !hiddenFrom(s, u, b.x, b.y)) { const d = gap(u, b.x, b.y); if (d < bd || (d === bd && best && u.hp < best.hp)) { bd = d; best = u; } }
      if (best) { const h = trace(s, b.x, b.y, best.x, best.y, b); log?.push({ t: 'shot', from: [b.x, b.y], to: [h?.x ?? best.x, h?.y ?? best.y], c }); if (h?.barrier) hitBarrier(s, h.barrier, 2, log); else hurt(s, h ? h.unit : best, 2, log); } continue;
    }
    for (const [dx, dy] of DIRS) {
      const u = at(s, b.x + dx, b.y + dy); if (!u || u.kind !== 'mon') continue;
      if (u.team !== b.team) { if (b.sp === 'campfire') hurt(s, u, 2, log, { c: RED }); if (b.sp === 'lantern') vim(s, u, -2, log); if (b.sp === 'snowman') shove(s, u, dx, dy, 2, log); continue; }
      if (b.sp === 'sprout') heal(s, u, 2, log); if (b.sp === 'gumjar') { heal(s, u, 1, log); vim(s, u, 1, log); } if (b.sp === 'castle') shieldUp(s, u, 1, log); if (b.sp === 'rod') vim(s, u, 2, log);
    }
  }
  if (s.round >= CFG.stormRound) { log?.push({ t: 'storm' }); for (const u of s.units.slice()) if (u.kind === 'mon' && !u.dead) hurt(s, u, 1 + Math.floor((s.round - CFG.stormRound) / 2), log, { raw: true }); }
  if (s.gift) { if (!s.items.some((i) => i.x === s.gift.x && i.y === s.gift.y)) { s.items.push(s.gift); log?.push({ t: 'gift', ...s.gift }); const u = at(s, s.gift.x, s.gift.y); if (u) pick(s, u, log); } s.gift = null; }
  const c = Math.floor(s.n / 2), taken = (x, y) => at(s, x, y)?.kind === 'thing' || s.items.some((i) => i.x === x && i.y === y) || s.symbols.some((i) => i.x === x && i.y === y), row = c + (s.round % 2 ? 0 : next(s) < 0.5 ? -1 : 1); let x = Math.floor(next(s) * s.n), k = 0;
  while (k++ < s.n && taken(x, row)) x = (x + 4) % s.n; s.gift = { x, y: row, item: GIFTS[Math.floor(next(s) * GIFTS.length)] };
  if (s.round > 1) for (let q = 0; q < (s.n > 10 ? 2 : 1); q++) { const kinds = Object.keys(SYMBOLS); for (let i = 0; i < 12; i++) { const a = Math.floor(next(s) * s.n), b = 2 + Math.floor(next(s) * (s.n - 4)); if (at(s, a, b) || taken(a, b) || (a === s.gift.x && b === s.gift.y)) continue; const y = { x: a, y: b, kind: kinds[Math.floor(next(s) * kinds.length)] }; s.symbols.push(y); log?.push({ t: 'symbol', ...y }); break; } }
  for (const u of s.units) if (u.kind === 'mon' && !u.dead) { u.dodged = false; vimSet(u, u.gear === 'pBlue' ? vimCap(u) : u.vim + MONS[u.sp].vim + (atHome(s, u) ? CFG.homeVim : 0) + (u.gear === 'battery' ? 1 : 0)); if (u.gear === 'scarf') u.shield = Math.max(u.shield, 1); }
  if (s.mode === 'speed') {
    const l = s.units.filter((u) => u.kind === 'mon' && !u.dead).sort((a, b) => (b.gear === 'pYellow') - (a.gear === 'pYellow') || speedOf(b) - speedOf(a) || ((a.team + s.round + s.first) % 2) - ((b.team + s.round + s.first) % 2) || a.id - b.id);
    for (const u of l.slice()) if (u.gear === 'suit') { l.splice(l.indexOf(u), 1); const i = l.findIndex((o) => o.team === u.team); l.splice(i < 0 ? l.length : i, 0, u); }
    s.order = l.map((u) => u.id);
  } else s.side = (s.first + s.round + 1) % 2;
  checkOver(s, log); if (!s.over) advance(s, log);
}
export const atHome = (s, u) => u.kind === 'mon' && !flies(u) && groundAt(s, u) === MONS[u.sp].colour;
export const waiting = (s, team) => monsOf(s, team).filter((u) => !s.acted.includes(u.id));
function advance(s, log) {
  s.active = null;
  if (s.mode === 'speed') { while (s.turn < s.order.length) { const u = unit(s, s.order[s.turn]); if (u && !u.dead) { activate(s, u.id, log); return; } s.turn++; } if (s.puzzle) { s.over = { winner: 1 }; log?.push({ t: 'over', winner: 1 }); return; } startRound(s, log); return; }
  const a = waiting(s, s.side).length, b = waiting(s, 1 - s.side).length; if (!a && !b) { startRound(s, log); return; } if (!a) s.side = 1 - s.side;
}
export function activate(s, id, log) {
  const u = unit(s, id); s.active = id; s.side = u.team; u.cower = false; u.used = [0, 0, 0, 0]; u.goo = 0; u.paces = CFG.pace + (u.gear === 'shoes' ? 2 : 0); log?.push({ t: 'turn', id });
  if (u.gear === 'pPink') heal(s, u, 5, log);
  if (u.gear === 'pGreen') { heal(s, u, 1, log); for (const [dx, dy] of [[0, 0], ...RING]) if (inside(s, u.x + dx, u.y + dy)) setGround(s, u.x + dx, u.y + dy, GREEN, log); }
}
export function endTurn(s, log, cowered = false) {
  const u = unit(s, s.active), id = s.active;
  if (u && !u.dead) {
    if (u.under) surface(s, u, log);
    if (!cowered) { u.streak = 0; if (CFG.passFee && u.vim > 0) { u.passes++; u.vim = Math.max(0, u.vim - u.passes); } }
    if (!u.dead && u.gear === 'pRed') hurt(s, u, 1, log, { raw: true });
  }
  if (s.active === id) { s.acted.push(id); s.turn++; s.active = null; }
  if (s.over) return; if (s.mode !== 'speed') s.side = 1 - s.side; advance(s, log);
}

// ---------- small effects
function vimSet(u, v) { u.vim = Math.max(0, Math.min(vimCap(u), v)); }
function vim(s, u, n, log) { vimSet(u, u.vim + n); log?.push({ t: 'vim', id: u.id, n }); }
function heal(s, u, n, log) { const k = Math.min(n, u.max - u.hp); if (k > 0) { u.hp += k; log?.push({ t: 'heal', id: u.id, n: k }); } }
function shieldUp(s, u, n, log) { u.shield = Math.max(u.shield, n); log?.push({ t: 'shield', id: u.id, n }); }
function reveal(s, u, log) { if (u.cloak) { u.cloak = false; log?.push({ t: 'reveal', id: u.id }); } }
function thaw(s, u, log) { u.frozen = 0; log?.push({ t: 'thaw', id: u.id }); }
// o: raw (nothing helps), c (the Colour doing it), pierce, soft (burst or collision)
export function hurt(s, u, n, log, o = {}) {
  if (u.dead || n <= 0) return 0;
  if (u.sp === 'oil' && o.c === RED) n = 99;
  if (u.frozen && !o.raw) { if (o.c === RED) { thaw(s, u, log); return 0; } u.frozen -= n; log?.push({ t: 'cube', id: u.id, n, left: Math.max(0, u.frozen) }); if (u.frozen <= 0) thaw(s, u, log); return 0; }
  if (!o.raw && u.kind === 'mon') {
    if (o.soft && u.gear === 'helmet') n--; if (o.burst && u.gear === 'pGreen') n *= 2;
    if (u.cower && !o.pierce) n -= MONS[u.sp].cower; if (u.def) n = Math.max(Math.min(n, 1), n - u.def); n = Math.max(0, n);
    if (u.shield) { const k = Math.min(u.shield, n); u.shield -= k; n -= k; }
  }
  u.hp -= n; log?.push({ t: 'hurt', id: u.id, n, x: u.x, y: u.y, crit: o.crit });
  if (u.hp <= 0) {
    if (u.gear === 'pRed' && !u.risen) { u.risen = true; u.hp = Math.ceil(u.max / 2); log?.push({ t: 'rise', id: u.id, hp: u.hp }); return n; }
    u.hp = 0; u.dead = true; u.under = false; log?.push({ t: 'out', id: u.id, x: u.x, y: u.y });
    if (u.holds) spill(s, u.x, u.y, u.holds, log);
    if (u.sp === 'oil') { log?.push({ t: 'boom', x: u.x, y: u.y }); const l = RING.map(([a, b]) => at(s, u.x + a, u.y + b)).filter(Boolean); for (const [a, b] of [[0, 0], ...RING]) if (inside(s, u.x + a, u.y + b)) setGround(s, u.x + a, u.y + b, RED, log); for (const h of l) hurt(s, h, 3, log, { c: RED }); }
    if (u.kind === 'mon') { if (u.bag.length) spill(s, u.x, u.y, u.bag, log, true); s.items = s.items.filter((i) => !(i.star != null && i.x === u.x && i.y === u.y)); s.items.push({ x: u.x, y: u.y, star: u.team, who: u.sp }); log?.push({ t: 'drop', x: u.x, y: u.y, star: u.team }); checkOver(s, log); }
  }
  return n;
}
function spill(s, x, y, l, log, aside = false) { const spots = [...(aside ? [] : [[0, 0]]), ...DIRS, ...DIAG].map(([a, b]) => [x + a, y + b]).filter(([a, b]) => inside(s, a, b) && at(s, a, b)?.kind !== 'thing' && !s.items.some((i) => i.x === a && i.y === b)); l.forEach((item, i) => { const p = spots[i]; if (p) { s.items.push({ x: p[0], y: p[1], item }); log?.push({ t: 'drop', x: p[0], y: p[1], item }); } }); }
function checkOver(s, log) { if (s.over || s.ghosts) return; const a = monsOf(s, 0).length, b = monsOf(s, 1).length; if (a && b) return; s.over = { winner: a ? 0 : b ? 1 : -1 }; log?.push({ t: 'over', winner: s.over.winner }); }
// whatever lies on the tile somebody has just reached. true if a trap stopped them
function pick(s, u, log) {
  if (u.kind !== 'mon' || u.dead || u.under) return false;
  if (s.items.length) for (const i of s.items.slice()) if (i.x === u.x && i.y === u.y) {
    if (i.star != null) { if (i.star !== u.team) continue; s.items.splice(s.items.indexOf(i), 1); log?.push({ t: 'take', id: u.id, star: true, x: i.x, y: i.y }); vim(s, u, CFG.keepsakeVim, log); }
    else if (u.bag.length < bagSize(u)) { u.bag = [...u.bag, i.item]; s.items.splice(s.items.indexOf(i), 1); log?.push({ t: 'take', id: u.id, item: i.item, x: i.x, y: i.y }); }
  }
  if (s.symbols.length) for (const y of s.symbols.slice()) if (y.x === u.x && y.y === u.y) {
    s.symbols.splice(s.symbols.indexOf(y), 1); log?.push({ t: 'gain', id: u.id, kind: y.kind, x: y.x, y: y.y });
    if (y.kind === 'hp') heal(s, u, 4, log); else if (y.kind === 'vim') vim(s, u, 3, log); else if (y.kind === 'mana') { addMana(s, u.team, 2, log); } else if (y.kind === 'atk') u.atk = Math.min(2, u.atk + 1); else u.def = Math.min(2, u.def + 1);
  }
  if (s.traps.length && !flies(u)) { const t = s.traps.find((q) => q.x === u.x && q.y === u.y); if (t) { s.traps.splice(s.traps.indexOf(t), 1); if (!s.sim) s.rolled++; log?.push({ t: 'snap', x: t.x, y: t.y, id: u.id }); reveal(s, u, log); hurt(s, u, CFG.trap, log); return true; } }
  return false;
}
function addMana(s, team, n, log) { s.mana[team] = Math.min(CFG.manaMax, s.mana[team] + n); log?.push({ t: 'mana', mana: s.mana.slice() }); }
export function patch(s, x, y) { // the joined-up ground of one Colour
  const c = s.ground[y * s.n + x], seen = new Set([y * s.n + x]), q = [[x, y]]; if (!c) return [];
  for (let i = 0; i < q.length; i++) for (const [dx, dy] of DIRS) { const a = q[i][0] + dx, b = q[i][1] + dy, k = b * s.n + a; if (inside(s, a, b) && s.ground[k] === c && !seen.has(k)) { seen.add(k); q.push([a, b]); } } return q;
}
export const burstPower = (size) => CFG.burst + (size >= CFG.burstBig ? 1 : 0) + (size >= CFG.burstHuge ? 1 : 0);
function land(s, x, y, colour, log) { // a Coloured move lands: burst the ground it beats, then leave its own Colour
  if (!colour || !inside(s, x, y)) return; const k = key(s, x, y), g = s.ground[k];
  if (g && COLOURS[colour].beats === g) {
    const tiles = patch(s, x, y), n = burstPower(tiles.length); log?.push({ t: 'burst', c: g, by: colour, tiles, n, x, y }); for (const [a, b] of tiles) s.ground[b * s.n + a] = 0;
    for (const [a, b] of tiles) { const u = at(s, a, b); if (u && !flies(u)) { if (u.cloak) reveal(s, u, log); hurt(s, u, n, log, { soft: true, burst: true, c: colour }); } }
  }
  s.ground[k] = colour; log?.push({ t: 'paint', x, y, c: colour });
}
const slippery = (s, u) => !flies(u) && !tag(u, 'ice') && groundAt(s, u) === WHITE;
const firm = (s, u) => u.cower || u.gear === 'cleats' || (!flies(u) && u.kind === 'mon' && groundAt(s, u) === PINK);
export function shove(s, u, dx, dy, n, log) {
  if (u.dead || !n || (!dx && !dy)) return; if (u.frozen || u.sp === 'iceblock') { skate(s, u, dx, dy, log); return; }
  if (firm(s, u) || ((u.sp === 'rock' || u.sp === 'steel' || u.sp === 'tree' || u.sp === 'vending' || u.sp === 'chest') && n < 2)) { log?.push({ t: 'firm', id: u.id }); return; }
  const from = [u.x, u.y]; let k = 0, slid = 0;
  while (k < n || (slippery(s, u) && slid++ < s.n)) {
    const x = u.x + dx, y = u.y + dy, o = inside(s, x, y) ? at(s, x, y) : null;
    if (!inside(s, x, y) || o) { log?.push({ t: 'push', id: u.id, from, to: [u.x, u.y], bump: [x, y] }); if (o) hurt(s, o, CFG.bump, log, { soft: true }); hurt(s, u, CFG.bump, log, { soft: true }); pick(s, u, log); return; }
    u.x = x; u.y = y; k++; if (!flies(u) && u.kind === 'mon' && groundAt(s, u) === PINK) break;
  }
  log?.push({ t: 'push', id: u.id, from, to: [u.x, u.y] }); pick(s, u, log);
}
function skate(s, u, dx, dy, log) { // an ice cube slides until it bumps, wearing down as it goes
  const from = [u.x, u.y]; let bump = null; if (dx && dy) dy = 0;
  while (u.frozen > 0 || (u.sp === 'iceblock' && !u.dead)) { const x = u.x + dx, y = u.y + dy; if (!freeAt(s, x, y)) { bump = [x, y]; break; } u.x = x; u.y = y; if (u.frozen) u.frozen = Math.max(0, u.frozen - CFG.cube * 0.5); }
  log?.push({ t: 'push', id: u.id, from, to: [u.x, u.y], bump }); if (bump && inside(s, ...bump)) { const o = at(s, ...bump); if (o) hurt(s, o, CFG.bump, log, { soft: true }); }
  if (u.kind === 'mon') { if (u.frozen > 0) log?.push({ t: 'cube', id: u.id, n: 0, left: u.frozen }); else thaw(s, u, log); pick(s, u, log); }
}

// ---------- walking
const costTo = (s, u, q) => { const g = s.ground[q], d = MONS[u.sp], base = (d.step || 1); if (d.fly || u.under) return base; if (g === d.colour) return 0; if (g === GREEN) return tag(u, 'animal') ? base * 0.5 : base * 2; return base; };
export function reach(s, u) { // tile -> { cost, raw, from, via }
  const best = new Map(), n = s.n; if (u.gear === 'pBlue' || u.frozen || u.dead) return best;
  const fly = flies(u), under = !!u.under, max = u.vim + (u.paces || 0), start = u.y * n + u.x, occ = new Array(n * n), hyper = u.gear === 'pYellow' && !under, d = MONS[u.sp], skid = !fly && !under && !tag(u, 'ice');
  for (const o of s.units) if (!o.dead && o !== u && !o.under) occ[o.y * n + o.x] = o;
  const B = [[start]]; best.set(start, { raw: 0, from: -1, via: [] }); const done = new Uint8Array(n * n);
  for (let b = 0; b < B.length; b++) for (let i = 0; i < (B[b]?.length || 0); i++) {
    const k = B[b][i]; if (done[k]) continue; done[k] = 1; const x = k % n, y = (k / n) | 0, sticky = !fly && !under && s.ground[k] === PINK && d.colour !== PINK ? 2 : 0;
    for (const [dx, dy] of DIRS) {
      let a = x + dx, c = y + dy; if (!inside(s, a, c)) continue; let q = c * n + a, o = occ[q]; const slides = hyper || (skid && s.ground[q] === WHITE);
      if (o && !under && (slides || (!fly && !(o.kind === 'mon' && o.team === u.team)))) continue;
      const raw = b / 2 + costTo(s, u, q) + sticky, via = [q]; if (raw > max) continue;
      if (slides) for (;;) { const a2 = a + dx, c2 = c + dy; if (!(hyper || s.ground[q] === WHITE) || !inside(s, a2, c2) || occ[c2 * n + a2]) break; a = a2; c = c2; q = c * n + a; via.push(q); }
      if (q === start) continue; const p = best.get(q); if (!p || raw < p.raw) { best.set(q, { raw, from: k, via }); (B[raw * 2] ||= []).push(q); }
    }
  }
  best.delete(start); for (const [k, e] of best) { e.cost = Math.ceil(Math.max(0, e.raw - (u.paces || 0))); if (occ[k] && !under) e.pass = true; } return best;
}
export function walk(s, x, y, log, map = null) {
  const u = unit(s, s.active), r = map || reach(s.sim ? s : view(s, u.team), u), k = key(s, x, y), e = r.get(k); if (!e || e.pass) return false;
  const legs = []; for (let q = k; q !== undefined && q >= 0; ) { const w = r.get(q); if (!w) break; legs.unshift(w.via); q = w.from; }
  const tiles = legs.flat(), done = [[u.x, u.y]], c = u.goo, ev = { t: 'walk', id: u.id, path: done }; log?.push(ev); let wet = false, after = [];
  u.vim -= e.cost; u.paces = Math.max(0, (u.paces || 0) - e.raw);
  if (c && !u.under) land(s, u.x, u.y, c, log);
  for (const q of tiles) {
    const a = q % s.n, b = (q / s.n) | 0, o = at(s, a, b); if (o && !u.under && !flies(u) && (o.kind !== 'mon' || o.team !== u.team)) { if (!s.sim) s.rolled++; log?.push({ t: 'feel', x: a, y: b, id: u.id }); break; }
    u.x = a; u.y = b; done.push([a, b]); if (u.under) continue; if (c) land(s, a, b, c, log); if (u.dead) return true; if (!flies(u) && s.ground[q] === BLUE) wet = true;
    if (s.items.length || s.symbols.length || s.traps.length) if (pick(s, u, log)) break;
  }
  void after; const o = s.units.find((q) => q !== u && !q.dead && !q.under && q.x === u.x && q.y === u.y); if (o && !u.under && !u.dead) { const p = done.length > 1 ? done[done.length - 2] : null; if (p && freeAt2(s, u, p)) { [u.x, u.y] = p; done.pop(); } else { const f = freeNear(s, u.x, u.y); if (f) { [u.x, u.y] = f; done.push(f); } } }
  if (!u.dead && !u.under) { if (wet && tag(u, 'fire')) hurt(s, u, 1, log); if (u.gear === 'soles' && !u.dead) land(s, u.x, u.y, MONS[u.sp].colour, log); }
  return true;
}
const freeAt2 = (s, u, [x, y]) => !s.units.some((q) => q !== u && !q.dead && !q.under && q.x === x && q.y === y);
function surface(s, u, log) { // out of the ground
  u.under = false; const o = s.units.find((q) => q !== u && !q.dead && !q.under && q.x === u.x && q.y === u.y); log?.push({ t: 'surface', id: u.id, x: u.x, y: u.y }); if (!o) { pick(s, u, log); return; }
  if (o.kind === 'mon') { reveal(s, o, log); const f = freeNear(s, u.x, u.y, 1); if (f) { const from = [o.x, o.y]; [o.x, o.y] = f; log?.push({ t: 'push', id: o.id, from, to: f }); hurt(s, o, 2 + (u.gear === 'muscle' ? 1 : 0), log); if (!o.dead) pick(s, o, log); return; } hurt(s, o, 2, log); if (o.dead) return; }
  const f = freeNear(s, u.x, u.y, s.n); if (f) { const from = [u.x, u.y]; [u.x, u.y] = f; log?.push({ t: 'push', id: u.id, from, to: f }); } if (o.kind !== 'mon') hurt(s, u, 2, log); if (!u.dead) pick(s, u, log);
}

// ---------- shots: what is really in the way
// first thing (or barrier) a straight shot from tile to tile touches. Things fill 0.8 of their tile, so a shot can squeeze between two corners.
export function trace(s, x0, y0, x1, y1, self = null) {
  const dx = x1 - x0, dy = y1 - y0; let bt = 1.0001, hit = null;
  const cut = (cx, cy, h) => { let a = 0, b = 1; for (const [p, d, c] of [[x0, dx, cx], [y0, dy, cy]]) { if (!d) { if (Math.abs(p - c) >= h) return 2; continue; } let t0 = (c - h - p) / d, t1 = (c + h - p) / d; if (t0 > t1) [t0, t1] = [t1, t0]; a = Math.max(a, t0); b = Math.min(b, t1); } return a < b ? a : 2; };
  for (const u of s.units) if (u.kind === 'thing' && !u.dead && u !== self && !(u.x === x0 && u.y === y0)) { const t = cut(u.x, u.y, 0.4); if (t < bt) { bt = t; hit = { x: u.x, y: u.y, unit: u }; } }
  for (const b of s.barriers) if (!b.tiles.includes(key(s, x0, y0))) for (const k of b.tiles) { const t = cut(k % s.n, (k / s.n) | 0, 0.49); if (t < bt) { bt = t; hit = { x: k % s.n, y: (k / s.n) | 0, barrier: b }; } }
  return hit;
}
function hitBarrier(s, b, n, log) { b.hp -= n; log?.push({ t: 'barrier', id: b.id, n, tiles: b.tiles.map((k) => [k % s.n, (k / s.n) | 0]), hp: b.hp }); if (b.hp <= 0) s.barriers.splice(s.barriers.indexOf(b), 1); }
export const hiddenFrom = (s, u, x, y) => u.kind === 'mon' && gap(u, x, y) > 2 && (u.gear === 'pBlack' || (!flies(u) && groundAt(s, u) === BLACK));
export const SHOTS = ['line', 'diag', 'lob', 'fling', 'suplex'];
const steps = (s, u, fx, fy) => (MONS[u.sp].eva > 1 ? RING : DIRS).map(([a, b]) => [u.x + a, u.y + b]).filter(([a, b]) => freeAt(s, a, b) && Math.abs((a - fx) * (u.y - fy) - (b - fy) * (u.x - fx)) >= 0.5 * Math.hypot(u.x - fx, u.y - fy)).sort((p, q) => (Math.hypot(q[0] - fx, q[1] - fy) - Math.hypot(p[0] - fx, p[1] - fy)) || p[1] - q[1] || p[0] - q[0]);
// (it has to get out of the line of the shot, so straight ahead and straight back are no good)
// will this shot from (fx, fy) be dodged? null: no. { to }: it hops there. { to: null }: it wants to but is boxed in, so the hit does double
export function dodgeOf(s, u, m, fx, fy) {
  if (!CFG.dodge || !u || u.kind !== 'mon' || !MONS[u.sp].eva || u.dodged || u.frozen || u.cower || u.cloak || m.sky || !SHOTS.includes(m.shape) || !(m.dmg || m.freeze)) return null;
  if (!flies(u) && [GREEN, WHITE, PINK].includes(groundAt(s, u)) && groundAt(s, u) !== MONS[u.sp].colour) return null; // bad footing
  return { to: steps(s, u, fx, fy)[0] || null };
}

// ---------- moves
export const isSpell = (m) => m.kind === 'spell';
export function costOf(s, u, i) { const m = movesOf(u, s)[i]; if (m.shape === 'burrow' && u.under) return 0; return m.cost + u.used[i] * CFG.repeat + (m.what ? u.built : 0); }
export function usesLeft(u, i) { const id = u.moves[i], c = CARDS[id]; return c?.uses ? c.uses - (u.uses[id] || 0) : Infinity; }
export function whyNot(s, u, i) {
  const m = movesOf(u, s)[i]; if (u.under && m.shape !== 'burrow') return 'Not from underground.'; if (usesLeft(u, i) <= 0) return 'Worn out.'; const pool = isSpell(m) ? s.mana[u.team] : u.vim;
  if (costOf(s, u, i) > pool) return isSpell(m) ? 'Not enough mana.' : 'Not enough vim.'; if (u.gear === 'robe' && m.kind === 'technique') return 'No techniques in a Sorcerer Robe.'; if (u.gear === 'pPink' && (m.dmg || m.freeze)) return 'The Sweetheart Penumbra can’t attack.'; if (u.frozen && !m.dmg) return 'Frozen: attack to break out.'; if (m.shape === 'order' && s.mode !== 'speed') return 'Only when the fastest goes first.'; return '';
}
export const canUse = (s, u, i) => !whyNot(s, u, i);
const scan = (s, u, dx, dy, r) => { const o = []; for (let k = 1; k <= r; k++) { const x = u.x + dx * k, y = u.y + dy * k; if (!inside(s, x, y)) break; const h = at(s, x, y); o.push([x, y, h]); if (h) break; } return o; };
const dirTo = (u, x, y) => [Math.sign(x - u.x), Math.sign(y - u.y)];
export const upcoming = (s, team) => (s.mode === 'speed' ? s.order.slice(s.turn + 1).map((id) => unit(s, id)).filter((u) => u && !u.dead && u.team === team) : []);
// first choices for moves that need two clicks
export function firstPicks(s, u, m) { if (m.shape === 'suplex') return DIRS.map(([a, b]) => at(s, u.x + a, u.y + b)).filter((h) => h?.kind === 'mon' && !firm(s, h) && !h.frozen).map((h) => [h.x, h.y]); return null; }
export function targets(s, u, m, pre = null) {
  if (u.frozen) return [[u.x, u.y]];
  const o = [], add = (x, y) => { if (inside(s, x, y)) o.push([x, y]); }, near = (a, b) => (inside(s, u.x + a, u.y + b) ? at(s, u.x + a, u.y + b) : null);
  const all = (min, max, f = null) => { for (let y = Math.max(0, u.y - max); y <= Math.min(s.n - 1, u.y + max); y++) for (let x = Math.max(0, u.x - max); x <= Math.min(s.n - 1, u.x + max); x++) { const d = gap(u, x, y); if (d >= min && d <= max && (!f || f(x, y))) o.push([x, y]); } }, clear = (x, y) => !at(s, x, y) && !s.items.some((i) => i.x === x && i.y === y);
  switch (m.shape) {
    case 'self': case 'ring': case 'stance': case 'burrow': case 'spy': o.push([u.x, u.y]); break;
    case 'goo': if (!u.goo) o.push([u.x, u.y]); break;
    case 'find': if (u.bag.length < bagSize(u)) o.push([u.x, u.y]); break;
    case 'touch': case 'fan': case 'beam': for (const [dx, dy] of DIRS) add(u.x + dx, u.y + dy); break;
    case 'line': case 'diag': for (const [dx, dy] of m.shape === 'diag' ? DIAG : DIRS) { const l = scan(s, u, dx, dy, m.r); if (l.length) add(l[l.length - 1][0], l[l.length - 1][1]); } break;
    case 'pull': for (const [dx, dy] of DIRS) { const l = scan(s, u, dx, dy, m.r), e = l[l.length - 1]; if (e?.[2] && l.length > 1) add(e[0], e[1]); } break;
    case 'dash': for (const [dx, dy] of DIRS) for (const [x, y] of scan(s, u, dx, dy, m.r)) add(x, y); break;
    case 'leap': for (const [dx, dy] of KNIGHT) if (freeAt(s, u.x + dx, u.y + dy)) add(u.x + dx, u.y + dy); break;
    case 'hop': for (const [dx, dy] of DIRS) if (near(dx, dy) && freeAt(s, u.x + dx * 2, u.y + dy * 2)) add(u.x + dx * 2, u.y + dy * 2); break;
    case 'blink': all(1, m.r, (x, y) => s.ground[key(s, x, y)] === BLACK && !at(s, x, y)); break;
    case 'lob': all(m.min, m.max); break;
    case 'fling': if (u.bag.length) all(1, m.r); break;
    case 'suplex': if (pre) all(1, m.r, (x, y) => !(x === pre[0] && y === pre[1])); break;
    case 'order': { const next = s.order[s.turn + 1], last = s.order[s.order.length - 1]; for (const h of upcoming(s, m.side ? 1 - u.team : u.team)) if (h.id !== (m.side ? last : next)) add(h.x, h.y); break; }
    case 'step': for (const [dx, dy] of DIRS) { const h = near(dx, dy); if (h && !firm(s, h) && !h.frozen) add(h.x, h.y); } break;
    case 'flip': for (const [dx, dy] of DIRS) { const h = near(dx, dy); if (h && !firm(s, h) && freeAt(s, u.x - dx, u.y - dy)) add(h.x, h.y); } break;
    case 'hurl': for (const [dx, dy] of DIRS) { const h = near(dx, dy); if (h && !firm(s, h) && hurlTo(s, u, dx, dy, m.r)) add(h.x, h.y); } break;
    case 'swap': for (const h of monsOf(s, u.team)) if (h !== u && !h.frozen && gap(h, u.x, u.y) <= m.r) add(h.x, h.y); break;
    case 'aid': for (const h of monsOf(s, u.team)) if ((h !== u || !m.notSelf) && gap(h, u.x, u.y) <= m.r) add(h.x, h.y); break;
    case 'call': if (RING.some(([a, b]) => freeAt(s, u.x + a, u.y + b))) for (const h of monsOf(s, u.team)) if (h !== u && !h.frozen && gap(h, u.x, u.y) <= m.r) add(h.x, h.y); break;
    case 'barrier': for (const [dx, dy] of DIAG) add(u.x + dx, u.y + dy); break;
    case 'build': case 'make': all(1, m.r, clear); break;
    case 'trap': all(1, m.r, (x, y) => clear(x, y) && !s.traps.some((t) => t.x === x && t.y === y)); break;
  }
  return u.gear === 'pBlack' && (m.dmg || m.freeze) ? o.filter(([x, y]) => gap(u, x, y) <= 2) : o;
}
function hurlTo(s, u, dx, dy, r) { for (let k = r; k >= 1; k--) { const x = u.x + dx * (1 + k), y = u.y + dy * (1 + k); if (freeAt(s, x, y)) return [x, y]; } return null; }
// where a shot really ends up when aimed at (x, y)
export function impact(s, u, m, x, y) { if (!SHOTS.includes(m.shape) || m.sky || (x === u.x && y === u.y)) return { x, y }; if (m.shape === 'line' || m.shape === 'diag') { const [dx, dy] = dirTo(u, x, y); let e = null; for (const q of scan(s, u, dx, dy, m.r)) e = q; const h = e && trace(s, u.x, u.y, e[0], e[1]); return h || { x: e?.[0] ?? x, y: e?.[1] ?? y }; } return trace(s, u.x, u.y, x, y) || { x, y }; }
export function area(s, u, m, x, y) { // the tiles a move touches when it lands on (x, y)
  const [dx, dy] = dirTo(u, x, y), f = (l) => l.filter(([a, b]) => inside(s, a, b));
  switch (m.shape) {
    case 'ring': return f(RING.map(([a, b]) => [u.x + a, u.y + b])); case 'fan': return f(dx ? [[x, y], [x, y - 1], [x, y + 1]] : [[x, y], [x - 1, y], [x + 1, y]]);
    case 'beam': { const o = []; for (let k = 1; k <= m.r; k++) o.push([u.x + dx * k, u.y + dy * k]); return f(o); }
    case 'lob': return f([[x, y], ...(m.square ? RING : m.plus ? DIRS : []).map(([a, b]) => [x + a, y + b])]);
    case 'leap': case 'blink': return m.dmg ? f(DIRS.map(([a, b]) => [x + a, y + b])) : []; case 'barrier': return f([[u.x, u.y], [x, y], [u.x, y], [x, u.y]]); default: return [[x, y]];
  }
}
const power = (u, m, n = m.dmg) => (n > 0 ? (n + (u.atk || 0)) * (u.gear === 'pWhite' ? 3 : 1) : n);
// everyone on `tiles` gets hit. main: the tile a shot was aimed at (only that one can be dodged or parried)
function strike(s, u, m, tiles, colour, log, pushDir, dmg = power(u, m), main = null) {
  const mine = barrierAt(s, u.x, u.y), walls = new Set(), safe = new Set(), moved = new Set(), hits = [];
  for (const [x, y] of tiles) {
    const b = barrierAt(s, x, y); if (b && b !== mine && !m.sky) { safe.add(key(s, x, y)); if (at(s, x, y) || main) walls.add(b); continue; }
    let h = at(s, x, y); if (!h || h === u) continue; let k = 1; const foeHit = !(m.heal && h.kind === 'mon' && h.team === u.team);
    if (foeHit && (dmg || m.freeze)) {
      if (m.sky && h.gear === 'umbrella') { log?.push({ t: 'note', id: h.id, text: 'umbrella!' }); continue; }
      if (hiddenFrom(s, h, u.x, u.y)) { log?.push({ t: 'note', id: h.id, text: 'can’t see it' }); continue; }
      if (h.cloak) { k = 2; reveal(s, h, log); }
      if (main && main[0] === x && main[1] === y && h.kind === 'mon' && !m.sky) {
        const i = h.frozen ? -1 : h.moves.findIndex((id, q) => CARDS[id]?.parry && usesLeft(h, q) > 0);
        if (i >= 0 && k === 1) { h.uses = { ...h.uses, [h.moves[i]]: (h.uses[h.moves[i]] || 0) + 1 }; log?.push({ t: 'parry', id: h.id, from: [x, y], to: [u.x, u.y], c: colour }); if (dmg) hurt(s, u, dmg, log, { c: colour }); safe.add(key(s, x, y)); continue; }
        const e = k === 1 && dodgeOf(s, h, m, u.x, u.y); if (e) { h.dodged = true; if (e.to) { const p = e.to, from = [h.x, h.y]; [h.x, h.y] = p; log?.push({ t: 'dodge', id: h.id, from, to: p }); moved.add(h); continue; } k = 2; log?.push({ t: 'shudder', id: h.id }); }
      }
    }
    hits.push([h, k]);
  }
  for (const b of walls) if (dmg || m.freeze) hitBarrier(s, b, Math.max(1, dmg), log);
  const cubes = new Set(hits.filter(([h]) => h.frozen || h.sp === 'iceblock').map(([h]) => h));
  for (const [h, k] of hits) if (m.heal && h.kind === 'mon' && h.team === u.team) heal(s, h, m.heal, log); else if (dmg) {
    hurt(s, h, (dmg + (CFG.match && colour && h.kind === 'mon' && COLOURS[colour].beats === MONS[h.sp].colour ? CFG.match : 0)) * k, log, { c: colour, pierce: m.pierce, crit: k > 1 });
    if (h.gear === 'collar' && !h.dead && gap(h, u.x, u.y) === 1 && !u.dead) hurt(s, u, 1, log);
  }
  for (const [h] of hits) { if (m.freeze && h.kind === 'mon' && !h.dead && !h.frozen && h.team !== u.team) { h.frozen = m.freeze; h.cower = false; log?.push({ t: 'freeze', id: h.id, n: m.freeze }); } if (m.startle && h.kind === 'mon' && !h.dead) vim(s, h, -2, log); }
  const held = new Set(hits.filter(([h]) => m.push && firm(s, h)).map(([h]) => h)); // gum holds even when the shove paints over it
  for (const [x, y] of tiles) if (!safe.has(key(s, x, y))) land(s, x, y, colour, log);
  for (const h of moved) pick(s, h, log);
  for (const [h] of hits.reverse()) { if (h.dead) continue; const [dx, dy] = pushDir || [Math.sign(h.x - u.x), Math.sign(h.y - u.y)]; if (cubes.has(h) && dmg) { if (h.frozen || h.sp === 'iceblock') skate(s, h, dx, dy, log); } else if (held.has(h)) log?.push({ t: 'firm', id: h.id }); else if (m.push && !h.frozen) shove(s, h, dx, dy, m.push, log); }
}
const move = (s, h, to, log, t = 'throw') => { log?.push({ t, id: h.id, from: [h.x, h.y], to }); [h.x, h.y] = to; };
function perform(s, u, m, x, y, log, pre = null) {
  const c = m.own ? MONS[u.sp].colour : m.colour || 0, hit = impact(s, u, m, x, y), aim = [x, y], [dx, dy] = dirTo(u, x, y); if (SHOTS.includes(m.shape)) { x = hit.x; y = hit.y; }
  log?.push({ t: 'use', id: u.id, name: m.name, shape: m.shape, sky: m.sky, c, to: [x, y], tiles: area(s, u, m, x, y), dir: [dx, dy] });
  switch (m.shape) {
    case 'self': if (m.heal) { heal(s, u, Math.max(1, m.heal + u.heals), log); u.heals += m.later || 0; } if (m.vim) vim(s, u, m.vim, log); if (m.mana) addMana(s, u.team, m.mana, log); break;
    case 'aid': { const h = at(s, x, y); if (!h) break; if (m.heal) heal(s, h, m.heal, log); if (m.vim) vim(s, h, m.vim, log); if (m.shield) shieldUp(s, h, m.shield, log); break; }
    case 'stance': u.stance = u.stance ? 0 : 1; log?.push({ t: 'note', id: u.id, text: `${MONS[u.sp].stances[u.stance]} stance` }); break;
    case 'goo': u.goo = c; log?.push({ t: 'note', id: u.id, text: 'trail on' }); break;
    case 'burrow': if (u.under) surface(s, u, log); else { u.under = true; log?.push({ t: 'dig', id: u.id }); } break;
    case 'find': { const i = nextItem(s); s.found++; u.bag = [...u.bag, i]; log?.push({ t: 'take', id: u.id, item: i, x: -1, y: -1 }); break; }
    case 'swap': { const h = at(s, x, y); if (!h) break; log?.push({ t: 'swap', a: u.id, b: h.id, pa: [u.x, u.y], pb: [h.x, h.y] }); h.x = u.x; h.y = u.y; u.x = x; u.y = y; pick(s, u, log); pick(s, h, log); break; }
    case 'call': { const h = at(s, x, y), l = RING.map(([a, b]) => [u.x + a, u.y + b]).filter(([a, b]) => freeAt(s, a, b)).sort((a, b) => gap(h, ...a) - gap(h, ...b)); if (h && l.length) { move(s, h, l[0], log); pick(s, h, log); } break; }
    case 'order': { const h = at(s, x, y); if (!h) break; const o = s.order.filter((q) => q !== h.id); if (m.side) o.push(h.id); else o.splice(s.turn + 1, 0, h.id); s.order = o; log?.push({ t: 'order', id: h.id }); break; }
    case 'barrier': { const T = area(s, u, m, x, y).map(([a, b]) => key(s, a, b)), join = s.barriers.filter((b) => b.tiles.some((k) => T.includes(k) || DIRS.some(([a, c2]) => { const X = k % s.n + a, Y = ((k / s.n) | 0) + c2; return inside(s, X, Y) && T.includes(key(s, X, Y)); }))), tiles = [...new Set([...T, ...join.flatMap((b) => b.tiles)])], hp = join.reduce((n, b) => n + b.hp, join.length ? 3 : 6); s.barriers = s.barriers.filter((b) => !join.includes(b)); s.barriers.push({ id: s.nextId++, hp, tiles }); log?.push({ t: 'wall', tiles: tiles.map((k) => [k % s.n, (k / s.n) | 0]), hp }); break; }
    case 'trap': { if (at(s, x, y)) { log?.push({ t: 'feel', x, y, id: u.id }); s.rolled++; break; } const could = targets(s.sim ? s : view(s, 1 - u.team), u, m); s.traps.push({ x, y, team: u.team }); log?.push({ t: 'trap', id: u.id, team: u.team, x, y, tiles: could }); break; }
    case 'spy': { const l = s.traps.filter((t) => gap(u, t.x, t.y) <= m.r); s.traps = s.traps.filter((t) => !l.includes(t)); if (l.length && !s.sim) s.rolled++; for (const t of l) log?.push({ t: 'found', x: t.x, y: t.y }); for (const h of monsOf(s, 1 - u.team)) if (h.cloak && gap(h, u.x, u.y) <= m.r) { s.rolled++; reveal(s, h, log); } break; }
    case 'build': case 'make': {
      let w = m.what, o = {}; if (at(s, x, y)) { log?.push({ t: 'feel', x, y, id: u.id }); s.rolled++; break; }
      if (m.shape === 'make') { w = nextCrate(s); s.made++; }
      const b = addThing(s, w, THINGS[w].colour ? u.team : -1, x, y, o); u.built++; log?.push({ t: 'build', id: b.id, sp: w, x, y, team: b.team }); if (THINGS[w].colour) land(s, x, y, c, log); break;
    }
    case 'leap': case 'hop': case 'blink': { if (at(s, x, y)) { log?.push({ t: 'feel', x, y, id: u.id }); s.rolled++; break; } move(s, u, [x, y], log, m.shape === 'blink' ? 'blink' : 'leap'); pick(s, u, log); land(s, x, y, c, log); if (m.dmg && !u.dead) strike(s, u, m, area(s, u, m, x, y), 0, log); break; }
    case 'pull': { const l = scan(s, u, dx, dy, m.r), e = l[l.length - 1], h = e?.[2]; if (!h) break; [x, y] = [h.x, h.y]; const b = barrierAt(s, x, y); if (b && b !== barrierAt(s, u.x, u.y)) { hitBarrier(s, b, Math.max(1, power(u, m)), log); break; } if (hiddenFrom(s, h, u.x, u.y)) { log?.push({ t: 'note', id: h.id, text: 'can’t see it' }); break; } if (m.dmg) { const k = h.cloak ? 2 : 1; reveal(s, h, log); hurt(s, h, power(u, m) * k, log, { c, crit: k > 1 }); } const stuck = firm(s, h) || h.sp === 'rock' || h.sp === 'steel' || h.sp === 'tree' || h.sp === 'chest' || h.sp === 'vending'; land(s, x, y, c, log); if (!h.dead) { if (stuck) log?.push({ t: 'firm', id: h.id }); else if (l.length > 1) { move(s, h, [u.x + dx, u.y + dy], log, 'push'); pick(s, h, log); } } break; }
    case 'flip': case 'hurl': case 'step': {
      const h = at(s, x, y); if (!h) break; const b = barrierAt(s, x, y); if (b && b !== barrierAt(s, u.x, u.y)) { hitBarrier(s, b, Math.max(1, power(u, m)), log); break; } reveal(s, h, log);
      if (m.shape === 'step') { hurt(s, h, power(u, m), log); if (!h.dead) shove(s, h, dx, dy, 1, log); if (!at(s, x, y) && !u.dead) { move(s, u, [x, y], log, 'push'); pick(s, u, log); } break; }
      const to = m.shape === 'flip' ? [u.x - dx, u.y - dy] : hurlTo(s, u, dx, dy, m.r); if (!to || at(s, ...to)) break; move(s, h, to, log); hurt(s, h, power(u, m), log); if (!h.dead) { if (h.frozen) break; if (slippery(s, h)) shove(s, h, ...(m.shape === 'flip' ? [-dx, -dy] : [dx, dy]), 1, log); else pick(s, h, log); } break;
    }
    case 'fling': { const item = u.bag[0]; u.bag = u.bag.slice(1); if (hit.barrier) hitBarrier(s, hit.barrier, power(u, m), log); else strike(s, u, m, [[x, y]], 0, log, null, power(u, m), [x, y]); const p = !hit.barrier && at(s, x, y)?.kind !== 'thing' && !s.items.some((i) => i.x === x && i.y === y) ? [x, y] : freeNear(s, x, y); if (p) { s.items.push({ x: p[0], y: p[1], item }); log?.push({ t: 'drop', x: p[0], y: p[1], item }); } break; }
    case 'suplex': {
      const g = at(s, ...pre); if (!g) break; const b = barrierAt(s, ...pre); if (b && b !== barrierAt(s, u.x, u.y)) { hitBarrier(s, b, power(u, m), log); break; } reveal(s, g, log);
      g.under = true; const w = impact(s, u, m, ...aim); g.under = false; [x, y] = [w.x, w.y]; if (g.x === x && g.y === y) break; const h = at(s, x, y), d = [Math.sign(x - u.x), Math.sign(y - u.y)]; if (Math.abs(x - u.x) > Math.abs(y - u.y)) d[1] = 0; else d[0] = 0;
      if (w.barrier) hitBarrier(s, w.barrier, power(u, m), log); else if (h) { const k = h.cloak ? 2 : 1; reveal(s, h, log); hurt(s, h, power(u, m) * k, log, { crit: k > 1 }); if (!h.dead) shove(s, h, ...d, 1, log); }
      const to = freeAt(s, x, y) ? [x, y] : freeNear(s, x, y); if (to) move(s, g, to, log); hurt(s, g, h ? power(u, m) : 1, log); pick(s, g, log); break;
    }
    case 'dash': {
      const l = scan(s, u, dx, dy, m.r), want = gap(u, x, y), path = [[u.x, u.y]]; let h = null; for (const [a, b, o] of l) { if (o) { if (path.length <= want) h = o; break; } if (path.length > want) break; path.push([a, b]); } const n = path.length - 1, end = path[n];
      log?.push({ t: 'dash', id: u.id, path, hit: h ? [h.x, h.y] : null }); [u.x, u.y] = end; if (m.trail) for (const [a, b] of path) land(s, a, b, c, log); else if (!h) land(s, u.x, u.y, c, log);
      if (!u.dead) for (const [a, b] of path.slice(1)) { u.x = a; u.y = b; if (pick(s, u, log)) break; if (u.dead) break; } if (!u.dead) [u.x, u.y] = end;
      if (h && !h.dead && !u.dead) strike(s, u, m, [[h.x, h.y]], c, log, [dx, dy], power(u, m, m.dmg + (m.run ? Math.floor(n / 2) : 0))); break;
    }
    default: if (hit.barrier) { hitBarrier(s, hit.barrier, Math.max(1, power(u, m)), log); break; } strike(s, u, m, area(s, u, m, x, y), c, log, m.shape === 'lob' || m.shape === 'ring' ? null : [dx, dy], power(u, m), SHOTS.includes(m.shape) ? [x, y] : null);
  }
}
const attacks = (m) => m.dmg > 0 && m.shape !== 'burrow';
export function useMove(s, i, x, y, log, pre = null) {
  const u = unit(s, s.active), m = movesOf(u, s)[i], c = costOf(s, u, i); if (isSpell(m)) { s.mana[u.team] -= c; log?.push({ t: 'mana', mana: s.mana.slice() }); } else u.vim -= c; u.used = u.used.slice(); u.used[i]++;
  const id = u.moves[i]; if (CARDS[id]?.uses) u.uses = { ...u.uses, [id]: (u.uses[id] || 0) + 1 };
  if (u.frozen) { log?.push({ t: 'use', id: u.id, name: m.name, shape: 'self', c: 0, to: [u.x, u.y], tiles: [], dir: [0, 0] }); hurt(s, u, Math.max(1, m.dmg), log, { c: m.colour }); return; }
  reveal(s, u, log); perform(s, u, m, x, y, log, pre); if (u.gear === 'pWhite' && attacks(m) && !u.dead) hurt(s, u, 999, log, { raw: true });
}
export function useItem(s, k, x, y, log) { const u = unit(s, s.active), m = ITEMS[u.bag[k]]; u.bag = u.bag.filter((_, i) => i !== k); reveal(s, u, log); perform(s, u, m, x, y, log); if (!u.dead) pick(s, u, log); }
export const cowerCost = (u) => Math.ceil(MONS[u.sp].vim * CFG.coward) + u.streak * Math.ceil(MONS[u.sp].vim * 0.5);
export const canCower = (u) => !u.under && !u.frozen && cowerCost(u) <= u.vim;
export function cower(s, log) { const u = unit(s, s.active); u.vim -= cowerCost(u); u.cower = true; u.streak++; log?.push({ t: 'cower', id: u.id }); endTurn(s, log, true); }
export const canBuy = (s, u, x, y) => at(s, x, y)?.sp === 'vending' && gap(u, x, y) === 1 && u.vim >= 3 && u.bag.length < bagSize(u) && !u.under && !u.frozen;

// ---------- one door for players, the computer and replays
const has = (l, x, y) => !!l && l.some(([a, b]) => a === x && b === y);
export function act(s, a, log) {
  if (s.over) return false; if (a.t === 'pickMon') { activate(s, a.id, log); return true; }
  const u = unit(s, s.active), id = s.active; if (!u) return false; const v = a.t === 'move' || a.t === 'item' ? (s.sim ? s : view(s, u.team)) : null;
  if (a.t === 'end') { endTurn(s, log); return true; }
  if (a.t === 'cower') { if (!canCower(u)) return false; cower(s, log); return true; }
  if (a.t === 'walk') { if (!walk(s, a.x, a.y, log)) return false; }
  else if (a.t === 'buy') { if (!canBuy(s, u, a.x, a.y)) return false; u.vim -= 3; const i = nextItem(s); s.found++; u.bag = [...u.bag, i]; log?.push({ t: 'take', id: u.id, item: i, x: -1, y: -1 }); }
  else if (a.t === 'move') { const m = movesOf(u, v)[a.i], w = unit(v, u.id); if (!canUse(v, w, a.i) || !has(targets(v, w, m, a.pre), a.x, a.y) || (firstPicks(v, w, m) && !u.frozen && !has(firstPicks(v, w, m), ...(a.pre || [-1, -1])))) return false; useMove(s, a.i, a.x, a.y, log, a.pre); }
  else if (a.t === 'item') { if (!u.bag[a.k] || u.frozen || u.under || (u.gear === 'pPink' && ITEMS[u.bag[a.k]].dmg) || !has(targets(v, unit(v, u.id), ITEMS[u.bag[a.k]]), a.x, a.y)) return false; useItem(s, a.k, a.x, a.y, log); }
  if (u.dead && !s.over && s.active === id) endTurn(s, log);
  return true;
}
