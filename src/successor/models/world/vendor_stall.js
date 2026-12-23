// Vendor Stall: a cosy market stall. Moving nodes: 'lantern' (hangs from its bracket, swings) and 'flags' (bunting, breathes about its cord).
import { Model, THREE, M, C, V3, TAU, mix, clamp, sstep,  lathe, tube, ball, extrude, ring, heartPts, warp } from '../worldkit.js';
import { wood, toy, metal, cloth, W, GOLD, sheet, seams, slat, cbox, turned, bigCoin, hoop, fruit, crate, potion, rot } from './_market.js';

const PINK = 0xff5684, CREAM = 0xfffae8, LILAC = 0xb99bff, STRIPES = 7;
const bow = (x) => 0.1 * (1 - Math.min(1, (x / 1.5) ** 2)); // the counter front swells towards the customer
// awning side view [z, y], back eave to front eave; the tongues hang from both ends
const ROOF = [[-1.18, 2.72], [-1.12, 2.88], [-0.92, 3.06], [-0.66, 3.13], [-0.34, 2.99], [0.14, 2.71], [0.8, 2.53], [1.17, 2.46], [1.22, 2.36]];

function awning() {
  const us = seams(STRIPES, 6), n = ROOF.length, vs = [-1, -0.5, ...ROOF.map((_, i) => i), n - 0.5, n], c = new THREE.CatmullRomCurve3(ROOF.map(([z, y]) => V3(0, y, z)));
  const pt = (u, v) => {
    const k = u * STRIPES, s = Math.min(STRIPES - 1, Math.floor(k + 1e-6)), q = clamp((k - s) * 2 - 1, -1, 1), x0 = u * 2 - 1, dome = Math.sqrt(Math.max(0, 1 - q * q));
    const i = clamp(v, 0, n - 1), p = c.getPoint(i / (n - 1)), T = c.getTangent(i / (n - 1)), f = i / (n - 1), hang = v < 0 ? -v : v > n - 1 ? v - n + 1 : 0;
    const puff = 0.055 * (1 - q * q) * (hang ? 1 - hang * 0.4 : 1); let y = p.y + T.z * puff, z = p.z - T.y * puff;
    y += 0.1 * Math.abs(x0) ** 3 * sstep(0.35, 1, f) - 0.05 * (1 - x0 * x0) * Math.sin(f * Math.PI); // corners lift, the middle sags
    if (hang) { y -= hang * (0.07 + 0.19 * dome); z += (v < 0 ? -1 : 1) * 0.03 * hang; }
    return V3(x0 * mix(1.52, 1.63, sstep(0, 1, f)), y, z);
  };
  return sheet(us, vs, pt, 0.05, (i) => (Math.floor(i / 6) % 2 ? CREAM : PINK), 2);
}
function sideFrill(s) { // tongues along the sloping side, tucked under the awning edge
  const N = 5, us = seams(N, 4), c = new THREE.CatmullRomCurve3(ROOF.slice(1, 8).map(([z, y]) => V3(0, y, z)));
  const pt = (u, v) => { const k = u * N, st = Math.min(N - 1, Math.floor(k + 1e-6)), q = clamp((k - st) * 2 - 1, -1, 1), p = c.getPoint(s > 0 ? 1 - u : u), f = s > 0 ? 1 - u : u, x = mix(1.5, 1.6, f);
    return V3(s * (x + 0.02 * (1 - q * q)), p.y + 0.1 * sstep(0.35, 1, f) - 0.02 - (1 - v) * (0.08 + 0.17 * Math.sqrt(Math.max(0, 1 - q * q))), p.z); };
  return sheet(us, [0, 1], pt, 0.045, (i) => (Math.floor(i / 4) % 2 ? PINK : CREAM));
}
// counter plan pushed up to a slab: hw half width, front edge z1 (plus the bow), back edge z0
function slab(hw, z0, z1, h, bevel, big) {
  const o = [[-hw, -z1, 0.06]]; for (let i = 1; i < 6; i++) { const x = mix(-hw, hw, i / 6); o.push([x, -(z1 + bow(x) - bow(hw)), 0]); } o.push([hw, -z1, 0.06], [hw, -z0, 0.04], [-hw, -z0, 0.04]);
  return extrude(o, h, { bevel, bseg: big ? 2 : 1, steps: 1 }).rotateX(-Math.PI / 2).translate(0, h / 2, 0);
}
const POST = [[0.12, 0], [0.125, 0.09], [0.07, 0.13], [0.112, 0.24], [0.06, 0.36], [0.09, 0.68], [0.06, 1.02], [0.105, 1.07], [0.105, 1.15], [0.075, 1.18], [0.075, 1.3]];

