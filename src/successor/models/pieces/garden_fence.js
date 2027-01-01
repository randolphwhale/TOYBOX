// The Fence, drawn along any line: the picket fence w approved, a black garden fence, a red brick one and chain link. It gets its places from
// terrain/laid.js and stands every board, bar and pier upright at its own place, so it bends, climbs hills and goes round a planetoid.
//   buildFence(laid, { look, wood, height, colors, home, seed }) -> Group        fenceBodies(laid, { look, height }) -> [[a, b, { thick, low, high }]] for slabBetween
import { THREE, V3, M, paint, rng, tint, css, clamp } from '../worldkit.js';
import { BOARDS, FRAME, PITCH, Geo, U, TILE, mat as woodMat, picket, post } from './_fence_wood.js';
import { line } from './_line.js';

export const LOOKS = ['picket', 'iron', 'brick', 'link'], DESIGN = { paint: '#faf1df', wood: '#e2a65c', iron: '#30333d', brick: '#d05a3c', stone: '#eadcc2', steel: '#a9b6c2' };
const GAPS = { picket: 2, iron: 2, brick: 3, link: 2.5 }, C = 0.22, B = 0.44; // metres between posts; a course of bricks, the length of one
const hex = (c) => new THREE.Color(c).getHex(), minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// A place as a fence needs it: y up as gravity has it, x level along the fence, z its front
const stand = (q, upright, t = q.t) => { const y = upright ? [0, 1, 0] : q.v || q.u; let z = cross(t, y); if (Math.hypot(...z) < 0.05) z = q.l.map((v) => -v); z = unit(z); return { ...q, x: cross(y, z), y, z }; };

