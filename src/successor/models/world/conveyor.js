import { Model, THREE, extrude, skinGrid, sstep, V3 } from '../worldkit.js';
// Second round, plain: one smooth belt loop between two fat rounded rails, with painted arrows that ride the belt.
// Node: `arrows` (its flat marks are laid along the belt in animate, so they bend round both ends). Speed is in m/s.
import { shine, plain, WHITE, YELLOW } from './_plain.js';
const TOP = 0.6, R = 0.27, CY = TOP - R, RAIL = 0.24, SIZE = [2.3, TOP, 4], BELT = 0x4a78ee, SIDE = YELLOW, LIFT = 0.018;
function plan(o = {}) {
  const s = o.size || SIZE, w = Math.max(1, s[0]), d = Math.max(1.4, s[2]), run = d - 2 * 0.35, len = run + Math.PI * R, n = Math.max(2, Math.round(len / 1.6)), belt = w - 2 * RAIL;
  return { w, d, run, len, n, p: len / n, belt, speed: o.speed ?? 3 };
}
// Place on the belt, s metres from under the back end, over the top, to under the front end; q = height above the belt
function on(run, s, q, x) {
  const e = Math.PI * R / 2, r = R + q; if (s > e && s < e + run) return [x, TOP + q, s - e - run / 2];
  const f = s >= e + run, a = f ? (s - e - run) / R : (s - e) / R; return [x, CY + Math.cos(a) * r, (f ? 1 : -1) * run / 2 + Math.sin(a) * r];
}
// One fat chevron, 0.6 m along the belt, as flat strips: [x, along] pairs, short enough to bend round an end
function mark(cw, dir) {
  const o = [], N = 4, rise = 0.32, t = 0.28; for (const sd of [-1, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) {
    const P = (a, b) => [sd * a / N * cw / 2, dir * (rise / 2 + t / 2 - a / N * rise - (1 - b / 2) * t)], q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; o.push(...(sd * dir > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map((k) => q[k]));
  } return o;
}
// Side plate: a long bar that swells into a round knuckle at each end
const bone = (len, r, mid, k = 6) => { const o = []; for (const s of [1, -1]) for (let i = 0; i <= k; i++) { const a = (i / k - 0.5) * 3.7; o.push([s * (len / 2 - r + Math.cos(a) * r), s * Math.sin(a) * r, 0]); if (i === k) o.push([s * (len / 2 - r * 2), s * mid, 0.1], [-s * (len / 2 - r * 2), s * mid, 0.1]); } return o; };
export default {
  id: 'conveyor', label: 'Conveyor Belt', family: 'Contraptions', size: SIZE,
  build(opts = {}) {
    const { w, d, run, n, belt, speed } = plan(opts), m = new Model(), K = 8;
    const loop = []; for (const s of [1, -1]) for (let i = 0; i <= K; i++) { const a = i / K * Math.PI; loop.push([s * (run / 2 + Math.sin(a) * R), CY + s * Math.cos(a) * R]); }
    m.add(skinGrid(loop.length, 1, (u, v) => { const [z, y] = loop[Math.round(u * loop.length) % loop.length]; return V3((v - 0.5) * (belt + 0.1), y, z); }), shine(BELT), { ao: false, shade: (x, y) => 0.72 + 0.28 * sstep(0.1, TOP - 0.05, y) });
    for (const s of [-1, 1]) m.add(extrude(bone(d, 0.37, 0.27), RAIL, { bevel: 0.07, steps: 1, bseg: 1 }), shine(SIDE), { p: [s * (w - RAIL) / 2, 0.37, 0], r: [0, Math.PI / 2, 0], ao: false, shade: (x, y) => 0.9 + 0.1 * sstep(-0.34, 0.1, y) });
    const flat = mark(Math.max(0.36, Math.min(2, belt - 0.6)), speed < 0 ? -1 : 1), pts = [];
    for (let i = 0; i < n; i++) for (const [x, z] of flat) pts.push([x, z, i]);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(pts.length * 3), 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(pts.flatMap(() => [0, 1, 0]), 3));
    const arrows = m.node('arrows'); m.add(geo, plain(WHITE, { glow: 0.25, offset: 2 }), { in: arrows, ao: false, shadow: false });
    const g = m.done({ ao: 0 }), mesh = arrows.children[0]; mesh.geometry.userData.pts = pts; mesh.frustumCulled = false; this.animate(g, 0, opts); return g;
  },
  animate(g, t, opts = {}) {
    const { run, len, p, speed } = plan(opts), geo = g.getObjectByName('arrows').children[0].geometry, P = geo.attributes.position, N = geo.attributes.normal, off = (((speed * t) % len) + len) % len;
    geo.userData.pts.forEach(([x, z, i], k) => { const s = ((i + 0.5) * p + off) % len + z, a = on(run, s, LIFT, x), b = on(run, s, LIFT + 1, x); P.setXYZ(k, ...a); N.setXYZ(k, 0, b[1] - a[1], b[2] - a[2]); });
    P.needsUpdate = N.needsUpdate = true;
  },
  variants: [
    { label: 'Forward', opts: { speed: 3 } }, { label: 'Reversed', opts: { speed: -3 } },
    { label: 'Short', opts: { size: [2.3, 0.6, 2], speed: 3 } }, { label: 'Long and wide', opts: { size: [5.2, 0.6, 9], speed: 3 } },
  ],
  hitbox: (opts = {}) => { const { w, d, speed } = plan(opts); return [{ type: 'box', size: [w, TOP, d], pos: [0, 0, 0], conveyor: [0, speed], note: 'solid, carries you along the arrows' }]; },
  notes: 'One smooth blue belt between two fat yellow rails. White arrows ride along the belt and bend round both ends, so you can see which way it goes and how fast. A negative speed turns the arrows round. Longer belts get more arrows, wider belts a wider arrow, and the rails keep their thickness.',
};
