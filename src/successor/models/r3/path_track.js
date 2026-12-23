// Path Track, round 3. A steel running rail on a painted girder. Footed saddles grip the girder at a fixed pitch, the way sleepers
// do, and arrowhead plates let the rail through their middle, so the rail itself is the shaft of every arrow.
// opts.show: 'rail' (default) | 'dots' (enamel road studs) | 'glow' (a light tube in clips) | 'none' (only the start). opts.color: a name or a hex.
// The route is data: opts.points [[x, y, z], ...], opts.closed, opts.curve ('smooth' | 'round' | 'line'), opts.radius (round corners),
// or opts.path = a game Path ({ length, closed, nodeS, at(s), tangentAt(s) }). Local metres, first point = start = origin.
import { Model, M, THREE, TAU, V3, lathe, extrude, rbox, mergeGeos, sstep, picture, paint, softBlobs, css } from '../worldkit.js';
import { route, sweep, places, instances, place, square } from './_platforms_path_track.js';

const COLORS = { gold: 0xffbb0a, sky: 0x3fb2f5, mint: 0x35cf95, pink: 0xff6fae, white: 0xf3f4fa, ember: 0xff7a2e, violet: 0x9a63e0 };
const STEEL = 0xc3cedd, BOLT = 0xdfe6f2, LOOK = { iron: 0x56618a, arrow: 0xfff3d6 }; let K = LOOK; // K: the colours of the piece being built
const SADDLE = 1.8, BAY = 3, DOT = 1, DOTS = 5, CLIP = 3, PULSE = 5; // metres between saddles; an arrow every third bay; dots 1 m apart, every fifth an arrow
const POST = 0.86, MAST = 1.95;                                // the start post stands this far beside the line, this tall

