// The Road (src/parts/road.js) along any path: no hole, no fold and no second layer on every path of dev/road/paths.mjs; the solid is what is
// drawn; as a carpet it lies on the land, goes where that goes and is gone where that is gone; a line goes right round a planet (terrain/laid.js);
// karts drive it without a bump and feel what it is made of. And "Kart surface" is no choice any more, while old levels keep theirs.
//   node dev/qa/successor/road.test.mjs [--only=shape,solid,carpet,planet,drive,surface]
import { engine, makeWorld, stubInput, setInput, onlyTokens } from '../lib.mjs';
import { PATHS, roadOf } from '../../road/paths.mjs';
import * as R from '../../../src/terrain/road.js';
import { layDrawn, Laid } from '../../../src/terrain/laid.js';
import { placeOf } from '../../../src/terrain/roads.js';
import { kartFollows } from '../../road/drive.mjs';
const only = onlyTokens(), want = (k) => !only?.length || only.includes(k); let bad = 0, n = 0; const ok = (what, pass, more = '') => { n++; if (!pass) { bad++; console.log(`FAIL ${what}${more ? ': ' + more : ''}`); } else console.log(`ok   ${what}${more ? ': ' + more : ''}`); };
const { registry, THREE } = await engine(); await registry.ensureAll(); const P = (id, type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale, props });
const onTri = (p, [a, b, c]) => { const D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(D) < 1e-9) return null; const u = ((b[2] - c[2]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[2] - c[2])) / D, v = ((c[2] - a[2]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[2] - c[2])) / D, w = 1 - u - v; return u > -1e-6 && v > -1e-6 && w > -1e-6 ? u * a[1] + v * b[1] + w * c[1] : null; };

