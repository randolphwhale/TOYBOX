// Path Track, round 3, fourth pass. One plain rail in the colour of the track on a few plain dark sleepers, with flat cream arrows on top.
// On the ground the rail top is 0.15 m up. Where the route climbs away the rail sinks 0.17 m below it, so riders sit on it.
// opts.show: 'rail' (default) | 'dots' (plain beads) | 'glow' (one light line) | 'none' (only the start). opts.color: a name or a hex.
// The route is data: opts.points [[x, y, z], ...], opts.closed, opts.curve ('smooth' | 'round' | 'line'), opts.radius (round corners),
// or opts.path = a game Path ({ length, closed, nodeS, at(s), tangentAt(s) }). Local metres, first point = start = origin.
import { Model, M, THREE, TAU, V3, lathe, sstep } from '../worldkit.js';
import { route, sweep, rhythm, prism, basis, instances, place, square, beads, crossings, DROP, DEEP } from './_platforms_path_track.js';

const COLORS = { gold: 0xffbb0a, sky: 0x3fb2f5, mint: 0x35cf95, pink: 0xff6fae, white: 0xf3f4fa, ember: 0xff7a2e, violet: 0x9a63e0 };
const LOOK = { iron: 0x56618a, arrow: 0xfff3d6 }; let K = LOOK; // K: the colours of the piece being built
const PITCH = 8, DOT = 1, DOTS = 8;                             // metres between arrows on the rail; dots 1 m apart, every eighth an arrow
const POST = 0.86, MAST = 1.95, PLATE = 0.08;                   // the start pole stands this far beside the line, this tall, on a plate this thick

// ------------------------------------------------------------------ colour helpers: warm colours darken towards red, cool ones towards violet
const mul = (hex, k) => { const c = new THREE.Color(hex), h = { h: 0, s: 0, l: 0 }; c.getHSL(h); const warm = h.s > 0.3 && (h.h < 0.2 || h.h > 0.93); return c.lerp(new THREE.Color(warm ? 0x8c1a10 : 0x2a1a78), (1 - k) * 0.95).getHex(); };
const flat = (g, hex, side = 0.84) => { g = g.index ? g.toNonIndexed() : g; const N = g.attributes.normal, a = new Float32Array(N.count * 3), top = new THREE.Color(hex), low = new THREE.Color(mul(hex, side)); for (let i = 0; i < N.count; i++) (N.getY(i) > 0.5 ? top : low).toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }; // one colour, a little deeper on the sides
const slab = (o, y0, y1, top = 0, bottom = 0) => prism(o, -y1, -y0, top, bottom).rotateX(Math.PI / 2); // a flat plate: outline y becomes forward (+Z)
const disc = (r, y0, y1, seg = 16, c = 0.025) => lathe([[0, y0], [r, y0], [r, y1 - c], [r - c, y1], [0, y1]], { seg, fillet: 0, steps: 1, cos: 0.75 });
const paintwork = () => M(0xffffff, { kind: 'gloss', reflect: 0.03 }), card = () => M(0xffffff, { glow: 0.12 });

// ------------------------------------------------------------------ the rail: a bar with two sloping shoulders, on plain sleepers
const RAIL = [[-0.17, 0], [0.17, 0], [0.17, 0.085], [0.1, 0.15], [-0.1, 0.15], [-0.17, 0.085]], KEEL = (i) => i < 2; // its foot goes down as it leaves the ground
const sleeperGeo = (deep) => flat(slab([[-0.52, -0.2], [0.52, -0.2], [0.52, 0.2], [-0.52, 0.2]], -deep - 0.012, 0.07 - deep, 0.02), K.iron);
const arrowGeo = (k = 1) => flat(slab([[0, -0.18], [0.27, -0.32], [0, 0.36], [-0.27, -0.32]].map((p) => p.map((v) => v * k)), -0.03, 0.03, 0.012, 0.012), K.arrow, 0.8);
const TOP = 0.156, steep = (f) => Math.abs(f.F.y) > 0.75; // the middle of an arrow that lies on the rail

