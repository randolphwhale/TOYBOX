// Signal spawner: a low jack-in-the-box pad. Five spring flaps close to a pentagon and burst open into a golden star, a cushion
// on a fat spring jumps up and throws the new thing out. Moving nodes: flap0..flap4 (rotate X, 0 shut, OPEN open), coil (scale Y),
// cushion (position Y), crank (rotate X), burst (little stars, only while popping), inside (hidden while shut).
import { Model, M, C, TAU, V3, lathe, tube, ring, ball, extrude, starPts, circlePts, loft, mix, sstep, clamp } from '../worldkit.js';
import { turned } from './_logicturned.js';

const TOP = 0.3, AP = 0.455, S = AP * Math.tan(Math.PI / 5), OPEN = 2.93, REST = 0.09, HIGH = 0.72, COIL = 0.2, CYCLE = 2.4; // AP: middle of the hatch to a hinge
const popping = (o = {}) => o.state === 'pop';

function pose(group, t, opts = {}) {
  const N = (n) => group.getObjectByName(n), pop = popping(opts), c = (t % CYCLE);
  let open = 0, up = 0, fly = -1;
  if (pop) { // starts at the moment just after the burst; shuts at 1.6 s, rattles, bursts again at the end of the loop
    const e = c + 0.25, b = c > CYCLE - 0.25 ? c - (CYCLE - 0.25) : c < 1.6 ? e : -1;
    if (b >= 0) { const k = clamp(b / 0.13); open = k < 1 ? k : 1 - 0.07 * Math.abs(Math.sin((b - 0.13) * 13)) * Math.exp(-(b - 0.13) * 5); up = b < 0.1 ? sstep(0, 0.1, b) * 1.1 : 1 + 0.3 * Math.exp(-(b - 0.1) * 3.2) * Math.sin((b - 0.1) * 17); fly = clamp(b / 0.75); }
    else { const q = clamp((c - 1.6) / 0.3); up = 1 - sstep(0, 0.6, q); open = 1 - sstep(0.35, 1, q); }
  }
  // something inside wants to come out: two little knocks every 2.4 s
  const kn = pop ? 0 : Math.max(0, Math.sin(clamp((c - 1.5) / 0.16) * Math.PI), 0.7 * Math.sin(clamp((c - 1.75) / 0.16) * Math.PI));
  for (let i = 0; i < 5; i++) N('flap' + i).rotation.x = (open * OPEN + kn * 0.09 * (i % 2 ? 1 : 0.6));
  const y = mix(REST, HIGH, up); N('cushion').position.y = y; N('coil').scale.y = (y - 0.05) / COIL; const show = open > 0.02; N('cushion').visible = N('coil').visible = N('inside').visible = show || kn > 0.02;
  N('crank').rotation.x = pop ? c / CYCLE * TAU * 2 : t / CYCLE * TAU * 0.5;
  const B = N('burst'); if (B) { B.visible = fly >= 0 && fly < 1; if (B.visible) { const k = 1 - (1 - fly) ** 2; B.scale.set(0.35 + 0.75 * k, 0.45 + 0.75 * k - fly * fly * 0.25, 0.35 + 0.75 * k); B.rotation.y = fly * 0.5; } }
}
const flat = (g) => g.rotateX(-Math.PI / 2); // an outline drawn front on, laid on its back: +Z of the outline becomes up, its up becomes -Z

