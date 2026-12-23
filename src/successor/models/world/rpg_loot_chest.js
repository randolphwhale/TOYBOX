// Loot Chest: a fat little barrel-lidded chest with a big heart for a lock. Four looks (one per treasure class) share one body.
// Nodes: bounce (squash and stretch, pivot on the ground) > lid (hinge at the back), gem (the emblem), pad + shackle (locked only),
// loot (coins and goodies), inner (light), fly0..4 (coins of the opening burst), moth (empty chest).
import { THREE, Model, M, C, V3, TAU, skinGrid, tube, ring, lathe, extrude, heartPts, starPts, ball, warp, turnUV, picture, clamp, mix, sstep } from '../worldkit.js';
import { timber } from './_doors.js';
const rivet = (r) => new THREE.SphereGeometry(r * 1.15, 7, 3, 0, TAU, 0, Math.PI / 2).scale(1, 0.75, 1).rotateX(Math.PI / 2);

const HY = 0.55, HZ = -0.4, OPEN = -1.95; // hinge
const RZ = 0.415, RY = 0.385, CZ = 0.4, CY = 0.03, HALF = 0.585, STAVES = 7; // lid section, measured from the hinge
const LOOK = {
  wooden: { stave: 0xffbd62, side: 0xffa850, trim: 0xffc43a, enamel: 0x5cb0ff, gem: 0xff4778, lining: 0xff6f98, emblem: 'heart' },
  iron: { stave: 0xb9cdf6, side: 0x9db4ea, trim: 0xf1f5ff, enamel: 0x4a5fb0, gem: 0xffa51f, lining: 0x7fa2ff, emblem: 'star', metal: true },
  royal: { stave: 0xa65cf0, side: 0x8a43d6, trim: 0xffc43a, enamel: 0xfff1d2, gem: 0xff3f6e, lining: 0xff6f9c, emblem: 'crown' },
  crystal: { stave: 0x9fe6ff, side: 0x6fcaf8, trim: 0xffffff, enamel: 0xff9fd8, gem: 0xc05cff, lining: 0xd9b3ff, emblem: 'gem', ice: true },
};
const swell = (x) => 1 - 0.21 * (x / HALF) ** 2;
const lidAt = (th, x, off = 0) => { const k = swell(x), c = Math.cos(th), s = Math.sin(th); return V3(x, CY + s * (RY * k + off), CZ + c * (RZ * mix(1, k, 0.35) + off)); };
const lobe = (q) => Math.pow(Math.abs(Math.sin(q * Math.PI)), 0.55); // 0 in a groove, 1 on a stave
const sq = (a, rx, rz, e = 5) => { const s = Math.sin(a), c = Math.cos(a), r = 1 / Math.pow(Math.abs(s) ** e + Math.abs(c) ** e, 1 / e); return [s * r * rx, c * r * rz]; };
const oval = (y, rx, rz, w, h) => tube(Array.from({ length: 20 }, (_, i) => { const [x, z] = sq((i + 0.5) / 20 * TAU, rx, rz); return V3(x, y, z); }), w, h, { closed: true, seg: 5, rings: 20 });
const bodyR = (y) => { const v = clamp((y - 0.08) / 0.47); return [mix(0.485, 0.565, Math.sin(v * Math.PI / 2)), mix(0.315, 0.385, Math.sin(v * Math.PI / 2))]; };

