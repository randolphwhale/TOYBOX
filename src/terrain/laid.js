// Pieces that are drawn as a line and can lie on the land as a carpet: a fence round a garden, over a hill or right round a planetoid.
// Any piece takes part by saying so. Everything else (drawing, handles, the land changing or going, planets, play) is looked after for it.
//
//   def.drawn = {
//     mesh(part, laid, { home, kit }) -> Object3D | null       its picture, in the piece's own frame: home(p, n) -> [p, n] takes a place there
//     solids(part, laid, { home, scale }) -> [collider descriptions]
//   }
//   and the props: pts [[x, y, z]], closed, lay 'free' | 'carpet', nodes [{ sharp }] (see lineProps)
//
//   laid.points(gap, { corners }) -> [{ p, u, t, l, s, run, node? } | { gone: true }]   places at even distances, measured on the ground. The gap
//       gives a little, so that a whole number fits. u: up, as gravity has it there (plumb on a hillside, away from the middle of a planetoid),
//       t: onward and level, l: to the left, d: onward along the slope, n: the way the ground itself faces, s: metres so far. gone: a break, where
//       there is no land; what stands before it and after it is not joined. corners: every drawn point gets a place of its own (node: its number),
//       and the distances are evened out between those. Sharp corners always do. A closed line ends with its first place again (closing: true).
//   laid.at(s) -> { p, u, t, l } | null    laid.long, laid.closed, laid.carpet, laid.gaps (true: some land is missing)
//   solidOf(tris, home, flags) -> collider description     any closed body, given as its triangles in level metres, leaning any way (slabBetween makes one)
//   laidAlone(part) -> laid     without a level: for the piece's own buildMesh, colliders and size
//   layDrawn(parts, { defOf, roots, planets, fate, skip }) -> [{ part, def, laid }]     the carpets of a level (terrain/roads.js calls it)
import { START, add, columnOf, cross, dot, len, mul, norm, sub, cleanPts, fineLine } from './road.js';
import { groundUnder } from './carpet.js';

export const isDrawn = (def) => !!def?.drawn;
export const isCarpet = (p, def) => !!def?.drawn && p?.props?.lay === 'carpet';
export const lineProps = (pts = START, lay = 'carpet') => ({
  pts: { type: 'points', hidden: true, default: pts }, nodes: { type: 'nodes', hidden: true, default: [] }, closed: { type: 'bool', hidden: true, default: false },
  lay: { type: 'select', label: 'Lies', options: [{ value: 'carpet', label: 'On the land' }, { value: 'free', label: 'Free in the air' }], default: lay, tip: 'On the land: it follows the land under it, up and down, and fits itself again when the land changes. Free: it runs through its points, wherever they are.' },
});
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], scaleOf = (p) => [0, 1, 2].map((k) => Math.abs(p?.scale?.[k]) || 1), FINE = 0.24;

