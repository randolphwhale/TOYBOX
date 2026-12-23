// Camera Mark. One idea: a plump toy film camera with one huge round lens, so nobody can doubt which way it looks.
//
// Nodes: `cam` = the camera head (pivot on the tripod head, at the lens height; rotation.x = -pitch), in it `reel0`, `reel1`, `crank`
// and `view` (the ghostly picture cone); `slate` = the clapperboard with the shot number, `clap` = its stick.
// Options (the old part's own): height (lens height, m), pitch (degrees), fov (degrees), order (shot number). `view: false` leaves the cone out.
import { THREE, Model, M, mats, C, V3, TAU, mix, clamp, sstep, rbox, lathe, tube, ring, ball, extrude, circlePts, picture, panel, paint } from '../worldkit.js';

const LILAC = 0xb294ff, PLUM = 0x7a55e0, CREAM = 0xfff4d0, PINK = 0xff5f9a, GOLD = 0xffd648;
const enamel = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05 });
const num = (v, d) => (v == null || v === '' || !Number.isFinite(+v) ? d : +v);
const HALF = Math.PI / 2, BIG = 1.2, NECK = 0.33; // the head is modelled at 1 and drawn big; NECK = from the lens axis down to the tripod

const slateFace = (n) => picture('camera_mark-slate-' + n, 128, 96, (g, w, h) => {
  g.fillStyle = '#4a3a8c'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#fff2d4'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = '#ffffff'; g.font = `900 ${String(n).length > 1 ? 66 : 76}px "Trebuchet MS", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), w / 2, h / 2 + 5);
});
const slateStripes = () => paint('camera_mark-stripes', 64, 32, [0.16, 0.08], (g, w, h) => { g.fillStyle = '#fff6e0'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a3a8c'; for (const x of [-64, 0, 64]) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, h); g.lineTo(x + 64, 0); g.lineTo(x + 32, 0); g.fill(); } });
const coneFade = () => picture('camera_mark-cone', 8, 64, (g, w, h) => { const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, 'rgba(255,246,190,0)'); q.addColorStop(0.16, 'rgba(255,246,190,0.12)'); q.addColorStop(0.32, 'rgba(255,246,190,0.85)'); q.addColorStop(0.6, 'rgba(255,246,200,0.5)'); q.addColorStop(1, 'rgba(255,246,210,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });

// Film reel turning about X: two plates with three round windows and the film wound between them.
function reel(m, node, r, e) {
  const holes = [0, 1, 2].map((i) => circlePts(r * 0.24, 6, Math.cos(i / 3 * TAU + HALF) * r * 0.54, Math.sin(i / 3 * TAU + HALF) * r * 0.54).reverse());
  for (const s of [-1, 1]) {
    m.add(extrude(circlePts(r, 18), 0.05, { bevel: 0.016, bseg: 1, holes, steps: 1 }), e, { in: node, p: [s * 0.07, 0, 0], r: [0, HALF, 0], tone: CREAM });
    m.add(lathe([[0, 0], [r * 0.26, 0], [r * 0.2, 0.035], [0, 0.045]], { seg: 8, fillet: 0, steps: 1 }), e, { in: node, p: [s * 0.09, 0, 0], r: [0, 0, -s * HALF], tone: PINK });
  }
  m.add(lathe([[r * 0.8, -0.058], [r * 0.8, 0.058]], { seg: 18, fillet: 0 }), e, { in: node, r: [0, 0, HALF], tone: PLUM });
  for (const s of [-1, 1]) m.add(lathe([[0, 0], [r * 0.8, 0.0]], { seg: 14, fillet: 0 }), e, { in: node, p: [s * 0.03, 0, 0], r: [0, 0, -s * HALF], tone: PLUM });
}

function camera(m, h, pitch, fov, view) {
  const cam = m.node('cam', [0, h, 0], undefined, [-pitch * Math.PI / 180, 0, 0]); cam.scale.setScalar(BIG); const e = enamel(), I = (o) => ({ in: cam, ...o });
  // body: a loaf, side view pushed out across
  const loaf = [[-0.33, -0.17, 0.07], [0.25, -0.2, 0.09], [0.25, 0.17, 0.08], [0.1, 0.2, 0.06], [-0.27, 0.2, 0.09], [-0.35, 0.09, 0.07]];
  m.add(extrude(loaf, 0.4, { bevel: 0.06, bseg: 2, steps: 2 }), e, I({ r: [0, -HALF, 0], tone: LILAC }));
  // cream belt running all the way round, with side plates
  for (const s of [-1, 1]) {
    m.add(extrude([[-0.27, -0.115], [0.18, -0.125], [0.18, 0.115], [-0.25, 0.13]], 0.05, { bevel: 0.018, round: 0.07, bseg: 1, steps: 1 }), e, I({ p: [s * 0.195, 0, 0], r: [0, -HALF, 0], tone: CREAM }));
    m.add(ball(0.026, 7, 5), e, I({ p: [s * 0.218, 0.075, -0.2], tone: GOLD })); m.add(ball(0.026, 7, 5), e, I({ p: [s * 0.218, -0.065, -0.21], tone: GOLD }));
  }
  // left side: a heart-red latch; right side: the crank
  m.add(lathe([[0, 0], [0.075, 0], [0.07, 0.03], [0, 0.04]], { seg: 14, fillet: 0.012, steps: 2 }), e, I({ p: [-0.215, 0, 0.03], r: [0, 0, HALF], tone: PINK }));
  m.add(rbox(0.03, 0.1, 0.035, 0.012, { seg: 1 }), e, I({ p: [-0.255, -0.05, 0.03], tone: CREAM }));
  const cr = m.node('crank', [0.215, 0, 0.03], cam);
  m.add(lathe([[0, 0], [0.06, 0], [0.05, 0.05], [0, 0.055]], { seg: 12, fillet: 0.012, steps: 1 }), e, { in: cr, r: [0, 0, -HALF], tone: GOLD });
  m.add(rbox(0.035, 0.18, 0.055, 0.015, { seg: 1 }), e, { in: cr, p: [0.055, -0.03, 0], tone: GOLD });
  m.add(ball(0.042, 9, 7, 1.25, 1, 1), e, { in: cr, p: [0.1, 0.12, 0], tone: PINK });
  // the lens: collar, barrel, wide trumpet hood and a deep blue eye of glass
  const z = (g, zz, tone) => m.add(g, e, I({ p: [0, -0.01, zz], r: [HALF, 0, 0], tone }));
  z(lathe([[0, 0], [0.175, 0], [0.18, 0.05], [0, 0.06]], { seg: 20, fillet: 0.02, steps: 1 }), 0.225, PLUM);
  z(lathe([[0.13, 0], [0.145, 0.03], [0.145, 0.09], [0.13, 0.12]], { seg: 20, fillet: 0.02, steps: 1 }), 0.26, CREAM);
  z(lathe([[0.13, 0], [0.165, 0.015], [0.225, 0.15], [0.225, 0.18], [0.19, 0.18], [0.15, 0.06], [0, 0.055]], { seg: 24, fillet: 0.018, steps: 1 }), 0.35, PINK);
  m.add(ball(0.158, 16, 6, 1, 1, 0.5), e, I({ p: [0, -0.01, 0.405], ao: false, tone: 0x3a63f0 }));
  m.add(ball(0.04, 8, 6, 1, 0.8, 0.4), M(0xffffff, { kind: 'glow' }), I({ p: [-0.055, 0.055, 0.468], ao: false, shadow: false })); // the sparkle in its eye
  m.add(ball(0.02, 6, 5, 1, 1, 0.4), M(0xffffff, { kind: 'glow' }), I({ p: [0.05, -0.06, 0.468], ao: false, shadow: false }));
  // viewfinder at the back, and the recording lamp
  m.add(lathe([[0, 0], [0.055, 0], [0.055, 0.09], [0.085, 0.11], [0.085, 0.15], [0.05, 0.15], [0.04, 0.12], [0, 0.12]], { seg: 10, fillet: 0.012, steps: 1 }), e, I({ p: [-0.07, 0.07, -0.32], r: [-HALF, 0, 0], tone: PLUM }));
  m.add(lathe([[0, 0], [0.05, 0], [0.05, 0.03], [0, 0.03]], { seg: 10, fillet: 0.01, steps: 1 }), e, I({ p: [0.13, 0.185, 0.17], tone: GOLD }));
  m.add(ball(0.045, 9, 7), M(0xffffff, { kind: 'glow' }), I({ p: [0.13, 0.235, 0.17], ao: false, shadow: false, tone: 0xff4a45, shade: (x, y) => 0.95 + y * 4 }));
  // reels in their saddles
  for (const [i, y, zz, r] of [[0, 0.385, 0.075, 0.205], [1, 0.355, -0.285, 0.165]]) {
    m.add(rbox(0.29, 0.12, 0.17, 0.045, { seg: 1 }), e, I({ p: [0, 0.15, zz], tone: PLUM }));
    for (const s of [-1, 1]) m.add(tube([[s * 0.13, 0.2, zz], [s * 0.134, y, zz]], 0.036, 0.018, { seg: 8, rings: 2, up: V3(s, 0, 0) }), e, I({ tone: PLUM }));
    reel(m, m.node('reel' + i, [0, y, zz], cam), r, e);
  }
  // steering handle
  m.add(tube([[0.09, -0.21, -0.12], [0.1, -0.27, -0.34], [0.1, -0.36, -0.52]], 0.022, 0.022, { seg: 7, rings: 5 }), e, I({ tone: GOLD }));
  m.add(tube([[0.1, -0.315, -0.44], [0.1, -0.385, -0.575]], (v) => 0.042 + 0.008 * Math.sin(v * Math.PI), undefined, { seg: 9, rings: 4 }), e, I({ tone: PINK }));
  if (view) { // what it sees: a picture-shaped beam that melts away
    const f = Math.tan(clamp(fov, 20, 100) / 2 * Math.PI / 180), n = 0.075, L = 0.8, F = Math.min(0.62, n + f * L * 0.62), A = 4 / 3, pos = [], uv = [], idx = [], N = 8;
    for (const [k, q, zz] of [[0, n, 0.5], [1, F, 0.5 + L]]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]) { pos.push(x * q * A, y * q - 0.01, zz); uv.push(0.5, k); }
    for (let i = 0; i < 4; i++) idx.push(i, i + 1, i + 6, i, i + 6, i + 5);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    m.add(g, M(0xffffff, { kind: 'glow', tex: coneFade(), opacity: 0.6, side: THREE.DoubleSide }), { in: m.node('view', [0, 0, 0], cam), ao: false, shadow: false });
  }
}

function tripod(m, h) {
  const e = enamel(), wood = mats.wood(0xf2b566), top = Math.max(0.12, h - NECK);
  m.add(lathe([[0, 0], [0.1, 0], [0.13, 0.03], [0.13, 0.075], [0.06, 0.1], [0.06, 0.14], [0.09, 0.15], [0.09, 0.19], [0, 0.19]].map(([r, y]) => [r, y]), { seg: 12, fillet: 0.016, steps: 1 }), e, { p: [0, top - 0.09, 0], tone: PLUM });
  const foot = 0.35, neck = 0.1, at = (a, k) => { const r = mix(foot, neck, k); return [Math.sin(a) * r, mix(0.05, top - 0.045, k), Math.cos(a) * r]; }, K = clamp(0.62 / top, 0.35, 0.55);
  for (const a of [TAU / 6, -TAU / 6, Math.PI]) {
    const up = V3(Math.sin(a), 0, Math.cos(a)), o = (seg) => ({ seg, rings: 3, up, square: 3 });
    m.add(tube([at(a, 0), at(a, K)], 0.04, 0.036, o(7)), wood, { tone: 0xffe6c0 });
    m.add(tube([at(a, K - 0.06), at(a, 1)], (v) => mix(0.068, 0.054, v), 0.052, o(8)), wood);
    const c = at(a, K), d = at(a, K + 0.055); m.add(tube([c, d], 0.08, 0.066, { ...o(8), rings: 1 }), e, { tone: GOLD });
    m.add(ball(0.034, 6, 4), e, { p: [c[0] + Math.sin(a) * 0.068, (c[1] + d[1]) / 2, c[2] + Math.cos(a) * 0.068], tone: PINK });
    const f = at(a, 0); m.add(lathe([[0, 0], [0.082, 0], [0.082, 0.055], [0.05, 0.1], [0, 0.105]], { seg: 8, fillet: 0.018, steps: 1 }), e, { p: [f[0], 0, f[2]], tone: PLUM });
  }
  if (top > 0.7) { // stay hoop: keeps the legs from sliding
    for (let y = 0.4; y < top - 0.45; y += 1.5) { const k = (y - 0.05) / (top - 0.095), pts = [TAU / 6, -TAU / 6, Math.PI].map((a) => at(a, k)); for (const p of pts) m.add(tube([[0, y + 0.07, 0], p], 0.022, 0.022, { seg: 6, rings: 1, caps: false }), e, { tone: GOLD }); m.add(ball(0.045, 9, 6), e, { p: [0, y + 0.07, 0], tone: GOLD }); }
  }
}

function slate(m, h, order, pitch) {
  const top = h - NECK; if (top < 0.62) return; const e = enamel(), y = top - 0.03, n = m.node('slate', [0, y, 0.15]), W = 0.38, H = 0.28, y0 = -0.42 - 0.3 * sstep(12, 40, -pitch); // hangs lower when the big lens tips down over it
  for (const s of [-1, 1]) m.add(tube([[s * 0.05, 0, 0], [s * 0.115, y0 + H + 0.03, 0.02]], 0.012, 0.012, { seg: 5, rings: 1, caps: false }), e, { in: n, tone: GOLD });
  m.add(rbox(W, H, 0.05, 0.02), e, { in: n, p: [0, y0, 0.02], tone: PLUM });
  m.add(panel(W - 0.035, H - 0.035), M(0xffffff, { tex: slateFace(order), glow: 0.2 }), { in: n, p: [0, y0 + H / 2, 0.0465], ao: false, shadow: false });
  const c = m.node('clap', [-W / 2 + 0.02, y0 + H + 0.005, 0.02], n);
  m.add(rbox(W, 0.062, 0.055, 0.015, { seg: 1 }), M(0xffffff, { tex: slateStripes() }), { in: c, p: [W / 2 - 0.02, 0, 0] });
}

export default {
  id: 'camera_mark', label: 'Camera Mark', family: 'Zones and markers', size: [0.8, 1.8, 0.8],
  build(opts = {}) {
    const m = new Model(), h = Math.max(0.3, num(opts.height, 1.6)), order = Math.round(num(opts.order, 1));
    tripod(m, h); slate(m, h, order, num(opts.pitch, -10)); camera(m, h, num(opts.pitch, -10), num(opts.fov, 55), opts.view !== false);
    return m.done({ ao: 0.45 });
  },
  animate(group, t, opts = {}) {
    const g = (n) => group.getObjectByName(n), w = t * TAU / 3, s = g('slate'), c = g('clap');
    g('reel0').rotation.x = w; g('reel1').rotation.x = w * 4 / 3; g('crank').rotation.x = w * 2;
    // the head breathes a little while it films; every four seconds the clapper snaps
    g('cam').rotation.x = -num(opts.pitch, -10) * Math.PI / 180 + 0.012 * Math.sin(t * TAU / 2); g('cam').rotation.z = 0.012 * Math.sin(t * TAU / 4);
    if (!s) return; const u = t % 4, open = sstep(2.6, 3.4, u) * (1 - sstep(3.55, 3.63, u)), kick = u < 1.2 && t > 1 ? Math.exp(-u * 4) * Math.sin(u * 22) * 0.12 : 0;
    s.rotation.x = 0.03 + kick * 0.6; s.rotation.z = 0.035 * Math.sin(t * TAU / 4); c.rotation.z = 0.1 + open * 0.45;
  },
  variants: [
    { label: 'Shot 1, level tripod', opts: {} },
    { label: 'Shot 2, looks down from above', opts: { order: 2, height: 3, pitch: -35 } },
    { label: 'Shot 3, low and looking up', opts: { order: 3, height: 0.8, pitch: 25 } },
    { label: 'Shot 4, wide lens', opts: { order: 4, fov: 90 } },
    { label: 'Without the view cone', opts: { view: false } },
  ],
  // only ever seen in the editor: the game hides camera marks while playing, so nothing may block Pip
  hitbox: (opts = {}) => { const h = num(opts.height, 1.6); return [{ type: 'cylinder', size: [0.4, Math.max(0.2, h - 0.3)], pos: [0, 0, 0], sensor: true, note: 'tripod, to click on in the editor; never blocks Pip' }, { type: 'box', size: [0.56, 1.02, 1.15], pos: [0, h - 0.27, 0.05], sensor: true, note: 'camera, to click on in the editor' }]; },
  notes: 'A plump lilac film camera on a wooden tripod. The big pink lens points where the shot looks, and a soft beam in the shape of the picture gets wider with the field of view. The reels and crank turn, the head tilts with the pitch, the tripod grows with the lens height, and the little clapperboard shows the shot number and snaps shut now and then. It is an editor marker: it is hidden during play and never blocks Pip.',
};
