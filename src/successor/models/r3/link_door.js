import { Model, M, THREE, C, extrude, lathe, panel, warp, clamp } from '../worldkit.js';
import { crisp, lay } from './_gates_craft.js';
import { T, G, fit, cull, prism, field, cornice, frameTex, goldTex, leafTex, emblemTex, viewTex, sunTex, SUN, chamf as block, LEAF, HOLES, D, doorUV, P } from './_gates_link_door.js';
// Third round: a real front door in a pegged timber doorcase. Its stepped, gold-capped cornice carries the sign of the level it leads to.
const HX = -LEAF.w / 2, HZ = 0.24, FOOT = 0.1, TOP = 2.86, OPEN = -1.9, RED = 0xd9503f, SKY = 0x6a6be0, SIGN = [0, 3.18, 0.345];
// the cornice line, right half: level over the post, then a step up over the sign
const HALF = [[1.56, 3.25], [0.76, 3.25], [0.58, 3.45]];
// the road of light: pads that slide in at the sill and shrink toward the horizon. One mesh, written from the clock
const Y0 = FOOT - 0.015, VW = 1.75, VH = 2.82 - Y0, PADS = 4, ROAD = { y: Y0 + VH * 0.36, a: 0.68, b: 0.17, rate: 0.5 }, QUAD = [[-1, 1], [-1, -1], [1, 1], [-1, -1], [1, -1], [1, 1]];
function road(mesh, t) {
  const p = mesh.geometry.attributes.position, uv = mesh.geometry.attributes.uv, [px, py, pw, ph] = P.pad; let k = 0;
  for (const f of [1, -1]) for (let i = 0; i < PADS; i++) {
    const s = i + ((t * ROAD.rate) % 1 + 1) % 1, z = 1 / (1 + (s - 0.5) * 0.8), end = Math.min(1, PADS - s), y = ROAD.y - (ROAD.y - Y0) * z, a = ROAD.a * z * end, b = ROAD.b * z * end;
    for (const [cx, cy] of QUAD) { const Y = Math.max(y + cy * b, Y0), v = clamp((Y - y) / b, -1, 1); p.setXYZ(k, f * cx * a, Y, f * 0.02); uv.setXY(k++, (px + (cx * 0.5 + 0.5) * pw) / P.S, 1 - (py + (0.5 - v * 0.5) * ph) / P.S); }
  }
  p.needsUpdate = uv.needsUpdate = true;
}
// the open leaf hangs still; now and then a draught stirs it and it settles again, never twice alike
const drift = (t) => { const n = Math.floor(t / 9), u = t - n * 9; return [0.1, 0.055, 0.08][((n % 3) + 3) % 3] * (1 - Math.exp(-u * 1.4)) * Math.exp(-u * 0.75) * Math.sin(u * 1.7); };

// boards whose edges are hidden or only painted need no chamfer
const slab = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);