export default {
  id: 'logic_spawner', label: 'Signal Spawner', family: 'Logic', size: [2, 0.5, 2],
  build(opts = {}) {
    const pop = popping(opts), m = new Model(), wood = M(0xffbe6a, { tex: turned() }), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05 }), glow = M(0xffffff, { kind: 'glow' });
    const CORAL = 0xff5546, CREAM = 0xfff0d2, GOLD = 0xffc61e, PLUM = 0x8a4be0;
    // wooden drum with fat rims
    m.add(lathe([[0.84, 0], [0.95, 0], [0.98, 0.04], [0.95, 0.085], [0.91, 0.1], [0.9, 0.2], [0.94, 0.215]], { seg: 36, fillet: 0.025, steps: 1 }), wood, { shade: 1.12 });
    m.add(ring(0.238, 0.915, 0.915, 0.06, 0.055, { seg: 7, rings: 36 }), toy, { tone: CORAL, shade: 1.12 });
    // deck with a pentagon hole; its corners point between the star's tips
    const corner = (i, r) => { const a = -Math.PI / 2 + Math.PI / 5 + i * TAU / 5; return [Math.cos(a) * r, Math.sin(a) * r, 0.02]; }, CR = AP / Math.cos(Math.PI / 5);
    const deck = extrude(circlePts(0.9, 36), 0.09, { bevel: 0.018, bseg: 1, holes: [Array.from({ length: 5 }, (_, i) => corner(4 - i, CR + 0.02))] });
    flat(deck); { const nn = deck.attributes.normal; for (let i = 0; i < nn.count; i++) if (nn.getY(i) > 0.8) nn.setXYZ(i, 0, 1, 0); }
    m.add(deck, toy, { p: [0, TOP - 0.045, 0], tone: CREAM, shade: 1.08, ao: false });
    for (let i = 0; i < 5; i++) { const [x, z] = corner(i, 0.755); // signal studs
      m.add(lathe([[0.085, 0], [0.09, 0.02], [0.07, 0.035]], { seg: 12, fillet: 0.012, steps: 1 }), toy, { p: [x, TOP - 0.008, -z], tone: CORAL });
      m.add(ball(1, 10, 5, 0.066, 0.048, 0.066), pop ? glow : toy, { p: [x, TOP + 0.012, -z], tone: pop ? 0xffe25a : 0xb98be8, ao: false }); }
    // inside: a warm lit well, only seen when open
    const ins = m.node('inside', [0, 0, 0]);
    const well = loft([[0.03, CR * 0.8, CR * 0.8], [0.26, CR + 0.012, CR + 0.012]], { seg: 20, rings: 2, capB: false }); { const p = well.index.array; for (let i = 0; i < p.length; i += 3) { const q = p[i + 1]; p[i + 1] = p[i + 2]; p[i + 2] = q; } }
    m.add(well, glow, { in: ins, tone: 0xffb52a, shade: (x, y) => mix(0.72, 1.1, y / 0.26), ao: false, shadow: false });
    // flaps. Local: hinge along X at the origin, apex towards -Z (the middle). Coral outside with a slice of the gold star, gold inside
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5, f = m.node('flap' + i, [Math.sin(a) * AP, TOP, Math.cos(a) * AP], null, [0, a, 0]); f.rotation.order = 'YXZ'; const e = 0.008;
      const tri = (k) => [[-S * k, e, 0.02], [S * k, e, 0.02], [0, AP * k - e, 0.012]];
      m.add(flat(extrude(tri(0.98), 0.032, { bevel: 0.01, steps: 2, bseg: 1 })), toy, { in: f, p: [0, -0.016, 0], tone: CORAL, shade: 1.12, ao: false });
      m.add(flat(extrude(tri(0.95), 0.03, { bevel: 0.01, steps: 2, bseg: 1 })), toy, { in: f, p: [0, -0.043, 0], tone: GOLD, shade: 1.12, ao: false });
      // kite: middle of the hatch, along both seams, out to a tip near the hinge
      const r = 0.2, sx = Math.sin(Math.PI / 5) * r, sy = AP - Math.cos(Math.PI / 5) * r, tip = AP - 0.375;
      m.add(flat(extrude([[0, tip, 0.03], [sx - 0.006, sy, 0.006], [0, AP - 0.014, 0.006], [-sx + 0.006, sy, 0.006]], 0.03, { bevel: 0.01, steps: 2, bseg: 1 })), toy, { in: f, p: [0, 0.006, 0], tone: GOLD, shade: 1.12, ao: false });
      const hinge = lathe([[0, -S * 0.62], [0.026, -S * 0.62], [0.026, S * 0.62], [0, S * 0.62]], { seg: 8, fillet: 0.01, steps: 1 }); hinge.rotateZ(Math.PI / 2);
      m.add(hinge, toy, { p: [Math.sin(a) * (AP + 0.004), TOP + 0.004, Math.cos(a) * (AP + 0.004)], r: [0, a, 0], tone: 0xe0901c, shade: 1.1 });
    }
    // spring and cushion with a jester's ruff
    const coil = m.node('coil', [0, 0.05, 0]), turns = 3.5, pts = Array.from({ length: 43 }, (_, i) => { const v = i / 42, q = v * turns * TAU; return V3(Math.sin(q) * mix(0.2, 0.16, v), v * COIL, Math.cos(q) * mix(0.2, 0.16, v)); });
    m.add(tube(pts, 0.03, 0.012, { seg: 6, rings: 46 }), toy, { in: coil, tone: PLUM, shade: 1.2, ao: false });
    const cu = m.node('cushion', [0, REST, 0]), ruff = (u) => 1 - 0.13 * (1 - Math.abs(Math.cos(u * TAU * 4.5)));
    m.add(loft([[-0.02, 0.2, 0.2], [0.0, 0.3, 0.3], [0.03, 0.315, 0.315], [0.055, 0.22, 0.22]], { seg: 36, rings: 4, f: ruff }), toy, { in: cu, tone: CREAM, ao: false });
    m.add(lathe([[0.215, 0.035], [0.235, 0.08, 0.05], [0.2, 0.135, 0.06], [0, 0.155]], { seg: 24, steps: 3 }), toy, { in: cu, tone: PLUM, shade: 1.25, ao: false });
    m.add(flat(extrude(starPts(0.125, 0.066), 0.035, { bevel: 0.01, round: 0.02, steps: 2 })), toy, { in: cu, p: [0, 0.155, 0], tone: GOLD, shade: 1.15, ao: false });
    // music box crank on the right side
    m.add(lathe([[0.095, 0], [0.085, 0.055], [0.04, 0.065]], { seg: 14, fillet: 0.015, steps: 1 }).rotateZ(-Math.PI / 2), toy, { p: [0.9, 0.165, 0], tone: CORAL });
    const ck = m.node('crank', [0.95, 0.175, 0]);
    m.add(tube([[-0.02, 0, 0], [0.055, 0, 0], [0.065, 0.03, 0], [0.065, 0.085, 0]], 0.032, 0.032, { seg: 7, rings: 7, up: V3(0, 0, 1) }), toy, { in: ck, tone: GOLD });
    m.add(ball(1, 10, 8, 0.075, 0.066, 0.066), toy, { in: ck, p: [0.095, 0.09, 0], tone: PLUM, shade: 1.2 });
    if (pop) { // star burst thrown out of the hatch
      const B = m.node('burst', [0, 0.45, 0]);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, hi = i % 2, r = hi ? 0.5 : 0.78, R = hi ? 0.13 : 0.17; m.add(extrude(starPts(R, R * 0.5), 0.09, { bevel: 0.035, round: 0.03, steps: 1, bseg: 1 }), glow, { in: B, p: [Math.sin(a) * r, hi ? 1.0 : 0.62, Math.cos(a) * r], r: [-0.45, Math.sin(a) * 0.5, a * 1.3], tone: hi ? 0xfff2b0 : 0xffd02c, ao: false, shadow: false }); }
    }
    const g = m.done(); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Popping (signal on)', opts: { state: 'pop' } }, { label: 'Shut (waiting)', opts: { state: 'shut' } }],
  hitbox: [{ type: 'cylinder', size: [0.97, TOP], pos: [0, 0, 0], note: 'solid pad, stand on it whether it is shut or open' }],
  notes: 'A low jack-in-the-box pad. While it waits, five flaps lie flat and something inside knocks to get out. When the signal comes, the flaps burst open into a golden star, a cushion jumps up on a spring and the new thing flies out in a shower of little stars. The pad is solid and you can always stand on it.',
};
