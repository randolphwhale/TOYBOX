// SUM MONS prototype: the computer player. It tries whole turns (walk, hit, walk, hit...) on copies of the board and keeps the best few.
import { MONS, ITEMS } from './data.js';
import { clone, view, unit, movesOf, canUse, targets, firstPicks, reach, walk, useMove, useItem, cowerCost, canCower, bagSize, waiting, activate, atHome, at } from './rules.js';

const WORTH = { campfire: 2, sprout: 2, seedling: 2.6, castle: 1.4, rod: 2, lantern: 1.8, snowman: 1.6, gumjar: 1.8, tree: 0, chest: 0, steel: 0, iceblock: 0, oil: 0, vending: 0, rock: 0, crate: 0 };
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
// how good a board is for `team`. me: the creature whose turn it is (its safety matters most, as it cannot move again)
export function score(s, team, me, w) {
  if (s.over) return s.over.winner === team ? 1000 : s.over.winner < 0 ? 0 : -1000;
  let v = (s.mana[team] - s.mana[1 - team]) * 0.18; for (const t of s.traps) if (t.team === team) v += 0.9; for (const b of s.barriers) for (const u of s.units) if (u.kind === 'mon' && !u.dead && b.tiles.includes(u.y * s.n + u.x)) v += (u.team === team ? 1.1 : -1.1) * Math.min(1, b.hp / 5); const mine = [], theirs = [];
  for (const u of s.units) {
    if (u.dead) continue;
    if (u.kind === 'thing') { if (u.team >= 0) v += (u.team === team ? 1 : -1) * WORTH[u.sp] * (0.5 + 0.5 * u.hp / u.max) * nearMid(s, u, team); continue; }
    const d = MONS[u.sp], sign = u.team === team ? 1 : -1; (sign > 0 ? mine : theirs).push(u);
    v += sign * (7 + u.hp * 1.0 + Math.min(u.shield, 4) * 0.4 + Math.min(u.vim, d.vim * 1.5) * 0.22 + u.bag.length * 0.7 + (u.frozen ? -1.5 - u.frozen * 0.3 : 0) + (u.atk + u.def) * 1.2 + (u.cloak ? 1.5 : 0) + (atHome(s, u) ? 0.5 : 0));
    // standing on ground the other side can burst
  }
  if (me && !me.dead) {
    let near = 99, danger = 0;
    for (const e of theirs) { const d = dist(e, me); near = Math.min(near, d); const threat = MONS[e.sp].vim + e.vim * 0.5 + 1.5 - d; if (threat > 0) danger += Math.min(3, 1 + threat * 0.3); }
    if (me.cower) danger = Math.max(0, danger - MONS[me.sp].cower * 0.8);
    v -= Math.min(danger, me.hp) * w.fear * (me.hp <= danger ? 1.7 : 1);
    const want = MONS[me.sp].role === 'back' ? 3 : 1; v -= Math.max(0, near - want) * w.hunt;
    for (const i of s.items) if (i.star == null ? me.bag.length < bagSize(me) : i.star === team) v -= Math.min(6, dist(i, me)) * 0.08;
    for (const y of s.symbols) v -= Math.min(6, dist(y, me)) * 0.06;
    if (s.gift && me.bag.length < bagSize(me)) v -= Math.min(6, dist(s.gift, me)) * 0.05;
  }
  return v;
}
const nearMid = (s, u, team) => { let k = 0.5; for (const m of s.units) if (m.kind === 'mon' && !m.dead && (u.sp === 'seedling' || u.sp === 'campfire' ? m.team !== u.team : m.team === u.team) && dist(m, u) <= (u.sp === 'seedling' ? 4 : 2)) k += 0.25; return Math.min(1.25, k); };

