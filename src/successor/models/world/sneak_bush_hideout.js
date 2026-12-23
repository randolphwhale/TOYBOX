// Bush hideout: a leafy den with a doorway of bent twigs, two big leaf ears and a straw nest inside. Resizable: leaves, twigs and doorway keep their size,
// a bigger den simply grows more clumps. The dome is measured round the Z axis: roll s = 0..1 over the top (right to left), k = 0 at the doorway, 1 at the back.
import { Model, THREE, V3, M, mats, TAU, paint, mix, clamp, sstep, rng, tube, skinGrid } from '../worldkit.js';
import { Leaves, clump, leafMat, berries, ramp } from './_bush.js';
import { rustle } from './bush.js';

// loose straw: short fat strokes lying every way. 1 m
const straw = () => paint('hideout-straw', 256, 256, 1, (g, w, h) => {
  g.fillStyle = '#f3dfae'; g.fillRect(0, 0, w, h); const R = rng(17); g.lineCap = 'round';
  for (let i = 0; i < 260; i++) { const x = R() * w, y = R() * h, an = R() * Math.PI, l = 18 + R() * 22, dx = Math.cos(an) * l, dy = Math.sin(an) * l, c = ['#ffffff', '#fff2c8', '#ecc981', '#fbe6ae'][(R() * 4) | 0];
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.strokeStyle = 'rgba(170,110,40,0.28)'; g.lineWidth = 9; g.beginPath(); g.moveTo(x + ox - dx, y + oy - dy + 2); g.lineTo(x + ox + dx, y + oy + dy + 2); g.stroke(); g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.moveTo(x + ox - dx, y + oy - dy); g.lineTo(x + ox + dx, y + oy + dy); g.stroke(); } }
});
// a fat leaf ear standing on its root, hollow to the front: broad low, soft point, tip bent a little forward
function ear3(L, W) {
  const o = new THREE.Color(0xc6f45a), n = 12, rows = [[0, 0.42], [0.18, 0.8], [0.42, 1], [0.66, 0.84], [0.86, 0.48], [0.97, 0.16]];
  const g = skinGrid(n, rows.length - 1, (u, v) => { const [s, w] = rows[Math.round(v * (rows.length - 1))], an = u * TAU, x = Math.cos(an) * w * W / 2, z = Math.sin(an); return V3(x, s * L, (z > 0 ? 0.012 : -0.085) * Math.abs(z) * (0.4 + w) + Math.pow(Math.abs(x) / (W / 2), 2) * 0.09 + s * s * s * 0.07); }, { capA: true, capB: true });
  const f = g.toNonIndexed(), p = f.attributes.position, N = f.attributes.normal, c = new Float32Array(p.count * 3), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const s = p.getY(i) / L, e = Math.abs(p.getX(i)) / (W / 2) + Math.max(0, s - 0.55) * 1.2, inner = N.getZ(i) > 0.3 ? 1 - sstep(0.35, 0.75, e) : 0; k.set(0x5fdc58).lerp(o, sstep(0, 0.75, s)).lerp(new THREE.Color(0x2fae5a), inner * 0.75).toArray(c, i * 3); }
  f.setAttribute('color', new THREE.BufferAttribute(c, 3)); return f;
}