if (want('shape')) for (const name in PATHS) { // scribble4 climbs steeper than it is wide, over itself: no road could, but it must not break
  const L = R.lineOf(roadOf(name)); R.layRoads([L]); const tris = []; L.at.forEach((q, i) => { const r = L.at[i + 1]; if (!r || q.empty || r.empty) return; const a = [R.spot(q, q.lo), R.spot(q, 0), R.spot(q, q.hi)], b = [R.spot(r, r.lo), R.spot(r, 0), R.spot(r, r.hi)]; for (const j of [0, 1]) tris.push([a[j], b[j], b[j + 1]], [a[j], b[j + 1], a[j + 1]]); });
  const over = ['loop', 'corkscrew'].includes(name); let down = 0, area = 0, none = 0, twice = 0; const N = 2500; for (const [a, b, c] of tris) { const x = R.cross(R.sub(b, a), R.sub(c, a)); area += R.len(x) / 2; if (x[1] < -1e-3) down -= x[1] / 2; }
  for (let k = 0; k < N; k++) { const s = ((k * 0.618034) % 1) * L.long, h = R.pointOn(L, s, 0).h, u = (((k * 0.754877) % 1) * 2 - 1) * (h - 0.1), i = Math.max(0, L.at.findIndex((q) => q.s > s) - 1), a = L.at[i], lim = a.lim || [Infinity, Infinity]; if (a.u[1] < 0.5 || u * a.h / h > lim[1] || -u * a.h / h > lim[0]) continue; const p = R.add(a.p, R.mul(a.l, u * (a.h / h))), ys = tris.map((t) => onTri(p, t)).filter((y) => y !== null && Math.abs(y - p[1]) < 0.55); if (!ys.length) none++; if (new Set(ys.map((y) => Math.round(y * 25))).size > 1 && !over) twice++; }
  const hard = name === 'scribble4'; ok(`${name}: whole, flat and once`, none <= N * (hard ? 0.05 : 0.012) && twice <= N * (hard ? 0.03 : 0.012) && (over || down <= area * (hard ? 0.003 : 0.0005)) && tris.flat(2).every(Number.isFinite), `${none} holes and ${twice} double of ${N}, ${down.toFixed(2)} of ${area.toFixed(0)} m2 upside down`);
}
if (want('solid')) for (const name of ['bend', 'star', 'widths', 'fatstep', 'helix']) {
  const w = await makeWorld({ version: 1, settings: {}, parts: [P('s', 'start', [90, 0.1, 90]), P('r', 'land_road', [0, 0.15, 0], [1, 1, 1], { ...roadOf(name), lay: 'free' })] }, { noBatch: true }); w.update(1 / 60);
  const e = w.entities.find((x) => x.part?.id === 'r'), L = w._roads.lines[0], ray = new THREE.Raycaster(); let worst = 0, miss = 0; e.object3D.updateMatrixWorld(true);
  for (let k = 0; k < 160; k++) { const s = ((k * 0.618034) % 1) * L.long, h = R.pointOn(L, s, 0).h, o = R.pointOn(L, s, (((k * 0.754877) % 1) * 2 - 1) * (h - 0.8)); if (!o.over) continue; ray.set(new THREE.Vector3(...o.p).add(new THREE.Vector3(0, 1.2, 0)), new THREE.Vector3(0, -1, 0)); ray.far = 3; const seen = ray.intersectObject(e.object3D, true)[0]?.point.y, felt = w.col.raycast?.(new THREE.Vector3(o.p[0], o.p[1] + 1.2, o.p[2]), new THREE.Vector3(0, -1, 0), 3)?.point?.y; if (seen === undefined || felt === undefined) miss++; else worst = Math.max(worst, Math.abs(seen - felt)); }
  ok(`${name}: solid where it is drawn`, worst < 0.05 && miss <= 2, `${worst.toFixed(3)} m apart at most, ${miss} missed`); w.dispose?.();
}
if (want('carpet')) {
  const road = { lay: 'carpet', look: 'tarmac', width: 6, pts: [[-60, 0, 0], [-10, 0, 0], [10, 0, 0], [60, 0, 0]] }, w = await makeWorld({ version: 1, settings: {}, parts: [P('s', 'start', [0, 0.1, 30]), P('g', 'terrain_block', [0, -1, 0], [10, 1, 20]), P('h', 'land_hill', [0, 0, 0], [2, 1.5, 2]), P('r', 'land_road', [0, 0, 0], [1, 1, 1], road)] }, { noBatch: true }); w.update(1 / 60);
  const line = () => w._roads.lines[0], top = () => Math.max(...line().at.filter((q) => !q.gone).map((q) => q.p[1])), gone = () => line().at.filter((q) => q.gone).length / line().at.length, hill = w.entities.find((e) => e.part?.id === 'h');
  const t0 = top(); ok('a carpet goes up the hill', t0 > 1, `${t0.toFixed(2)} m`); ok('and is gone beside the land', gone() > 0.1 && gone() < 0.8, `${(gone() * 100).toFixed(0)}% of it`); ok('and has no solid of its own', !w.entities.find((e) => e.part?.id === 'r').colliders?.length);
  const ring = await makeWorld({ version: 1, settings: {}, parts: [P('s', 'start', [0, 0.1, 50]), P('g', 'terrain_block', [0, -1, 0], [30, 1, 30]), P('h', 'land_hill', [0, 0, 20], [3, 1.5, 3]), P('r', 'land_road', [0, 0, 0], [1, 1, 1], { lay: 'carpet', width: 8, closed: true, pts: [[4, 0, 18], [30, 0, 5], [0, 0, -25], [-28, 0, 4]], nodes: [{ w: 14 }, {}, {}, {}] })] }, { noBatch: true }), R0 = ring._roads.lines[0], a = R0.at[0], z = R0.at.at(-1);
  ok('a ring closes without a crack', !a.empty && !z.empty && R0.at[1].s > 0.01 && [a.lo - z.lo, a.hi - z.hi, R.len(R.sub(a.l, z.l)), R.len(R.sub(a.p, z.p))].every((v) => Math.abs(v) < 1e-3), JSON.stringify([a.lo, z.lo, R.len(R.sub(a.l, z.l))])); ring.dispose?.();
  // Holes: straight down at random spots all over winding carpets with sudden and tapering changes of width. There must be road at every one
  { let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let looked = 0; const holes = []; for (let k = 0; k < 6; k++) {
    const n = 7 + (k % 3), pts = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, r = 24 + rnd() * 24; return [+(Math.cos(a) * r).toFixed(2), 0, +(Math.sin(a) * r).toFixed(2)]; }), nodes = pts.map((_, i) => ({ w: 5 + Math.floor(rnd() * 9), change: i % 3 ? 'abrupt' : 'taper' }));
    const x = await makeWorld({ version: 1, settings: {}, parts: [P('s', 'start', [0, 0.1, 0]), P('g', 'terrain_block', [0, -1, 0], [30, 1, 30]), P('h', 'land_hill', [32, 0, 10], [3, 1.5, 3]), P('h2', 'land_hill', [-30, 0, -14], [4, 1, 3]), P('r', 'land_road', [0, 0, 0], [1, 1, 1], { lay: 'carpet', look: 'tarmac', closed: true, pts, nodes })] }, { noBatch: true }), l = x._roads.lines[0], meshes = [], ray = new THREE.Raycaster();
    for (const e of x.entities) { e.object3D?.updateMatrixWorld(true); e.object3D?.traverse((o) => { if (o.isMesh && /^road/.test(o.material?.name || '') && !meshes.includes(o)) meshes.push(o); }); }
    for (let i = 0; i + 1 < l.at.length; i++) { const a = l.at[i], b = l.at[i + 1]; if (a.gone || b.gone || a.empty || b.empty) continue; const near = b.s - a.s < 1e-6; for (let j = 0; j < 12; j++) { const f = rnd(), c = rnd(), one = (q) => { const lo = Math.max(a.lo, b.lo) + 0.15, hi = Math.min(a.hi, b.hi) - 0.15; return R.add(q.p, R.mul(q.l, lo + (hi - lo) * c)); }, A = one(a), B = one(b), at = A.map((v, m) => v + (B[m] - v) * (near ? 0 : f)); if (near) at[0] += (rnd() - 0.5) * 0.06, at[2] += (rnd() - 0.5) * 0.06; ray.set(new THREE.Vector3(at[0], 40, at[2]), new THREE.Vector3(0, -1, 0)); looked++; if (!ray.intersectObjects(meshes, false).length) holes.push(`${k}: s ${a.s.toFixed(2)} at ${at[0].toFixed(2)}, ${at[2].toFixed(2)}`); } }
    x.dispose?.(); }
  ok('no holes in a carpet, however it winds and changes width', looked > 3000 && !holes.length, `${holes.length} of ${looked} spots ${holes.slice(0, 6).join(' | ')}`); }
  w.ctx.despawn?.(hill); for (let i = 0; i < 5; i++) w.update(1 / 60); ok('when the hill goes, it lies on what was under it', top() < 0.1, `${top().toFixed(2)} m`); w.dispose?.();
}
if (want('planet')) {
  const r = 12, ball = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32)); ball.updateMatrixWorld(true); const pts = [[0, r * 0.8, r * 0.6], [r, 0, 0], [0, -r * 0.8, -r * 0.6], [-r, 0, 0]], part = { type: 'x', pos: [0, 0, 0], props: { pts, closed: true, lay: 'carpet' } };
  const [{ laid }] = layDrawn([part], { defOf: () => ({ drawn: {} }), planets: (p) => { const l = Math.hypot(...p) || 1; return p.map((v) => v / l); }, placeOf, roots: () => [{ owner: null, object: ball }] }), Q = laid.points(2), far = Q.map((q) => (q.gone ? 0 : Math.hypot(...q.p))), step = Q.slice(1).map((q, i) => R.len(R.sub(q.p, Q[i].p)));
  ok('a line goes right round a planet and closes', !laid.gaps && Q.at(-1).closing && Math.min(...far) > r - 0.1 && Math.max(...far) < r + 0.01 && Math.abs(laid.long - 2 * Math.PI * r) < 1 && Math.max(...step) - Math.min(...step) < 0.05, `${laid.long.toFixed(1)} m`);
  const S = new Laid({ pts: [[0, 0, 0], [10, 0, 0], [10, 0, 7]], nodes: [{}, { sharp: true }] }).points(1.5), c = S.find((q) => q.node === 1); ok('a sharp corner is one', !!c?.before && Math.abs(R.dot(c.before, c.after)) < 0.01 && S.every((q) => q.p[0] < 0.01 + 10 && (Math.abs(q.p[2]) < 0.01 || Math.abs(q.p[0] - 10) < 0.01)));
}
if (want('drive')) for (const [name, o] of [['eight', {}], ['widths', {}], ['bend', { carpet: true }], ['loop', { top: 26 }], ['corkscrew', { top: 22 }], ['eight', { props: { autoBank: 100, pillars: true, rails: true, look: 'rainbow' }, high: 8, top: 20 }]]) {
  const r = await kartFollows(name, { engine, makeWorld, stubInput, setInput, registry, THREE, ...o }); ok(`a kart drives ${name}${o.carpet ? ' as a carpet' : o.props ? ', leaning, on pillars, with barriers' : ''}`, r.done > 0.9 && r.air <= 2 && !r.crane && r.bump < 0.06 && !!r.kinds[o.carpet ? 'path' : o.props?.look || 'tarmac'], JSON.stringify(r));
}
if (want('surface')) {
  const shown = registry.allDefs().filter((d) => d.props?.kartGrip && !d.props.kartGrip.hidden).map((d) => d.id); ok('no piece asks what surface it is for a kart', !shown.length, shown.slice(0, 5).join());
  const w = await makeWorld({ version: 1, settings: {}, parts: [P('s', 'start', [0, 0.1, 0]), P('g', 'terrain_block', [0, -1, 0], [10, 1, 10], { kartGrip: 'ice' })] }, { noBatch: true }); ok('an old level that chose one keeps it', w.entities.find((e) => e.part?.id === 'g').colliders.some((c) => c.flags?.kartGrip === 'ice')); w.dispose?.();
}
console.log(`\n[road] ${bad ? 'FAIL' : 'PASS'}: ${n} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
