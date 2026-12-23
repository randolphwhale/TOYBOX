// Second round, plain: a round pond in one plump stone ring, a fat wooden jetty, a float and the shadows of two fish.
import { Model, THREE, V3, skinGrid, lathe, ball, rbox, tube, clamp, mix, sstep, TAU } from '../worldkit.js';
import { shine, plain, boardMat, woodMat, WHITE, RED, YELLOW } from './_plain.js';
import { POST } from './_p_village.js';
const TOP = 0.22, JW = 1.3, JY = 0.44; // water level, jetty width and height
const radius = (o = {}) => clamp((o.size ? o.size[0] : 6) / 2, 1.5, 12);
const jet = (R) => ({ z0: R + 0.14, z1: R - Math.min(1.5, R * 0.55) }); // from the land out over the water
const groove = (u, R) => { const n = Math.max(8, Math.round(R * TAU / 1.25)); return [n, Math.abs(Math.sin(u * TAU * n / 2)) ** 0.45, 1 + 0.18 * Math.sin(Math.floor(u * n + 1e-6) * 2.4)]; }; // stones, 0 in the gap and 1 in the middle, own height
function rim(R) { // one skin with fat stones, about 1.2 m each, big and small by turns
  const n = groove(0, R)[0], rows = [[0.3, 0], [0.3, 0.18], [0.1, 0.35], [-0.18, 0.3], [-0.3, 0.1]];
  return skinGrid(n * 4, rows.length - 1, (u, v) => { const [o, y] = rows[Math.round(v * (rows.length - 1))], a = u * TAU, [, k, h] = groove(u, R), r = R - 0.26 + o * mix(0.55, 1, k); return V3(Math.sin(a) * r, y * mix(0.82, h, k), Math.cos(a) * r); });
}
function fish(L) { // a flat fish seen from above, nose +Z
  const half = [[0.5, 0.08], [0.4, 0.19], [0.15, 0.24], [-0.12, 0.16], [-0.3, 0.06], [-0.5, 0.22]], sh = new THREE.Shape([...half.map(([z, x]) => new THREE.Vector2(x * L, -z * L)), new THREE.Vector2(0, 0.42 * L), ...half.reverse().map(([z, x]) => new THREE.Vector2(-x * L, -z * L))]); return new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2);
}
function float(m, n, k) { const mat = shine(WHITE, { glow: 0 }), o = { in: n, s: k, ao: false }; // red and white, with a yellow tip
  m.add(lathe([[0, -0.03], [0.12, -0.01], [0.17, 0.12]], { seg: 10, fillet: 0.03, steps: 1, cos: -1 }), mat, o); m.add(lathe([[0.17, 0.12], [0.12, 0.25], [0, 0.3]], { seg: 10, fillet: 0.04, steps: 1, cos: -1 }), mat, { ...o, tone: RED }); m.add(ball(0.06, 6, 5), mat, { ...o, p: [0, 0.34 * k, 0], tone: YELLOW }); }
