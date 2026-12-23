// Path Track, round 3. A steel running rail on a low painted girder. Broad dark clamps hold it to the ground, plain collars grip it in the
// air, and arrowhead plates let the rail through their middle, so the rail itself is the shaft of every arrow.
// On the ground the rail top is 0.15 m up. Where the route climbs away the rail sinks 0.17 m below it, so riders sit on the steel.
// opts.show: 'rail' (default) | 'dots' (enamel road studs) | 'glow' (a light tube in clips) | 'none' (only the start). opts.color: a name or a hex.
// The route is data: opts.points [[x, y, z], ...], opts.closed, opts.curve ('smooth' | 'round' | 'line'), opts.radius (round corners),
// or opts.path = a game Path ({ length, closed, nodeS, at(s), tangentAt(s) }). Local metres, first point = start = origin.
import { Model, M, THREE, TAU, V3, lathe, mergeGeos, sstep, picture, paint, softBlobs, css } from '../worldkit.js';
import { route, sweep, rhythm, prism, basis, instances, place, square, beads, crossings, DROP, DEEP } from './_platforms_path_track.js';

const COLORS = { gold: 0xffbb0a, sky: 0x3fb2f5, mint: 0x35cf95, pink: 0xff6fae, white: 0xf3f4fa, ember: 0xff7a2e, violet: 0x9a63e0 };
const STEEL = 0xc3cedd, BOLT = 0xdfe6f2, LOOK = { iron: 0x56618a, arrow: 0xfff3d6 }; let K = LOOK; // K: the colours of the piece being built
const DOT = 1, DOTS = 5, PULSE = 5; // dots 1 m apart, every fifth an arrow; a running light every 5 m
const POST = 0.86, MAST = 1.95;                                // the start post stands this far beside the line, this tall

