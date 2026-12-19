// W3-06 Shelf Scuffle AI (design 2.13). Three tiers, all deterministic (the duel's own seeded RNG; ties broken by action order).
//   1 Tinkerer: greedy, one card at a time, prefers the biggest card it can afford; never Nudges.
//   2 Regular : beam search over this turn's play orders (beam 24, depth 5) scored after its own Scuffle + Tidy.
//   3 Shark   : beam 32, depth 6, also scores the opponent's best counter-Scuffle and spots lethal.
// API: think(S, tier = 2, {budgetMs}) -> [actions] for the active player (ends with {type:'end'}); evaluate(S, side) -> number.
import { legal, apply, clone, simulateEnd, effPow, effHp, isHidden, costOf } from './engine.js';
import { getCard } from './gen.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const KW_VALUE = { guard: 1.2, armour: 1.5, bubble: 1.2, floaty: 1.4, zap: 1.2, prickly: 0.8, freeze: 1.3, trample: 0.6, sweep: 1.5, shove: 1, drain: 1, cheer: 1, grow: 1.4, haunt: 1, lucky: 0.6, hidden: 0.6, anchored: 0.4, mirror: 0.6, laststand: 0.5, teamup: 0.6, bank: 0.5, smash: 0.4, pierce: 0.6, reach: 0.4, sticky: 0.4, soak: 0.5, scorch: 0.6 };
function toyValue(S, side, s) {
  const t = S.p[side].shelf[s]; if (!t) return 0;
  let v = effPow(S, side, s) * 1.6 + effHp(S, side, s) * 1.1;
  for (const k in t.kw) v += (KW_VALUE[k] || 0.3) * (typeof t.kw[k] === 'number' ? Math.min(3, t.kw[k] || 1) : 1);
  if (t.sp) v += 4;
  if (t.frozen) v -= effPow(S, side, s) * 0.8;
  if (t.burning) v -= t.burning * 0.6;
  if (t.bubble) v += 1;
  const w = S.p[side].shelf.length; if ((s === 0 || s === w - 1) && !t.kw.anchored) v -= 0.4; // edge danger
  return v;
}
export function evaluate(S, side) {
  if (S.phase === 'over') return S.winner === side ? 1e6 : -1e6;
  const me = S.p[side], op = S.p[1 - side], w = me.shelf.length;
  let v = (me.box - op.box) * 2.6 + (me.box <= 6 ? (me.box - 6) * 2.5 : 0) - (op.box <= 6 ? (op.box - 6) * 2.5 : 0);
  for (let s = 0; s < w; s++) { v += toyValue(S, side, s); v -= toyValue(S, 1 - side, s); }
  // threats: enemy Toys with open lanes into my Toybox next turn, mine into theirs
  for (let s = 0; s < w; s++) {
    const a = op.shelf[s]; if (a && !me.shelf[s]) v -= effPow(S, 1 - side, s) * 1.2 * (me.gad[s]?.g.kind === 'wall' ? 0.4 : 1);
    const b = me.shelf[s]; if (b && !op.shelf[s]) v += effPow(S, side, s) * 0.8;
  }
  v += me.hand.length * 0.9 - op.hand.length * 0.6;
  for (let s = 0; s < w; s++) { if (me.gad[s]) v += 1.5 + (me.gad[s].n || 0) * 0.3; if (op.gad[s]) v -= 1.5 + (op.gad[s].n || 0) * 0.3; }
  v += me.carry * 0.8;
  return v;
}
const playOnly = (acts) => acts.filter((a) => a.type === 'play' || a.type === 'nudge');
function scoreLeaf(S, side, tier) {
  const E = simulateEnd(S);
  let v = evaluate(E, side);
  if (tier >= 3 && E.phase !== 'over') {
    // the opponent's counter-Scuffle with every Toy un-Boxed (worst case for us)
    const C = clone(E); C.active = 1 - side; for (const t of C.p[1 - side].shelf) if (t) t.boxed = false;
    const R = simulateEnd(C); v = v * 0.6 + evaluate(R, side) * 0.4;
  }
  return v;
}
function greedy(S) {
  const side = S.active, out = []; let C = clone(S);
  for (let guard = 0; guard < 12 && C.phase === 'play'; guard++) {
    const acts = legal(C).filter((a) => a.type === 'play');
    if (!acts.length) break;
    let best = null, bv = -Infinity; const base = scoreLeaf(C, side, 1);
    for (const a of acts) {
      const D = clone(C); const c = getCard(D.p[side].hand[a.i]?.id); const k = costOf(D, side, a.i); apply(D, a);
      const v = scoreLeaf(D, side, 1) + k * 0.6 + (c?.type === 'toy' ? 0.5 : 0);
      if (v > bv) { bv = v; best = a; }
    }
    if (!best || bv < base - 0.5) break;
    out.push(best); apply(C, best);
  }
  out.push({ type: 'end' });
  return out;
}
function beam(S, width, depth, tier, budgetMs) {
  const side = S.active, t0 = now();
  let frontier = [{ S: clone(S), seq: [], v: scoreLeaf(S, side, tier) }];
  let best = frontier[0];
  for (let d = 0; d < depth; d++) {
    const next = [];
    for (const node of frontier) {
      if (node.S.phase !== 'play') continue;
      for (const a of playOnly(legal(node.S))) {
        if (a.type === 'nudge' && node.seq.some((x) => x.type === 'nudge')) continue;
        const D = clone(node.S); apply(D, a);
        const v = D.phase === 'over' ? (D.winner === side ? 1e6 : -1e6) : scoreLeaf(D, side, tier);
        next.push({ S: D, seq: node.seq.concat([a]), v });
        if (now() - t0 > budgetMs) break;
      }
      if (now() - t0 > budgetMs) break;
    }
    if (!next.length) break;
    next.sort((a, b) => b.v - a.v);
    // keep distinct boards only (different orders reaching the same state)
    const seen = new Set(); frontier = [];
    for (const n of next) { const key = n.v.toFixed(3) + '|' + n.S.p[side].hand.length; if (seen.has(key)) continue; seen.add(key); frontier.push(n); if (frontier.length >= width) break; }
    if (frontier[0].v > best.v) best = frontier[0];
    if (best.v >= 1e6 || now() - t0 > budgetMs) break;
  }
  return best.seq.concat([{ type: 'end' }]);
}
export function think(S, tier = 2, o = {}) {
  if (S.phase !== 'play') return [];
  const budget = o.budgetMs ?? (tier >= 3 ? 260 : 160);
  if (tier <= 1) return greedy(S);
  if (tier === 2) return beam(S, 24, 5, 2, budget);
  return beam(S, 32, 6, 3, budget);
}