function buildRail(g, w, m, tone, o) {
  const mat = paintwork(), lay = (geo, f) => m.add(geo.applyMatrix4(basis(f)), mat, { ao: false }), side = mul(tone, 0.8);
  // each face has its own colour: the outline is swept once for the top and once for the rest
  m.add(sweep(w, RAIL, { cut: 0.2, keel: KEEL, tone: () => tone, skip: [0, 1, 5] }), mat, { ao: false }); m.add(sweep(w, RAIL, { cut: 0.2, keel: KEEL, tone: () => side, skip: [2, 3, 4], caps: false }), mat, { ao: false });
  const ends = w.closed ? [] : [0, w.L], joints = [...w.hubs, ...ends].filter((s) => s || !steep(w.ride(0)));
  for (const s of joints) { const f = w.ride(s); lay(flat(disc(0.34, -f.deep - 0.006, 0.17), tone), f); } // a plain round joint
  const { arrows, clamps } = rhythm(w, { pitch: PITCH }), L = legs(w, o), q = stand(w), l = level(w), plate = w.at(0).addScaledVector(l.R, q.x / 2).addScaledVector(l.F, q.z / 2); // no sleeper against the start plate
  for (const s of clamps) { if (L.some((q) => Math.abs(q.s - s) < 0.8)) continue; const f = w.ride(s, 0.2); if (f.p.distanceTo(plate) < q.r + 0.35) continue; lay(sleeperGeo(f.deep), f); }
  if (!arrows.length) arrows.push(joints.includes(0) ? { s: 0, k: 0.6, y: 0.02 } : { s: w.L / 2, k: 0.7 }); // too short for an arrow on the rail: it lies on the start joint
  pointers(g, w, arrows.map((q) => ({ ...q, y: TOP + (q.y || 0) })), o);
}
// An arrow is straight and a bend is not: it sits on the middle of its own stretch of bend, so the rail enters at the notch and leaves at the tip.
const seat = (w, s) => { const f = w.ride(s, 0.38), m = w.ride(s - 0.38).p.add(w.ride(s + 0.38).p).multiplyScalar(0.5).sub(f.p).dot(f.R); f.p.addScaledVector(f.R, m * 0.6); f.k = Math.max(0.7, Math.min(1, 1.12 - 3 * Math.abs(m))); return f; }; // and smaller in a very tight one
// The arrows light up one after another in the direction of travel (animate), so nothing has to slide along the rail.
function pointers(g, w, A, o) { if (o.runner === false || !A.length) return; const im = instances(arrowGeo(o.show === 'dots' ? 1.35 : 1), card(), A.length, 'pointers'); im.userData.at = A.map((q) => { const f = q.s ? seat(w, q.s) : w.ride(0); return { ...q, k: q.k * (f.k ?? 1), f }; }); g.add(im); }
// Legs: a plain post under each corner of the route that is in the air. Its round top seats under a slope too.
function legs(w, o) {
  if (!o.posts) return []; const out = []; w.nodes.forEach((n, i) => { const s = w.nodeS[i], f = w.ride(s), end = !w.closed && (s < 0.05 || s > w.L - 0.05); if (!i || f.over < 0.6 || f.U.y < 0.3) return; const deep = o.show === 'glow' ? -0.04 : o.show === 'dots' ? 0.12 : f.deep, joint = f.p.clone().addScaledVector(f.U, -deep - 0.1), floor = n.y - f.over; // steeper than this a post would stand in the rail
    for (let k = 0; k <= w.n; k += 3) { const p = w.P[k]; if (p.y < joint.y - 0.25 && Math.hypot(p.x - joint.x, p.z - joint.z) < 0.42) return; } out.push({ s, f, end, joint, floor }); }); return out;
}
function buildLegs(w, m, o) {
  for (const { joint, floor } of legs(w, o)) { const h = joint.y - floor;
    m.add(flat(lathe([[0, 0], [0.13, 0], [0.13, h], [0.09, h + 0.09], [0, h + 0.12]], { seg: 10, fillet: 0, steps: 1, cos: 0.6 }), K.iron, 1), paintwork(), { p: [joint.x, floor, joint.z], ao: false }); }
}

// ------------------------------------------------------------------ dots: plain round beads, now and then an arrow
const corner = (w, s) => (w.closed || (s > 0.3 && s < w.L - 0.3)) && w.frame(s - 0.1, 0.05).F.angleTo(w.frame(s + 0.1, 0.05).F) > 0.5; // any sharp corner, up and down too
const bead = (f) => 0.07 - 0.1 * f.a; // centre height: sunk in the ground, or just under the riders in the air
function buildDots(g, w, tone, o) {
  const B = beads(w, [...w.hubs, ...w.nodes.map((_, i) => w.nodeS[i]).filter((s) => corner(w, s)), ...legs(w, o).map((q) => q.s), ...crossings(w)], { space: DOT, every: DOTS });
  const q = stand(w), l = level(w), post = w.at(0).addScaledVector(l.R, q.x).addScaledVector(l.F, q.z), clear = (a, d) => a.filter((s) => { const p = w.at(s); return Math.abs(p.y - post.y) > 2.2 || Math.hypot(p.x - post.x, p.z - post.z) > d; }), S = clear(B.dots, 0.6), A = clear(B.arrows, 0.75); // clear of the start pole
  const ball = flat(lathe(Array.from({ length: 7 }, (_, i) => [Math.sin(i / 6 * Math.PI) * 0.2, -Math.cos(i / 6 * Math.PI) * 0.2]), { seg: 10, fillet: 0, steps: 1, cos: 0 }), tone, 1);
  const im = instances(ball, paintwork(), S.length, 'dots'); S.forEach((s, i) => { const f = w.ride(s); place(im, i, f.p, f, bead(f)); }); g.add(im); pointers(g, w, A.map((s) => ({ s, k: 0.9, y: bead(w.ride(s)) + 0.02 })), o);
}
// ------------------------------------------------------------------ glow: one line of light, with a round end at corners and ends
const TY = 0.1, TUBE = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * TAU; return [Math.cos(a) * 0.09, TY + Math.sin(a) * 0.09]; });
function buildGlow(w, m, tone) {
  const light = M(0xffffff, { kind: 'glow' }), lit = new THREE.Color(tone).lerp(new THREE.Color(0xffffff), 0.1).getHex(), put = (geo) => m.add(geo, light, { ao: false, shadow: false });
  put(sweep(w, TUBE, { tone: () => lit }));
  for (const s of [...w.hubs, ...(w.closed ? [] : [0, w.L])]) put(flat(disc(0.17, 0.01, 0.2, 12, 0.05), lit, 1).applyMatrix4(basis(w.ride(s))));
}