const beamTex = () => picture('loot_chest_beam', 128, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const x = i * 16, q = g.createLinearGradient(0, 0, 0, h), a = i % 2 ? 0.5 : 0.85; q.addColorStop(0, 'rgba(255,240,170,0)'); q.addColorStop(0.55, `rgba(255,236,150,${a * 0.45})`); q.addColorStop(1, `rgba(255,250,215,${a})`); g.fillStyle = q; g.fillRect(x, 0, 16, h); }
});
const crownPts = [[-0.19, -0.15], [0.19, -0.15], [0.23, 0.13], [0.105, 0.03], [0, 0.2], [-0.105, 0.03], [-0.23, 0.13]];
const gemPts = [[0, -0.21], [0.215, 0.035], [0.13, 0.175], [-0.13, 0.175], [-0.215, 0.035]];
// a heart whose tip is one soft corner (the shared outline crowds its points there, which bevels badly)
const heart = (s, n) => { const P = heartPts(s, n), tip = P.reduce((a, q) => (q[1] < a[1] ? q : a)); return P.filter((q) => q === tip || q[1] - tip[1] > s * 0.14).map((q) => (q === tip ? [q[0], q[1] + s * 0.02, s * 0.09] : q)); };
const emblem = (kind, s, d, bev, n = 34, bseg = 2) => extrude(kind === 'heart' ? heart(0.46 * s, n) : kind === 'star' ? starPts(0.255 * s, 0.15 * s) : (kind === 'crown' ? crownPts : gemPts).map(([x, y]) => [x * s, y * s]), d, { bevel: bev, round: 0.035 * s, steps: 2, bseg });

function coin(r = 0.085) { return lathe([[0, 0], [r * 0.9, 0], [r, 0.022], [r * 0.9, 0.044], [r * 0.7, 0.044], [r * 0.62, 0.03], [0, 0.03]], { seg: 10, fillet: 0, cos: 0.75 }); }