function plan(opts = {}) {
  const [w, h, d] = opts.size || [2.2, 1.6, 2.2], T = 0.35; // T = how far the clumps stand out from the shell
  const a = w / 2 - T, b = h - T - 0.02, c = d / 2 - T, dw = Math.min(0.62, a * 0.84), dh = Math.min(Math.max(1.15, h * 0.5), b * 0.94); // half width and height of the doorway
  // a rounded-box dome (squareness 2.5) so there is head room at the sides
  const E = 2.5, zAt = (x, y) => c * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / a, E) - Math.pow(Math.max(0, y) / b, E)), 1 / E);
  const pt = (s, k, out = 0) => {
    const an = s * Math.PI, dx = Math.cos(an), dy = Math.sin(an), q = 2.6, r0 = 1 / Math.pow(Math.pow(Math.abs(dx) / dw, q) + Math.pow(dy / dh, q), 1 / q), x0 = dx * r0, y0 = dy * r0, zd = zAt(x0, y0);
    const rim = 1 / Math.pow(Math.pow(Math.abs(dx) / a, E) + Math.pow(dy / b, E), 1 / E), t0 = Math.asin(clamp(r0 / rim, 0, 0.999)), t = mix(t0, Math.PI, k), r = rim * Math.sin(t), cz = Math.cos(t);
    const x = dx * r, y = dy * r, z = k === 0 ? zd : Math.sign(cz) * zAt(x, y);
    const n = V3(Math.sign(x) * Math.pow(Math.abs(x) / a, E - 1) / a, Math.pow(Math.max(0, y) / b, E - 1) / b, Math.sign(z) * Math.pow(Math.abs(z) / c, E - 1) / c); if (n.lengthSq() < 1e-9) n.set(0, 0, -1); n.normalize();
    return { p: V3(x, y, z).addScaledVector(n, out), n };
  };
  return { w, h, d, a, b, c, dw, dh, pt, zAt };
}