// ------------------------------------------------------------------ colour helpers: warm colours darken towards red, cool ones towards violet
const mul = (hex, k) => { const c = new THREE.Color(hex), h = { h: 0, s: 0, l: 0 }; c.getHSL(h); const warm = h.s > 0.3 && (h.h < 0.2 || h.h > 0.93); return c.lerp(new THREE.Color(k > 1 ? 0xfffbe8 : warm ? 0x8c1a10 : 0x2a1a78), k < 1 ? (1 - k) * 0.95 : k - 1).getHex(); };
const tintGeo = (g, fn) => { g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, N = g.attributes.normal, a = new Float32Array(P.count * 3), c = new THREE.Color(); for (let i = 0; i < P.count; i++) { c.set(typeof fn === 'number' ? fn : fn(P.getX(i), P.getY(i), P.getZ(i), N.getY(i))); a[i * 3] = c.r * 1.12; a[i * 3 + 1] = c.g * 1.12; a[i * 3 + 2] = c.b * 1.12; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const slab = (o, y0, y1, top = 0, bottom = 0) => prism(o, -y1, -y0, top, bottom).rotateX(Math.PI / 2); // a flat plate: outline y becomes forward (+Z)
const mirror = (half) => [...half, ...half.slice().reverse().map(([x, y]) => [-x, y])];
const enamel = (glow = 0) => M(0xffffff, { kind: 'gloss', reflect: 0.03, ...(glow && { glow }), tex: paint('ptEnamel', 128, 128, 1.6, (g, w, h) => { g.fillStyle = '#fbfbfb'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 11, 12, 18, 44, ['#a79cc4', '#ffffff'], 0.16); }) });
// steel rolled along its length: long bright streaks and a dark seam under the head
const rolled = () => M(STEEL, { kind: 'metal', reflect: 0.42, tex: paint('ptSteel', 64, 128, [1, 2.4], (g, w, h) => { g.fillStyle = '#f1f4f9'; g.fillRect(0, 0, w, h); for (const [x, k, a] of [[6, 5, 0.1], [22, 3, 0.12], [30, 6, -0.7], [41, 4, 0.1], [55, 6, 0.08]]) { g.fillStyle = a < 0 ? `rgba(255,255,255,${-a})` : `rgba(60,70,130,${a})`; g.fillRect(x, 0, k, h); } }) });

// ------------------------------------------------------------------ the rail
const H = 0.15, HEAD = [[0.068, 0.1], [0.068, 0.128], [0.046, H], [-0.046, H], [-0.068, 0.128], [-0.068, 0.1]]; // the running rail; its foot is hidden in the girder
// foot, web, flange, and a top face on each side of the rail. The foot goes down as the girder leaves the ground.
const GIRDER = mirror([[0.15, 0], [0.15, 0.03], [0.09, 0.04], [0.09, 0.055], [0.29, 0.062], [0.29, 0.086], [0.264, 0.108], [0.06, 0.108]]), KEEL = (i) => i < 3 || i > 12;
const GLOW = [0.6, 0.72, 0.66, 0.5, 0.56, 0.78, 1.02, 0.95]; // painted light per outline point: bright outer edge, shadow beside the rail, dark web
const iron = (lo, hi) => (x, y, z, ny) => mul(K.iron, ny > 0.5 ? 1.12 : 0.66 + 0.34 * sstep(lo, hi, y));
// On the ground: one broad saddle, bold enough to read as a sleeper. gap: how far its feet reach down.
const clampGeo = (gap) => tintGeo(prism(mirror([[0.52, -gap], [0.52, 0.05], [0.36, 0.078], [0.33, 0.128]]), -0.2, 0.2, 0.025), (x, y, z, ny) => mul(K.iron, ny > 0.5 ? (y > 0.1 ? 1.1 : 1) : 0.6 + 0.3 * sstep(0, 0.12, y)));
// In the air: a plain collar round the whole girder, as deep as the girder is there.
const collarGeo = (deep, l = 0.13) => tintGeo(prism(mirror([[0.19, -deep - 0.035], [0.33, -deep * 0.45], [0.33, 0.105], [0.305, 0.128]]), -l, l, 0.02), iron(-deep, 0.1));
const arrowHead = (w, l, t, notch) => [[0, -l + notch], [w, -l], [w, -l + t], [0, l], [-w, -l + t], [-w, -l]];
const pointerGeo = () => { // a slate shoe clamped over the girder, with a cream enamel arrowhead let into it
  const b = slab(arrowHead(0.47, 0.47, 0.12, 0.12), 0.045, 0.142, 0.02), a = slab(arrowHead(0.405, 0.405, 0.1, 0.12), 0.13, 0.168, 0.012);
  return mergeGeos([tintGeo(b, iron(0.04, 0.14)), tintGeo(a, (x, y, z, ny) => mul(K.arrow, ny > 0.5 ? 1 : 0.78))]);
};
const drumGeo = (tone, e) => mergeGeos([ // a turned bearing: at sharp corners and at both ends of an open route
  tintGeo(lathe([[0, -e], [0.52, -e], [0.52, 0.035 - e], [0.43, 0.055 - e], [0.42, 0.06]], { seg: 16, fillet: 0, steps: 1, cos: 0.6 }), (x, y) => mul(K.iron, 0.72 + 0.3 * sstep(-e, 0.06 - e, y))),
  tintGeo(lathe([[0.42, 0.05], [0.46, 0.065], [0.46, 0.14], [0.435, 0.165], [0.3, 0.165], [0.285, 0.145]], { seg: 16, fillet: 0, steps: 1, cos: 0.6 }), (x, y, z, ny) => mul(tone, ny > 0.5 ? 0.98 : 0.7 + 0.22 * sstep(0.05, 0.14, y))),
  tintGeo(lathe([[0.29, 0.147], [0, 0.147]], { seg: 16, fillet: 0, steps: 1 }), mul(K.iron, 0.8)),
  tintGeo(lathe([[0.13, 0.14], [0.13, 0.16], [0.1, 0.168], [0, 0.168]], { seg: 6, fillet: 0, steps: 1, cos: 0.6 }), BOLT)]);
const steep = (f) => Math.abs(f.F.y) > 0.75, onGround = (f) => f.gap < 0.06 && f.over > -0.05 && f.U.y > 0.975;

function buildRail(g, w, m, tone, o) {
  const paintIt = enamel(), n = GIRDER.length, lay = (geo, f, y) => m.add(geo.applyMatrix4(basis(f, y)), paintIt, { ao: false });
  m.add(sweep(w, GIRDER, { cut: 0.3, keel: KEEL, skip: [n / 2 - 1], tone: (j) => mul(tone, GLOW[j < n / 2 ? j : n - 1 - j]) }), paintIt, { ao: false });
  m.add(sweep(w, HEAD, { cut: 0.3, skip: [5], tone: (j) => (j === 0 || j === 5 ? 0x8088ac : 0xffffff) }), rolled(), { ao: false });
  const ends = w.closed ? [] : [0, w.L], drums = [...w.hubs, ...ends].filter((s) => s || !steep(w.ride(0)));
  for (const s of drums) { const f = w.ride(s); lay(drumGeo(tone, f.deep), f); }
  if (!w.closed && steep(w.ride(0))) m.add(tintGeo(slab([[-0.42, -0.34], [0.42, -0.34], [0.42, 0.34], [-0.42, 0.34]], 0, 0.2, 0.05), iron(0, 0.2)).applyMatrix4(basis({ ...level(w), p: w.ride(0).p }, 0)), paintIt, { ao: false }); // straight up: the girder stands in a socket
  const { arrows, clamps } = rhythm(w), L = legs(w, o), near = (l, s, d) => l.some((q) => Math.abs(q.s - s) < d);
  for (const s of clamps) { if (near(L, s, 0.8)) continue; const f = w.ride(s, 0.2); lay(onGround(f) ? clampGeo(Math.max(0, f.gap)) : collarGeo(f.deep), f); }
  for (const q of L) if (!q.end && !near(arrows, q.s, 0.65) && !w.hubs.some((h) => Math.abs(h - q.s) < 0.6)) lay(collarGeo(q.f.deep, 0.2), q.f);
  if (!arrows.length) arrows.push(drums.includes(0) ? { s: 0, k: 0.84, y: 0.125 } : { s: w.L / 2, k: 0.7 }); // too short for a plate on the rail: it lies on the start drum
  pointers(g, w, arrows, pointerGeo(), enamel(0.1), o);
}
// A plate is straight and a bend is not: it sits on the middle of its own stretch of bend, so the rail enters at the notch and leaves at the tip.
const seat = (w, s) => { const f = w.ride(s, 0.38), m = w.ride(s - 0.38).p.add(w.ride(s + 0.38).p).multiplyScalar(0.5).sub(f.p).dot(f.R); f.p.addScaledVector(f.R, m * 0.6); f.k = Math.max(0.7, Math.min(1, 1.12 - 3 * Math.abs(m))); return f; }; // and smaller in a very tight one
// Direction pointers light up one after another in the direction of travel (animate), so nothing has to slide along the rail.
function pointers(g, w, A, geo, mat, o) { if (o.runner === false || !A.length) return; const im = instances(geo, mat, A.length, 'pointers'); im.userData.at = A.map((q) => { const f = q.s ? seat(w, q.s) : w.ride(0); return { ...q, k: q.k * (f.k ?? 1), y: q.y || 0, f }; }); g.add(im); }
// Legs: a plain post under each corner of the route that is in the air. The top is a ball under a collar, so it seats under a slope too.
function legs(w, o) {
  if (!o.posts) return []; const out = []; w.nodes.forEach((n, i) => { const s = w.nodeS[i], f = w.ride(s), end = !w.closed && (s < 0.05 || s > w.L - 0.05); if (!i || f.over < 0.6 || f.U.y < 0.3) return; const deep = o.show === 'glow' ? -0.04 : o.show === 'dots' ? 0.12 : f.deep, joint = f.p.clone().addScaledVector(f.U, -deep - 0.1), floor = n.y - f.over; // steeper than this a post would stand in the rail
    for (let k = 0; k <= w.n; k += 3) { const p = w.P[k]; if (p.y < joint.y - 0.25 && Math.hypot(p.x - joint.x, p.z - joint.z) < 0.42) return; } out.push({ s, f, end, joint, floor }); }); return out;
}
function buildLegs(w, m, o) {
  for (const { joint, floor } of legs(w, o)) { const h = joint.y - floor, e = enamel();
    m.add(tintGeo(lathe([[0, 0], [0.34, 0], [0.34, 0.07], [0.15, 0.2], [0.11, 0.26], [0.11, h - 0.16], [0.17, h - 0.03], [0.17, h + 0.04], [0.09, h + 0.12], [0, h + 0.13]], { seg: 8, fillet: 0, steps: 1, cos: 0.75 }), (x, y) => mul(K.iron, 0.78 + 0.26 * sstep(0, h, y))), e, { p: [joint.x, floor, joint.z], ao: false }); }
}

// ------------------------------------------------------------------ dots: enamel studs in a steel collar, every fifth one an arrowhead
const corner = (w, s) => (w.closed || (s > 0.3 && s < w.L - 0.3)) && w.frame(s - 0.1, 0.05).F.angleTo(w.frame(s + 0.1, 0.05).F) > 0.5; // any sharp corner, up and down too
const bead = (f) => 0.04 - 0.07 * f.a; // centre height: sunk in the ground, or just under the riders in the air
function buildDots(g, w, tone, o) {
  const B = beads(w, [...w.hubs, ...w.nodes.map((_, i) => w.nodeS[i]).filter((s) => corner(w, s)), ...legs(w, o).map((q) => q.s), ...crossings(w)], { space: DOT, every: DOTS });
  const q = stand(w), l = level(w), post = w.at(0).addScaledVector(l.R, q.x).addScaledVector(l.F, q.z), clear = (a, d) => a.filter((s) => { const p = w.at(s); return Math.abs(p.y - post.y) > 2.2 || Math.hypot(p.x - post.x, p.z - post.z) > d; }), S = clear(B.dots, 0.5), A = clear(B.arrows, 0.75); // clear of the start post
  // a bead with a dark girdle: on the ground it is a stud sunk to its girdle, in the air it is round from every side
  const stud = tintGeo(lathe([[0, -0.2], [0.11, -0.168], [0.178, -0.095], [0.194, -0.034], [0.224, -0.03], [0.224, 0.03], [0.194, 0.034], [0.178, 0.095], [0.11, 0.168], [0, 0.2]], { seg: 10, fillet: 0, steps: 1, cos: 0.6 }), (x, y) => (Math.abs(y) < 0.035 ? mul(K.iron, 1) : mul(tone, 0.86 + 0.24 * sstep(-0.1, 0.18, y))));
  const head = mergeGeos([tintGeo(slab(arrowHead(0.43, 0.36, 0.13, 0.2), -0.045, 0.045, 0.015, 0.015), iron(-0.05, 0.05)), tintGeo(slab(arrowHead(0.33, 0.27, 0.1, 0.18), -0.13, 0.13, 0.04, 0.04), (x, y, z, ny) => mul(K.arrow, Math.abs(ny) > 0.5 ? 1 : 0.8))]);
  const im = instances(stud, enamel(), S.length, 'dots'); S.forEach((s, i) => { const f = w.ride(s); place(im, i, f.p, f, bead(f)); }); g.add(im); pointers(g, w, A.map((s) => ({ s, k: 1, y: bead(w.ride(s)) })), head, enamel(0.1), o);
}
// ------------------------------------------------------------------ glow: a light tube held in clips, with arrowheads of light running along it
const deepen = (hex) => { const c = new THREE.Color(hex), h = {}; c.getHSL(h); return h.s < 0.3 ? mul(hex, 0.8) : c.setHSL(h.h + (h.h < 0.2 ? -0.01 : 0.015), Math.min(1, h.s * 1.1), h.l * 0.84).getHex(); };
const TY = 0.12, ring = (r, n) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * TAU; return [Math.cos(a) * r, TY + Math.sin(a) * r]; });
const inward = (g) => { const x = g.index.array; for (let i = 0; i < x.length; i += 3) { const t = x[i + 1]; x[i + 1] = x[i + 2]; x[i + 2] = t; } return g; }; // shows its far wall only, so the core inside is in the middle from every side
function buildGlow(g, w, m, tone, o) {
  const light = M(0xffffff, { kind: 'glow' }), edge = deepen(tone), hot = new THREE.Color(tone).lerp(new THREE.Color(0xffffff), 0.7).getHex(), e = enamel();
  m.add(inward(sweep(w, ring(0.068, 8), { tone: () => edge })), light, { ao: false, shadow: false }); m.add(sweep(w, ring(0.026, 5), { tone: () => hot }), light, { ao: false, shadow: false });
  const halo = M(tone, { kind: 'glow', opacity: 0.8, tex: picture('ptHalo', 64, 4, (q, W, h) => { const l = q.createLinearGradient(0, 0, W, 0); for (const [t, a] of [[0, 0], [0.25, 0.16], [0.42, 0.6], [0.5, 0.95], [0.58, 0.6], [0.75, 0.16], [1, 0]]) l.addColorStop(t, `rgba(255,255,255,${a})`); q.fillStyle = l; q.fillRect(0, 0, W, h); }) });
  m.add(ribbon(w, 0.32, TY - 0.03), halo, { ao: false, shadow: false });
  // cradles hold the tube from below only, so the arrows pass over them; in the air the tube carries itself
  for (const s of rhythm(w).clamps) { const f = w.ride(s, 0.2); if (onGround(f)) m.add(tintGeo(prism(mirror([[0.36, -Math.max(0, f.gap)], [0.36, 0.025], [0.16, 0.054]]), -0.17, 0.17, 0.015), (x, y, z, ny) => mul(K.iron, ny > 0.5 ? 0.78 + 0.34 * sstep(0.02, 0.05, y) : 0.6)).applyMatrix4(basis(f)), e, { ao: false }); }
  for (const s of [...w.hubs, ...(w.closed ? [] : [0, w.L])]) { const f = w.ride(s), at = basis(f); // corners and ends: a lamp in an iron dish
    m.add(tintGeo(lathe([[0, 0], [0.24, 0], [0.24, 0.05], [0.19, 0.085], [0, 0.085]], { seg: 12, fillet: 0, steps: 1, cos: 0.6 }), iron(0, 0.08)).applyMatrix4(at), e, { ao: false });
    m.add(tintGeo(lathe([[0.16, 0.08], [0.16, 0.15], [0.1, 0.215], [0, 0.23]], { seg: 12, fillet: 0, steps: 1, cos: 0.2 }), (x, y) => (y > 0.22 ? hot : edge)).applyMatrix4(at), light, { ao: false, shadow: false }); }
  if (o.runner === false) return; const n = Math.max(1, Math.round(w.L / PULSE)), run = instances(tintGeo(slab(arrowHead(0.3, 0.3, 0.1, 0.2), -0.038, 0.075, 0.03, 0.01), (x, y) => (y > 0 ? 0xffffff : hot)), light, n, 'runner'); run.castShadow = run.receiveShadow = false; run.frustumCulled = false; g.add(run);
}
const ribbon = (w, r, y) => { const g = sweep(w, [[-r, y], [r, y], [r, y + 0.004], [-r, y + 0.004]], { caps: false, cut: 0.04 }), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) < 0.5 ? u.getX(i) * 2 : (1 - u.getX(i)) * 2); return g; }; // the picture runs across, on both faces