export function buildChest({ state = 'closed', look = 'wooden' } = {}) {
  const L = LOOK[look] || LOOK.wooden, m = new Model(), white = 0xffffff;
  const wood = L.metal ? M(white, { tex: 'paint', kind: 'gloss', reflect: 0.2 }) : L.ice ? M(white, { tex: 'paint', kind: 'gloss', reflect: 0.32, glow: 0.12, emissive: 0x58b8ff }) : look === 'royal' ? M(white, { tex: 'paint', kind: 'gloss', reflect: 0.1 }) : timber();
  const brass = M(white, { kind: 'metal', glow: 0.14, emissive: look === 'iron' || L.ice ? 0x8090b0 : 0xc07a10 }), paint = M(white, { tex: 'paint', kind: 'gloss', reflect: 0.07 });
  const b = m.node('bounce'), lid = m.node('lid', [0, HY, HZ], b);

  // ---- body: three fat planks, hollow
  const rows = []; for (let p = 0; p < 3; p++) for (let i = 0; i < 3; i++) rows.push([0.08 + (p + i / 3) * 0.155, 0.026 * lobe(i / 3)]); rows.push([0.545, 0]);
  const all = [...rows.map(([y, o]) => { const [x, z] = bodyR(y); return [y, x + o, z + o]; }), [0.545, 0.5, 0.325], [0.3, 0.46, 0.29]];
  m.add(turnUV(skinGrid(24, all.length - 1, (u, v) => { const [y, rx, rz] = all[Math.round(v * (all.length - 1))], [x, z] = sq(u * TAU, rx, rz); return V3(x, y, z); }, { capA: true, capB: true })), wood, { in: b, tone: L.side, shade: (x, y, z) => { const q = (y - 0.08) / 0.155, r = bodyR(y); return Math.abs(x) < r[0] - 0.05 && Math.abs(z) < r[1] - 0.05 ? 0.8 : mix(0.56, 1.07, lobe(q)) * (Math.floor(q) % 2 ? 0.94 : 1.03); } });
  m.add(oval(HY - 0.015, 0.565, 0.385, 0.045, 0.032), brass, { in: b, tone: L.trim });
  m.add(oval(0.095, 0.5, 0.33, 0.04, 0.045), brass, { in: b, tone: L.trim });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.add(lathe([[0, 0], [0.075, 0], [0.105, 0.05, 0.04], [0.07, 0.11, 0.03], [0, 0.11]], { seg: 8, steps: 1 }), brass, { in: b, tone: L.trim, p: [sx * 0.42, 0, sz * 0.265] });
  // enamel bands with metal edges: body front and back, then all the way over the lid
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) { const P = [0.1, 0.22, 0.36, 0.52].map((y) => [sx * 0.33, y, sz * (bodyR(y)[1] + 0.018)]);
      m.add(tube(P, 0.088, 0.024, { seg: 8, rings: 3, up: V3(0, 0, sz), square: 4 }), brass, { in: b, tone: L.trim }); m.add(tube(P, 0.054, 0.042, { seg: 8, rings: 3, up: V3(0, 0, sz), square: 3 }), paint, { in: b, tone: L.enamel });
      m.add(rivet(0.034), brass, { in: b, tone: L.trim, p: [sx * 0.33, 0.31, sz * (bodyR(0.31)[1] + 0.052)], r: [0, sz < 0 ? Math.PI : 0, 0] }); }
    const arc = (off) => Array.from({ length: 13 }, (_, i) => lidAt(i / 12 * Math.PI, sx * 0.33, off));
    m.add(tube(arc(0.02), 0.092, 0.026, { seg: 8, rings: 13, up: V3(0, 0, 1), square: 4 }), brass, { in: lid, tone: L.trim }); m.add(tube(arc(0.026), 0.056, 0.042, { seg: 8, rings: 13, up: V3(0, 0, 1), square: 3 }), paint, { in: lid, tone: L.enamel });
    for (const f of [0.18, 0.5, 0.82]) { const a = f * Math.PI, p = lidAt(a, sx * 0.33, 0.06); m.add(rivet(0.036), brass, { in: lid, tone: L.trim, p: [p.x, p.y, p.z], r: [-a, 0, 0] }); }
    // rounded lid ends: fat rim and a panel with a small raised heart
    m.add(tube(Array.from({ length: 11 }, (_, i) => lidAt(i / 10 * Math.PI, sx * HALF, 0.0)), 0.05, 0.05, { seg: 6, rings: 13, up: V3(0, 0, 1) }), brass, { in: lid, tone: L.trim });
    const half = Array.from({ length: 11 }, (_, i) => { const p = lidAt(i / 10 * Math.PI, HALF, -0.005); return [-(p.z - CZ) * sx, p.y, 0]; }); if (sx > 0) half.reverse();
    m.add(extrude(sx > 0 ? half.reverse() : half, 0.06, { bevel: 0.015, bseg: 1 }), wood, { in: lid, tone: L.side, shade: 1.02, p: [sx * (HALF - 0.01), 0, CZ], r: [0, sx * Math.PI / 2, 0] });
    m.add(emblem(L.emblem, 0.46, 0.05, 0.02, 20, 1), paint, { in: lid, tone: L.enamel, p: [sx * (HALF + 0.022), 0.17, CZ], r: [0, sx * Math.PI / 2, 0] });
    // carrying ring on each side
    const [rx] = bodyR(0.4);
    m.add(ball(0.055, 8, 6, 0.8, 1, 1.4), brass, { in: b, tone: L.trim, p: [sx * (rx + 0.02), 0.405, 0] });
    m.add(ring(0, 0.115, 0.115, 0.03, 0.03, { n: 10, seg: 6, rings: 14 }).rotateZ(Math.PI / 2 - sx * 0.12), paint, { in: b, tone: L.enamel, p: [sx * (rx + 0.055), 0.31, 0] });
    m.add(tube([[sx * 0.24, HY + 0.015, HZ - 0.035], [sx * 0.42, HY + 0.015, HZ - 0.035]], 0.04, 0.04, { seg: 8, rings: 1 }), brass, { in: b, tone: L.trim });
  }

  // ---- lid: seven swollen staves over a puffy lining
  const no = STAVES * 4, ni = 10, nl = no + 1 + ni;
  const lidPt = (i, x) => (i <= no ? lidAt(i / no * Math.PI, x, 0.032 * lobe(i / 4)) : lidAt((1 - (i - no - 1) / (ni - 1)) * Math.PI, x, -0.055));
  m.add(skinGrid(nl, 6, (u, v) => lidPt(Math.round(u * nl), mix(-HALF, HALF, v)), {}), wood, { in: lid, tone: L.stave, shade: (x, y, z) => { const k = swell(x), q = clamp(Math.atan2((y - CY) / (RY * k), (z - CZ) / RZ) / Math.PI, 0, 1) * STAVES; return mix(0.56, 1.07, lobe(q)) * (Math.floor(q) % 2 ? 0.94 : 1.04); } });
  const nq = 15; m.add(skinGrid(nq * 2 + 2, 6, (u, v) => { const i = Math.round(u * (nq * 2 + 2)), x = mix(-0.525, 0.525, v), puff = 0.022 * Math.pow(Math.abs(Math.sin(v * Math.PI * 3)), 0.6); return i <= nq ? lidAt((1 - i / nq) * Math.PI, x, -0.085 - puff * (0.4 + 0.6 * lobe(i / 5))) : lidAt((i - nq - 1) / nq * Math.PI, x, -0.05); }, {}), paint, { in: lid, tone: L.lining, shade: 1.12 });
  m.add(warp(oval(0.018, 0.575, 0.405, 0.05, 0.034), (v) => { v.z += CZ; }), brass, { in: lid, tone: L.trim });

  // ---- the emblem lock hangs from the lid over the seam
  const gem = m.node('gem', [0, 0.03, 0.865], lid, [-0.05, 0, 0]);
  m.add(emblem(L.emblem, 1.2, 0.08, 0.03, 34, 1), brass, { in: gem, tone: L.trim, p: [0, 0, 0] });
  const face = emblem(L.emblem, 0.93, 0.1, 0.042); m.add(face, paint, { in: gem, tone: L.gem, p: [0, 0, 0.045], shade: (x, y) => 1.04 + y * 0.5 });
  m.add(ball(1, 10, 6, 0.04, 0.042, 0.012), paint, { in: gem, tone: C.navy, p: [0, 0.02, 0.094], ao: false }); m.add(extrude([[-0.032, -0.075], [0.032, -0.075], [0.014, 0.02], [-0.014, 0.02]], 0.02, { bevel: 0.006, round: 0.008, bseg: 1 }), paint, { in: gem, tone: C.navy, p: [0, 0, 0.094], ao: false });

  // looks with a little extra on top
  if (look === 'royal') { const cr = m.node('crown', [0, CY + RY + 0.02, CZ], lid);
    m.add(lathe([[0.15, 0], [0.165, 0.05, 0.02], [0.13, 0.05]], { seg: 14, fillet: 0.015, steps: 1 }), brass, { in: cr, tone: L.trim });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.add(lathe([[0.05, 0], [0.012, 0.13], [0, 0.135]], { seg: 6, fillet: 0.01, steps: 1 }), brass, { in: cr, tone: L.trim, p: [Math.sin(a) * 0.14, 0.03, Math.cos(a) * 0.14], r: [0.18, a, 0] }); m.add(ball(0.028, 7, 5), paint, { in: cr, tone: L.gem, p: [Math.sin(a) * 0.165, 0.17, Math.cos(a) * 0.165] }); }
    m.add(ball(0.12, 12, 8, 1, 0.75, 1), paint, { in: cr, tone: L.gem, p: [0, 0.05, 0] }); }
  if (L.ice) for (const [x, th, h, r, t] of [[0, 1.75, 0.32, 0.105, -0.05], [0.15, 1.6, 0.2, 0.075, -0.55], [-0.15, 1.65, 0.23, 0.08, 0.5], [0.03, 1.15, 0.18, 0.065, 0.1]]) { const p = lidAt(th, x, -0.03); m.add(shard(h, r), wood, { in: lid, tone: x ? 0xe6d0ff : 0xff9fe6, p: [p.x, p.y, p.z], r: [Math.PI / 2 - th, 0, t] }); }

  if (state === 'locked') {
    const pad = m.node('pad', [0, 0.32, 0.47], b), sh = m.node('shackle', [0, 0.32, 0.47], b);
    m.add(extrude([[-0.12, -0.22], [0.12, -0.22], [0.14, -0.02], [-0.14, -0.02]], 0.13, { bevel: 0.035, round: 0.05 }), brass, { in: pad, tone: L.trim }); m.add(ball(1, 8, 5, 0.034, 0.036, 0.012), paint, { in: pad, tone: C.navy, p: [0, -0.1, 0.066] }); m.add(rvBar(), paint, { in: pad, tone: C.navy, p: [0, -0.145, 0.064] });
    m.add(tube([[-0.08, -0.04, 0], [-0.08, 0.04, 0], [0, 0.11, 0], [0.08, 0.04, 0], [0.08, -0.04, 0]], 0.026, 0.026, { seg: 7, rings: 10, up: V3(0, 0, 1) }), paint, { in: sh, tone: 0xdfe8f6 });
  }

  // ---- what is inside
  const burst = state === 'opening';
  if (state === 'open' || burst) {
    const loot = m.node('loot', [0, 0.3, 0], b), gold = 0xffcb2e;
    m.add(warp(ball(1, 16, 8, 0.48, 0.26, 0.31), (v) => { v.y += 0.014 * Math.sin(v.x * 23) * Math.cos(v.z * 21); }), brass, { in: loot, tone: 0xffb21e, p: [0, 0.03, 0], ao: false, shade: (x, y) => mix(0.75, 1.1, sstep(0, 0.2, y)) });
    for (const [x, y, z, a, c] of [[-0.32, 0.185, 0.13, 0.55, 0.3], [-0.1, 0.235, 0.17, 0.6, 0.1], [0.14, 0.225, 0.18, 0.75, -0.15], [0.35, 0.18, 0.11, 0.5, -0.45], [-0.36, 0.19, -0.08, 0.1, 0.6], [0.02, 0.29, 0.05, 0.3, -0.1], [0.36, 0.2, -0.1, 0.1, -0.5], [0.24, 0.27, 0.05, 0.9, -0.5]]) m.add(coin(0.105), brass, { in: loot, tone: gold, p: [x, y, z], r: [a, 0, c], ao: false, shade: 1.08 });
    m.add(ball(0.12, 7, 4), paint, { in: loot, tone: 0xff4f96, p: [-0.24, 0.33, 0.02], ao: false }); m.add(shard(0.32, 0.1), paint, { in: loot, tone: 0x4fe6c4, p: [0.2, 0.25, -0.06], r: [0.1, 0.3, -0.4], ao: false, shade: 1.1 });
    m.add(lathe([[0, 0], [0.11, 0.01, 0.04], [0.115, 0.13, 0.06], [0.045, 0.2, 0.04], [0.045, 0.26]], { seg: 10, steps: 1 }), paint, { in: loot, tone: 0xb26cff, p: [-0.02, 0.25, -0.13], r: [0, 0, 0.18], ao: false, shade: 1.1 }); m.add(ball(0.055, 7, 5), wood, { in: loot, tone: L.metal ? C.wood : 0xe0a868, p: [-0.07, 0.525, -0.13], ao: false });
    m.add(ring(0.17, 0.062, 0.062, 0.02, 0.02, { n: 8, seg: 5, rings: 10 }), brass, { in: loot, tone: gold, p: [-0.02 - 0.035, 0.27, -0.13], r: [0, 0, 0.18], ao: false });
    const inner = m.node('inner', [0, 0.5, 0], b), ns = 16;
    m.add(skinGrid(ns, 1, (u, v) => { const [x, z] = sq(u * TAU, mix(0.46, 0.7, v), mix(0.28, 0.42, v), 3); return V3(x, v * 0.85, z + v * 0.1); }, { uvm: false }), M(0xfff0b0, { kind: 'glow', tex: beamTex(), opacity: 0.62, side: 2 }), { in: inner, ao: false, shadow: false });
    if (burst) for (let i = 0; i < 5; i++) { const f = m.node('fly' + i, [0, 0.4, 0], b); if (i === 2) m.add(extrude(starPts(0.12, 0.066), 0.07, { bevel: 0.022, round: 0.02, steps: 2, bseg: 1 }), brass, { in: f, tone: 0xffe066, ao: false }); else m.add(coin(0.095).translate(0, -0.022, 0).rotateX(Math.PI / 2), brass, { in: f, tone: gold, ao: false }); }
  } else if (state === 'empty') {
    m.add(warp(ball(1, 14, 6, 0.45, 0.07, 0.28), (v) => { if (v.y > 0) v.y -= 0.03 * Math.exp(-(v.x * v.x + v.z * v.z) * 40); }), wood, { in: b, tone: L.lining, p: [0, 0.32, 0] });
    const mo = m.node('moth', [0.1, 0.95, 0.05], b), wl = m.node('wingL', [0, 0, 0], mo), wr = m.node('wingR', [0, 0, 0], mo);
    m.add(ball(1, 8, 6, 0.036, 0.036, 0.09), paint, { in: mo, tone: 0xb98c6a, ao: false }); for (const [w, s] of [[wl, -1], [wr, 1]]) m.add(extrude(heartPts(0.27, 14), 0.024, { bevel: 0.007, bseg: 1 }).rotateX(-Math.PI / 2), paint, { in: w, tone: 0xfff0cf, p: [s * 0.1, 0, 0], r: [0, s * -Math.PI / 2, 0], ao: false, shadow: false });
  } else m.add(coin(0.13), brass, { in: b, tone: 0xffd84a, p: [-0.465, 0.55, 0.425], r: [0.85, 0, 0.12] }); // one coin did not quite fit
  const g = m.done(); pose(g, 0.6, { state }); return g;
}
const shard = (h, r) => { const g = lathe([[r * 0.7, 0, 0], [r, h * 0.62, 0], [0, h, 0]], { seg: 6, fillet: 0, steps: 1, cos: 0.9 }); return g; };
const rvBar = () => extrude([[-0.014, -0.035], [0.014, -0.035], [0.01, 0.04], [-0.01, 0.04]], 0.012, { bevel: 0.004, round: 0.004, bseg: 1 });

