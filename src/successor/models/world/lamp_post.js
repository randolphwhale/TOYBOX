// Lamp Post: a storybook street lamp. The post grows out of a plump fluted base, leans back and curls over like a fern, and a fat
// six-sided lantern hangs from the curl and sways. A small moth flutters round the light; when the lamp is out it sleeps on the lantern roof.
// Nodes: `lantern` (pivot at the hook), `moth`, `halo` (a soft sprite, only when lit).
import { Model, THREE, mats, M, V3, TAU, loft, lathe, tube, ring, ball, skinGrid, extrude, heartPts, picture, paint, css, tint, mix, sstep } from '../worldkit.js';

const BX = -0.12, HOOK = [0.16, 3.03, 0];           // centre of the base; where the lantern hangs
const PLUM = 0xd64fae, CREAM = 0xffeccb, BRASS = 0xffc24a, WARM = 0xffd27a;
const HEX = Math.PI / 3;

// radius multiplier of a soft hexagon (corner = 1) at angle a; corners at 0, 60, ... degrees
const hex = (a, soft = 0.45) => { const q = ((a % HEX) + HEX) % HEX - HEX / 2; return mix(Math.cos(HEX / 2) / Math.cos(q), 1, soft); };
const at = (a, r, y) => V3(Math.sin(a) * r, y, Math.cos(a) * r);
const GLASS = [[-0.9, 0.18], [-0.79, 0.262], [-0.66, 0.317], [-0.51, 0.327], [-0.37, 0.29]]; // y, corner radius
const glassR = (y) => { let i = 0; while (i < GLASS.length - 2 && y > GLASS[i + 1][0]) i++; const [a, b] = [GLASS[i], GLASS[i + 1]]; return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0])); };

// one curved pane: a glow that is almost white in the middle and amber at the edges
const paneTex = (c) => picture('lamp_post_pane' + c, 64, 128, (g, w, h) => {
  g.fillStyle = css(tint(c, -0.1, 0.1, -0.025)); g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h * 0.56); g.scale(0.62, 1);
  const q = g.createRadialGradient(0, 0, 0, 0, 0, 74); q.addColorStop(0, '#fffdf0'); q.addColorStop(0.36, '#fff3c0'); q.addColorStop(0.7, css(c)); q.addColorStop(1, css(c, 0)); g.fillStyle = q; g.fillRect(-90, -90, 180, 180); g.restore();
});
// lamp out: cool milky glass with two painted window shines
const offTex = () => picture('lamp_post_off', 64, 128, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#9fc3dc'); q.addColorStop(1, '#d5ecf4'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(17, 74); g.lineTo(39, 32); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(33, 78); g.lineTo(46, 54); g.stroke();
});
const haloTex = () => picture('lamp_post_halo', 128, 128, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [t, a] of [[0, 0.6], [0.25, 0.42], [0.5, 0.17], [0.75, 0.045], [1, 0]]) q.addColorStop(t, `rgba(255,255,255,${a})`); g.fillStyle = q; g.fillRect(0, 0, w, w); });