// ------------------------------------------------------------------ colour helpers: warm colours darken towards red, cool ones towards violet
const mul = (hex, k) => { const c = new THREE.Color(hex), h = { h: 0, s: 0, l: 0 }; c.getHSL(h); const warm = h.s > 0.3 && (h.h < 0.2 || h.h > 0.93); return c.lerp(new THREE.Color(k > 1 ? 0xfffbe8 : warm ? 0x8c1a10 : 0x2a1a78), k < 1 ? (1 - k) * 0.95 : k - 1).getHex(); };
const tintGeo = (g, fn) => { g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, N = g.attributes.normal, a = new Float32Array(P.count * 3), c = new THREE.Color(); for (let i = 0; i < P.count; i++) { c.set(typeof fn === 'number' ? fn : fn(P.getX(i), P.getY(i), P.getZ(i), N.getY(i))); a[i * 3] = c.r * 1.12; a[i * 3 + 1] = c.g * 1.12; a[i * 3 + 2] = c.b * 1.12; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const enamel = () => M(0xffffff, { kind: 'gloss', reflect: 0.03, tex: paint('ptEnamel', 128, 128, 1.6, (g, w, h) => { g.fillStyle = '#fbfbfb'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 11, 12, 18, 44, ['#a79cc4', '#ffffff'], 0.16); }) });
// steel rolled along its length: long bright streaks and a dark seam under the head
const rolled = () => M(STEEL, { kind: 'metal', reflect: 0.42, tex: paint('ptSteel', 64, 128, [1, 2.4], (g, w, h) => { g.fillStyle = '#f1f4f9'; g.fillRect(0, 0, w, h); for (const [x, k, a] of [[6, 5, 0.1], [22, 3, 0.12], [30, 6, -0.7], [41, 4, 0.1], [55, 6, 0.08]]) { g.fillStyle = a < 0 ? `rgba(255,255,255,${-a})` : `rgba(60,70,130,${a})`; g.fillRect(x, 0, k, h); } }) });

// ------------------------------------------------------------------ the rail
const H = 0.3; // top of the running rail
const GIRDER = [[-0.15, 0.02], [0.15, 0.02], [0.15, 0.06], [0.085, 0.085], [0.085, 0.13], [0.25, 0.165], [0.25, 0.21], [0.225, 0.235], [0.085, 0.235], [-0.085, 0.235], [-0.225, 0.235], [-0.25, 0.21], [-0.25, 0.165], [-0.085, 0.13], [-0.085, 0.085], [-0.15, 0.06]];
const GLOW = [0.55, 0.55, 0.72, 0.6, 0.62, 0.74, 1.06, 1.04, 0.84]; // painted light per outline point: bright outer edge, shadow beside the rail, dark web
const HEAD = [[-0.068, 0.225], [0.068, 0.225], [0.068, 0.272], [0.045, H], [-0.045, H], [-0.068, 0.272]];
const saddleGeo = () => { // one yoke: feet on the ground, cheeks round the girder, claws over its flange
  const half = [[0.46, 0, 0], [0.46, 0.055, 0], [0.335, 0.075, 0], [0.305, 0.125, 0], [0.305, 0.25, 0], [0.285, 0.27, 0], [0.19, 0.27, 0], [0.17, 0.2, 0]];
  const yoke = extrude([...half, ...half.slice().reverse().map(([x, y, r]) => [-x, y, r])], 0.24, { bevel: 0.022, round: 0, steps: 1, bseg: 1 });
  const bolt = (x) => tintGeo(lathe([[0.052, 0.05], [0.048, 0.095], [0, 0.102]], { seg: 6, fillet: 0, steps: 1, cos: 0.6 }).translate(x, 0, 0), BOLT);
  return mergeGeos([tintGeo(yoke, (x, y, z, ny) => mul(K.iron, ny > 0.5 ? 1.16 : 0.72 + 0.3 * sstep(0, 0.25, y))), bolt(0.395), bolt(-0.395)]);
};
const arrowHead = (w, l, t, notch) => [[-w, -l, 0.03], [0, -l + notch, 0.02], [w, -l, 0.03], [w, -l + t, 0.05], [0, l, 0.04], [-w, -l + t, 0.05]];
const lay = (g) => g.rotateX(Math.PI / 2); // outline y becomes forward (+Z)
const pointerGeo = () => { // a slate shoe clamped over the girder, with a cream enamel arrowhead let into it, flush with the rail
  const a = lay(extrude(arrowHead(0.4, 0.4, 0.1, 0.13), 0.05, { bevel: 0.014, steps: 1, bseg: 1 })).translate(0, 0.302, 0), b = lay(extrude(arrowHead(0.47, 0.49, 0.12, 0.13), 0.16, { bevel: 0.022, steps: 1, bseg: 1 })).translate(0, 0.228, 0);
  return mergeGeos([tintGeo(a, (x, y, z, ny) => mul(K.arrow, ny > 0.5 ? 1 : 0.8)), tintGeo(b, (x, y, z, ny) => mul(K.iron, ny > 0.5 ? 1.02 : 0.7 + 0.25 * sstep(0.14, 0.3, y)))]);
};
const drumGeo = (tone) => mergeGeos([ // a turned bearing: where two rails meet at a sharp corner, and at the end of an open route
  tintGeo(lathe([[0, 0], [0.52, 0], [0.52, 0.06], [0.44, 0.09], [0.42, 0.13]], { seg: 18, fillet: 0.02, steps: 1, cos: 0.6 }), (x, y) => mul(K.iron, 0.75 + 0.3 * sstep(0, 0.1, y))),
  tintGeo(lathe([[0.42, 0.11], [0.46, 0.14], [0.46, 0.275], [0.43, 0.31], [0.31, 0.31], [0.29, 0.285]], { seg: 18, fillet: 0, steps: 1, cos: 0.6 }), (x, y, z, ny) => mul(tone, ny > 0.5 ? 1.08 : 0.72 + 0.2 * sstep(0.1, 0.25, y))),
  tintGeo(lathe([[0.3, 0.285], [0, 0.29]], { seg: 18, fillet: 0, steps: 1 }), mul(K.iron, 0.8)),
  tintGeo(lathe([[0.15, 0.28], [0.15, 0.33], [0.115, 0.35], [0, 0.35]], { seg: 6, fillet: 0, steps: 1, cos: 0.6 }), BOLT)]);

function buildRail(g, w, m, tone, o) {
  const paintIt = enamel(), beam = sweep(w, GIRDER, { cut: 0.3, tone: (j) => mul(tone, GLOW[j < 9 ? j : 17 - j] ?? 0.55) }); beam.attributes.color.array.forEach((v, i, a) => { a[i] = v * 1.12; });
  m.add(beam, paintIt, { ao: false }); m.add(sweep(w, HEAD, { cut: 0.3, tone: (j) => (j < 2 ? 0x7d86a8 : 0xffffff) }), rolled(), { ao: false });
  const drum = (s) => { const { F, R, U } = w.frame(s), e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, F), 'YXZ'); m.add(drumGeo(tone), paintIt, { p: w.at(s).toArray(), r: [e.x, e.y, e.z], ao: false }); };
  w.hubs.forEach(drum); if (!w.closed) drum(w.L);
  const S = [w.closed ? 0 : 0.1, ...places(w, SADDLE, { hub: 0.75, start: 0.75, end: 0.6, own: 0.6 })], sad = instances(saddleGeo(), paintIt, S.length, 'saddles'); S.forEach((s, i) => place(sad, i, w.at(s), w.frame(s, 0.2), i ? 0 : 0.06)); g.add(sad); // the first one stands on the start deck
  const A = []; for (let i = 0; i + 1 < S.length; i++) if (i % BAY === 1 && S[i + 1] - S[i] < SADDLE * 1.6) A.push((S[i] + S[i + 1]) / 2); if (!A.length && S.length) A.push(S[S.length - 1] + 0.45);
  pointers(g, w, A, pointerGeo(), paintIt, o);
}
// Direction pointers light up one after another in the direction of travel (animate), so nothing has to slide along the rail.
function pointers(g, w, A, geo, mat, o) { if (o.runner === false || !A.length) return; const im = instances(geo, mat, A.length, 'pointers'); A.forEach((s, i) => place(im, i, w.at(s), w.frame(s, 0.3))); im.userData.s = A; g.add(im); }