// ---- one buffer for each material: whole small parts stood at a place, and bodies swept from place to place
class Buf {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; }
  stamp(g, q, turn = 0) {
    const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, K = g.attributes.color, I = g.index, c = Math.cos(turn), s = Math.sin(turn), to = (x, y, z, at) => [0, 1, 2].map((k) => (at ? q.p[k] : 0) + q.x[k] * (x * c - y * s) + q.y[k] * (x * s + y * c) + q.z[k] * z);
    for (let j = 0; j < (I ? I.count : P.count); j++) { const i = I ? I.getX(j) : j; this.p.push(...to(P.getX(i), P.getY(i), P.getZ(i), true)); this.n.push(...to(N.getX(i), N.getY(i), N.getZ(i))); this.t.push(T ? T.getX(i) : 0, T ? T.getY(i) : 0); this.c.push(...(K ? [K.getX(i), K.getY(i), K.getZ(i)] : [1, 1, 1])); }
  }
  // side: [[z, y, u, shade], ...] once round, counterclockwise seen from the end it starts at. uv(corner, s) -> [u, v]
  sweep(way, side, uv, caps = true) {
    const at = (q, [z, y]) => [0, 1, 2].map((k) => q.p[k] + q.y[k] * y + q.z[k] * z * (q.wide || 1)), tri = (a, b, c) => { for (const o of [a, b, c]) { this.p.push(...o.p); this.n.push(...o.n); this.t.push(...o.t); this.c.push(o.k, o.k, o.k); } };
    for (let e = 0; e < side.length; e++) { const A = side[e], D = side[(e + 1) % side.length], dz = D[0] - A[0], dy = D[1] - A[1], l = Math.hypot(dz, dy), nz = dy / l, ny = -dz / l;
      const v = (q, o, end) => ({ p: at(q, o), n: unit([0, 1, 2].map((k) => q.z[k] * nz + q.y[k] * ny)), t: uv(A, end, q.s, l), k: A[3] ?? 1 });
      for (let i = 1; i < way.length; i++) { const a = way[i - 1], b = way[i], p = [v(a, A, 0), v(b, A, 0), v(b, D, 1), v(a, D, 1)]; tri(p[0], p[1], p[2]); tri(p[0], p[2], p[3]); } }
    if (caps) for (const [q, s] of [[way[0], -1], [way.at(-1), 1]]) for (let e = 1; e < side.length - 1; e++) { const v = (o) => ({ p: at(q, o), n: q.x.map((x) => x * s), t: uv(o, 0, q.s, 0), k: 0.9 }), three = [side[0], side[e], side[e + 1]].map(v); if (s > 0) tri(three[0], three[1], three[2]); else tri(three[0], three[2], three[1]); }
  }
  // a sheet without thickness, seen from both sides. uv(q, top) -> [u, v]
  sheet(way, y0, y1, uv) {
    const v = (q, y) => ({ p: [0, 1, 2].map((k) => q.p[k] + q.y[k] * y), n: q.z, t: uv(q, y) }); for (let i = 1; i < way.length; i++) { const [a, b, c, d] = [v(way[i - 1], y0), v(way[i], y0), v(way[i], y1), v(way[i - 1], y1)]; for (const o of [a, b, c, a, c, d]) { this.p.push(...o.p); this.n.push(...o.n); this.t.push(...o.t); this.c.push(1, 1, 1); } }
  }
  mesh(material, home) {
    if (!this.p.length) return null; const p = [], n = []; for (let i = 0; i < this.p.length; i += 3) { const [a, b] = home(this.p.slice(i, i + 3), this.n.slice(i, i + 3)); p.push(...a); n.push(...b); }
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; for (const [k, a, s] of [['position', p, 3], ['normal', n, 3], ['uv', this.t, 2], ['color', this.c, 3]]) g.setAttribute(k, new F(a, s));
    const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; return m;
  }
}
// ---- the way: posts at even distances and in every sharp corner; between two of them as many places as the boards need
// Over bumpy land (the scales of an acorn) rails and wall run evenly: each place is moved to the middle height of the ground about it. Posts keep to the ground and differ in length
function even(laid, q, run) {
  if (laid.upright || run === undefined) return 0; const ends = laid.runs[run], room = Math.min(0.7, q.s - laid.fine[ends[0]].s, laid.fine[ends[1]].s - q.s); if (room < 0.1) return 0;
  let sum = 0; for (const k of [-1, -0.5, 0.5, 1]) sum += dot(minus(laid.spot(q.s + k * room, ends).p, q.p), q.y); return Math.abs(sum) < 0.06 ? 0 : clamp(sum / 5, -0.25, 0.25);
}
function spans(laid, gap, pitch) {
  const lay = (q, run) => { q.lift = even(laid, q, run); if (q.lift) q.p = q.p.map((v, k) => v + q.y[k] * q.lift); return q; };
  const P = laid.points(gap), out = []; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (a.gone || b.gone) continue; const n = Math.max(2, Math.round((b.s - a.s) / pitch)), way = [lay(stand(a, laid.upright, a.after || a.t), a.run)];
    for (let j = 1; j < n; j++) { const q = laid.at(a.s + (b.s - a.s) * j / n); if (q) way.push(lay(stand(q, laid.upright), a.run)); } way.push(lay(stand(b, laid.upright, b.before || b.t), b.run)); out.push({ way, n: out.length }); }
  return { posts: P.filter((q) => !q.gone && !q.closing).map((q) => { const o = stand(q, laid.upright); o.lift = Math.round(even(laid, o, q.run) * 20) / 20; return o; }), spans: out };
}
// places in a straight row need only its two ends
const thin = (way) => way.filter((q, i) => { if (!i || i === way.length - 1) return true; const d = unit(minus(q.p, way[i - 1].p)), e = unit(minus(way[i + 1].p, q.p)); return dot(d, e) < 0.99995 || dot(q.y, way[i - 1].y) < 0.99995; });
const bar = (z0, z1, y0, y1) => [[z1, y0, 0, 0.98], [z1, y1, 1, 1.03], [z0, y1, 0, 0.92], [z0, y0, 1, 0.8]];