function build({ state = 'closed', color = RED, link = SKY } = {}) {
  const m = new Model(), open = state === 'open', wood = M(0xffffff, { tex: frameTex(), emissive: 0x9c4326, glow: 0.2 }), gold = M(0xffffff, { kind: 'metal', tex: goldTex(), reflect: 0.2, rim: 0.06, emissive: 0xd2700f, glow: 0.24 }), leaf = M(0xffffff, { tex: leafTex(color), kind: 'gloss', reflect: 0.02, glow: 0.15 });
  const t = (g, map, o) => m.add(fit(crisp(g), T.S, map), wood, o);
  const brass = (g, r, o) => m.add(fit(g, G.S, { z: [r], x: [r], y: [r] }), gold, o);
  // ---- step
  t(block(2.84, FOOT - 0.02, 1.3, 0.025), { y: [T.step], z: [T.rail], x: [T.rail] });
  // ---- posts: one plain dark jamb, rebated for the leaf; the channelled casing round it; foot block, bracket, peg
  for (const s of [-1, 1]) {
    t(prism([[1.1, 0.24], [0.895, 0.24], [0.895, 0.06], [0.86, 0.06], [0.86, -0.24], [1.1, -0.24]].map(([x, z]) => [x * s, z]), 0.07, TOP + 0.06), { z: [T.jamb, 1], x: [T.jamb, 1] });
    const inner = s > 0 ? 'x-' : 'x+';
    t(cull(warp(block(0.3, TOP, 0.62, 0.03), (v) => { v.x += (v.x * s > 0 ? s : 0) * 0.05 * (1 - v.y / TOP); }, 0.9), (n) => Math.abs(n.y) > 0.3), { z: [T.post], x: [T.side], [inner]: [T.jamb, 1] }, { p: [s * 1.15, 0.07, 0] });
    t(warp(block(0.42, 0.34, 0.76, 0.03), (v) => { if (v.y > 0.2) { v.z *= 0.92; if (v.x * s > 0) v.x -= s * 0.03; } }, 0.9), { z: [T.foot], x: [T.foot], y: [T.end] }, { p: [s * 1.19, 0.05, 0] });
    t(extrude([[0, 0, 0], [0.05, 0, 0], [0.09, 0.18, 0], [0.15, 0.3, 0], [0.25, 0.4, 0], [0.25, 0.5, 0], [0, 0.5, 0]], 0.38, { bevel: 0.025, bseg: 1 }), { z: [T.corbel], x: [T.corbel], y: [T.corbel] }, { p: [s * 1.29, TOP - 0.48, 0], s: [s, 1, 1] });
    for (const f of [1, -1]) { const g = lathe([[0.066, 0], [0.054, 0.035], [0, 0.037]], { seg: 12, fillet: 0 }); g.rotateX(f * Math.PI / 2); m.add(fit(crisp(g), T.S, { z: [T.end], x: [T.end], y: [T.end] }), wood, { p: [s * 1.15, 3.04, f * 0.315], tone: 0xc08a78, ao: false }); }
  }
  // ---- head: lintel with shaped tails, top stop, cornice, gold cap
  t(extrude([[-1.5, TOP, 0], [1.5, TOP, 0], [1.57, 2.95, 0], [1.57, 3.3, 0], [0.79, 3.3, 0], [0.61, 3.5, 0], [-0.61, 3.5, 0], [-0.79, 3.3, 0], [-1.57, 3.3, 0], [-1.57, 2.95, 0]], 0.64, { bevel: 0.03, bseg: 1, steps: 2 }), { z: [T.lintel], x: [T.end], y: [T.jamb] });
  t(slab(1.8, 0.1, 0.3), { z: [T.jamb], x: [T.jamb], y: [T.jamb] }, { p: [0, 2.81, -0.09] });
  m.add(cornice(HALF, 0.32), gold);
  // ---- sign, front and back: a gold rim round a clear 0.8 x 0.36 m field
  const E = m.node('emblem');
  for (const f of [1, -1]) {
    brass(cull(crisp(extrude([[-0.46, -0.225, 0.07], [0.46, -0.225, 0.07], [0.46, 0.225, 0.07], [-0.46, 0.225, 0.07]], 0.07, { bevel: 0.02, bseg: 1, steps: 1, holes: [[[-0.4, -0.18, 0], [0.4, -0.18, 0], [0.4, 0.18, 0], [-0.4, 0.18, 0]]] })), (n) => n.z * f < -0.3), G.rim, { p: [0, SIGN[1], f * 0.335] });
    m.add(panel(0.82, 0.38), M(0xffffff, { tex: emblemTex(link), kind: 'glow' }), { in: E, p: [0, SIGN[1], f * SIGN[2]], r: [0, f > 0 ? 0 : Math.PI, 0], ao: false, shadow: false });
  }
  // ---- the leaf: stiles and rails are one board with three openings; panels and glass sit back inside them
  const d = m.node('door', [HX, 0, HZ], m.root, [0, open ? OPEN : 0, 0]), { w, h, t: th, fan } = LEAF, at = { in: d, p: [0, FOOT, -th / 2] };
  const flat = (g) => lay(crisp(g), (p, n) => { if (Math.abs(n.z) > 0.5 || (p.x > 0.05 && p.x < w - 0.05 && p.y > 0.05 && p.y < h - 0.05)) return doorUV(clamp(p.x, 0.01, w - 0.01), clamp(p.y, 0.01, h - 0.01)); return [(D.edge[0] + 4 + (p.z / th + 0.5) * 32) / D.S, clamp(p.y / h, 0.01, 0.99)]; });
  const arc = (r, n, y = 0) => Array.from({ length: n + 1 }, (_, i) => [fan.x + Math.cos(i / n * Math.PI) * r, fan.y + y + Math.sin(i / n * Math.PI) * r, 0]);
  m.add(flat(extrude([[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0]], th, { bevel: 0.02, bseg: 1, steps: 1, holes: [...HOLES.map(([x, y, a, b]) => [[x, y, 0], [x + a, y, 0], [x + a, y + b, 0], [x, y + b, 0]]), arc(fan.r, 16)] })), leaf, at);
  const core = slab(w - 0.04, h - 0.03, 0.05); core.translate(w / 2, -0.018, 0); m.add(flat(cull(core, (n) => Math.abs(n.z) < 0.5)), leaf, at);
  { const seal = slab(0.03, h - 0.04, 0.03); seal.translate(0.015, 0.02, th / 2 - 0.018); m.add(flat(seal), leaf, at); } // fills the chamfer at the hinge, so no light slips past the open leaf
  for (const [x, y, a, b] of HOLES) for (const f of [1, -1]) m.add(flat(field(x + 0.055, y + 0.055, a - 0.11, b - 0.11, 0.024, 0.058, 0.032, f)), leaf, at);
  const plain = (g) => lay(crisp(g), (p) => [(D.plain[0] + 60) / D.S, 1 - clamp(100 - (p.y - 1.6) / 0.8 * 90, 6, 114) / D.S]); // sun and glazing bars
  m.add(plain(extrude([...arc(0.2, 13), [fan.x - 0.2, fan.y - 0.03, 0], [fan.x + 0.2, fan.y - 0.03, 0]], 0.13, { bevel: 0.02, bseg: 1 })), leaf, at);
  for (const a of [60, 120]) { const g = cull(block(0.065, fan.r - 0.12, 0.11, 0.018), (n) => Math.abs(n.y) > 0.3); g.translate(0, 0.14, 0); g.rotateZ((a - 90) * Math.PI / 180); g.translate(fan.x, fan.y, 0); m.add(plain(g), leaf, at); }
  // ---- brass: a plate and a knob on each side, two hinges on the pin
  for (const f of [0, 1]) {
    const k = { in: d, p: [w - 0.175, FOOT + 1.2, f ? -th : 0], r: [0, f ? Math.PI : 0, 0], ao: false };
    brass(cull(crisp(extrude([[-0.085, -0.25, 0.06], [0.085, -0.25, 0.06], [0.085, 0.25, 0.06], [-0.085, 0.25, 0.06]], 0.05, { bevel: 0.014, bseg: 1, steps: 1 })), (n) => n.z < -0.3), G.plate, k);
    const kn = lathe([[0.05, 0], [0.05, 0.06], [0.094, 0.085], [0.113, 0.135], [0.088, 0.188], [0, 0.212]], { seg: 16, fillet: 0 }); kn.rotateX(Math.PI / 2); kn.translate(0, 0.04, 0.02); m.add(lay(crisp(kn), (p) => [(G.ball[0] + 20) / G.S, 1 - (G.ball[1] + 36 - clamp((p.y) / 0.115, -1, 1) * 34) / G.S]), gold, k);
  }
  for (const y of [0.4, 2.02]) {
    m.add(lay(crisp(lathe([[0, -0.03], [0.05, 0.015], [0.05, 0.305], [0, 0.35]], { seg: 10, fillet: 0 })), (p) => [(G.pin[0] + 21 + p.x / 0.05 * 19) / G.S, 1 - (G.pin[1] + 36) / G.S]), gold, { in: d, p: [0, FOOT + y, 0.02], ao: false });
    brass(cull(crisp(block(0.2, 0.24, 0.06, 0.012)), (n) => n.z < -0.3), G.hinge, { in: d, p: [0.1, FOOT + y + 0.04, 0], ao: false });
  }
  // ---- the way through, only when linked
  if (open) {
    const V = m.node('portal'), sun = [0, Y0 + VH * (1 - SUN), 0], R = 0.84, tex = viewTex(link), see = M(0xffffff, { kind: 'glow', tex, opacity: 1 }), A = m.node('rays', sun, V), B = m.node('road', [0, 0, 0], V);
    for (const f of [1, -1]) for (let i = 0; i < PADS; i++) m.add(panel(1, 1), see, { in: B, ao: false, shadow: false, r: [0, f > 0 ? 0 : Math.PI, 0] });
    for (const f of [1, -1]) {
      const o = { ao: false, shadow: false, r: [0, f > 0 ? 0 : Math.PI, 0] };
      m.add(lay(panel(VW, VH), (p) => [(p.x / VW * 0.99 + 0.5) * P.view[2] / P.S, p.y / VH + 0.5]), M(0xffffff, { kind: 'glow', tex }), { ...o, in: V, p: [0, Y0 + VH / 2, 0] });
      m.add(lay(panel(VW, 0.58), (p) => [(P.spill[0] + (p.x / VW + 0.5) * P.spill[2]) / P.S, 1 - (0.5 - p.y / 0.58) * P.spill[3] / P.S]), see, { ...o, in: B, p: [0, FOOT - 0.012, f * 0.29], r: [-Math.PI / 2, 0, f > 0 ? 0 : Math.PI], order: 'YXZ' });
      m.add(panel(R * 2, R * 2), M(0xffffff, { kind: 'glow', tex: sunTex(), opacity: 1 }), { ...o, in: A, p: [0, 0, f * 0.01] });
    }
  }
  const g = m.done({ ao: 0.38 }); if (open) road(g.getObjectByName('road').children[0], 0); return g;
}

export default {
  id: 'link_door', label: 'Level Link Door', family: 'Level flow', size: [3.32, 3.62, 1.3], build,
  animate(g, t, { state } = {}) {
    if (state !== 'open') return;
    const q = (n) => g.getObjectByName(n), d = q('door'), a = q('rays'), b = q('road');
    if (d) d.rotation.y = OPEN + drift(t); if (a) a.rotation.z = -t * 0.08; if (b) road(b.children[0], t);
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
  blurb: 'A wooden front door that stands on its own and leads to another level, with a picture of that level over it. The old one was plain boxes with a spinning swirl; this one is a panelled door in a carved frame, and when it is linked it stands open on a sunrise with a road of light leading in.',
  notes: 'A proper front door in a pegged timber frame, standing by itself on a wooden step. The sign over it, front and back, shows the level it leads to. When it is linked the door swings open and there is a sunrise over the clouds behind it, seen from both sides, with pools of light gliding in from the step toward the sun.',
};