// ------------------------------------------------------------------ the start: one round plate the line runs over, a pole beside the line, a flag
const FLAG = [0.95, 0.58], NX = 8;
function flagGeo() { // plain cloth with thickness; waved in animate
  const [L, T] = FLAG, z = 0.028, pos = [], idx = [], P = (i, j, d) => [i / NX * L, (j - 0.5) * T, d], q = (...v) => { const k = pos.length / 3; for (const p of v) pos.push(...p); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let i = 0; i < NX; i++) { q(P(i, 0, z), P(i + 1, 0, z), P(i + 1, 1, z), P(i, 1, z)); q(P(i, 1, -z), P(i + 1, 1, -z), P(i + 1, 0, -z), P(i, 0, -z)); q(P(i, 0, -z), P(i + 1, 0, -z), P(i + 1, 0, z), P(i, 0, z)); q(P(i, 1, z), P(i + 1, 1, z), P(i + 1, 1, -z), P(i, 1, -z)); }
  q(P(NX, 0, z), P(NX, 0, -z), P(NX, 1, -z), P(NX, 1, z)); q(P(0, 0, -z), P(0, 0, z), P(0, 1, z), P(0, 1, -z));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.length / 3 * 2, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const level = (w) => square(w.frame(0).F.clone().setY(0).lengthSq() > 0.02 ? w.frame(0).F.clone().setY(0).normalize() : w.R[0].clone().cross(V3(0, 1, 0)), w.R[0]); // the start stands level, whatever the route does
// The pole is beside the line on its left. Where the route crosses itself at the start it may take the other side or an end of the plate, whichever is clear.
const stand = (w) => { if (w.stand) return w.stand; const f = level(w), p0 = w.at(0), pts = w.P.filter((p) => Math.abs(p.y - p0.y) < 1.2 && p.distanceTo(p0) < 2.4); let best = null;
  for (const x of [POST, -POST, 1.15, -1.15]) for (const z of [0, 0.22, -0.22]) { const c = p0.clone().addScaledVector(f.R, x).addScaledVector(f.F, z), d = Math.min(0.62, ...pts.map((p) => Math.hypot(p.x - c.x, p.z - c.z))); if (!best || d > best.d + 0.02) best = { x, z, d }; } best.r = Math.abs(best.x) / 2 + 0.32; return (w.stand = best); };
function buildStart(w, m, tone, show) {
  const f = level(w).F, p0 = w.at(0), low = show === 'none' ? 0 : (DROP + DEEP) * w.air(p0), st = m.node('start', [p0.x, p0.y - low, p0.z], null, [0, Math.atan2(f.x, f.z), 0]), q = stand(w), put = (geo, p) => m.add(geo, paintwork(), { in: st, ao: false, p });
  put(flat(disc(q.r, -0.012, PLATE, 20, 0.02), K.iron), [q.x / 2, 0, q.z / 2]);
  if (show !== 'rail') put(arrowGeo(1.35), [0, PLATE + (show === 'glow' ? 0.14 : 0.028), 0]);
  put(flat(lathe([[0, 0.03], [0.065, 0.03], [0.065, MAST - 0.03], [0.035, MAST], [0, MAST]], { seg: 10, fillet: 0, steps: 1, cos: 0.6 }), K.arrow, 1), [q.x, 0, q.z]);
  const fl = m.node('flag', [q.x, MAST - 0.4, q.z], st); m.add(flagGeo(), M(tone, { glow: 0.25 }), { in: fl, p: [0.05, 0, 0], ao: false });
}

const piece = {
  id: 'path_track', label: 'Path Track', family: 'Contraptions', size: [11.2, 1.95, 11.8],
  build(opts = {}) {
    const w = route(opts), pal = opts.palette || {}, hex = (c) => new THREE.Color(c).getHex(), tone = hex(pal.track ?? COLORS[opts.color] ?? opts.color ?? COLORS.gold), show = opts.show || 'rail', m = new Model(), g = m.root; K = { iron: hex(pal.iron ?? LOOK.iron), arrow: hex(pal.arrow ?? LOOK.arrow) };
    if (show === 'rail') buildRail(g, w, m, tone, opts); else if (show === 'dots') buildDots(g, w, tone, opts); else if (show === 'glow') buildGlow(w, m, tone);
    buildLegs(w, m, opts);
    buildStart(w, m, tone, show); m.done({ ao: 0 });
    g.userData.route = w; const fl = g.getObjectByName('flag'); fl.children[0].geometry.userData.flat = fl.children[0].geometry.attributes.position.array.slice();
    g.traverse((x) => { if (x.isInstancedMesh) { x.instanceMatrix.needsUpdate = true; x.computeBoundingSphere(); x.geometry.boundingBox = new THREE.Box3().setFromPoints(w.P).expandByVector(V3(0.6, 0, 0.6)); } }); // the box covers every copy, so whatever measures the piece sees the whole route
    piece.animate(g, 0); g.getObjectByName('pointers')?.computeBoundingSphere(); return g; // the arrows are only in place now; measured earlier they vanished in close views
  },
  animate(group, t) {
    const w = group.userData.route, p = group.getObjectByName('pointers'), f = group.getObjectByName('flag'), c = new THREE.Color();
    if (p) { const A = p.userData.at, wave = Math.max(1, Math.round(w.L / 24)); A.forEach((q, i) => { const k = (((t / 2.4 - q.s / w.L * wave) % 1) + 1) % 1, b = sstep(0, 0.05, k) * (1 - sstep(0.12, 0.42, k)); p.setColorAt(i, c.setScalar(0.94 + 0.3 * b)); place(p, i, q.f.p, q.f, q.y, q.k * (1 + 0.14 * b)); }); p.instanceColor.needsUpdate = p.instanceMatrix.needsUpdate = true; } // each swells a little and brightens when its turn comes
    if (f) { // cloth: a wave that grows away from the pole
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
    { label: 'Straight up and round', opts: { color: 'pink', closed: false, points: [[0, 0, 0], [0, 0, -2.4], [0, 1, -4.2], [0, 3.4, -4.7], [0, 5.6, -5.2], [0.3, 6.3, -7.2], [2.6, 6.3, -9]] } },
    { label: 'Rounded square', opts: { color: 'sky', closed: true, curve: 'round', radius: 1.2, points: [[0, 0, 0], [4, 0, 0], [4, 0, 6], [-4, 0, 6], [-4, 0, 0]] } },
  ],
  hitbox: (opts = {}) => {
    const w = route(opts), F = level(w).F, yaw = Math.atan2(F.x, F.z), p = w.at(0), low = opts.show === 'none' ? 0 : (DROP + DEEP) * w.air(p), c = Math.cos(yaw), s = Math.sin(yaw), q = stand(w), off = (x, z = 0) => [p.x + c * x + s * z, p.y - low, p.z - s * x + c * z];
    return [
      { type: 'cylinder', size: [q.r, PLATE], pos: off(q.x / 2, q.z / 2), note: 'start plate: solid, low enough to walk over' },
      { type: 'cylinder', size: [0.09, MAST], pos: off(q.x, q.z), note: 'pole' },
      ...legs(w, opts).map(({ joint, floor }) => ({ type: 'cylinder', size: [0.14, joint.y - floor], pos: [joint.x, floor, joint.z], note: 'leg' })),
    ];
  },
  palette: [
    { key: 'track', label: 'Track', design: '#ffbb0a', shades: [] },
    { key: 'iron', label: 'Sleepers, plate and legs', design: '#56618a', shades: [] },
    { key: 'arrow', label: 'Arrows and pole', design: '#fff3d6', shades: [] },
  ],
  paletteKeeps: [],
  blurb: 'Shows the route something follows. The arrows light up one after another in the direction of travel, and a flag marks the start.',
  notes: 'One plain rail in the colour of the track, on a few dark sleepers like the old rail look. Flat cream arrows brighten one after another to show the way, and sharp corners and open ends get a plain round joint. Where the route climbs, the rail sinks just below it, so riders sit on it. Dots are plain beads and arrows, and Glow is one line of light. The start is a round plate with a pole and a flag. The plate, the pole and any legs are solid; the rail stays walk-through as before.',
};
export default piece;