// ---- black garden fence: slim upright bars with a small point, between two flat rails and square posts with a ball on top
const shapes = new Map(), once = (key, make) => shapes.get(key) || shapes.set(key, make()).get(key);
const turned = (rings, n, spin = 0) => { const G = new Geo([1, 1, 1]), at = (r, y, i) => { const a = (i + spin) / n * Math.PI * 2; return { p: [Math.sin(a) * r, y, Math.cos(a) * r], t: [0, 0] }; }; // a slim body from rings [radius, height]
  for (let k = 1; k < rings.length; k++) { const [r0, y0] = rings[k - 1], [r1, y1] = rings[k]; for (let i = 0; i < n; i++) { const a = (i + 0.5 + spin) / n * Math.PI * 2, N = V3(Math.sin(a) * (y1 - y0), r0 - r1, Math.cos(a) * (y1 - y0)).normalize(); G.face(r1 ? [at(r0, y0, i), at(r0, y0, i + 1), at(r1, y1, i + 1), at(r1, y1, i)] : [at(r0, y0, i), at(r0, y0, i + 1), at(0, y1, i)], N); } }
  G.face(Array.from({ length: n }, (_, i) => ({ ...at(...rings[0], i), c: 0.75 })), V3(0, -1, 0)); return G.done(); }; // closed underneath: a fence can hang in the air
const ironBar = (h) => once('bar' + h, () => turned([[0.04, 0.07], [0.04, h - 0.15], [0.068, h - 0.115], [0, h]], 4));
const ironPost = (h) => once('post' + h, () => turned([[0.085, 0], [0.085, 0.09], [0.068, 0.12], [0.068, h], [0.085, h + 0.012], [0.085, h + 0.04], [0.03, h + 0.052], [0.066, h + 0.088], [0.075, h + 0.12], [0.066, h + 0.152], [0.034, h + 0.183], [0, h + 0.193]], 8, 0.5));
// ---- red brick: a wall of long bricks under a stone coping, between square piers with stone caps
const brickTex = (c) => paint('fence_brick' + c, 512, 256, 0, (g, W, H) => { // eight bricks across, four courses up
  const r = rng(11), w = W / 4, h = H / 4, m = 5; g.fillStyle = css(mix3(c, 0xe9cdb0, 0.6)); g.fillRect(0, 0, W, H);
  for (let y = 0; y < 4; y++) for (let x = -1; x < 4; x++) { const X = x * w + (y % 2) * w / 2, k = [0, 0.035, -0.035, 0.015, -0.015][Math.floor(r() * 5)], col = tint(c, k, 0, k * 0.12); if (x < 0 && !(y % 2)) continue; for (const o of x < 0 ? [0] : x === 3 && y % 2 ? [0, -W] : [0]) { if (x < 0) continue; const a = X + o + m / 2, b = y * h + m / 2, ww = w - m, hh = h - m;
    g.fillStyle = css(col); g.beginPath(); g.roundRect(a, b, ww, hh, 6); g.fill(); g.fillStyle = css(tint(col, 0.07), 0.8); g.fillRect(a + 6, b, ww - 12, 4); g.fillStyle = css(tint(col, -0.09), 0.7); g.fillRect(a + 6, b + hh - 5, ww - 12, 5); } }
}, { repeat: true });
const mix3 = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
function pier(h) { // its four sides show whole and half bricks, as the wall does, and stand a little deeper than it
  return once('pier' + h, () => { const G = new Geo([1, 1, 1]), a = B / 2, rot = ([x, y, z], i) => [[x, y, z], [z, y, -x], [-x, y, -z], [-z, y, x]][i];
    for (let i = 0; i < 4; i++) { const v = (x, y) => ({ p: rot([x, y, a], i), t: [((x + a) / B + (i % 2) / 2) / 4, y / (4 * C)], c: y < 0 ? 0.8 : 1 }); G.face([v(-a, -0.27), v(a, -0.27), v(a, h), v(-a, h)], V3(...rot([0, 0, 1], i))); }
    const under = (x, z) => ({ p: [x, -0.27, z], t: [(x + a) / B / 4, (z + a) / (4 * C)], c: 0.75 }); G.face([under(-a, -a), under(a, -a), under(a, a), under(-a, a)], V3(0, -1, 0)); return G.done(); });
}
// On steep ground the wall climbs while a pier stands upright: the pier goes up with it, so that the wall never runs over its cap
const climb = (q) => { const d = q.d || q.t, up = dot(d, q.y), on = Math.hypot(...d.map((v, k) => v - q.y[k] * up)); return Math.round(clamp(Math.abs(up) / Math.max(0.2, on) * 0.4 - 0.03, 0, 0.8) / 0.05) * 0.05; };
const cap = (h) => once('cap' + h, () => turned([[0.33, h - 0.005], [0.385, h + 0.02], [0.385, h + 0.09], [0.35, h + 0.115], [0, h + 0.2]], 4, 0.5));