export default {
  id: 'sneak_bush_hideout', label: 'Bush hideout', family: 'Stealth', size: [2.2, 1.6, 2.2],
  build(opts = {}) {
    const S = plan(opts), { a, b, c, dw, dh, pt, h } = S, R = rng((opts.seed ?? 3) * 71), m = new Model(), foliage = leafMat(), twig = mats.bark(0xdca468);
    const top = m.node('crown'), skirt = m.node('skirt'), bagT = new Leaves(), bagS = new Leaves(), den = new Leaves();
    // shell: a dark inside you can look into, and a deep green outside behind the leaves
    const A = 26, K = 12, col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k), P = [];
    for (let j = 0; j <= K; j++) { P.push([]); for (let i = 0; i <= A; i++) { const k = Math.pow(j / K, 0.9), o = pt(i / A, k, 0.03), q = pt(i / A, k, -0.05), y = clamp(q.p.y / b); P[j].push([[o.p, o.n, col(0x35b95a)], [q.p, o.n.clone().multiplyScalar(-1), col(0x1f8f62, mix(0.8, 0.42, y))]]); } }
    for (let j = 0; j < K; j++) for (let i = 0; i < A; i++) for (const s of [0, 1]) { const q = [P[j][i][s], P[j][i + 1][s], P[j + 1][i + 1][s], P[j + 1][i][s]], e = q[1][0].clone().sub(q[0][0]).cross(q[3][0].clone().sub(q[0][0])), f = q[2][0].clone().sub(q[1][0]).cross(q[3][0].clone().sub(q[2][0])); (e.dot(q[0][1]) + f.dot(q[0][1])) >= 0 ? den.quad(q[0], q[1], q[2], q[3]) : den.quad(q[3], q[2], q[1], q[0]); }
    m.add(den.geo(), foliage, { ao: false });
    // clumps in arcs from the doorway to the back
    const big = clamp(Math.sqrt((a * c) / 0.64), 1, 1.7), r = 0.36 * big, pitch = r * (1.42 + 0.3 * (big - 1)), Q = [];
    const arc = (k) => { let L = 0, o = pt(0, k).p; for (let i = 1; i <= 24; i++) { const q = pt(i / 24, k).p; L += q.distanceTo(o); o = q; } return L; };
    let depth = 0; for (let i = 1, o = pt(0.5, 0).p; i <= 24; i++) { const q = pt(0.5, i / 24).p; depth += q.distanceTo(o); o = q; }
    const k0 = r * 0.62 / depth, rows = Math.max(3, Math.round((depth * (1 - k0) - r * 0.4) / pitch) + 1);
    for (let j = 0; j < rows; j++) { const k = k0 + j * (1 - k0 - r * 0.3 / depth) / (rows - 0.5), L = arc(k), n = Math.max(2, Math.round(L / pitch));
      for (let i = 0; i <= n; i++) { const e = 0.1 * r / L, s = clamp(mix(e, 1 - e, i / n) + (i % n ? (R() - 0.5) * 0.25 / n : 0)), o = pt(s, k), rr = r * (0.94 + R() * 0.16);
        if (o.p.y < 0.12) o.p.y = 0.12 + R() * 0.08; if (Q.some((x) => x.c.distanceTo(o.p) < r * 0.85)) continue; Q.push({ c: o.p, n: o.n, r: rr, h: 0.2 + 0.05 * R() }); } }
    const open = (p) => p.z > 0 && p.y < dh + 0.04 && Math.pow(Math.abs(p.x) / (dw + 0.03), 2.6) + Math.pow(Math.max(0, p.y) / (dh + 0.04), 2.6) < 1;
    const poke = (p) => Math.pow(Math.abs(p.x) / a, 2.5) + Math.pow(Math.max(0, p.y) / b, 2.5) + Math.pow(Math.abs(p.z) / c, 2.5) < 0.9; // would show through the ceiling
    const O = { L: 0.33 * Math.min(1.6, big), W: 0.32 * Math.min(1.6, big), reach: 1.5, top: h, R, droop: 0.45, bright: 0.17, seg: 8, rings: 2, coreTo: 1.25, coreCol: 0x2cb257 };
    for (const q of Q) clump(q.c.y > b * 0.6 ? bagT : bagS, q, { ...O, others: Q.filter((x) => x !== q && x.c.distanceTo(q.c) < r * 2.4), keep: (mid, tip) => !open(mid) && !open(tip) && !poke(mid) && !poke(tip) });
    // a fringe of leaves hanging over the doorway like a thatched eave, tips just above the twigs
    for (const [back, out, s0, gap] of [[0.42, 0.2, 0.1, 0.23], [0.24, 0.13, 0.13, 0.21]]) { const kb = back / depth, n = Math.round(arc(kb) * (1 - 2 * s0) / gap);
      for (let i = 0; i <= n; i++) { const s = mix(s0, 1 - s0, i / n), o = pt(s, kb, out), D = pt(s, 0, 0.16).p.sub(o.p); D.addScaledVector(o.n, -D.dot(o.n)).normalize(); const lo = ramp(clamp(0.3 + 0.42 * o.p.y / Math.max(1.3, h * 0.7) + (R() - 0.5) * 0.16));
        bagS.leaf(o.p, D, o.n, (back > 0.3 ? 0.36 : 0.3) + R() * 0.05, 0.29, { col: lo, tip: lo.clone().lerp(ramp(1), 0.5), follow: 0.7, flick: 0.2 }); } }
    m.add(bagT.geo(), foliage, { in: top }); m.add(bagS.geo(), foliage, { in: skirt });
    // twig arch: two bent branches wound round each other, with cut ends and a few side shoots
    const edge = (s, ph, out) => { const o = pt(s, 0), an = s * Math.PI, tw = Math.sin(s * Math.PI * 7 + ph) * 0.05, th = Math.cos(s * Math.PI * 7 + ph) * 0.05; return o.p.clone().add(V3(Math.cos(an) * tw, Math.sin(an) * tw, 0.1 + th + out)); };
    for (const [ph, w0, tone] of [[0, 0.062, 0xffffff], [Math.PI, 0.05, 0xffdcb8]]) m.add(tube(Array.from({ length: 19 }, (_, i) => { const p = edge(i / 18, ph, 0.03); if (i === 0 || i === 18) p.y = -0.02; return p; }), (v) => w0 * (1.25 - 0.5 * Math.sin(v * Math.PI)), undefined, { seg: 7, rings: 34 }), twig, { tone, shade: 1.12 });
    for (const [s, dx, dy, l] of [[0.24, 0.5, 0.75, 0.26], [0.7, -0.35, 0.9, 0.3], [0.9, -0.95, 0.35, 0.2]]) { const p = edge(s, 0, 0.05), q = p.clone().add(V3(dx * l, dy * l, 0.2)), md = p.clone().lerp(q, 0.5).add(V3(0, -0.03, 0.07)); m.add(tube([p, md, q], (v) => 0.04 - 0.014 * v, undefined, { seg: 6, rings: 5 }), twig, { shade: 1.12 }); }
    // straw nest floor
    const hw = a * 0.8, hd = c * 0.8;
    m.add(skinGrid(28, 3, (u, v) => { const an = u * TAU, f = 1 + 0.05 * Math.sin(an * 9), rr = [1, 1.02, 0.86, 0.5][Math.round(v * 3)] * f; return V3(Math.sin(an) * hw * rr, [0, 0.05, 0.075, 0.045][Math.round(v * 3)], Math.cos(an) * hd * rr); }, { capB: true }), M(0xffd978, { tex: straw() }), { shade: 1.15, ao: false });
    // two big leaf ears
    for (const s of [-1, 1]) {
      const sx = Math.min(a * 0.62, 0.62), y0 = Math.min(b, b * Math.pow(Math.max(0, 1 - Math.pow(sx / a, 2.5) - Math.pow(0.25, 2.5)), 0.4)) + 0.14, ear = m.node(s < 0 ? 'earL' : 'earR', [s * sx, y0, c * 0.25], undefined, [0.05, 0, -s * 0.32]);
      m.add(ear3(0.72 * Math.min(big, 1.12), 0.42 * Math.min(big, 1.12)), foliage, { in: ear, p: [0, -0.2 - 0.12 * (big - 1), 0], r: [0, -s * -0.25, 0], ao: false, shade: 1.08 }); ear.userData.lean = -s * 0.32;
    }
    for (const [s, k] of [[0.36, 1.05], [0.8, 0.95]]) { const o = pt(s, 0.03, 0.25 + 0.16 * (big - 1)); berries(m, foliage, null, o.p, o.n.clone().add(V3(0, 0.1, 0.5)).normalize(), k, 0xff4f8b, s * 9); }
    return m.done({ ao: 0.36 });
  },
  animate(group, t) {
    rustle(group, t, ['crown', 'skirt'], 0.55);
    ['earL', 'earR'].forEach((n, i) => { const o = group.getObjectByName(n); if (!o) return; const q = (t + 4 - i * 0.18) % 4, tw = q < 0.9 ? Math.sin(q / 0.9 * Math.PI * 4) * Math.sin(q / 0.9 * Math.PI) : 0; o.rotation.z = o.userData.lean * (1 + 0.35 * tw) + 0.04 * Math.sin(t * TAU / 4 + i); o.rotation.x = 0.05 + 0.05 * Math.sin(t * TAU / 4 + 1 + i) + 0.12 * tw; });
  },
  variants: [{ label: 'Standard', opts: {} }, { label: 'Small', opts: { size: [1.7, 1.35, 1.7] } }, { label: 'Long hedge', opts: { size: [4.6, 1.7, 2.2] } }, { label: 'Big den', opts: { size: [3.6, 2.7, 3.4] } }],
  hitbox: (opts = {}) => {
    const { w, h, d, dw, dh, zAt } = plan(opts), z = zAt(dw, 0.4) + 0.1;
    return [
      Math.abs(w - d) < 0.3 ? { type: 'cylinder', size: [Math.min(w, d) / 2 - 0.05, h - 0.1], pos: [0, 0, 0], sensor: true, note: 'hiding zone: guards cannot see you in here' } : { type: 'box', size: [w - 0.2, h - 0.1, d - 0.2], pos: [0, 0, 0], sensor: true, note: 'hiding zone: guards cannot see you in here' },
      ...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.09, dh * 0.8], pos: [s * dw, 0, z], note: 'thin twig post' })),
    ];
  },
  notes: 'A big leafy den with a doorway of two twisted twigs, a straw nest inside and two leaf ears that twitch now and then. Creep in and guards cannot see you. The leaves are soft, so you can slip in from any side; only the two thin twig posts are solid. Make it bigger and it grows more leaves instead of stretching.',
};
