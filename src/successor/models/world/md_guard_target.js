// Guard Core: a giant sleeping egg tucked into a straw nest inside a little barrel fort. It wants to be looked after.
// Moving nodes: egg (sways, trembles, sinks when lost), eyes (blink, only awake), tears, tail (scarf ends), bubble (repair shield).
// opts.hp = 0..1 share of health left; hearts on the tall staves show it all the way round.
import { Model, THREE, M, V3, TAU, clamp, mix, sstep, tube, ring, ball, rbox, shiftUV, extrude, heartPts, circlePts, lathe, paint, rng, warp } from '../worldkit.js';
import { drape, sheet, patch, normalOf, crack, crackPts } from './_drape.js';

const CY = 1.84, H = 1.3, R = 1.0, ROSE = 0xff5f8f, SHELL = 0xfff3da, SPOT = 0x86d3f2, WOODS = [0xe9a85e, 0xf3bb74, 0xdf9850], STRAW = [0xffd766, 0xf7c24c, 0xffe48c];
const eggR = (y) => { const c = clamp(y / H, -1, 1); return R * Math.sqrt(1 - c * c) * (1 - 0.15 * c); };
const egg = (a, y) => { const r = eggR(y); return V3(Math.sin(a) * r, y, Math.cos(a) * r); }; // y from the middle of the egg
// face and spots: metres sideways near height y0, true metres up the slope
const at = (a0, y0) => { const k = 0.02 / egg(a0, y0 + 0.01).distanceTo(egg(a0, y0 - 0.01)); return (x, y) => egg(a0 + x / eggR(y0), y0 + (y - y0) * k); };
const HP = { healthy: 1, shield: 0.75, hurt: 0.5, critical: 0.2, lost: 0 };

const shellTex = () => paint('guard-shell', 128, 128, 1, (g, w, h) => { g.fillStyle = '#fdfcfa'; g.fillRect(0, 0, w, h); const Q = rng(8); for (let i = 0; i < 26; i++) { const x = Q() * w, y = Q() * h, r = 1.5 + Q() * 2.5; g.fillStyle = Q() < 0.6 ? 'rgba(190,130,90,0.16)' : 'rgba(255,255,255,0.8)'; g.beginPath(); g.ellipse(x, y, r, r * 0.8, 0, 0, TAU); g.fill(); } });

function pose(g, t, opts = {}) {
  const N = (n) => g.getObjectByName(n), st = opts.state || 'healthy', e = N('egg'), T = 4, ph = t / T * TAU;
  if (st === 'lost') { e.rotation.set(-0.1, 0.35, 0.16); return; }
  const br = Math.sin(ph); let sx = 1 - 0.008 * br, sy = 1 + 0.014 * br, rz = 0.035 * Math.sin(ph), y = 0;
  if (st === 'hurt') { rz = 0.05 * Math.sin(ph * 2); y = 0; e.rotation.y = 0.16 * Math.sin(ph); }
  if (st === 'critical') { const c = (t % 2) / 2, sh = sstep(0, 0.05, c) * (1 - sstep(0.4, 0.55, c)); rz = 0.03 * Math.sin(ph * 2) + sh * 0.055 * Math.sin(t * TAU * 7); sy = 1 - 0.03 * sh; sx = 1 + 0.02 * sh; }
  e.scale.set(sx, sy, sx); e.rotation.z = rz; e.position.y = CY - H + y;
  const ey = N('eyes'); if (ey) { const b = (t % 2) > 1.86 ? 0.12 : 1; ey.scale.y = b; }
  const te = N('tears'); if (te) { const q = (t % 1) / 1; te.position.y = H - 0.34 * q * q; te.position.z = 0.05 * q; te.scale.setScalar(Math.max(0.01, sstep(0, 0.25, q) * (1 - sstep(0.8, 1, q)))); }
  N('tail').rotation.z = 0.08 * Math.sin(ph * 2 + 1);
  const b = N('bubble'); if (b) { b.scale.setScalar(1 + 0.018 * Math.sin(ph * 2)); b.rotation.y = ph; }
}

