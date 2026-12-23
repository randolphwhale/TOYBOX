// HUD Counter: a coin and a split-flap number. Each time the coin leaps and spins, the number flips on by one.
// Nodes: coin; top0..2 and low0..2 (the halves at rest); flap0..2 (flap k carries the top of k on its front and the foot of k + 1 behind).
import { Model, M, V3, TAU, rbox, tube, ball, clamp, sstep } from '../worldkit.js';
import { television, HUD, COL, zone, dish, puff, soup, shiver, hop, LIFT, WHITE } from './_hudprops.js';

const RED = 0xf0283c, TW = 0.52, TH = 0.31, TY = 0.62, TX = 0.27, TZ = 0.19, CX = -0.355, COINY = 0.87, R = 0.36;
const PATH = [
  [[-0.1, 0.1], [0.0, 0.175], [0.02, 0.17], [0.02, 0.0], [0.02, -0.18]],
  [[-0.125, 0.085], [-0.08, 0.17], [0.03, 0.18], [0.115, 0.1], [0.07, 0.0], [-0.05, -0.1], [-0.12, -0.17], [-0.04, -0.175], [0.13, -0.175]],
  [[-0.12, 0.13], [-0.03, 0.185], [0.08, 0.15], [0.09, 0.06], [-0.01, 0.01], [0.1, -0.05], [0.1, -0.15], [-0.01, -0.19], [-0.125, -0.13]],
];
const digit = (k) => tube(PATH[k].map(([x, y]) => [x, y, 0]), 0.056, 0.032, { seg: 6, rings: [8, 18, 22][k], up: V3(0, 0, 1) });
// keep the half of a geometry above (s = 1) or below (s = -1) y = 0
function half(g, s) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, out = [];
  for (let i = 0; i < p.count; i += 3) { const v = [0, 1, 2].map((j) => V3().fromBufferAttribute(p, i + j)), poly = [];
    for (let j = 0; j < 3; j++) { const a = v[j], b = v[(j + 1) % 3], da = a.y * s, db = b.y * s; if (da >= 0) poly.push(a); if ((da >= 0) !== (db >= 0)) poly.push(a.clone().lerp(b, da / (da - db))); }
    for (let j = 1; j + 1 < poly.length; j++) out.push(...poly[0].toArray(), ...poly[j].toArray(), ...poly[j + 1].toArray()); }
  return soup(out, 0.2);
}
const gem = (k) => [[0.13, 0], [0.075, 0.08], [0, 0.17], [-0.075, 0.08], [-0.13, 0], [-0.075, -0.08], [0, -0.17], [0.075, -0.08]].map(([x, y]) => [x * k, y * k]);

export default {
  id: 'md_hud_counter', label: 'HUD Counter', ...HUD,
  build() {
    const m = new Model(), { tv, add, mat, at } = television(m, { accent: RED, badge: [puff(gem(0.62), 0.05)], antennae: [[0.2, 0.0, 0.2], [0.36, 0.16, 0.24]] });
    // flip tile between two posts
    for (const s of [-1, 1]) { add(rbox(0.07, 0.3, 0.16, 0.03, { seg: 1 }), COL.peri, TX + s * (TW / 2 + 0.045), TY - 0.15, TZ - 0.03); add(ball(0.05, 9, 6), COL.tang, TX + s * (TW / 2 + 0.085), TY, TZ + 0.01); }
    const card = (s) => rbox(TW, TH, 0.045, 0.02, { seg: 1 }).translate(0, s > 0 ? 0.006 : -TH - 0.006, 0), D = [0, 1, 2].map(digit), H = D.map((d) => [half(d, 1), half(d, -1)]);
    const put = (n, s, k, back) => m.add(H[k][s > 0 ? 0 : 1].clone().translate(0, s * 0.006, 0.03), mat, { in: n, tone: 0x33307a, ao: false, ...(back ? { r: [Math.PI, 0, 0] } : {}) });
    for (const k of [0, 1, 2]) {
      const a = m.node('top' + k, at(TX, TY, TZ), tv), b = m.node('low' + k, at(TX, TY, TZ), tv), f = m.node('flap' + k, at(TX, TY, TZ + 0.012), tv);
      m.add(card(1), mat, { in: a, tone: 0xffffff, shade: WHITE }); put(a, 1, k); m.add(card(-1), mat, { in: b, tone: 0xffeccb, shade: LIFT }); put(b, -1, k);
      m.add(card(1), mat, { in: f, tone: 0xffffff, shade: WHITE }); put(f, 1, k); put(f, -1, (k + 1) % 3, true);
      a.visible = b.visible = k === 1; f.visible = false;
    }
    // coin: thick, dished, with a rope-free plain rim and a plump gem
    const gold = M(0xffc83a, { kind: 'metal', glow: 0.16, emissive: 0xffa818 }), coin = m.node('coin', at(CX, COINY, 0.205), tv);
    const face = [[0, 0.035], [R * 0.7, 0.035, 0], [R * 0.76, 0.065], [R * 0.93, 0.065], [R, 0.03]], prof = [...face.map(([r, z, q]) => [r, -z, q]), ...face.slice().reverse()];
    m.add(dish(prof, { seg: 24, fillet: 0.015, steps: 1 }), gold, { in: coin, ao: false, shade: (x, y, z) => (Math.hypot(x, y) < R * 0.74 ? 0.86 : 1.05) });
    m.add(puff(gem(1.12), 0.085, { cos: 0.8, back: true }), gold, { in: coin, tone: 0xfff2b8, ao: false });
    return m.done();
  },
  animate(group, t) {
    const P = 1.8, k = Math.floor(t / P) % 3, u = (t % P) / P, nx = (k + 1) % 3, coin = group.getObjectByName('coin'); if (!coin) return;
    const f = clamp((u - 0.4) / 0.2), a = f * f, moving = f > 0 && f < 1;
    for (let i = 0; i < 3; i++) { group.getObjectByName('top' + i).visible = i === (f > 0 ? nx : k); group.getObjectByName('low' + i).visible = i === (f >= 1 ? nx : k); const q = group.getObjectByName('flap' + i); q.visible = moving && i === k; q.rotation.x = a * Math.PI; }
    const h = hop(u / 0.5), s = u > 0.5 ? Math.exp(-(u - 0.5) * 16) * Math.cos((u - 0.5) * 50) : 0, w = u > 0.88 ? sstep(0.88, 1, u) : 0;
    coin.position.y = COINY - 0.12 + h * 0.66 - w * 0.02; coin.rotation.y = sstep(0.12, 0.38, u) * TAU; coin.rotation.z = 0.1 + s * 0.05; coin.scale.set(1 + s * 0.1 + w * 0.06, 1 - s * 0.1 - w * 0.08, 1);
    shiver(group, t, 1 + s * 2);
  },
  hitbox: zone,
  notes: 'A fat gold coin and a flip number come out of a little toy television. The coin leaps and spins, and the number flips on by one. It adds a counter to the player\'s screen. Nothing is solid, and it is hidden in play.',
};
