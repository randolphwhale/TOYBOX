import { Model, M, THREE, C, extrude, lathe, panel, warp, clamp } from '../worldkit.js';
import { crisp, lay } from './_gates_craft.js';
import { T, fit, frameTex, goldTex, goldPlain, leafTex, emblemTex, viewTex, sunTex, starsTex, SUN, chamf as block, LEAF, HOLES, D, doorUV, P } from './_gates_link_door.js';
// Third round: a real front door in a pegged timber doorcase. Its stepped, gold-capped cornice carries the sign of the level it leads to.
const HX = -LEAF.w / 2, HZ = 0.24, FOOT = 0.1, TOP = 2.86, OPEN = -1.9, RED = 0xd9503f, SKY = 0x6a6be0, SIGN = [0, 3.18, 0.345];
// the cornice line, right half: level over the post, then a step up over the sign
const HALF = [[1.61, 3.25], [0.76, 3.25], [0.58, 3.45], [0, 3.45]];
const crown = (y0, y1, out = 0) => { const L = [...HALF.slice(0, 3).map(([x, y]) => [-x, y]), ...HALF.slice(0, 3).reverse()], sl = (k) => k * 0.36; return [...L.map(([x, y], i) => [x + (i % 5 ? 0 : Math.sign(x) * out) + (i === 1 || i === 2 ? -1 : i === 3 || i === 4 ? 1 : 0) * sl(y0), y + y0]), ...L.map(([x, y], i) => [x + (i % 5 ? 0 : Math.sign(x) * out) + (i === 1 || i === 2 ? -1 : i === 3 || i === 4 ? 1 : 0) * sl(y1), y + y1]).reverse()].map(([x, y], i) => [x, y, [1, 2, 3, 4, 7, 8, 9, 10].includes(i) ? 0.1 : 0]); };

// boards whose edges are hidden or only painted need no chamfer
const slab = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);