// ------------------------------------------------------------------ dots: enamel studs in a steel collar, every fifth one an arrowhead
function buildDots(g, w, tone, o) {
  const n = Math.max(2, Math.round(w.L / DOT)), all = Array.from({ length: n }, (_, i) => (w.closed ? i / n : i / (n - 1)) * w.L).filter((s) => s > 0.7 && (!w.closed || s < w.L - 0.7)), A = all.filter((_, i) => i % DOTS === DOTS - 1), S = all.filter((_, i) => i % DOTS !== DOTS - 1);
  const stud = mergeGeos([tintGeo(lathe([[0, 0], [0.21, 0], [0.21, 0.065], [0.165, 0.1]], { seg: 10, fillet: 0, steps: 1, cos: 0.6 }), (x, y) => mul(K.iron, 0.7 + 0.5 * sstep(0, 0.09, y))), tintGeo(lathe([[0.165, 0.09], [0.15, 0.15], [0.09, 0.19], [0, 0.205]], { seg: 10, fillet: 0, steps: 1, cos: 0.2 }), (x, y) => mul(tone, 0.72 + 0.4 * sstep(0.09, 0.2, y)))]);
  const head = mergeGeos([tintGeo(lay(extrude(arrowHead(0.36, 0.3, 0.13, 0.2), 0.09, { bevel: 0.02, steps: 1, bseg: 1 })).translate(0, 0.045, 0), (x, y) => mul(K.iron, 0.7 + 0.5 * sstep(0, 0.09, y))), tintGeo(lay(extrude(arrowHead(0.285, 0.23, 0.1, 0.17), 0.12, { bevel: 0.035, steps: 1, bseg: 1 })).translate(0, 0.13, 0), (x, y) => mul(K.arrow, 0.75 + 0.25 * sstep(0.09, 0.19, y)))]); for (const q of [stud, head]) q.scale(1.18, 1.05, 1.18);
  const im = instances(stud, enamel(), S.length, 'dots'); S.forEach((s, i) => place(im, i, w.at(s), w.frame(s))); g.add(im); pointers(g, w, A, head, enamel(), o);
}
// ------------------------------------------------------------------ glow: a light tube held in clips, with arrowheads of light running along it
const TY = 0.17, round = (r, n, y) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * TAU; return [Math.cos(a) * r, y + Math.sin(a) * r]; });
function buildGlow(g, w, m, tone, o) {
  const light = M(0xffffff, { kind: 'glow' }), hot = new THREE.Color(tone).lerp(new THREE.Color(0xffffff), 0.38).getHex();
  m.add(sweep(w, round(0.07, 8, TY), { tone: (j, x, y) => (y > TY ? hot : tone) }), light, { ao: false, shadow: false });
  const halo = M(new THREE.Color(tone).lerp(new THREE.Color(0xffffff), 0.2).getHex(), { kind: 'glow', opacity: 0.8, tex: picture('ptHalo', 64, 4, (q, W, h) => { const l = q.createLinearGradient(0, 0, W, 0); for (const [t, a] of [[0, 0], [0.25, 0.16], [0.42, 0.6], [0.5, 0.95], [0.58, 0.6], [0.75, 0.16], [1, 0]]) l.addColorStop(t, `rgba(255,255,255,${a})`); q.fillStyle = l; q.fillRect(0, 0, W, h); }) });
  m.add(ribbon(w, 0.32, TY - 0.05), halo, { ao: false, shadow: false });
  const S = [...(w.closed ? [0] : [0.02, w.L - 0.02]), ...places(w, CLIP, { hub: 0.5, start: 0.8, end: 0.6, own: 0.5 })], half = [[0.22, 0, 0], [0.22, 0.05, 0.01], [0.12, 0.08, 0], [0.12, 0.225, 0], [0.09, 0.265, 0]], clip = tintGeo(extrude([...half, ...half.slice().reverse().map(([x, y, r]) => [-x, y, r])], 0.2, { bevel: 0.02, round: 0, steps: 1, bseg: 1 }), (x, y, z, ny) => mul(K.iron, ny > 0.5 ? 1.15 : 0.75 + 0.25 * sstep(0, 0.2, y)));
  const im = instances(clip, enamel(), S.length, 'clips'); S.forEach((s, i) => place(im, i, w.at(s), w.frame(s), i ? 0 : 0.05)); g.add(im);
  if (o.runner === false) return; const n = Math.max(1, Math.round(w.L / PULSE)), run = instances(tintGeo(lay(extrude(arrowHead(0.3, 0.3, 0.1, 0.22), 0.16, { bevel: 0.05, steps: 1, bseg: 1 })), (x, y) => (y > 0 ? 0xffffff : hot)), light, n, 'runner'); run.castShadow = run.receiveShadow = false; run.frustumCulled = false; g.add(run);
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
function buildStart(w, m, tone, show) {
  const f = square(w.frame(0).F.clone().setY(0).lengthSq() > 0.02 ? w.frame(0).F.clone().setY(0).normalize() : w.R[0].clone().cross(V3(0, 1, 0)), w.R[0]).F, st = m.node('start', w.at(0).toArray(), null, [0, Math.atan2(f.x, f.z), 0]), e = enamel();
  const put = (geo, t, o = {}) => m.add(tintGeo(geo, t), e, { in: st, ao: false, ...o });
  // deck: slate casting with a painted top plate let into it
  const oct = (x0, x1, l, c) => [[x0, -l + c, 0], [x0 + c, -l, 0], [x1 - c, -l, 0], [x1, -l + c, 0], [x1, l - c, 0], [x1 - c, l, 0], [x0 + c, l, 0], [x0, l - c, 0]];
  put(lay(extrude(oct(-0.56, 1.2, 0.52, 0.14), 0.07, { bevel: 0.022, round: 0, bseg: 1 })).translate(0, 0.035, 0), (x, y, z, ny) => mul(K.iron, ny > 0.5 ? 1.1 : 0.72));
  put(lay(extrude(oct(-0.44, 1.08, 0.4, 0.1), 0.05, { bevel: 0.016, round: 0, bseg: 1 })).translate(0, 0.07, 0), (x, y, z, ny) => (ny > 0.5 ? mul(K.arrow, 0.86 + 0.14 * sstep(0.2, 0.42, Math.abs(x))) : mul(K.iron, 0.62)));
  if (show === 'dots' || show === 'none') { put(lay(extrude(arrowHead(0.33, 0.3, 0.12, 0.2), 0.07, { bevel: 0.02, steps: 1, bseg: 1 })).translate(0, 0.115, 0), (x, y, z, ny) => mul(tone, ny > 0.5 ? 1 : 0.7)); }
  // stand
  put(rbox(0.46, 0.06, 0.46, 0.02, { seg: 1 }), mul(K.iron, 0.8), { p: [POST, 0.085, 0] });
  put(lathe([[0.3, 0], [0.3, 0.06], [0.2, 0.34], [0.2, 0.4], [0, 0.42]], { seg: 4, fillet: 0.03, steps: 1, cos: 0.6 }).rotateY(Math.PI / 4), (x, y, z, ny) => mul(tone, 0.7 + 0.35 * sstep(0, 0.4, y) + (ny > 0.6 ? 0.1 : 0)), { p: [POST, 0.14, 0] });
  put(lathe([[0.1, 0], [0.1, 0.09], [0.075, 0.12]], { seg: 10, fillet: 0.015, steps: 1 }), BOLT, { p: [POST, 0.55, 0] });
  put(lathe([[0.06, 0.6], [0.06, MAST]], { seg: 10, steps: 1 }), (x, y) => mul(K.arrow, x < 0 ? 0.9 : 1), { p: [POST, 0, 0] });
  put(lathe([[0.06, 0], [0.095, 0.03], [0.115, 0.1], [0.08, 0.18], [0, 0.21]], { seg: 10, fillet: 0.02, steps: 1, cos: 0.2 }), tone, { p: [POST, MAST - 0.02, 0] });
  const fl = m.node('flag', [POST, MAST - 0.42, 0], st); m.add(flagGeo(), M(0xffffff, { tex: flagTex(tone), glow: 0.36 }), { in: fl, p: [0.05, 0, 0], ao: false });
}
const posts = (w, o) => (o.posts ? w.nodes.filter((p, i) => i && p.y > 0.6) : []);

export default {
  id: 'path_track', label: 'Path Track', family: 'Contraptions', size: [11, 2.15, 11.3],
  build(opts = {}) {
    const w = route(opts), pal = opts.palette || {}, hex = (c) => new THREE.Color(c).getHex(), tone = hex(pal.track ?? COLORS[opts.color] ?? opts.color ?? COLORS.gold), show = opts.show || 'rail', m = new Model(), g = m.root; K = { iron: hex(pal.iron ?? LOOK.iron), arrow: hex(pal.arrow ?? LOOK.arrow) };
    if (show === 'rail') buildRail(g, w, m, tone, opts); else if (show === 'dots') buildDots(g, w, tone, opts); else if (show === 'glow') buildGlow(g, w, m, tone, opts);
    for (const p of posts(w, opts)) { m.add(tintGeo(lathe([[0, 0], [0.34, 0], [0.34, 0.07], [0.15, 0.2], [0.11, 0.26], [0.11, p.y - 0.2], [0.2, p.y - 0.06], [0.2, p.y + 0.03], [0, p.y + 0.03]], { seg: 8, fillet: 0.015, steps: 1, cos: 0.75 }), (x, y) => mul(K.iron, 0.8 + 0.25 * sstep(0, p.y, y))), enamel(), { p: [p.x, 0, p.z], ao: false }); }
    buildStart(w, m, tone, show); m.done({ ao: 0 });
    g.userData.route = w; const fl = g.getObjectByName('flag'); fl.children[0].geometry.userData.flat = fl.children[0].geometry.attributes.position.array.slice();
    g.traverse((x) => { if (x.isInstancedMesh) { x.instanceMatrix.needsUpdate = true; x.computeBoundingSphere(); x.geometry.boundingBox = new THREE.Box3().setFromPoints(w.P).expandByVector(V3(0.6, 0, 0.6)); } }); // the box covers every copy, so whatever measures the piece sees the whole route
     this.animate(g, 0, opts); return g;
  },
  animate(group, t) {
    const w = group.userData.route, r = group.getObjectByName('runner'), p = group.getObjectByName('pointers'), f = group.getObjectByName('flag'), c = new THREE.Color();
    if (r) { for (let i = 0; i < r.count; i++) { const s = (i / r.count * w.L + 1.3 + t * 2.4) % w.L, k = Math.max(0.01, w.closed ? 1 : sstep(0, 0.6, s) * sstep(0, 0.6, w.L - s)); place(r, i, w.at(s), w.frame(s), TY, k); } r.instanceMatrix.needsUpdate = true; }
    if (p) { const A = p.userData.s, wave = Math.max(1, Math.round(w.L / 24)); A.forEach((s, i) => { const k = (((t / 2.4 - s / w.L * wave) % 1) + 1) % 1, b = 0.93 + 0.3 * sstep(0, 0.06, k) * (1 - sstep(0.08, 0.4, k)); p.setColorAt(i, c.setScalar(b)); }); p.instanceColor.needsUpdate = true; }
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
    const w = route(opts), F = w.at(0.12).sub(w.at(0)), yaw = Math.atan2(F.x, F.z), p = w.at(0), c = Math.cos(yaw), s = Math.sin(yaw), off = (x) => [p.x + c * x, p.y, p.z - s * x];
    return [
      { type: 'box', size: [1.76, 0.09, 1.04], pos: off(0.32), rot: [0, yaw, 0], note: 'start deck: solid, low enough to walk over' },
      { type: 'box', size: [0.46, 0.56, 0.46], pos: off(POST), rot: [0, yaw, 0], note: 'cast stand of the start post' },
      { type: 'cylinder', size: [0.09, MAST - 0.4], pos: off(POST).map((v, i) => (i === 1 ? v + 0.56 : v)), note: 'mast' },
      ...posts(w, opts).map((q) => ({ type: 'cylinder', size: [0.16, q.y], pos: [q.x, 0, q.z], note: 'leg' })),
    ];
  },
  palette: [
    { key: 'track', label: 'Track', design: '#ffbb0a', shades: [] },
    { key: 'iron', label: 'Ironwork', design: '#56618a', shades: [] },
    { key: 'arrow', label: 'Arrows', design: '#fff3d6', shades: [] },
  ],
  paletteKeeps: ['#c3cedd', '#dfe6f2'],
  notes: 'A steel rail on a painted girder in the colour of the track. Dark footed clamps hold it at a fixed pitch, as the sleepers of the old rail did, and cream arrowheads light up one after another to show the way. It lies level on the ground, climbs, turns upright and loops, and sharp corners and open ends get a round joint. The dots are now enamel studs with arrowheads, and the glow is a light tube in clips with arrows of light running along it. The start is a small deck with a flag in the track colour. The deck and the post are solid; the rail stays walk-through as before.',
};
