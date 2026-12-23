// Picket fence: plump hand-cut boards pegged to two rails between turned posts with painted acorn caps. The rhythm is fixed in metres:
// a post every 2 m or so, a picket every 33 cm. Posts are centred on both ends and always identical, so neighbours share one post.
import { Model, M, clamp, mix, sstep, TAU, rng, rbox, loft, lathe, extrude, shiftUV, heartPts, spread, paint } from '../worldkit.js';

// Quiet brushed grain, along V: a few long soft strokes, so white paint stays white and honey wood stays sunny. 1 x 2 m
const grain = () => paint('fenceGrain', 128, 256, [1, 2], (g, w, h) => { g.fillStyle = '#fdfaf5'; g.fillRect(0, 0, w, h); const R = rng(17); g.lineCap = 'round'; g.filter = 'blur(1.2px)';
  for (let i = 0; i < 22; i++) { const x = R() * w, a = R() * TAU, y0 = R() * h, l = 70 + R() * 130; g.strokeStyle = i % 5 < 3 ? `rgba(176,120,84,${0.13 + R() * 0.1})` : 'rgba(255,255,255,0.9)'; g.lineWidth = 2 + R() * 4; for (const X of [-w, 0, w]) for (const Y of [-h, 0]) { g.beginPath(); for (let k = 0; k <= 8; k++) { const y = y0 + l * k / 8, q = x + Math.sin(k * 0.7 + a) * 2.5; k ? g.lineTo(q + X, y + Y) : g.moveTo(q + X, y + Y); } g.stroke(); } } g.filter = 'none'; });