export class Laid {
  // place: from the piece's metres to the level's. seat(p, near) -> { p, u } | null: the ground there. mid: see fineLine
  constructor(props = {}, { scale = [1, 1, 1], place = (p) => p, seat = null, mid = null } = {}) {
    let pts = cleanPts(props.pts); if (pts.length < 2) pts = START; const own = pts.map((_, i) => props.nodes?.[i] || {}), list = [], ids = [];
    pts.forEach((p, i) => { const q = place([p[0] * scale[0], p[1] * scale[1], p[2] * scale[2]]); if (!list.length || len(sub(q, list.at(-1))) > 0.02) { list.push(q); ids.push(i); } }); if (list.length > 2 && props.closed && len(sub(list[0], list.at(-1))) < 0.02) { list.pop(); ids.pop(); }
    if (list.length < 2) { list.length = ids.length = 0; START.forEach((p, i) => { list.push(place(p)); ids.push(i); }); }
    this.closed = !!props.closed && list.length > 2; this.carpet = !!seat; const sharp = ids.map((i) => own[i]?.sharp === true), { P, S, nodeS } = fineLine(list, this.closed, null, null, { sharp, mid });
    // ---- the line in fine steps, set down on the ground
    const Q = this.fine = []; let k = 0, last = null; const n = this.closed ? list.length : list.length - 1;
    for (let i = 0; i <= n; i++) { const from = nodeS[i], to = nodeS[i + 1]; const steps = i < n ? Math.max(1, Math.ceil((to - from) / FINE)) : 1; for (let j = 0; j < steps; j++) { const s = i < n ? from + (to - from) * j / steps : from; while (k < S.length - 2 && S[k + 1] <= s) k++; const p = mix(P[k], P[k + 1], Math.min(1, Math.max(0, (s - S[k]) / Math.max(1e-9, S[k + 1] - S[k]))));
      const g = seat ? seat(p, last) : { p, u: [0, 1, 0] }, m = i % list.length; Q.push({ p: g?.p || p, u: g?.u || null, n: g?.n || g?.u || null, gone: !g, node: j ? undefined : ids[m], sharp: !j && !!sharp[m] && (this.closed || i > 0 && i < n) }); last = g; } }
    let s = 0; Q.forEach((q, i) => { const o = Q[i - 1]; q.cut = !!o && !o.gone && !q.gone && len(sub(q.p, o.p)) > 1.2 && Math.abs(dot(sub(q.p, o.p), q.u)) > 1; if (o && !q.cut) s += len(sub(q.p, o.p)); q.s = s; }); this.long = s; this.gaps = Q.some((q) => q.gone || q.cut); // (cut: over the edge of a cliff)
    this.upright = !seat;
  }
  // one stretch without a break: [first, last] numbers in this.fine
  get runs() { return this._runs ||= ((all) => { const whole = all.filter(([a, b]) => this.fine[b].s - this.fine[a].s > 1.2); return whole.length ? whole : all; })((() => { // (a hand's breadth left over beside a slope would be a lone post)
    const out = []; let a = -1; this.fine.forEach((q, i) => { if (q.gone) { if (a >= 0 && i - a > 1) out.push([a, i - 1]); a = -1; } else if (a < 0) a = i; else if (q.cut) { if (i - a > 1) out.push([a, i - 1]); a = i; } }); if (a >= 0 && this.fine.length - a > 1) out.push([a, this.fine.length - 1]); return out; })()); }
  frame(p, u, t) { u = this.upright ? norm([0 - t[0] * t[1], Math.max(1e-3, 1 - t[1] * t[1]), 0 - t[2] * t[1]]) : u; const l = norm(cross(u, t)); return { p, u, t: norm(cross(l, u)), l, d: t }; }
  spot(s, [a, b], from = a, to = b) { // within a run; the direction doesn't look past `from` and `to`, where a sharp corner is
    const Q = this.fine; let x = from, y = to; while (y - x > 1) { const m = (x + y) >> 1; if (Q[m].s <= s) x = m; else y = m; } const f = Q[x], g = Q[y], k = g.s - f.s > 1e-9 ? Math.min(1, Math.max(0, (s - f.s) / (g.s - f.s))) : 0, whole = this.closed && a === 0 && b === Q.length - 1;
    const c = whole && from === a && x - 1 < a && !Q[a].sharp ? Q[b - 1] : Q[Math.max(from, x - 1)], d = whole && to === b && y + 1 > b && !Q[a].sharp ? Q[1] : Q[Math.min(to, y + 1)], t = norm(add(norm(sub(g.p, f.p)), c === f && d === g ? [0, 0, 0] : mul(norm(sub(d.p, c === Q[b - 1] && x === a ? f.p : c.p)), 0.5)));
    return { ...this.frame(mix(f.p, g.p, k), norm(mix(f.u, g.u, k)), t), n: norm(mix(f.n, g.n, k)), s };
  }
  at(s) { const r = this.runs.find(([a, b]) => s >= this.fine[a].s - 1e-6 && s <= this.fine[b].s + 1e-6); return r ? this.spot(s, r) : null; }
  points(gap = 1, { corners = false } = {}) {
    const Q = this.fine, out = []; gap = Math.max(0.05, +gap || 1); this.runs.forEach((run, r) => {
      const [a, b] = run, stops = [a]; if (r || a) out.push({ gone: true }); for (let i = a + 1; i < b; i++) if (Q[i].node !== undefined && (corners || Q[i].sharp)) stops.push(i); stops.push(b); const whole = this.closed && a === 0 && b === Q.length - 1;
      for (let j = 1; j < stops.length; j++) { const x = stops[j - 1], y = stops[j], d = Q[y].s - Q[x].s, n = Math.max(1, Math.round(d / gap)); for (let i = j > 1 ? 1 : 0; i <= n; i++) {
        const q = this.spot(Q[x].s + d * i / n, run, x, y); q.run = r; if (!i || i === n) { const e = Q[i ? y : x]; if (e.node !== undefined) q.node = e.node; if (e.sharp && (i ? j < stops.length - 1 || whole : whole)) { const w = i ? stops[j + 1] ?? null : null, on = this.spot(e.s, run, i ? (w === null ? a : y) : x, i ? (w === null ? stops[1] : w) : stops[1]), back = i ? q : this.spot(Q[b].s, run, stops[stops.length - 2], b); // at a corner: what stands there looks between the two ways
          q.before = back.t; q.after = on.t; const t = add(back.t, on.t); if (len(t) > 0.05) Object.assign(q, this.frame(q.p, q.u, norm(t))); } }
        if (whole && j === stops.length - 1 && i === n) q.closing = true; out.push(q); } } }); if (this.fine.at(-1).gone) out.push({ gone: true }); return out;
  }
}
const kept = new Map(); // the last few: the editor asks for the model, the hitbox and the size of one piece in turn
export function laidAlone(part) { const p = part?.props || {}, scale = scaleOf(part), id = JSON.stringify([p.pts, p.closed, p.nodes, scale]); let l = kept.get(id); if (!l) { kept.set(id, l = new Laid(p, { scale })); if (kept.size > 24) kept.delete(kept.keys().next().value); } return l; }