// ---- chain link: round steel posts with a dome, a round rail along the top, and a mesh of wire in between, held by bands
const D = 0.25, WIRE = 0.032; // a diamond of the mesh, and how thick its wire is drawn
const meshTex = () => paint('fence_link', 256, 256, 0, (g, W) => { // one diamond; white, so that the picked colour shows. Each wire goes over one and under the next
  g.fillStyle = 'rgba(225,225,225,0.02)'; g.fillRect(0, 0, W, W); g.lineCap = 'butt'; const w = WIRE / D * W;
  const wire = (x0, y0, x1, y1) => { for (const [k, c, off] of [[1, '#aeaeae', 0], [0.72, '#e6e6e6', -0.06], [0.3, '#ffffff', -0.14]]) { g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); g.moveTo(x0, y0 + off * w); g.lineTo(x1, y1 + off * w); g.stroke(); } };
  const rise = (a, b) => { for (const o of [-W, 0, W]) wire(a + o, W - a, b + o, W - b); }, fall = (a, b) => { for (const o of [-W, 0, W]) wire(a + o, a, b + o, b); }, e = W * 0.25; rise(-e, W + e); fall(-e, W + e); rise(W / 2 - e, W / 2 + e);
}, { repeat: true });
const ringsOf = (r, y, t = 0.022) => [[r, y - t], [r + 0.014, y - t + 0.006], [r + 0.014, y + t - 0.006], [r, y + t]];
const steelPost = (h, r) => once('steel' + h + '|' + r, () => turned([[r, 0], ...[0.2, h - 0.2].flatMap((y) => ringsOf(r, y)), [r, h - 0.01], [r + 0.02, h], [r + 0.02, h + 0.035], [r * 0.8, h + 0.075], [0, h + 0.095]], 8, 0.5));
const pipe = (r, y, n) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2; return [Math.cos(a) * r, y + Math.sin(a) * r, 0, 0.92 + 0.12 * Math.sin(a)]; });