const LOOKS = {
  white: { picket: 0xfffaf0, tones: [0xffffff, 0xfff0dc, 0xfffaf0, 0xe6ecfa], rail: 0xe4e8f4, post: 0xfffaf0, trim: 0x4f86ff, glow: [0xd8d0e0, 0.24] },
  natural: { picket: 0xffc878, tones: [0xffffff, 0xf6dfc4, 0xfff0d6, 0xeed2ae], rail: 0xd08a4c, post: 0xd9914c, trim: 0xf03a2c, glow: [0xa85a1c, 0.3] },
};
const dims = (o = {}) => { const s = o.size || [2, 1, 0.3]; return [Math.max(0.5, s[0]), Math.max(0.5, s[1]), Math.max(0.12, s[2])]; };
function plan(opts) {
  const [w, h, d] = dims(opts), bays = Math.max(1, Math.round(w / 2.2)), bay = w / bays, pw = 0.21, pd = Math.max(pw, d > 0.45 ? d - 0.16 : 0), body = h - 0.1; // body = top of the pickets
  const both = d > 0.45, rails = h > 1.5 ? 3 : 2, ry = Array.from({ length: rails }, (_, i) => mix(Math.min(0.24, h * 0.22), body - Math.min(0.4, h * 0.4), i / (rails - 1)));
  return { w, h, d, bays, bay, pw, pd, body, both, ry };
}
// One picket: a slightly swollen board, its top cut by hand into a soft point a little off centre. Base at y = 0, facing +Z.
function picket(w, h, t, R, { heart = false, light = false } = {}) {
  const a = w / 2, k = (R() - 0.5) * 0.02, sh = 0.1 + R() * 0.02, pts = [[-a * 0.9, 0, 0.03], [a * 0.92, 0, 0.03], [a * 1.04, h * 0.5, 0.2], [a * 0.98, h - sh, 0.07], [k, h, 0.075], [-a * 0.98, h - sh - 0.008, 0.07], [-a * 1.02, h * 0.45, 0.2]];
  const holes = heart ? [heartPts(0.125, 16).map(([x, y]) => [x + k * 0.3, y + h - 0.225, 0]).reverse()] : [];
  const g = extrude(pts, t, { bevel: 0.026, steps: light ? 1 : 2, bseg: 1, holes });
  if (heart) { const P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i += 3) { const z = P.getZ(i); if (Math.abs(Math.abs(z) - t / 2) < 1e-4 && Math.abs(P.getZ(i + 1) - z) < 1e-4 && Math.abs(P.getZ(i + 2) - z) < 1e-4) for (let j = 0; j < 3; j++) N.setXYZ(i + j, 0, 0, Math.sign(z)); } } // keep the face round the cut-out flat, so it shades without streaks
  return shiftUV(g, R() * 3.1, R() * 4.7);
}
export default {
  id: 'fence', label: 'Fence', family: 'Scenery', size: [2, 1, 0.3],
  build(opts = {}) {
    const m = new Model(), { w, h, d, bays, bay, pw, pd, body, both, ry } = plan(opts), L = LOOKS[opts.look] || LOOKS.white, R = rng((opts.seed ?? 1) * 613 + 5), light = bays > 2, mat = (c) => M(c, { tex: grain(), emissive: L.glow[0], glow: L.glow[1] });
    const wood = mat(L.picket), railM = mat(L.rail), postM = mat(L.post), trim = M(L.trim, { kind: 'gloss', reflect: 0.04, emissive: L.trim, glow: 0.12 });
    // posts: a flared foot, a slight waist, a collar and a fat acorn cap. Own shading, no baked shade, so two that share a spot are the same
    const ph = h - 0.19, e = 7, a = pw / 2, b = pd / 2, post = loft([[0, a + 0.022, b + 0.022, 0, e], [0.05, a + 0.02, b + 0.02, 0, e], [0.13, a, b, 0, e], [ph * 0.55, a - 0.006, b - 0.006, 0, e], [ph, a, b, 0, e]], { seg: light ? 12 : 16, rings: 6, capA: true, capB: false });
    const cap = both ? loft([[0, a + 0.02, b + 0.02, 0, 6], [0.035, a + 0.026, b + 0.026, 0, 6], [0.05, a + 0.012, b + 0.012, 0, 5], [0.1, a * 0.86, b * 0.9, 0, 4], [0.16, a * 0.4, b * 0.6, 0, 3], [0.175, 0.01, 0.01, 0, 2]], { seg: 16, rings: 10 })
      : lathe([[a - 0.02, 0], [a + 0.026, 0.002], [a + 0.026, 0.045], [a * 0.86, 0.055], [a * 0.98, 0.085, 0.03], [a * 0.86, 0.135, 0.04], [a * 0.3, 0.185], [0, 0.195]], { seg: light ? 10 : 14, fillet: 0.022, steps: light ? 1 : 2, cos: 0.3 });
    const foot = (x, y) => mix(0.72, 1, sstep(-0.02, 0.22, y)) * mix(1, 0.86, sstep(ph - 0.07, ph, y));
    for (let i = 0; i <= bays; i++) { const p = [-w / 2 + i * bay, 0, 0]; m.add(post, postM, { p, shade: foot, ao: false }); m.add(cap, trim, { p: [p[0], ph - 0.005, 0], ao: false, shade: (x, y) => mix(0.82, 1.06, sstep(0, 0.12, y)) }); }
    // rails run into the posts; pickets are pegged on in front (and behind as well on a thick fence)
    const rt = both ? pd - 0.13 : 0.08, rz = both ? 0 : -0.045, pt = 0.08, fz = both ? rt / 2 + pt / 2 - 0.004 : rz + rt / 2 + pt / 2 - 0.004, pegG = lathe([[0.033, 0], [0.032, 0.012], [0.018, 0.026], [0, 0.03]], { seg: light ? 6 : 8, fillet: 0, cos: -1 });
    for (let i = 0; i < bays; i++) {
      const cx = -w / 2 + (i + 0.5) * bay, len = bay - pw + 0.03;
      ry.forEach((y, j) => m.add(shiftUV(rbox(0.12, len, rt, 0.03, { seg: 1 }), j * 0.37 + i * 0.21, i * 0.6), railM, { p: [cx + len / 2, y + (R() - 0.5) * 0.02, rz], r: [0, 0, Math.PI / 2], tone: j % 2 ? 0xf4e6d4 : 0xffffff }));
      const inner = bay - pw - 0.03, slots = spread(inner, 0.3), special = Math.floor(slots.length / 2) - (i % 2 && slots.length > 3 ? 1 : 0);
      for (const side of both ? [1, -1] : [1]) for (const { i: k, x, n, p } of slots) {
        const lift = 0.035 + R() * 0.02, wave = 0.028 * Math.sin((k + 0.5) / n * Math.PI), ht = body - lift - 0.045 + wave + (R() - 0.5) * 0.035 + (n > 2 && k === special && side > 0 ? 0.03 : 0), heart = n > 2 && k === special && side > 0, lean = (R() - 0.5) * (heart ? 0.02 : 0.085), pw1 = Math.min(0.25, p - 0.06) * (heart ? 1.06 : 0.92 + R() * 0.12);
        const g = picket(pw1, ht, pt, R, { heart, light }); m.add(g, wood, { p: [cx + x * side, lift, fz * side], r: [0, side < 0 ? Math.PI : 0, lean], tone: L.tones[Math.floor(R() * L.tones.length)] });
        for (const y of ry) { const q = y - lift; m.add(pegG, trim, { p: [cx + (x - q * Math.sin(lean)) * side, y, (fz + pt / 2 - 0.003) * side], r: [side > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0], ao: false }); }
      }
    }
    return m.done({ ao: 0.42, reach: 0.25 });
  },
  variants: [
    { label: 'Painted white', opts: {} },
    { label: 'Natural wood', opts: { look: 'natural' } },
    { label: 'Long 6 m', opts: { size: [6, 1, 0.3] } },
    { label: 'Tall 2 x 2 m, natural', opts: { size: [2, 2, 0.3], look: 'natural' } },
    { label: 'Short 1 m', opts: { size: [1, 1, 0.3] } },
  ],
  hitbox: (opts = {}) => { const { w, h, bays, bay, pw, pd, body, d, both } = plan(opts), t = both ? d : 0.15; return [{ type: 'box', size: [w, body, t], note: 'rails and pickets' }, ...(bays <= 5 ? Array.from({ length: bays + 1 }, (_, i) => i) : [0, bays]).map((i) => ({ type: 'box', size: [pw + 0.03, h, pd + 0.03], pos: [-w / 2 + i * bay, 0, 0], note: 'post' }))]; },
  notes: 'A friendly garden fence: plump hand-cut pickets that each lean their own way, pegged to two rails between sturdy posts with painted acorn caps, and one picket in every stretch has a little heart cut out. It comes in white paint or honey-coloured wood. Longer fences get more pickets and more posts, and two fences placed end to end or at a corner share one post. All of it is solid.',
};