function build({ state = 'closed', color = RED, link = SKY } = {}) {
  const m = new Model(), open = state === 'open', wood = M(0xffffff, { tex: frameTex(), glow: 0.09 }), gold = M(C.gold, { kind: 'metal', tex: goldTex() }), leaf = M(0xffffff, { tex: leafTex(color), kind: 'gloss', reflect: 0.02, glow: 0.1 });
  const t = (g, map, o) => m.add(fit(crisp(g), T.S, map), wood, o);
  const brass = (g, o) => m.add(goldPlain(g), gold, o);
  // ---- step
  t(block(2.84, FOOT - 0.02, 1.3, 0.025), { y: [T.step], z: [T.rail], x: [T.rail] });
  // ---- posts: jamb with a rebate for the leaf, casing in front and behind, foot block, bracket, peg
  for (const s of [-1, 1]) {
    t(slab(0.34, TOP - 0.06, 0.48), { z: [T.plain], x: [T.plain], y: [T.end] }, { p: [s * 1.09, 0.07, 0] });
    t(slab(0.09, TOP - 0.06, 0.3), { z: [T.jamb, 1], x: [T.jamb, 1], y: [T.end] }, { p: [s * 0.915, 0.07, -0.09] });
    t(warp(block(0.27, TOP - 0.06, 0.62, 0.03), (v) => { v.x += (v.x * s > 0 ? s : 0) * 0.05 * (1 - v.y / TOP); }, 0.9), { z: [T.post], x: [T.side], y: [T.end] }, { p: [s * 1.165, 0.07, 0] });
    t(warp(block(0.42, 0.34, 0.76, 0.03), (v) => { if (v.y > 0.2) { v.z *= 0.92; if (v.x * s > 0) v.x -= s * 0.03; } }, 0.9), { z: [T.foot], x: [T.foot], y: [T.end] }, { p: [s * 1.19, 0.05, 0] });
    t(extrude([[0, 0, 0], [0.05, 0, 0], [0.09, 0.18, 0], [0.15, 0.3, 0], [0.25, 0.4, 0], [0.25, 0.5, 0], [0, 0.5, 0]], 0.38, { bevel: 0.025, bseg: 1 }), { z: [T.corbel], x: [T.corbel], y: [T.corbel] }, { p: [s * 1.29, TOP - 0.48, 0], s: [s, 1, 1] });
    for (const f of [1, -1]) { const g = lathe([[0.064, 0], [0.064, 0.03], [0.044, 0.045], [0, 0.045]], { seg: 8, fillet: 0 }); g.rotateX(f * Math.PI / 2); m.add(fit(crisp(g), T.S, { z: [T.end], x: [T.end], y: [T.end] }), wood, { p: [s * 1.15, 3.04, f * 0.315], tone: 0xc08a78, ao: false }); }
  }
  // ---- head: lintel with shaped tails, top stop, cornice, gold cap
  t(extrude([[-1.5, TOP, 0], [1.5, TOP, 0], [1.57, 2.95, 0], [1.57, 3.3, 0], [0.7, 3.3, 0], [0.56, 3.48, 0], [-0.56, 3.48, 0], [-0.7, 3.3, 0], [-1.57, 3.3, 0], [-1.57, 2.95, 0]], 0.64, { bevel: 0.03, bseg: 1, steps: 2 }), { z: [T.lintel], x: [T.end], y: [T.jamb] });
  t(slab(1.8, 0.1, 0.3), { z: [T.jamb], x: [T.end], y: [T.jamb] }, { p: [0, 2.81, -0.09] });
  t(extrude(crown(-0.01, 0.08), 0.76, { bevel: 0, steps: 2 }), { z: [T.rail], x: [T.end], y: [T.rail] });
  m.add(lay(crisp(extrude(crown(0.075, 0.17, 0.05), 0.86, { bevel: 0.025, bseg: 1, steps: 2 })), (p, n) => (n.y > 0.4 ? [clamp(p.x / 3.32 + 0.5, 0.004, 0.996), 1 - clamp((p.z / 0.86 + 0.5) * 100, 1, 99) / 128] : [0.5, 0.1])), gold);
  // ---- sign, front and back: a gold rim round a clear 0.8 x 0.36 m field
  const E = m.node('emblem');
  for (const f of [1, -1]) {
    brass(crisp(extrude([[-0.46, -0.225, 0.07], [0.46, -0.225, 0.07], [0.46, 0.225, 0.07], [-0.46, 0.225, 0.07]], 0.07, { bevel: 0.02, bseg: 1, steps: 1, holes: [[[-0.4, -0.18, 0], [0.4, -0.18, 0], [0.4, 0.18, 0], [-0.4, 0.18, 0]]] })), { p: [0, SIGN[1], f * 0.335] });
    m.add(panel(0.82, 0.38), M(0xffffff, { tex: emblemTex(link), glow: 0.15 }), { in: E, p: [0, SIGN[1], f * SIGN[2]], r: [0, f > 0 ? 0 : Math.PI, 0], ao: false, shadow: false });
  }
  // ---- the leaf: stiles and rails are one board with three openings; panels and glass sit back inside them
  const d = m.node('door', [HX, 0, HZ], m.root, [0, open ? OPEN : 0, 0]), { w, h, t: th, fan } = LEAF, at = { in: d, p: [0, FOOT, -th / 2] };
  const flat = (g) => lay(crisp(g), (p, n) => { if (Math.abs(n.z) > 0.5 || (p.x > 0.05 && p.x < w - 0.05 && p.y > 0.05 && p.y < h - 0.05)) return doorUV(clamp(p.x, 0.01, w - 0.01), clamp(p.y, 0.01, h - 0.01)); return [(D.edge[0] + 4 + (p.z / th + 0.5) * 32) / D.S, clamp(p.y / h, 0.01, 0.99)]; });
  const arc = (r, n, y = 0) => Array.from({ length: n + 1 }, (_, i) => [fan.x + Math.cos(i / n * Math.PI) * r, fan.y + y + Math.sin(i / n * Math.PI) * r, 0]);
  m.add(flat(extrude([[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0]], th, { bevel: 0.02, bseg: 1, steps: 1, holes: [...HOLES.map(([x, y, a, b]) => [[x, y, 0], [x + a, y, 0], [x + a, y + b, 0], [x, y + b, 0]]), arc(fan.r, 14)] })), leaf, at);
  const core = slab(w - 0.1, h - 0.1, 0.05); core.translate(w / 2, 0.05, 0); m.add(flat(core), leaf, at);
  for (const [x, y, a, b] of HOLES) m.add(flat(extrude([[x + 0.055, y + 0.055, 0], [x + a - 0.055, y + 0.055, 0], [x + a - 0.055, y + b - 0.055, 0], [x + 0.055, y + b - 0.055, 0]], 0.115, { bevel: 0.032, bseg: 1 })), leaf, at);
  const plain = (g) => lay(crisp(g), (p) => [(D.plain[0] + 60) / D.S, 1 - clamp(100 - (p.y - 1.6) / 0.8 * 90, 6, 114) / D.S]); // sun and glazing bars
  m.add(plain(extrude([...arc(0.2, 8), [fan.x - 0.2, fan.y - 0.03, 0], [fan.x + 0.2, fan.y - 0.03, 0]], 0.13, { bevel: 0.02, bseg: 1 })), leaf, at);
  for (const a of [60, 120]) { const g = block(0.065, fan.r - 0.12, 0.11, 0.018); g.translate(0, 0.14, 0); g.rotateZ((a - 90) * Math.PI / 180); g.translate(fan.x, fan.y, 0); m.add(plain(g), leaf, at); }
  // ---- brass: a plate and a knob on each side, two hinges on the pin
  for (const f of [0, 1]) {
    const k = { in: d, p: [w - LEAF.stile / 2, FOOT + 1.2, f ? -th : 0], r: [0, f ? Math.PI : 0, 0] };
    brass(crisp(extrude([[-0.085, -0.25, 0.06], [0.085, -0.25, 0.06], [0.085, 0.25, 0.06], [-0.085, 0.25, 0.06]], 0.05, { bevel: 0.014, bseg: 1, steps: 1 })), { ...k, ao: false });
    const kn = lathe([[0.045, 0], [0.045, 0.06], [0.1, 0.09], [0.122, 0.14], [0.1, 0.19], [0.05, 0.212], [0, 0.216]], { seg: 10, fillet: 0 }); kn.rotateX(Math.PI / 2); kn.translate(0, 0.04, 0.02); brass(kn, { ...k, ao: false });
  }
  for (const y of [0.4, 2.02]) { brass(lathe([[0, -0.03], [0.034, 0], [0.05, 0.03], [0.05, 0.29], [0.034, 0.32], [0, 0.35]], { seg: 8, fillet: 0 }), { in: d, p: [0, FOOT + y, 0.02], ao: false }); brass(slab(0.15, 0.22, 0.04), { in: d, p: [0.08, FOOT + y + 0.04, 0], ao: false }); }
  // ---- the way through, only when linked
  if (open) {
    const y0 = FOOT - 0.015, vw = 1.75, vh = 2.82 - y0, V = m.node('portal'), G = (tex) => M(0xffffff, { kind: 'glow', tex, opacity: 1 }), R = 0.84, sun = [0, y0 + vh * (1 - SUN), 0], tex = G(viewTex(link));
    const A = m.node('swirl', sun, V), B = m.node('swirl2', sun, V);
    for (const f of [1, -1]) {
      const o = { ao: false, shadow: false, r: [0, f > 0 ? 0 : Math.PI, 0] };
      m.add(lay(panel(vw, vh), (p) => [(p.x / vw * 0.99 + 0.5) * P.view[2] / P.S, p.y / vh + 0.5]), tex, { ...o, in: V, p: [0, y0 + vh / 2, 0] });
      m.add(lay(panel(vw, 0.58), (p) => [(P.spill[0] + (p.x / vw + 0.5) * P.spill[2]) / P.S, 1 - (0.5 - p.y / 0.58) * P.spill[3] / P.S]), tex, { ...o, in: V, p: [0, FOOT - 0.012, f * 0.29], r: [-Math.PI / 2, 0, f > 0 ? 0 : Math.PI], order: 'YXZ' });
      m.add(panel(R * 2, R * 2), G(sunTex()), { ...o, in: A }); m.add(panel(R * 2, R * 2), G(starsTex()), { ...o, in: B });
    }
  }
  const g = m.done({ ao: 0.38 });
  g.traverse((q) => { if (q.isMesh && q.material.transparent) q.renderOrder = { swirl: 2, swirl2: 3 }[q.parent.name] || 1; }); return g;
}