export function buildFence(laid, { look = 'picket', wood = 'painted', height = 1, colors = {}, home = (p, n) => [p, n], seed = 0 } = {}) {
  const g = new THREE.Group(), h = clamp(+height || 1, 0.5, 60), col = (k) => hex(colors[k] || DESIGN[k]), put = (b, m) => { const o = b.mesh(m, home); if (o) g.add(o); };
  if (look === 'iron') {
    const b = new Buf(), S = spans(laid, GAPS.iron, 0.25), rails = [bar(-0.03, 0.03, h - 0.3, h - 0.22), bar(-0.03, 0.03, 0.15, 0.23)]; if (h > 1.9) rails.push(bar(-0.03, 0.03, h - 0.58, h - 0.5));
    for (const q of S.posts) b.stamp(ironPost(h + q.lift), q); for (const { way } of S.spans) { for (const r of rails) b.sweep(thin(way), r, () => [0, 0], false); for (const q of way.slice(1, -1)) b.stamp(ironBar(h), q); }
    put(b, M(col('iron'), { kind: 'gloss', rim: 0.35 })); return g;
  }
  if (look === 'link') {
    const b = new Buf(), m = new Buf(), S = spans(laid, GAPS.link, 0.25), top = h - 0.06, low = 0.06, rows = Math.max(1, Math.round((top - low) / D * 2) / 2);
    for (const q of S.posts) b.stamp(steelPost(h + q.lift, 0.055), q);
    for (const { way } of S.spans) { const row = thin(way), from = way[0].s, n = Math.max(1, Math.round((way.at(-1).s - from) / D)), k = n / (way.at(-1).s - from); b.sweep(row, pipe(0.034, top, 6), () => [0, 0], false); b.sweep(row, pipe(0.016, low, 4), () => [0, 0], false); for (let k = 1, n = Math.ceil(h / 3); k < n; k++) b.sweep(row, pipe(0.03, h * k / n, 6), () => [0, 0], false);
      m.sheet(row, low, top, (q, y) => [(q.s - from) * k, (y - low) / (top - low) * rows]); } // (whole diamonds from post to post, and from wire to rail)
    put(b, M(col('steel'), { kind: 'gloss', rim: 0.3 })); const net = m.mesh(M(mix3(col('steel'), 0xffffff, 0.2), { tex: meshTex(), opacity: 1, alphaTest: 0.06, side: THREE.DoubleSide, rim: 0.1 }), home); if (net) { net.castShadow = false; g.add(net); } return g;
  }
  if (look === 'brick') {
    const w = new Buf(), s = new Buf(), S = spans(laid, GAPS.brick, 0.25), top = h - 0.1, t = 0.13;
    for (const q of S.posts) { const H = h + 0.02 + climb(q) + q.lift; w.stamp(pier(H), q); s.stamp(cap(H), q); }
    for (const { way } of S.spans) { const row = thin(way); // the courses count from the ground, and the bricks along from the last pier
      const from = way[0].s; w.sweep(row, [[t, -0.25, 0, 1], [t, top, 1, 1], [-t, top, 0, 1], [-t, -0.25, 1, 0.8]], (o, end, x) => [(x - from) / (4 * B), (o[0] > 0 ? (end ? top : -0.25) : end ? -0.25 : top) / (4 * C)], false);
      s.sweep(row, [[0.15, top - 0.005, 0, 0.98], [0.185, top + 0.02, 0, 1], [0.185, top + 0.065, 0, 1], [0.14, top + 0.1, 0, 1.04], [-0.14, top + 0.1, 0, 1], [-0.185, top + 0.065, 0, 0.98], [-0.185, top + 0.02, 0, 0.9], [-0.15, top - 0.005, 0, 0.75]], () => [0, 0], false); }
    put(w, M(0xffffff, { tex: brickTex(col('brick')), rim: 0.12 })); put(s, M(colors.stone ? hex(colors.stone) : hex(DESIGN.stone), { rim: 0.2 })); return g;
  }
  // the picket fence w approved, piece for piece as in the gallery (r3/fence.js)
  const natural = wood === 'bare', b = new Buf(), S = spans(laid, GAPS.picket, PITCH), tall = h > 1.3, P = 0.22 + (natural ? 0.024 : 0) + (tall ? 0.05 : 0), tone = natural ? [0.98, 0.86, 0.74] : [1.13, 1.155, 1.05], z = 0.025, high = h - 0.36, rails = high > 0.45 ? [high, 0.27] : [Math.max(0.2, high)]; if (h > 2.6) rails.push((high + 0.27) / 2);
  const dark = natural ? 0.85 : 0.955, stems = new Map(); for (const q of S.posts) { if (!stems.has(q.lift)) stems.set(q.lift, post(P, (natural ? h : h - 0.012) + q.lift, tone)); b.stamp(stems.get(q.lift), q); }
  const back = new Buf(); for (const { way, n: s } of S.spans) { const n = way.length - 1, p = (way[n].s - way[0].s) / n, pw = Math.min(tall ? 0.28 : 0.25, p * (tall ? 0.7 : 0.625)), row = thin(way), mid = tone.reduce((a, c) => a + c, 0) / 3 * dark;
    for (const y of rails) back.sweep(row, bar(z - 0.055, z + 0.004, y - 0.05, y + 0.05).map((o) => [o[0], o[1], o[2], o[3] * mid]), (o, end, x) => [U(FRAME, end ? 0.95 : 0.05), (x - way[0].s) / TILE], false);
    for (let i = 1; i < n; i++) { const R = rng(Math.imul(s * n + i + seed * 977, 2654435761)); R(); const top = h - 0.07 + (R() - 0.5) * 0.02, c = BOARDS[(R() * 2) | 0]; b.stamp(picket(pw, top, 0.045, z, c, R(), tone), way[i], (R() - 0.5) * 0.02); } }
  for (const k of ['p', 'n', 't', 'c']) for (const v of back[k]) b[k].push(v); put(b, woodMat(natural, col(natural ? 'wood' : 'paint'))); return g;
}
// For what is solid: as few and as long bodies as keep within 3 cm of the fence, foot and top. A wide bend or a large planetoid gets long ones
function long(way, h) {
  const out = [way[0]], off = (a, b, q) => { const n = b.s - a.s || 1, k = (q.s - a.s) / n; return [0, h].some((y) => Math.hypot(...[0, 1, 2].map((i) => { const p = (w) => w.p[i] + w.y[i] * y; return p(a) + (p(b) - p(a)) * k - p(q); })) > 0.03); };
  for (let i = 0; i < way.length - 1;) { let j = way.length - 1; while (j > i + 1 && way.slice(i + 1, j).some((q) => off(way[i], way[j], q))) j--; out.push(way[j]); i = j; } return out;
}
export function fenceBodies(laid, { look = 'picket', height = 1 } = {}) {
  const h = clamp(+height || 1, 0.5, 60), S = spans(laid, GAPS[look] || 2, 0.5), out = [], thick = look === 'brick' ? 0.3 : look === 'iron' || look === 'link' ? 0.08 : 0.1, high = look === 'brick' || look === 'link' ? h : h - 0.11, body = (q) => ({ p: q.p, u: q.y, l: q.z });
  const runs = []; for (const { way } of S.spans) { const r = runs.at(-1), e = r?.at(-1), on = e && Math.hypot(...minus(e.p, way[0].p)) < 1e-3 && dot(e.z, way[0].z) > 0.999; if (on) r.push(...way.slice(1)); else runs.push([...way]); } // on from post to post, up to a sharp corner
  for (const way of runs) { const row = long(way, high); for (let i = 1; i < row.length; i++) out.push([body(row[i - 1]), body(row[i]), { thick, low: -0.1, high }]); }
  // piers are thick, so each has a body. A slim post only stands by itself where the fence ends or turns a corner
  const w = look === 'brick' ? B : look === 'iron' || look === 'link' ? 0.13 : 0.22, up = look === 'brick' ? h + 0.12 : look === 'iron' || look === 'link' ? h + 0.12 : h - 0.04, ends = runs.flatMap((r) => [r[0], r.at(-1)]);
  for (const q of S.posts) { if (look !== 'brick' && !ends.some((e) => Math.hypot(...minus(e.p, q.p)) < 1e-3)) continue; const e = (k) => ({ ...body(q), p: q.p.map((v, i) => v + q.x[i] * k * w / 2) }); out.push([e(-1), e(1), { thick: w, low: -0.1, high: up + (look === 'brick' ? climb(q) : 0) + q.lift }]); }
  return out;
}
const LINES = { straight: () => line([[-3, 0, 0], [3, 0, 0]], { sharp: true }), bends: () => line([[-3.6, 0, 1.4], [-1.6, 0, -0.9], [1, 0, 0.9], [3.6, 0, -0.9]]), hill: () => line([[-4, 0, 0], [-1.6, 0.5, 0], [1.4, 2, 0], [4, 2.4, 0]]),
  yard: () => line([[-2.5, 0, -2], [2.5, 0, -2], [2.5, 0, 2], [-2.5, 0, 2]], { closed: true, sharp: true }) };
export default {
  id: 'garden_fence', label: 'Fence', size: [2, 1, 0.3],
  build: ({ way = 'straight', ...o } = {}) => buildFence(LINES[way](), o), lines: LINES,
  palette: [{ key: 'paint', label: 'Pickets, stone tops', design: DESIGN.paint }, { key: 'wood', label: 'Bare wood', design: DESIGN.wood }, { key: 'iron', label: 'Metal', design: DESIGN.iron }, { key: 'brick', label: 'Bricks', design: DESIGN.brick }, { key: 'steel', label: 'Chain link', design: DESIGN.steel }],
};