export default {
  id: 'md_guard_target', label: 'Guard Core', family: 'Mode kit', size: [2.8, 3.5, 2.8],
  build(opts = {}) {
    const st = opts.state || 'healthy', hp = opts.hp ?? HP[st], lost = st === 'lost', bad = st === 'critical' || lost, awake = st === 'hurt' || st === 'critical', m = new Model();
    const wood = M(0xffffff, { tex: 'wood' }), shell = M(0xffffff, { tex: shellTex(), emissive: 0x7a5c44, glow: st === 'critical' ? 0.36 : 0.45 }), knit = M(0xffffff, { tex: 'cloth' }), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.03 });
    // barrel fort: fat staves, tall and short in turn, so its rim is a battlement
    const n = 16, hearts = Math.round(hp * 8); 
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, tall = i % 2 === 0, broken = (bad && (i === 3 || i === 15)) || (lost && i === 7), h = (tall ? 0.98 : 0.7) - (broken ? 0.12 : 0), w = 0.485;
      const g = shiftUV(rbox(w, h, 0.15, 0.045, { seg: 1 }), i * 0.37, i * 0.61); warp(g, (v) => { const q = v.y / 0.98; v.x *= 0.955 + 0.13 * q; v.z += 0.12 * q * q + 0.05 * Math.sin(q * Math.PI) - 0.012 * (v.x / 0.24) ** 2 * 4 + 0.03; if (broken && v.y > h * 0.6) v.y += 0.1 * Math.sin(v.x * 9 + i); }, 0.45);
      m.add(g, wood, { p: [Math.sin(a) * 1.18, 0, Math.cos(a) * 1.18], r: [bad && i === 9 ? 0.2 : 0, a, bad && i === 13 ? 0.09 : 0], tone: WOODS[(i * 7) % 3], shade: 1.12 });
      if (tall) { const o = extrude(heartPts(0.27, 12), 0.08, { bevel: 0.025, bseg: 1, round: 0 }), full = order(i / 2) < hearts; m.add(o, toy, { p: [Math.sin(a) * 1.385, 0.79, Math.cos(a) * 1.385], r: [-0.22, a, 0], tone: full ? ROSE : 0xb98a6a, shade: full ? 1.2 : 1, ao: false }); }
    }
    // two rope hoops
    const rope = M(0xffffff, { tex: 'rope' }); for (const [y, r] of [[0.2, 1.36], [0.53, 1.395]]) m.add(ring(y, r, r, 0.045, 0.055, { seg: 5, rings: 30 }), rope, { tone: 0xffdf9c, shade: 1.1 });
    // straw nest: a fat twisted wreath with stray ends
    m.add(lathe([[1.17, 0.12], [1.2, 0.66], [0.9, 0.62], [0, 0.55]], { seg: 24, steps: 1 }), knit, { tone: 0xd89a3a, ao: false });
    const straw = M(0xffffff, { tex: 'wood' }), Q = rng(11);
    for (let k = 0; k < 3; k++) m.add(tube(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU, b = a * 4 + k * TAU / 3; return V3(Math.sin(a) * (0.93 + 0.1 * Math.cos(b)), 0.72 + 0.1 * Math.sin(b), Math.cos(a) * (0.93 + 0.1 * Math.cos(b))); }), 0.105, undefined, { closed: true, seg: 5, rings: 32 }), straw, { tone: STRAW[k], shade: 1.12 });
    for (let i = 0; i < 16; i++) { const a = (i + Q() * 0.7) / 16 * TAU, d = Q() < 0.5 ? 1 : -1, l = 0.24 + Q() * 0.14, r0 = 0.95, y = 0.78 + Q() * 0.05; m.add(tube([[Math.sin(a) * r0, y, Math.cos(a) * r0], [Math.sin(a + d * l * 0.5) * (r0 + 0.13), y + 0.11, Math.cos(a + d * l * 0.5) * (r0 + 0.13)], [Math.sin(a + d * l) * (r0 + 0.2), y + 0.1 + Q() * 0.12, Math.cos(a + d * l) * (r0 + 0.2)]], (v) => 0.034 - 0.02 * v, undefined, { seg: 4, rings: 3 }), straw, { tone: STRAW[i % 3], shade: 1.15, ao: false }); }
    // the egg (pivot on the bottom, so it rocks in the nest)
    const E = m.node('egg', [0, CY - H, 0]), O = [0, H, 0], put = (g, mat, o) => m.add(g, mat, { in: E, p: O, ...o });
    const tone = st === 'critical' ? 0xffe4d4 : st === 'hurt' ? 0xffecd6 : SHELL, edge = lost ? (u) => -0.22 + 0.13 * (Math.abs(((u * 9) % 1) * 2 - 1) * 2 - 1) + 0.09 * Math.sin(u * TAU * 2) : null;
    if (lost) { // only the bottom of the shell is left: it hatched in a hurry, with a feather floating down
      put(sheet(36, 8, (u, v) => egg(u * TAU, mix(-H, edge(u), Math.sin(v * Math.PI / 2))), { w: 6, h: 1 }), shell, { tone });
      put(sheet(36, 6, (u, v) => { const p = egg(u * TAU, mix(-H, edge(u), Math.sin(v * Math.PI / 2))); return V3(p.x * 0.94, p.y + 0.02, p.z * 0.94); }, { w: 6, h: 1, flip: true }), shell, { tone: 0xf0c9b4, shade: 0.95 });
      put(sheet(36, 1, (u, v) => { const p = egg(u * TAU, edge(u)), k = mix(1, 0.94, v); return V3(p.x * k, p.y + 0.02 * v, p.z * k); }), shell, { tone: 0xffffff, shade: 1.1 });
    } else put(sheet(26, 15, (u, v) => { const c = -Math.cos(v * Math.PI) * H; return egg(u * TAU, c); }, { w: 6, h: 3 }), shell, { tone, shade: (x, y) => mix(0.93, 1.06, sstep(-0.6, 0.9, y)) });
    // sky-blue spots, painted fat
    const spots = lost ? [[1.5, -0.62, 0.16], [-1.9, -0.66, 0.2], [2.9, -0.6, 0.18]] : [[0.62, 0.86, 0.15], [-0.5, 0.95, 0.2], [1.35, 0.42, 0.25], [2.2, 0.75, 0.2], [2.75, 0.1, 0.27], [-2.55, 0.62, 0.25], [-1.95, 0.05, 0.17], [-1.4, 0.55, 0.24], [2.0, -0.02, 0.15], [-3.0, 0.98, 0.14]];
    for (const [a, y, r] of spots) { const S = at(a, y), d = sheet(12, 1, (u, v) => { const q = -u * TAU, k = 1.02 * v + 0.001, w = r * (1 + 0.07 * Math.sin(q * 2 + a)); return S(Math.cos(q) * w * k, y + Math.sin(q) * w * k).addScaledVector(normalOf(S, 0, y), 0.014 * (1 - v * v) + 0.006 * (1 - v) - 0.004 * v + 0.006); }); put(d, shell, { tone: SPOT, shade: 1.08, ao: false }); }
    const F = at(0, 0.32), put2 = (g, x, y, o = {}, lift = 0.012) => put(drape(g, F, { x, y, lift, rot: o.rot || 0 }), o.mat || toy, { ao: false, ...o });
    const line = (pts, w, node, tone = 0x3d2a4d) => put(tube(pts.map(([x, y]) => F(x, y).addScaledVector(normalOf(F, x, y), 0.012)), (v) => w * (0.72 + 0.28 * Math.sin(v * Math.PI)), w * 0.6, { seg: 5, rings: 7, up: normalOf(F, pts[0][0], pts[0][1]) }), toy, { in: node || E, tone, ao: false });
    if (!lost) {
      for (const s of [-1, 1]) put2(extrude(circlePts(0.13, 14, 0, 0, 0.085), 0.03, { bevel: 0.01, bseg: 1 }), s * 0.56, 0.1, { tone: 0xff9fae, shade: 1.1 }, 0.004);
      if (!awake) { // asleep: happy closed lids and a small smile
        for (const s of [-1, 1]) { line([[s * 0.18, 0.34], [s * 0.25, 0.265], [s * 0.36, 0.25], [s * 0.47, 0.3], [s * 0.52, 0.38]], 0.034); line([[s * 0.49, 0.31], [s * 0.6, 0.27]], 0.024); line([[s * 0.41, 0.26], [s * 0.48, 0.18]], 0.024); }
        line([[-0.13, 0.08], [-0.07, 0.02], [0.07, 0.02], [0.13, 0.08]], 0.03);
      } else {
        const ey = m.node('eyes', [0, 0.38, 0], E), base = { in: ey, p: [0, -0.38, 0] }; ey.position.y = H + 0.38; const cr = st === 'critical';
        for (const s of [-1, 1]) { put2(extrude(circlePts(0.165, 16, 0, 0, 0.215), 0.05, { bevel: 0.02, bseg: 1 }), s * 0.32, 0.38, { ...base, tone: 0xffffff, shade: 1.15 }); put2(extrude(circlePts(0.105, 14, 0, 0, 0.145), 0.03, { bevel: 0.01, bseg: 1 }), s * 0.3, 0.36, { ...base, tone: 0x3d2a4d }, 0.045); put2(extrude(circlePts(0.042, 10), 0.02, { bevel: 0.006, bseg: 1 }), s * 0.3 + 0.03, 0.42, { ...base, tone: 0xffffff, shade: 1.2 }, 0.066); if (cr) put2(extrude(circlePts(0.028, 8), 0.02, { bevel: 0.006, bseg: 1 }), s * 0.3 - 0.035, 0.3, { ...base, tone: 0xffffff, shade: 1.2 }, 0.066); line([[s * 0.17, 0.75], [s * 0.3, 0.71], [s * 0.45, cr ? 0.61 : 0.64]], 0.036); }
        if (cr) { put2(extrude(circlePts(0.13, 14, 0, 0, 0.1).map(([x, y]) => [x * (y > 0 ? 0.8 : 1.05), y, 0]), 0.03, { bevel: 0.01, bseg: 1 }), 0, 0.03, { tone: 0x7a2146 }); put2(extrude(circlePts(0.07, 10, 0, 0, 0.035), 0.02, { bevel: 0.006, bseg: 1 }), 0, -0.025, { tone: ROSE, shade: 1.15 }, 0.034);
          const te = m.node('tears', [0, H, 0], E); for (const s of [-1, 1]) { const p = F(s * 0.5, 0.2).addScaledVector(normalOf(F, s * 0.5, 0.2), 0.05); m.add(lathe([[0, -0.09], [0.08, -0.03], [0.045, 0.06], [0, 0.15]], { seg: 8, fillet: 0.03, steps: 2 }), toy, { in: te, p: p.toArray(), tone: 0x62c8ff, shade: 1.25, ao: false }); }
        } else line([[-0.12, 0.03], [-0.05, 0.075], [0.03, 0.03], [0.12, 0.07]], 0.03);
      }
    }
    // cracks: a bold one when hurt, a web of them with warm light inside when nearly broken
    const D = 0x8a5a4a, crk = (a, y, pts, k = 1) => { const S = at(a, y); put(drape(crack(pts.map(([x, q, w]) => [x * k, q * k, w * 1.25]), 0.03), S, { y }), shell, { tone: D, ao: false }); if (bad) put(drape(new THREE.ShapeGeometry(new THREE.Shape(crackPts(pts.map(([x, q, w]) => [x * k, q * k, w * 0.6])).map((q) => new THREE.Vector2(q[0], q[1])))), S, { y, lift: 0.021 }), M(0xffffff, { kind: 'glow' }), { tone: 0xffd23c, ao: false }); };
    const BIG = [[-0.28, 0.34, 0.004], [-0.12, 0.2, 0.028], [-0.2, 0.06, 0.036], [0.02, -0.04, 0.04], [-0.05, -0.2, 0.032], [0.12, -0.34, 0.004]], TWIG = [[0, 0, 0.026], [0.13, 0.05, 0.026], [0.2, -0.06, 0.02], [0.34, 0, 0.004]];
    if (st === 'hurt' || st === 'critical') { crk(0.85, 0.6, BIG); crk(0.87, 0.57, TWIG); crk(-2.6, 0.35, BIG, 1.1);
      const S = at(-0.72, 0.72); for (const q of [0.6, -0.97]) put(patch(S, 0, 0.72, 0.42, 0.13, { rot: q, lift: q > 0 ? 0.022 : 0.034, n: 4 }), knit, { tone: q > 0 ? 0xffc98a : 0xffd9a2, shade: 1.1, ao: false }); }
    if (st === 'critical') { crk(-0.12, 1.02, [[-0.5, -0.1, 0.004], [-0.3, 0.04, 0.03], [-0.18, -0.07, 0.036], [0, 0.05, 0.04], [0.16, -0.06, 0.036], [0.3, 0.05, 0.026], [0.46, -0.06, 0.004]]); crk(-1.25, 0.2, BIG, 1.15); crk(-1.2, 0.2, TWIG, 1.1); crk(1.7, 0.1, BIG, 1.1); crk(2.7, 0.7, TWIG, 1.2); crk(0.75, -0.14, [[-0.3, -0.1, 0.004], [-0.14, 0.03, 0.026], [0, -0.05, 0.03], [0.16, 0.05, 0.026], [0.3, -0.03, 0.004]]); }
    // knitted scarf hugging its tummy (it slips off the empty shell into the nest)
    const sy = -0.5, rib = (u) => 1 + 0.012 * Math.sin(u * TAU * 21), SC = !lost;
    if (SC) put(sheet(42, 4, (u, v) => { const a = u * TAU, y = sy - 0.17 + v * 0.34 + 0.03 * Math.sin(a * 2), r = eggR(y) * rib(u) + 0.075 * Math.pow(Math.sin(v * Math.PI), 0.5) - 0.01; return V3(Math.sin(a) * r, y, Math.cos(a) * r); }, { w: 6, h: 0.5 }), knit, { tone: ROSE, shade: (x, y) => (Math.abs(y - sy) < 0.05 ? 1.2 : 1.12) });
    const ta = m.node('tail', [Math.sin(0.62) * 1.07, H + sy + 0.02, Math.cos(0.62) * 1.07], E, [0, 0.62, 0]);
    if (SC) { m.add(ball(1, 10, 8, 0.17, 0.16, 0.12), knit, { in: ta, tone: ROSE, shade: 1.2, ao: false });
      for (const [x, r, l] of [[-0.07, 0.24, 0.42], [0.1, -0.28, 0.36]]) { m.add(warp(rbox(0.2, l, 0.06, 0.028, { seg: 1 }), (v) => { v.y -= l; v.x *= 1 + 0.35 * (-v.y / l); v.z += 0.1 * Math.sin(-v.y * 5); }), knit, { in: ta, p: [x, -0.02, 0.04], r: [0, 0, -r], tone: ROSE, shade: 1.16, ao: false }); m.add(rbox(0.27, 0.08, 0.075, 0.03, { seg: 1 }), knit, { in: ta, p: [x - Math.sin(r) * l, -0.02 - Math.cos(r) * l, 0.04 + 0.1 * Math.sin(l * 5)], r: [0, 0, -r], tone: 0xfff0dc, shade: 1.1, ao: false }); } }
    // a downy curl on top
    if (!lost) for (const [a, l, b] of [[-0.5, 0.36, 0.16], [0.75, 0.27, 0.15], [2.4, 0.22, 0.12]]) put(tube([[0, H - 0.05, 0], [Math.sin(a) * b * 0.5, H + l * 0.6, Math.cos(a) * b * 0.3], [Math.sin(a) * b * 1.8, H + l * 0.95, Math.cos(a) * b], [Math.sin(a) * b * 2.4, H + l * 0.68, Math.cos(a) * b * 1.3]], (v) => 0.09 * Math.sqrt(1.02 - v), undefined, { seg: 7, rings: 7 }), knit, { tone: ROSE, shade: 1.2, ao: false });
    if (lost) { put(tube([-0.9, -0.5, -0.1, 0.3, 0.65].map((a, i) => [Math.sin(a) * 1.02, -0.97 + 0.05 * Math.sin(i * 2), Math.cos(a) * 1.02]), 0.13, 0.09, { seg: 7, rings: 14 }), knit, { tone: ROSE, shade: 1.15 }); for (const [x, z, r] of [[0.95, 0.55, 0.5], [-0.75, 0.85, 2]]) m.add(drape(extrude([[-0.17, -0.1, 0.01], [0.16, -0.13, 0.01], [0.08, 0.02, 0.01], [0.15, 0.13, 0.01], [-0.02, 0.09, 0.01], [-0.13, 0.15, 0.01]], 0.045, { bevel: 0.012, bseg: 1 }), (x, y) => V3(x, y, -0.25 * (x * x + y * y))), shell, { p: [x, 0.9, z], r: [-1.2, r, 0.2], tone: SHELL, ao: false }); }
    if (st === 'shield') { // repair shield: a soap bubble with floating hearts
      const b = m.node('bubble', [0, 1.75, 0]); m.add(ball(1.72, 24, 16), M(0x8fe6ff, { kind: 'glass', opacity: 0.2 }), { in: b, ao: false, shadow: false });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, y = i % 2 ? 0.75 : -0.15, r = Math.sqrt(1.72 * 1.72 - y * y) + 0.02; m.add(extrude(heartPts(0.3, 14), 0.08, { bevel: 0.03, bseg: 1, round: 0 }), M(0xffffff, { kind: 'glow' }), { in: b, p: [Math.sin(a) * r, y, Math.cos(a) * r], r: [-Math.asin(y / 1.72), a, 0], tone: i % 2 ? 0xffffff : 0xffb6d0, ao: false, shadow: false }); }
    }
    const g = m.done(); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Healthy, asleep', opts: {} }, { label: 'Hurt, worried', opts: { state: 'hurt' } }, { label: 'Nearly broken', opts: { state: 'critical' } }, { label: 'Repaired, shield up', opts: { state: 'shield' } }, { label: 'Lost', opts: { state: 'lost' } }],
  hitbox: (o = {}) => [{ type: 'cylinder', size: [1.36, 0.8], pos: [0, 0, 0], note: 'wooden fort, stand on the rim' }, ...(o.state === 'lost' ? [{ type: 'cylinder', size: [0.98, 0.95], pos: [0, 0.8, 0], note: 'broken shell' }] : [{ type: 'cylinder', size: [0.98, 1.35], pos: [0, 0.8, 0], note: 'egg' }, { type: 'sphere', size: [0.8], pos: [0, 2.32, 0], note: 'top of the egg' }]), ...(o.state === 'shield' ? [{ type: 'sphere', size: [1.72], pos: [0, 1.75, 0], sensor: true, note: 'shield, keeps foes from hurting it' }] : [])],
  notes: 'A giant speckled egg asleep in a straw nest, wrapped in a scarf, inside a small barrel fort. When it is hurt it wakes up worried, with a crack and a sticking plaster; when it is nearly broken it cries and shakes, and light shines through the cracks. The eight hearts around the fort show how much health is left, from every side. The fort and the egg are solid.',
};
function order(i) { return [0, 2, 4, 6, 7, 5, 3, 1][i]; } // hearts go out from the back towards the front, so the front one is the last