const FISH = [[0.44, 0, 1.25], [0.34, 2.7, 0.95]]; // share of the radius, start angle, length
export default {
  id: 'home_fishing_spot', label: 'Fishing Pond', family: 'Furniture', size: [6, 0.4, 6],
  build(opts = {}) {
    const m = new Model(), R = radius(opts), J = jet(R), o = { ao: false };
    if (opts.marker) { float(m, m.node('float', [0, 0.12, 0]), 2.2); m.add(tube(Array.from({ length: 12 }, (_, i) => V3(Math.sin(i / 12 * TAU), 0, Math.cos(i / 12 * TAU))), 0.07, 0.03, { closed: true, seg: 4, rings: 24 }), plain(0xffffff), { ...o, in: m.node('ripple', [0, 0.03, 0]), shadow: false }); return m.done({ ao: 0 }); }
    const toy = shine(WHITE, { glow: 0 }); m.add(rim(R), toy, { ...o, tone: 0xdcd4f4, shade: (x, y, z) => { const [, k] = groove((Math.atan2(x, z) / TAU + 1) % 1, R); return 0.74 + 0.16 * sstep(0, 0.6, k) + 0.12 * sstep(0, 0.28, y); } });
    const C = new THREE.Color(), rows = [1, 0.8, 0.55, 1e-4], S = Math.max(24, Math.round(R * 8)), w = skinGrid(S, 3, (u, v) => { const a = u * TAU, r = (R - 0.3) * rows[Math.round(v * 3)]; return V3(Math.sin(a) * r, TOP, Math.cos(a) * r); }), P = w.attributes.position, N = w.attributes.normal, c = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { C.set(0x7be6f4).lerp(new THREE.Color(0x3fa9f8), sstep(0.1, Math.min(1.6, R * 0.5), R - 0.36 - Math.hypot(P.getX(i), P.getZ(i)))); c.set([C.r, C.g, C.b], i * 3); N.setXYZ(i, 0, 1, 0); } w.setAttribute('color', new THREE.BufferAttribute(c, 3));
    m.add(w, toy, o);
    m.add(rbox(JW, J.z0 - J.z1, 0.2, 0.06, { seg: 1 }).rotateX(Math.PI / 2), boardMat(), { ...o, p: [0, JY - 0.1, J.z1] });
    for (const s of [-1, 1]) m.add(lathe([[0.17, 0], [0.15, 0.66], [0.1, 0.74], [0, 0.76]], { seg: 8, fillet: 0, steps: 1, cos: 0.2 }), woodMat(POST), { ...o, p: [s * (JW / 2 + 0.03), 0, J.z1 + 0.25] });
    const f = m.node('fish'); f.position.set(0, TOP + 0.015, -R * 0.2); for (const [q, a, L] of FISH) m.add(fish(L * clamp(R / 3, 0.7, 1.4)), plain(0x1a62c4, { glow: 0, offset: 2 }), { ...o, in: f, p: [Math.sin(a) * R * q, 0, Math.cos(a) * R * q], r: [0, a + TAU / 4, 0], shadow: false });
    float(m, m.node('float', [0.3 * R / 3, TOP, J.z1 - 1.1 * Math.min(1, R / 3)]), 1.3); return m.done({ ao: 0 });
  },
  animate(group, t, opts = {}) {
    const R = radius(opts), get = (n) => group.getObjectByName(n), fl = get('float'), q = ((t % 6) + 6) % 6, nib = Math.exp(-(((q - 4.2) / 0.16) ** 2)) + 1.3 * Math.exp(-(((q - 4.75) / 0.2) ** 2)); // now and then something nibbles: two dips
    fl.position.y = (opts.marker ? 0.12 : TOP) + 0.02 * Math.sin(t * 2.1) - nib * 0.1; fl.rotation.z = 0.14 * Math.sin(t * 1.7);
    const r = get('ripple'); if (r) { const s = 0.65 + 0.12 * Math.sin(t * 2.1); r.scale.set(s, 1, s); }
    const f = get('fish'); if (f) f.rotation.y = t * 0.4 + 0.12 * Math.sin(t * 2); // both swim round, in little pushes
  },
  variants: [{ label: 'Pond 6 m', opts: {} }, { label: 'Small pond 3.5 m', opts: { size: [3.5, 0.4, 3.5] } }, { label: 'Big pond 11 m', opts: { size: [11, 0.4, 11] } }, { label: 'Marker for your own water', opts: { marker: true } }],
  hitbox: (opts = {}) => {
    const R = radius(opts), J = jet(R); if (opts.marker) return [{ type: 'cylinder', size: [R, 0.4], pos: [0, 0, 0], sensor: true, note: 'fishing area' }];
    const N = Math.round(clamp(R * 4, 10, 24)), half = Math.asin(JW / 2 / R), arc = TAU - 2 * half, r = R - 0.26;
    return [...Array.from({ length: N }, (_, i) => { const a = half + (i + 0.5) / N * arc; return { type: 'box', size: [arc / N * r * 1.08, 0.33, 0.56], pos: [Math.sin(a) * r, 0, Math.cos(a) * r], rot: [0, a, 0], note: 'stone rim: low, hop up' }; }),
      { type: 'box', size: [JW, JY, J.z0 - J.z1], pos: [0, 0, (J.z0 + J.z1) / 2], note: 'jetty: stand here to fish' }, { type: 'cylinder', size: [R - 0.5, TOP], pos: [0, 0, 0], sensor: true, note: 'water: wade and fish' }];
  },
  notes: 'A round pond in one plump stone ring, with a fat wooden jetty to fish from. Two fish shadows circle, and the red and white float dips when something nibbles. The ring and jetty are low and solid; you can wade in the water. A bigger pond gets more stones, and there is a float marker for water you built yourself.',
};