export default {
  id: 'vendor_stall', label: 'Vendor Stall', family: 'Signs and shops', size: [3.2, 3.6, 2.4],
  build() {
    const m = new Model(), wd = wood(), ty = toy(), mt = metal(), cl = cloth();
    // ---- counter
    m.add(slab(1.42, 0.24, 0.8, 0.98, 0.03).translate(0, 0.04, 0), ty, { tone: LILAC, shade: 1.25 });
    m.add(slab(1.5, 0.2, 0.93, 0.16, 0.04), wd, { tone: W.mid });
    m.add(slab(1.56, 0.12, 0.98, 0.13, 0.06, true).translate(0, 0.985, 0), wd, { tone: W.pale });
    m.add(slab(1.49, 0.18, 0.9, 0.07, 0.025).translate(0, 0.925, 0), wd, { tone: PINK });
    const fr = []; for (const [y, d] of [[0.14, 1], [0.94, -1]]) for (let i = 0; i <= 6; i++) fr.push([d * mix(-1.35, 1.35, i / 6), y, 0]);
    const holes = [-0.86, 0, 0.86].map((x) => [[x - 0.35, 0.25, 0.1], [x - 0.35, 0.83, 0.1], [x, 0.83, 0], [x + 0.35, 0.83, 0.1], [x + 0.35, 0.25, 0.1], [x, 0.25, 0]]);
    m.add(warp(extrude(fr, 0.1, { bevel: 0.025, bseg: 1, holes, steps: 1 }), (v) => { v.z += 0.83 + bow(v.x); }, 0.55), wd, { tone: W.honey });
    for (const s of [-1, 1]) m.add(extrude([[0, -0.2], [0.15, 0], [0, 0.2], [-0.15, 0]], 0.06, { bevel: 0.022, round: 0.05, bseg: 1 }), ty, { p: [s * 1.43, 0.54, 0.48], r: [0, Math.PI / 2, 0], tone: 0xffd84e, shade: 1.2 });
    for (const x of [-0.86, 0, 0.86]) { const a = -Math.sign(x) * -0.055, z = 0.8 + bow(x); if (x) m.add(extrude([[0, -0.2], [0.24, 0], [0, 0.2], [-0.24, 0]], 0.06, { bevel: 0.022, round: 0.05, bseg: 1 }), ty, { p: [x, 0.54, z + 0.01], r: [0, a, 0], tone: 0xffd84e, shade: 1.2 }); }
    m.add(extrude(heartPts(0.42, 18), 0.1, { bevel: 0.035, bseg: 1 }), ty, { p: [0, 0.54, 0.9], tone: PINK, shade: 1.1 });
    // ---- posts: square newels hold the counter, turned posts stand on it and carry the awning
    for (const s of [-1, 1]) {
      m.add(cbox(0.25, 0.99, 0.25, 0.045), wd, { p: [s * 1.42, 0, 0.85], tone: W.mid });
      m.add(cbox(0.31, 0.14, 0.31, 0.04), wd, { p: [s * 1.42, 0, 0.85], tone: W.deep });
      m.add(turned(POST, 1, 10, 0.4), wd, { p: [s * 1.42, 1.11, 0.86], tone: W.honey });
      m.add(ring(1.11 + 1.105, 0.1, 0.1, 0.03, 0.035, { seg: 5, rings: 12, n: 8 }), ty, { p: [s * 1.42, 0, 0.86], tone: PINK });
      m.add(cbox(0.17, 2.82, 0.17, 0.045), wd, { p: [s * 1.4, 0, -1.02], tone: W.mid });
      m.add(cbox(0.25, 0.16, 0.25, 0.04), wd, { p: [s * 1.4, 0, -1.02], tone: W.deep });
      m.add(tube([[s * 1.42, 2.46, 0.94], [s * 1.41, 2.6, 0.1], [s * 1.4, 2.84, -1.02]], 0.05, 0.055, { seg: 8, rings: 5, square: 5 }), wd, { tone: W.honey });
    }
    m.add(slat(2.98, 0.13, 0.12, 'x', 3), wd, { p: [0, 2.41, 0.92], tone: W.honey }); m.add(slat(2.9, 0.13, 0.12, 'x', 4), wd, { p: [0, 2.84, -1.02], tone: W.honey });
    // ---- back wall and shelves
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.383, h = 2.15 + 0.13 * Math.cos(x * 1.15) - (i % 2) * 0.04; m.add(slat(h, 0.378, 0.08, 'y', i, 0.03).translate(0, h / 2, 0), wd, { p: [x, 0.06, -1.02 + ((i % 2) - 0.5) * 0.014], tone: [0xffbf70, 0xffd488, 0xffca78][i % 3], shade: 1.45 }); }
    for (const y of [0.5, 1.95]) m.add(slat(2.72, 0.15, 0.07, 'x', y * 7), wd, { p: [0, y, -1.085], tone: W.mid });
    m.add(extrude(heartPts(0.46, 16), 0.07, { bevel: 0.025, bseg: 1 }), ty, { p: [0, 1.25, -1.085], tone: PINK });
    for (const y of [1.2, 1.74]) for (const s of [-1, 1]) { m.add(cbox(0.8, 0.07, 0.3, 0.025), wd, { p: [s * 0.94, y, -0.84], tone: W.pale, shade: 1.25 }); m.add(cbox(0.07, 0.16, 0.2, 0.025), wd, { p: [s * 0.94, y - 0.155, -0.88], tone: W.mid }); }
    const sh = (y) => y + 0.07;
    potion(m, 0.4, 0x9a5cf0, { p: [-1.08, sh(1.2), -0.83] }); potion(m, 0.32, 0x3fc4ff, { p: [-0.76, sh(1.2), -0.82] });
    potion(m, 0.34, 0xff6aa4, { p: [1.12, sh(1.74), -0.83] }); potion(m, 0.4, 0x5fd84a, { p: [0.8, sh(1.74), -0.83] });
    // toys: beach ball, stacking rings, a wrapped present
    { const b = ball(0.16, 12, 6).toNonIndexed(), p = b.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color(); for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)), z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)); k.set([0xff5a4a, 0xffffff, 0x4a9cff, 0xffffff, 0xffd23a, 0xffffff][Math.floor((Math.atan2(z, x) / TAU + 0.5) * 5.999)]); for (let j = 0; j < 3; j++) k.toArray(c, (i + j) * 3); } b.setAttribute('color', new THREE.BufferAttribute(c, 3)); m.add(b, ty, { p: [-1.05, sh(1.74) + 0.15, -0.84], r: [0.5, 0.3, 0.3] }); }
    for (const [i, r, t] of [[0, 0.14, 0xff5a5a], [1, 0.115, 0xffc52e], [2, 0.09, 0x4ccf5a], [3, 0.065, 0x4a9cff]]) m.add(turned([[r * 0.8, 0], [r, 0.02], [r, 0.058], [r * 0.8, 0.078], [0, 0.078]], 1, 11, 0.2), ty, { p: [-0.68, sh(1.74) + i * 0.077, -0.84], tone: t }); m.add(ball(0.045, 8, 6), ty, { p: [-0.68, sh(1.74) + 0.34, -0.84], tone: 0xffffff });
    m.add(cbox(0.28, 0.24, 0.24, 0.035), ty, { p: [1.02, sh(1.2), -0.84], r: [0, -0.2, 0], tone: 0x57c4ff }); m.add(cbox(0.07, 0.25, 0.25, 0.02), ty, { p: [1.02, sh(1.2), -0.84], r: [0, -0.2, 0], tone: CREAM }); for (const s of [-1, 1]) m.add(ball(0.06, 7, 5, 1.2, 0.7, 0.7), ty, { p: [1.02 + s * 0.06, sh(1.2) + 0.27, -0.84], r: [0, 0, s * 0.5], tone: CREAM });
    // ---- on the counter: tilted crate of fruit, a glass jar of sweets, a bottle and a little bell
    const TOP = 1.115, cp = [-0.86, TOP + 0.05, 0.6], cr = [0.32, 0.12, 0]; crate(m, 0.72, 0.26, 0.5, { p: cp, r: cr, seed: 2 }); m.add(cbox(0.6, 0.1, 0.09, 0.03), wd, { p: [-0.88, TOP - 0.01, 0.42], r: [0, 0.12, 0], tone: W.mid });
    const FR = [['apple', -0.22, 0.13], ['orange', 0, 0.14], ['pear', 0.22, 0.13], ['orange', -0.2, -0.09], ['apple', 0.02, -0.08], ['apple', 0.22, -0.09]]; FR.forEach(([k, x, z], i) => fruit(m, k, 0.115, { p: rot([x, 0.24 + (i % 2) * 0.02, z], cp, cr), r: [0.15 * (i % 3 - 1), i * 1.3, 0.12] }));
    fruit(m, 'apple', 0.115, { p: rot([0.1, 0.4, 0.02], cp, cr), r: [0.2, 2, -0.2] });
    const J = [0.72, TOP, 0.62]; [[0.09, 0.08, 0xff5a8a], [-0.08, 0.05, 0xffc52e], [0, -0.09, 0x5ac8ff], [0.02, 0.02, 0x7ade52, 1], [-0.09, -0.06, 0xb07aff, 1], [0.09, -0.05, 0xff8a3a, 1], [-0.04, 0.08, 0xff5a8a, 2], [0.06, 0.05, 0xfff0a0, 2]].forEach(([x, z, t, l = 0]) => m.add(ball(0.078, 7, 4), ty, { shade: 1.15, p: [J[0] + x, J[1] + 0.09 + l * 0.095, J[2] + z], tone: t }));
    m.add(lathe([[0.15, 0.01], [0.19, 0.05, 0.05], [0.2, 0.3, 0.06], [0.13, 0.4, 0.04], [0.13, 0.43]], { seg: 12, steps: 1 }), M(0xd8f4ff, { kind: 'glass', opacity: 0.32 }), { p: J, ao: false });
    m.add(lathe([[0, 0], [0.15, 0], [0.165, 0.07], [0.05, 0.1], [0.05, 0.14], [0, 0.16]], { seg: 12, fillet: 0.025, steps: 1 }), ty, { p: [J[0], J[1] + 0.42, J[2]], tone: PINK });
    potion(m, 0.44, 0x4a8cff, { p: [1.12, TOP, 0.62] });
    m.add(lathe([[0.15, 0], [0.15, 0.03], [0.125, 0.04], [0.12, 0.09], [0.095, 0.135], [0.05, 0.16], [0.028, 0.165], [0.028, 0.185], [0.045, 0.2], [0, 0.225]].map((p) => [...p, 0]), { seg: 10, fillet: 0, cos: 0.5 }), mt, { p: [0.2, TOP, 0.72], tone: GOLD });
    // ---- the awning
    m.add(awning(), cl, { shade: 1.06 }); for (const s of [-1, 1]) m.add(sideFrill(s), cl, {});
    // ---- carved coin sign: a gold coin cradled by a swooping board, standing on the awning over the front beam
    m.add(tube([[-0.72, 2.72, 0.72], [-0.44, 2.7, 0.72], [0, 2.72, 0.72], [0.44, 2.7, 0.72], [0.72, 2.72, 0.72]], 0.09, (v) => 0.055 + 0.07 * Math.sin(v * Math.PI) ** 2, { seg: 8, rings: 8, square: 4 }), wd, { tone: W.mid });
    for (const s of [-1, 1]) m.add(ball(0.1, 9, 6), mt, { p: [s * 0.74, 2.74, 0.72], tone: GOLD });
    m.add(hoop(0.36, 0.475, 0.23), ty, { p: [0, 3.2, 0.72], tone: CREAM, shade: 1.12 });
    bigCoin(m, { p: [0, 3.2, 0.72] }, 0.385, 0.2);
    // ---- bunting
    const fl = m.node('flags', [0, 2.3, 1.0]); const cy = (x) => -0.2 * (1 - (x / 1.36) ** 2); m.add(tube(Array.from({ length: 7 }, (_, i) => { const x = mix(-1.36, 1.36, i / 6); return [x, cy(x), 0]; }), 0.018, 0.018, { seg: 4, rings: 12 }), cl, { in: fl, tone: W.cream });
    for (let i = 0; i < 9; i++) { const x = mix(-1.18, 1.18, i / 8); m.add(extrude([[-0.12, 0], [0, -0.24], [0.12, 0]].map(([a, b]) => [a, b, 0.02]), 0.03, { bevel: 0, steps: 1 }), cl, { in: fl, p: [x, cy(x) + 0.01, 0], r: [0, 0, 0.29 * x / 1.36], tone: [0xffcf3a, 0x5ac8ff, 0x7ade62][i % 3] }); }
    // ---- lantern on a curled bracket
    m.add(tube([[-1.42, 1.72, 0.95], [-1.45, 1.98, 1.02], [-1.5, 2.02, 1.12], [-1.52, 1.93, 1.17]], 0.028, 0.028, { seg: 6, rings: 10 }), mt, { tone: 0xc98a3c }); m.add(ring(1.76, 0.085, 0.085, 0.022, 0.05, { seg: 5, rings: 12, n: 8 }), mt, { p: [-1.42, 0, 0.86], tone: 0xc98a3c });
    const ln = m.node('lantern', [-1.52, 1.94, 1.17]), L = { in: ln };
    m.add(lathe([[0, 0], [0.03, -0.02], [0.03, -0.06], [0.14, -0.13], [0.15, -0.17], [0, -0.17]].reverse(), { seg: 10, fillet: 0.02, steps: 1 }), mt, { ...L, tone: 0xe0a040 }); m.add(turned([[0, 0], [0.1, 0], [0.13, 0.02], [0.13, 0.05], [0, 0.05]], 1, 10, 0.5), mt, { ...L, p: [0, -0.45, 0], tone: 0xe0a040 });
    m.add(lathe([[0, -0.41], [0.09, -0.41], [0.125, -0.29, 0.08], [0.1, -0.17], [0, -0.17]], { seg: 10, fillet: 0.02, steps: 2 }), M(0xffffff, { kind: 'glow' }), { ...L, ao: false, tone: 0xffe07a, shade: (x, y) => 1.05 - Math.abs(y + 0.29) * 1.6 });
    return m.done({ ao: 0.5 });
  },
  animate(g, t) {
    const l = g.getObjectByName('lantern'), f = g.getObjectByName('flags');
    if (l) l.rotation.set(0.07 * Math.sin(t * TAU / 3 + 0.8), 0, 0.11 * Math.sin(t * TAU / 3)); if (f) f.rotation.x = 0.12 + 0.12 * Math.sin(t * TAU / 2);
  },
  hitbox: [
    { type: 'box', size: [3.1, 1.12, 0.86], pos: [0, 0, 0.56], note: 'solid counter, can be stood on' },
    { type: 'box', size: [2.98, 2.3, 0.2], pos: [0, 0, -1.03], note: 'solid back wall' },
    { type: 'box', size: [0.8, 1.2, 0.3], pos: [-0.94, 1.1, -0.84], note: 'shelves' }, { type: 'box', size: [0.8, 1.2, 0.3], pos: [0.94, 1.1, -0.84], note: 'shelves' },
    { type: 'box', size: [0.24, 1.35, 0.24], pos: [-1.42, 1.1, 0.86], note: 'post' }, { type: 'box', size: [0.24, 1.35, 0.24], pos: [1.42, 1.1, 0.86], note: 'post' },
    { type: 'box', size: [3.25, 0.12, 1.75], pos: [0, 2.64, 0.4], rot: [0.27, 0, 0], bouncy: true, note: 'awning: bounce on it' },
    { type: 'box', size: [3.1, 0.12, 0.85], pos: [0, 2.94, -0.83], rot: [-0.3, 0, 0], bouncy: true, note: 'awning, back slope: bouncy' },
    { type: 'box', size: [0.94, 0.9, 0.22], pos: [0, 2.72, 0.72], note: 'coin sign' },
  ],
  notes: 'A market stall with a swooping striped awning, a carved coin sign, and a counter full of fruit, sweets and potions. The lantern and the bunting sway in the breeze. The counter, posts, back wall and sign are solid, the awning is bouncy, and there is room behind the counter for a shopkeeper, who can walk in from either side.',
};