// ------------------------------------------------------------------ the start: a deck the line runs over, and beside it a cast stand with a mast and a flag
const FLAG = [1.12, 0.66], NX = 9;
function flagGeo() { // cloth with thickness, swallow tail, a cream stripe along the hoist; waved in animate
  const [L, T] = FLAG, rows = 4, pos = [], uv = [], idx = [], P = (i, j, z) => { const u = i / NX, v = j / rows, cutAt = L * (1 - 0.26 * (1 - Math.abs(v * 2 - 1))); return [u * cutAt, (v - 0.5) * T * (1 - 0.12 * u), z]; }, q = (a, b, c, d) => { const k = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (const p of [a, b, c, d]) uv.push(p[0] / L, p[1] / T + 0.5); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }, z = 0.028;
  for (let i = 0; i < NX; i++) for (let j = 0; j < rows; j++) { q(P(i, j, z), P(i + 1, j, z), P(i + 1, j + 1, z), P(i, j + 1, z)); q(P(i, j + 1, -z), P(i + 1, j + 1, -z), P(i + 1, j, -z), P(i, j, -z)); }
  for (let i = 0; i < NX; i++) { q(P(i, 0, -z), P(i + 1, 0, -z), P(i + 1, 0, z), P(i, 0, z)); q(P(i, rows, z), P(i + 1, rows, z), P(i + 1, rows, -z), P(i, rows, -z)); }
  for (let j = 0; j < rows; j++) { q(P(NX, j, z), P(NX, j, -z), P(NX, j + 1, -z), P(NX, j + 1, z)); q(P(0, j, -z), P(0, j, z), P(0, j + 1, z), P(0, j + 1, -z)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const flagTex = (tone) => picture('ptFlag' + tone + K.arrow, 128, 64, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, css(mul(tone, 1.14))); q.addColorStop(0.45, css(tone)); q.addColorStop(1, css(mul(tone, 0.84))); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = css(K.arrow); g.fillRect(17, 0, 13, h); g.fillStyle = css(mul(tone, 0.7), 0.5); g.fillRect(0, 0, 5, h); g.fillRect(30, 0, 2, h); });
const level = (w) => square(w.frame(0).F.clone().setY(0).lengthSq() > 0.02 ? w.frame(0).F.clone().setY(0).normalize() : w.R[0].clone().cross(V3(0, 1, 0)), w.R[0]); // the start stands level, whatever the route does
// The stand is beside the line on its left. Where the route crosses itself at the start it may take the other side or an end of the deck, whichever is clear.
const stand = (w) => { if (w.stand) return w.stand; const f = level(w), p0 = w.at(0), pts = w.P.filter((p) => Math.abs(p.y - p0.y) < 1.2 && p.distanceTo(p0) < 2.4); let best = null;
  for (const x of [POST, -POST, 1.15, -1.15]) for (const z of [0, 0.22, -0.22]) { const c = p0.clone().addScaledVector(f.R, x).addScaledVector(f.F, z), d = Math.min(0.62, ...pts.map((p) => Math.hypot(p.x - c.x, p.z - c.z))); if (!best || d > best.d + 0.02) best = { x, z, d }; } return (w.stand = best); };
const rect = (x0, x1, l, c) => [[x0, -l + c], [x0 + c, -l], [x1 - c, -l], [x1, -l + c], [x1, l - c], [x1 - c, l], [x0 + c, l], [x0, l - c]];
function buildStart(w, m, tone, show) {
  const f = level(w).F, p0 = w.at(0), low = show === 'none' ? 0 : (DROP + DEEP) * w.air(p0), st = m.node('start', [p0.x, p0.y - low, p0.z], null, [0, Math.atan2(f.x, f.z), 0]), e = enamel();
  const side = stand(w), at = Math.sign(side.x), wide = Math.abs(side.x) + 0.34, plate = (a, b, l, c) => (at > 0 ? rect(-a, b, l, c) : rect(-b, a, l, c)), put = (geo, t, o = {}) => m.add(tintGeo(geo, t), e, { in: st, ao: false, ...o });
  // deck: slate casting with a painted top plate let into it
  put(slab(plate(0.6, wide, 0.56, 0.16), 0, 0.045, 0.02), (x, y, z, ny) => mul(K.iron, ny > 0.5 ? 1.1 : 0.72));
  put(slab(plate(0.5, wide - 0.1, 0.46, 0.12), 0.03, 0.056, 0.01), (x, y, z, ny) => mul(K.arrow, ny > 0.5 ? 1 : 0.8));
  if (show === 'dots' || show === 'none') put(slab(arrowHead(0.36, 0.33, 0.12, 0.2), 0.05, 0.12, 0.025), (x, y, z, ny) => mul(tone, ny > 0.5 ? 1 : 0.7));
  // stand
  put(slab(rect(-0.23, 0.23, 0.23, 0.03), 0.05, 0.11, 0.015), iron(0, 0.1), { p: [side.x, 0, side.z] });
  put(lathe([[0.3, 0], [0.3, 0.06], [0.2, 0.34], [0.2, 0.4], [0, 0.42]], { seg: 4, fillet: 0, steps: 1, cos: 0.6 }).rotateY(Math.PI / 4), (x, y, z, ny) => mul(tone, 0.7 + 0.35 * sstep(0, 0.4, y) + (ny > 0.6 ? 0.1 : 0)), { p: [side.x, 0.105, side.z] });
  put(lathe([[0.1, 0], [0.1, 0.09], [0.075, 0.12]], { seg: 10, fillet: 0.015, steps: 1 }), BOLT, { p: [side.x, 0.515, side.z] });
  put(lathe([[0.06, 0.55], [0.06, MAST]], { seg: 10, steps: 1 }), (x, y) => mul(K.arrow, x < 0 ? 0.9 : 1), { p: [side.x, 0, side.z] });
  put(lathe([[0.06, 0], [0.095, 0.03], [0.115, 0.1], [0.08, 0.18], [0, 0.21]], { seg: 10, fillet: 0.02, steps: 1, cos: 0.2 }), tone, { p: [side.x, MAST - 0.02, side.z] });
  const fl = m.node('flag', [side.x, MAST - 0.42, side.z], st); m.add(flagGeo(), M(0xffffff, { tex: flagTex(tone), glow: 0.36 }), { in: fl, p: [0.05, 0, 0], ao: false });
}

export default {
  id: 'path_track', label: 'Path Track', family: 'Contraptions', size: [11, 2.15, 11.3],
  build(opts = {}) {
    const w = route(opts), pal = opts.palette || {}, hex = (c) => new THREE.Color(c).getHex(), tone = hex(pal.track ?? COLORS[opts.color] ?? opts.color ?? COLORS.gold), show = opts.show || 'rail', m = new Model(), g = m.root; K = { iron: hex(pal.iron ?? LOOK.iron), arrow: hex(pal.arrow ?? LOOK.arrow) };
    if (show === 'rail') buildRail(g, w, m, tone, opts); else if (show === 'dots') buildDots(g, w, tone, opts); else if (show === 'glow') buildGlow(g, w, m, tone, opts);
    buildLegs(w, m, opts);
    buildStart(w, m, tone, show); m.done({ ao: 0 });
    g.userData.route = w; const fl = g.getObjectByName('flag'); fl.children[0].geometry.userData.flat = fl.children[0].geometry.attributes.position.array.slice();
    g.traverse((x) => { if (x.isInstancedMesh) { x.instanceMatrix.needsUpdate = true; x.computeBoundingSphere(); x.geometry.boundingBox = new THREE.Box3().setFromPoints(w.P).expandByVector(V3(0.6, 0, 0.6)); } }); // the box covers every copy, so whatever measures the piece sees the whole route
    this.animate(g, 0, opts); g.getObjectByName('pointers')?.computeBoundingSphere(); return g; // the arrows are only in place now; measured earlier they vanished in close views
  },
  animate(group, t) {
    const w = group.userData.route, r = group.getObjectByName('runner'), p = group.getObjectByName('pointers'), f = group.getObjectByName('flag'), c = new THREE.Color();
    if (r) { const J = [...w.hubs, ...(w.closed ? [] : [0, w.L])]; for (let i = 0; i < r.count; i++) { const s = (i / r.count * w.L + 1.3 + t * 2.4) % w.L, F = w.ride(s); let k = 1; for (const h of J) { const d = Math.abs(h - s); k = Math.min(k, sstep(0.1, 0.6, w.closed ? Math.min(d, w.L - d) : d)); } place(r, i, F.p, F, TY, Math.max(0.01, k)); } r.instanceMatrix.needsUpdate = true; } // it slips into a lamp and out again
    if (p) { const A = p.userData.at, wave = Math.max(1, Math.round(w.L / 24)); A.forEach((q, i) => { const k = (((t / 2.4 - q.s / w.L * wave) % 1) + 1) % 1, b = sstep(0, 0.05, k) * (1 - sstep(0.12, 0.42, k)); p.setColorAt(i, c.setRGB(0.93 + 0.35 * b, 0.88 + 0.45 * b, 0.77 + 0.8 * b)); place(p, i, q.f.p, q.f, q.y, q.k * (1 + 0.22 * b)); }); p.instanceColor.needsUpdate = p.instanceMatrix.needsUpdate = true; } // clean cream at rest; its turn comes and it swells and goes white
    if (f) { // cloth: a wave that grows from the mast to the tail
      const q = f.children[0].geometry, a = q.attributes.position, n = q.attributes.normal, o = q.userData.flat; for (let i = 0; i < a.count; i++) { const x = o[i * 3], y = o[i * 3 + 1], u = x / FLAG[0], ph = t * TAU / 1.2 - u * 5.2 - y * 0.9, A = 0.13 * u; const slope = (0.13 / FLAG[0]) * Math.sin(ph) - A * 5.2 / FLAG[0] * Math.cos(ph); a.setXYZ(i, x, y - 0.1 * u * u, o[i * 3 + 2] + A * Math.sin(ph)); const sg = Math.sign(o[i * 3 + 2]), l = Math.hypot(slope, 1); if (Math.abs(n.getY(i)) < 0.9) n.setXYZ(i, -slope / l * sg, 0, sg / l); }
      a.needsUpdate = n.needsUpdate = true; f.rotation.set(0, Math.PI / 2 - 0.35 + Math.sin(t * TAU / 4.8) * 0.12, 0);
    }
  },
  variants: [
    { label: 'Rail', opts: {} },
    { label: 'Dots', opts: { show: 'dots' } },
    { label: 'Glow', opts: { show: 'glow', color: 'sky' } },
    { label: 'Rail in the air, on legs', opts: { color: 'ember', closed: false, posts: true, points: [[0, 0, 0], [2.6, 0.5, 2], [3.2, 1.5, 5], [0.4, 2.4, 7.4], [-3.4, 3.1, 6]] } },
    { label: 'Sharp corners', opts: { color: 'mint', closed: false, curve: 'line', points: [[0, 0, 0], [4, 0, 2.6], [-3, 0, 5.6], [3.4, 0, 8.4]] } },
    { label: 'Straight up and round', opts: { color: 'pink', closed: false, points: [[0, 0, 0], [0, 0, -3], [0, 1.2, -5.2], [0, 4, -5.6], [0.8, 6.4, -5.6], [3.4, 7, -5], [5.4, 6.8, -2.6]] } },
    { label: 'Rounded square', opts: { color: 'sky', closed: true, curve: 'round', radius: 1.2, points: [[0, 0, 0], [4, 0, 0], [4, 0, 6], [-4, 0, 6], [-4, 0, 0]] } },
  ],
  hitbox: (opts = {}) => {
    const w = route(opts), F = level(w).F, yaw = Math.atan2(F.x, F.z), p = w.at(0), low = opts.show === 'none' ? 0 : (DROP + DEEP) * w.air(p), c = Math.cos(yaw), s = Math.sin(yaw), q = stand(w), off = (x, z = 0) => [p.x + c * x + s * z, p.y - low, p.z - s * x + c * z];
    return [
      { type: 'box', size: [Math.abs(q.x) + 0.94, 0.056, 1.12], pos: off(Math.sign(q.x) * (Math.abs(q.x) - 0.26) / 2), rot: [0, yaw, 0], note: 'start deck: solid, low enough to walk over' },
      { type: 'box', size: [0.46, 0.56, 0.46], pos: off(q.x, q.z), rot: [0, yaw, 0], note: 'cast stand of the start post' },
      { type: 'cylinder', size: [0.09, MAST - 0.4], pos: off(q.x, q.z).map((v, i) => (i === 1 ? v + 0.56 : v)), note: 'mast' },
      ...legs(w, opts).map(({ joint, floor }) => ({ type: 'cylinder', size: [0.16, joint.y - floor], pos: [joint.x, floor, joint.z], note: 'leg' })),
    ];
  },
  palette: [
    { key: 'track', label: 'Track', design: '#ffbb0a', shades: [] },
    { key: 'iron', label: 'Ironwork', design: '#56618a', shades: [] },
    { key: 'arrow', label: 'Arrows', design: '#fff3d6', shades: [] },
  ],
  paletteKeeps: ['#c3cedd', '#dfe6f2'],
  notes: 'A steel rail on a low painted girder in the colour of the track. Broad dark clamps hold it to the ground like the sleepers of the old rail; where it climbs away it sinks just below the route, so riders sit on the steel, and plain collars take over from the clamps. Cream arrowheads swell and go white one after another to show the way, and sharp corners and both open ends get a round joint. The dots are beads that look right from every side, always with one on each corner and leg, and the glow is a deep-coloured light tube with a narrow pale core and lamps at its corners and arrows of light running along it. The start is a small deck with a flag. The deck, the post and any legs are solid; the rail stays walk-through as before.',
};