// One loop of the opening: a rattle, a deep squash, the lid flies open and wobbles, coins pop out, and it shuts again. 5 seconds.
const LOOP = 5;
function pose(g, t, { state = 'closed' } = {}) {
  const N = (n) => g.getObjectByName(n), b = N('bounce'), lid = N('lid'), inner = N('inner'); if (!b) return;
  if (state === 'open' || state === 'empty') {
    lid.rotation.x = OPEN + Math.sin(t * 1.6) * 0.02; if (inner) { inner.scale.set(1, 0.94 + 0.08 * Math.sin(t * 2.4), 1); }
    const mo = N('moth'); if (mo) { const a = t * 1.3; mo.position.set(Math.sin(a) * 0.3, 0.98 + Math.sin(a * 2) * 0.09, 0.12 + Math.cos(a) * 0.18); mo.rotation.y = a + Math.PI / 2; const f = Math.sin(t * 17) * 0.75 - 0.15; N('wingL').rotation.z = f; N('wingR').rotation.z = -f; }
    return;
  }
  if (state === 'opening') {
    const s = ((t % LOOP) + LOOP) % LOOP, T0 = 0.95, u = s - T0, down = sstep(0.35, 0.8, s) * (1 - sstep(T0 - 0.04, T0 + 0.05, s));
    const pop = u > 0 ? Math.exp(-u * 6) * Math.cos(u * 21) : 0, shut = s - 4.3, clap = shut > 0.3 ? Math.exp(-(shut - 0.3) * 11) * Math.cos((shut - 0.3) * 24) : 0;
    const y = 1 - 0.2 * down + 0.2 * pop * sstep(0, 0.03, u) - 0.1 * clap, xz = 1 / Math.sqrt(y);
    b.scale.set(xz, y, xz); b.position.y = u > 0 && u < 0.32 ? 0.42 * u * (0.32 - u) / 0.0256 * 0.25 : 0; b.rotation.z = Math.sin(s * 42) * 0.02 * sstep(0.1, 0.5, s) * (1 - sstep(0.8, 0.95, s));
    let a = 0; if (u > 0) { const k = clamp(u / 0.2); a = OPEN * (1 - (1 - k) ** 2) + (u > 0.2 ? -0.32 * Math.exp(-(u - 0.2) * 5) * Math.sin((u - 0.2) * 15) : 0); } if (shut > 0) a = OPEN * (1 - clamp(shut / 0.3) ** 2) - (shut > 0.3 ? 0.13 * Math.exp(-(shut - 0.3) * 9) * Math.abs(Math.sin((shut - 0.3) * 17)) : 0);
    lid.rotation.x = Math.min(0, a); const li = sstep(0.02, 0.2, u) * (1 - sstep(0, 0.2, shut)); inner.visible = li > 0.01; inner.scale.set(0.8 + 0.2 * li, Math.max(0.01, li * (1 + 0.35 * Math.exp(-Math.max(0, u) * 3) + 0.05 * Math.sin(s * 5))), 0.8 + 0.2 * li);
    for (let i = 0; i < 5; i++) { const f = N('fly' + i); if (!f) continue; const w = (u - 0.05 - i * 0.05) / 0.95; f.visible = w > 0 && w < 1; const q = [-0.62, 0.55, 0.05, -0.28, 0.32][i], d = [0.35, 0.3, 0.55, 0.75, 0.7][i], h = [1.25, 1.4, 1.7, 1.1, 1.2][i]; f.position.set(q * w, 0.42 + 4 * h * w * (1 - w) * 0.95 - 0.35 * w * w, d * w); f.rotation.set(0, t * 9 + i, 0); f.scale.setScalar(clamp(w * 6) * clamp((1 - w) * 8)); }
    return;
  }
  // closed: every few seconds something inside wants out
  const s = t % 3.2, k = sstep(1.9, 2.1, s) * (1 - sstep(2.7, 3, s)); lid.rotation.x = -0.05 * k * Math.abs(Math.sin(s * 14)); b.scale.set(1 + 0.012 * k * Math.sin(s * 28), 1 - 0.02 * k * Math.sin(s * 28), 1); b.rotation.z = state === 'locked' ? 0 : 0.012 * k * Math.sin(s * 22);
  const p = N('pad'); if (p) p.rotation.z = Math.sin(t * 1.9) * 0.05 + 0.2 * k * Math.sin(s * 16);
}