function options(s, u, afterWalk) { // every single thing it could do now
  const o = [];
  if (!afterWalk) for (const [k, e] of reach(s, u)) if (!e.pass) o.push({ t: 'walk', x: k % s.n, y: (k / s.n) | 0 });
  movesOf(u, s).forEach((m, i) => {
    if (!canUse(s, u, i)) return; const pre = u.frozen ? null : firstPicks(s, u, m);
    if (pre) { for (const p of pre) for (const [x, y] of targets(s, u, m, p)) { const h = at(s, x, y); if (h?.kind === 'mon' && h.team !== u.team) o.push({ t: 'move', i, x, y, pre: p }); } return; }
    for (const [x, y] of targets(s, u, m)) if (u.frozen || worthIt(s, u, m, x, y)) o.push({ t: 'move', i, x, y });
  });
  if (!u.frozen && !u.under) u.bag.forEach((id, k) => { const m = ITEMS[id]; if (u.bag.indexOf(id) !== k || (u.gear === 'pPink' && m.dmg) || (m.heal && u.hp > u.max - Math.min(4, m.heal))) return; for (const [x, y] of targets(s, u, m)) if (worthIt(s, u, m, x, y)) o.push({ t: 'item', k, x, y }); });
  return o;
}
function worthIt(s, u, m, x, y) { // skip throws into nowhere: something must stand on or beside the tile, or have ground to burst
  if (m.shape === 'trap') return s.units.some((h) => !h.dead && h.kind === 'mon' && h.team !== u.team && Math.abs(h.x - x) + Math.abs(h.y - y) < 4) && (x + y) % 2 === 0;
  if (m.shape !== 'lob' && m.shape !== 'fling') return true; if (m.colour && s.ground[y * s.n + x]) return true;
  for (const h of s.units) if (!h.dead && h.kind === 'mon' && Math.abs(h.x - x) + Math.abs(h.y - y) <= (m.plus || m.square ? 1 : 0)) return true; return false;
}
const apply = (s, a) => { if (a.t === 'walk') walk(s, a.x, a.y, null); else if (a.t === 'move') useMove(s, a.i, a.x, a.y, null, a.pre); else useItem(s, a.k, a.x, a.y, null); };
export const LEVELS = { gentle: { beam: 3, depth: 2, fear: 0.2, hunt: 0.5, noise: 3 }, fair: { beam: 6, depth: 3, fear: 0.4, hunt: 0.45, noise: 0.8 }, sharp: { beam: 14, depth: 5, fear: 0.45, hunt: 0.45, noise: 0 } };
export function plan(real, level = 'sharp', rand = Math.random) {
  const w = LEVELS[level], id = real.active, team = unit(real, id).team, s0 = view(real, team);
  const val = (s) => score(s, team, unit(s, id), w) + (w.noise ? (rand() - 0.5) * w.noise : 0);
  const finish = (n) => { // stop here, or cower
    const u = unit(n.s, id); let best = { v: n.v, acts: [...n.acts, { t: 'end' }] };
    if (!u.dead && !n.s.over && canCower(u)) { const k = clone(n.s), c = unit(k, id); c.vim -= cowerCost(c); c.cower = true; const v = val(k); if (v > best.v) best = { v, acts: [...n.acts, { t: 'cower' }] }; }
    return best;
  };
  let front = [{ s: s0, acts: [], v: val(s0) }], best = finish(front[0]);
  for (let d = 0; d < w.depth && front.length; d++) {
    const next = [], seen = new Set();
    for (const n of front) {
      const u = unit(n.s, id); if (u.dead || n.s.over) continue; const last = n.acts[n.acts.length - 1];
      for (const a of options(n.s, u, last?.t === 'walk')) {
        const s = clone(n.s); apply(s, a); const c = { s, acts: [...n.acts, a], v: val(s) };
        // a walk is judged by what it opens up: keep walks alongside the hits, on their own quota
        c.walk = a.t === 'walk'; const me = unit(s, id), key = `${me.x},${me.y},${me.vim},${c.v.toFixed(2)}`; if (seen.has(key)) continue; seen.add(key); next.push(c);
        const f = finish(c); if (f.v > best.v + 1e-6) best = f;
      }
    }
    // for walks, peek one hit ahead so good shooting spots survive the cut
    for (const c of next) { c.k = c.v; if (c.walk) { const u = unit(c.s, id); if (!u.dead && !c.s.over && (d === 0 || u.vim >= 2)) for (const a of options(c.s, u, true)) { const s = clone(c.s); apply(s, a); const v = val(s); if (v > c.k) c.k = v; } } }
    next.sort((a, b) => b.k - a.k); front = next.slice(0, w.beam);
  }
  return best;
}
// "you choose" battles: which creature should go?
export function choose(s, level, rand) {
  let best = null; const w = LEVELS[level], quick = level === 'sharp' ? 'fair' : level;
  for (const u of waiting(s, s.side)) { const k = view(s, s.side); activate(k, u.id, null); const base = score(k, u.team, unit(k, u.id), w), p = plan(k, quick, rand), v = p.v - base; if (!best || v > best.v) best = { v, id: u.id }; }
  return best.id;
}