// Between two places whose ways up differ a lot the straight line would go through the planet: this gives one on its surface in between
export const roundPlanet = (planets, ground) => (planets ? (a, b) => { const u = planets(a), v = planets(b), k = dot(u, v); if (k > 0.3) return null; let m = mix(a, b, 0.5); if (k < -0.98) m = add(m, mul(norm(cross(u, Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), len(sub(b, a)) * 0.5)); return ground.seat(m)?.p || null; } : null);
export function layDrawn(parts, { defOf, roots, planets = null, skip = null, placeOf }) {
  const mine = parts.filter((p) => isCarpet(p, defOf(p)) && !skip?.(p)).map((part) => ({ part, def: defOf(part), scale: scaleOf(part), place: placeOf(part) })); if (!mine.length) return [];
  const lines = mine.map((r) => { const l = new Laid(r.part.props, r); return { at: l.fine.map((q, i) => ({ p: q.p, h: 0.3, t: norm(sub(l.fine[Math.min(l.fine.length - 1, i + 1)].p, l.fine[Math.max(0, i - 1)].p)) })).filter((_, i) => i % 6 === 0 || i === l.fine.length - 1) }; }), ground = groundUnder(roots(), lines, { upAt: planets }); // (only the land near to them)
  for (const r of mine) r.laid = new Laid(r.part.props, { ...r, seat: (p, near) => ground.seat(p, near && dot(near.u, planets ? planets(p) : near.u) > 0.5 ? mixUp(p, near) : p), mid: roundPlanet(planets, ground) }); return mine;
}
// Going on along the ground it already lies on, and not up onto a bridge over it: from where it lay last, but never far from where it was drawn
const mixUp = (p, near) => { const y = dot(sub(near.p, p), near.u); return Math.abs(y) > 24 ? p : add(p, mul(near.u, y)); };

// ---- what is solid. A collider stands upright, so a body that leans (a fence on a hillside or under a planetoid) is given as its own shape
export function solidOf(tris, home = (p, n) => [p, n], flags = { solid: true }) {
  const up = [0, 1, 0], seen = new Map(), to = (p) => { let q = seen.get(p); if (!q) seen.set(p, q = home(p, up)[0]); return q; }, T = tris.map((t) => t.map(to)), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (const p of seen.values()) for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; }
  const h = Math.max(0.01, max[1] - min[1]), w = Math.max(0.01, max[0] - min[0]), l = Math.max(0.01, max[2] - min[2]), at = columnOf({ tris: T, min, max }), mx = (min[0] + max[0]) / 2, mz = (min[2] + max[2]) / 2;
  const ask = (i, none) => (u, v) => { const c = at(mx + u * w / 2, mz + v * l / 2); return c ? (c[i] - min[1]) / h : none; }; return { shape: 'surface', offset: [mx, min[1], mz], half: [w / 2, l / 2], h, top: ask(1, -1e6), bottom: ask(0, 1e6), flags };
}
// The body between two places a and b of laid.points: thick metres through, from low to high along the ground's up
export function slabBetween(a, b, { thick = 0.2, low = -0.1, high = 1 } = {}) {
  const four = (q) => [[-1, low], [1, low], [1, high], [-1, high]].map(([x, y]) => add(q.p, add(mul(q.l, x * thick / 2), mul(q.u, y)))), A = four(a), B = four(b), t = [[A[0], A[1], A[2]], [A[0], A[2], A[3]], [B[0], B[1], B[2]], [B[0], B[2], B[3]]]; for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; t.push([A[k], B[k], B[m]], [A[k], B[m], A[m]]); } return t;
}