export default {
  id: 'rpg_loot_chest', label: 'Loot Chest', family: 'Quests', size: [1.3, 1, 0.9],
  build: buildChest, animate: pose,
  variants: [{ label: 'Opening', opts: { state: 'opening' } }, { label: 'Open, full of loot', opts: { state: 'open' } }, { label: 'Empty', opts: { state: 'empty' } }, { label: 'Locked, needs a key', opts: { state: 'locked' } },
    { label: 'Iron look', opts: { look: 'iron' } }, { label: 'Royal look', opts: { look: 'royal' } }, { label: 'Crystal look', opts: { look: 'crystal' } }, { label: 'Royal, open', opts: { look: 'royal', state: 'open' } }],
  hitbox: ({ state } = {}) => { const open = state === 'open' || state === 'empty' || state === 'opening'; return [
    { type: 'box', size: [1.2, 0.58, 0.84], pos: [0, 0, 0], note: 'the chest, solid' },
    open ? { type: 'box', size: [1.2, 0.8, 0.4], pos: [0, 0.55, -0.52], rot: [-0.38, 0, 0], note: 'the open lid' } : { type: 'box', size: [1.2, 0.4, 0.84], pos: [0, 0.57, 0], note: 'the shut lid, stand on it' }]; },
  notes: 'A fat little treasure chest with a barrel lid, swollen planks and a big heart for a lock. Every few seconds it shivers, as if something inside wants out. When you open it, it squashes down, springs up, and the lid flies back on its hinge while light and coins burst out. Once emptied there is only a moth. The iron, royal and crystal looks have their own lock: a star, a crown and a gem. The chest and its lid are solid, so you can stand on it.',
};