function pane(k) {
  const g = new THREE.PlaneGeometry(1, 1, 4, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = (k + p.getX(i) + 0.5) * HEX, y = mix(-0.9, -0.37, p.getY(i) + 0.5), v = at(a, glassR(y) * hex(a), y); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
// pagoda roof: sweeps down from the neck, flares at the eaves, corners turned up
function roof() {
  const S = [[0.35, -0.39, 0], [0.4, -0.375, 1], [0.39, -0.325, 1], [0.29, -0.285, 0.45], [0.215, -0.22, 0.15], [0.15, -0.14, 0], [0.07, -0.1, 0]];
  return skinGrid(30, 6, (u, v) => { const [r, y, up] = S[Math.round(v * 6)], a = u * TAU, h = hex(a, 0.25), c = Math.pow((h - 0.9) / 0.1, 2); return at(a, r * h * (1 + 0.05 * c * up), y + 0.065 * c * up); }, { capA: true, capB: true });
}

function pose(group, t, opts = {}) {
  const L = group.getObjectByName('lantern'), moth = group.getObjectByName('moth'); if (!L) return;
  L.rotation.set(Math.sin(t * TAU / 4) * 0.035, 0, Math.sin(t * TAU / 4 + 1.1) * 0.055);
  if (!moth) return;
  if (opts.state === 'off') { const b = 0.5 + 0.5 * Math.sin(t * TAU / 4); moth.rotation.set(0.62, 0.6, 0, 'YXZ'); moth.scale.set(1.15 + b * 0.1, 1.5, 1.5); return; }
  const w = t * TAU / 6 - 0.9, a = Math.PI / 2 + 1.85 * Math.sin(w), r = 0.5 + 0.04 * Math.sin(w * 3), turn = Math.tanh(Math.cos(w) * 3); // to and fro round the open side, never through the post
  moth.position.set(HOOK[0] + Math.sin(a) * r, 2.42 + Math.sin(w * 4) * 0.09, Math.cos(a) * r);
  moth.rotation.set(-0.35, a + turn * Math.PI / 2, -0.35 * turn, 'YXZ'); moth.scale.set(1.7 * (0.68 + 0.32 * Math.cos(t * TAU * 3)), 1.7, 1.7);
}

export default {
  id: 'lamp_post', label: 'Lamp Post', family: 'Scenery', size: [0.8, 3.4, 0.8],
  build(opts = {}) {
    const lit = opts.state !== 'off', light = new THREE.Color(opts.color ?? WARM).getHex();
    const m = new Model(), paintwork = M(0xffffff, { tex: 'paint', kind: 'gloss', glow: 0.17, emissive: 0xc04a9a }), enamel = paintwork, brass = M(BRASS, { kind: 'metal', reflect: 0.35, glow: 0.12 });
    const P = (y = 0) => ({ p: [BX, y, 0] });
    // base: a round step, a fat fluted bell, a waist and a brass collar
    m.add(lathe([[0.3, 0], [0.345, 0.02, 0.02], [0.345, 0.1, 0.035], [0.27, 0.13]], { seg: 22, steps: 1 }), enamel, { ...P(), tone: CREAM });
    const flute = (u, v, y) => 1 - 0.17 * (1 - Math.abs(Math.sin(u * TAU * 4))) * sstep(0.1, 0.2, y) * (1 - sstep(0.42, 0.6, y));
    m.add(loft([[0.1, 0.25, 0.25], [0.18, 0.315, 0.315], [0.31, 0.3, 0.3], [0.45, 0.19, 0.19], [0.58, 0.12, 0.12], [0.72, 0.1, 0.1]], { seg: 40, rings: 11, capA: false, capB: false, f: flute }), enamel, { ...P(), tone: PLUM, shade: (x, y) => mix(0.88, 1.1, sstep(0.1, 0.5, y)) });
    m.add(lathe([[0.1, 0.66], [0.15, 0.69, 0.02], [0.15, 0.75, 0.02], [0.09, 0.79]], { seg: 16, steps: 2 }), brass, P());
    m.add(extrude(heartPts(0.17, 20), 0.07, { bevel: 0.02, bseg: 1, round: 0 }), brass, { p: [BX, 0.31, 0.262], r: [-0.25, 0, 0] });
    // the post, one long curl
    const line = [[BX, 0.7, 0], [-0.2, 1.15, 0], [-0.32, 1.75, 0], [-0.375, 2.3, 0], [-0.33, 2.85, 0], [-0.16, 3.27, 0], [0.08, 3.4, 0], [0.29, 3.31, 0], [0.34, 3.14, 0], [0.24, 3.03, 0], [0.13, 3.09, 0], [0.16, 3.19, 0]];
    m.add(tube(line, (v) => mix(0.092, 0.05, sstep(0, 0.85, v)), undefined, { seg: 8, rings: 56, up: V3(0, 0, 1) }), enamel, { tone: PLUM });
    m.add(ball(0.072, 10, 7), brass, { p: [0.165, 3.18, 0] });
    // brass knuckle where the bracket springs from the post
    m.add(lathe([[0.06, -0.06], [0.105, -0.035, 0.02], [0.105, 0.035, 0.02], [0.06, 0.06]], { seg: 14, steps: 2 }), brass, { p: [-0.374, 2.28, 0] });
    m.add(tube([[-0.37, 2.36, 0], [-0.2, 2.62, 0], [-0.1, 2.86, 0], [-0.13, 3.02, 0], [-0.22, 3.0, 0], [-0.2, 2.91, 0]], (v) => mix(0.044, 0.032, v), undefined, { seg: 6, rings: 18, up: V3(0, 0, 1) }), brass);
    // lantern
    const L = m.node('lantern', HOOK), I = { in: L };
    m.add(tube(Array.from({ length: 10 }, (_, i) => [0, Math.cos(i / 10 * TAU) * 0.07 - 0.02, Math.sin(i / 10 * TAU) * 0.07]), 0.022, 0.022, { closed: true, seg: 6, rings: 14, up: V3(1, 0, 0) }), brass, I);
    m.add(roof(), enamel, { ...I, tone: PLUM, shade: 1.1 });
    m.add(lathe([[0.075, -0.13], [0.09, -0.11, 0.015], [0.05, -0.07, 0.02]], { seg: 12, steps: 2 }), brass, I);
    const pm = lit ? M(0xffffff, { kind: 'glow', tex: paneTex(light) }) : M(0xffffff, { kind: 'gloss', tex: offTex(), glow: 0.32, emissive: 0xbfe4ff });
    for (let k = 0; k < 6; k++) {
      m.add(pane(k), pm, { ...I, ao: false });
      const a = k * HEX; m.add(tube(GLASS.map(([y, r]) => at(a, r + 0.006, y)), 0.026, 0.022, { seg: 5, rings: 5, up: at(a, 1, 0), caps: false }), enamel, { ...I, tone: PLUM });
    }
    m.add(skinGrid(24, 4, (u, v) => { const [r, y] = [[0.1, -0.985], [0.205, -0.965], [0.24, -0.93], [0.235, -0.885], [0.16, -0.875]][Math.round(v * 4)], a = u * TAU; return at(a, r * hex(a), y); }, { capA: true, capB: true }), enamel, { ...I, tone: PLUM });
    m.add(lathe([[0, -1.09], [0.05, -1.06, 0.02], [0.055, -1.02, 0.02], [0.1, -0.975]], { seg: 10, steps: 2 }), brass, I);
    // the moth
    const off = !lit, moth = off ? m.node('moth', [0.12, -0.21, 0.19], L) : m.node('moth', [0, 0, 0]), W = M(0xfff0c8, { glow: lit ? 0.45 : 0.25, emissive: 0xffd890 }), wing = (s, S) => extrude(S.map(([x, z, r]) => [x * s, z, r])[s > 0 ? 'slice' : 'reverse'](), 0.022, { bevel: 0.008, bseg: 1, steps: 1, round: 0.03 });
    for (const s of [-1, 1]) {
      m.add(wing(s, [[0.01, -0.02], [0.1, -0.02], [0.135, 0.075], [0.09, 0.09], [0.01, 0.04]]), W, { in: moth, r: [-Math.PI / 2, 0, 0], ao: false });
      m.add(wing(s, [[0.01, -0.09], [0.07, -0.1], [0.1, -0.03], [0.01, 0.0]]), W, { in: moth, r: [-Math.PI / 2, 0, 0], p: [0, -0.004, 0], tone: 0xffc9a0, ao: false });
    }
    m.add(ball(1, 8, 6, 0.025, 0.025, 0.07), W, { in: moth, tone: 0xb06a8a, ao: false, p: [0, 0.01, 0.01] });
    const g = m.done();
    if (lit) { const c = new THREE.Color(light), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.42 })); h.name = 'halo'; h.position.set(0, -0.64, 0); h.scale.setScalar(1.9); g.getObjectByName('lantern').add(h); }
    pose(g, 0.6, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Off', opts: { state: 'off' } }],
  hitbox: [
    { type: 'cylinder', size: [0.34, 0.12], pos: [BX, 0, 0], note: 'foot' },
    { type: 'cylinder', size: [0.27, 0.36], pos: [BX, 0.12, 0], note: 'plump base' },
    { type: 'cylinder', size: [0.14, 0.67], pos: [-0.15, 0.48, 0], note: 'lower post' },
    { type: 'cylinder', size: [0.13, 0.55], pos: [-0.25, 1.15, 0], note: 'middle post' },
    { type: 'cylinder', size: [0.12, 1.33], pos: [-0.345, 1.7, 0], note: 'upper post' },
    { type: 'cylinder', size: [0.33, 0.93], pos: [HOOK[0], 2.04, 0], note: 'lantern, high enough to walk under' },
    { type: 'box', size: [0.62, 0.4, 0.12], pos: [0.03, 3.03, 0], note: 'curl' },
  ],
  notes: 'A plum enamel street lamp that curls over like a fern, with a fat glass lantern swinging gently from the curl. A little moth flutters round the light, and when the lamp is off it sleeps on the lantern roof. The base, post and lantern are solid but slim, so you can walk close by and pass under the lantern.',
};