export default {
  id: 'link_door', label: 'Level Link Door', family: 'Level flow', size: [3.32, 3.62, 1.3], build,
  animate(g, t, { state } = {}) {
    if (state !== 'open') return;
    const q = (n) => g.getObjectByName(n), d = q('door'), a = q('swirl'), b = q('swirl2'); if (d) d.rotation.y = OPEN + Math.sin(t * 1.3) * 0.04; if (a) a.rotation.z = -t * 0.1; if (b) b.rotation.z = t * 0.16;
  },
  variants: [{ label: 'Closed', opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Blue, closed', opts: { color: 0x3f74d6 } }, { label: 'Blue, open', opts: { color: 0x3f74d6, state: 'open' } }],
  palette: [{ key: 'door', label: 'Door', design: '#d9503f' }, { key: 'link', label: 'Way through', design: '#6a6be0' }],
  hitbox: ({ state } = {}) => {
    const open = state === 'open', c = Math.cos(OPEN), n = Math.sin(OPEN), L = LEAF.w / 2, k = -LEAF.t / 2;
    return [
      { type: 'box', size: [2.84, FOOT - 0.02, 1.3], pos: [0, 0, 0], note: 'step' },
      ...[-1, 1].map((s) => ({ type: 'box', size: [0.44, TOP, 0.62], pos: [s * 1.09, 0, 0], note: 'post' })),
      { type: 'box', size: [3.2, 0.56, 0.8], pos: [0, TOP, 0], note: 'head' }, { type: 'box', size: [1.3, 0.2, 0.8], pos: [0, TOP + 0.56, 0], note: 'crest over the sign' },
      { type: 'box', size: [LEAF.w, LEAF.h, LEAF.t], pos: open ? [HX + c * L + n * k, FOOT, HZ - n * L + c * k] : [0, FOOT, HZ + k], rot: [0, open ? OPEN : 0, 0], note: open ? 'open door' : 'shut door' },
    ];
  },
  notes: 'A proper front door in a pegged timber frame, standing by itself on a wooden step. The sign over it, front and back, shows the level it leads to. When it is linked the door swings open and there is a sunrise over the clouds behind it, seen from both sides.',
};
