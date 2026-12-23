// View Zone: the camera changes while Pip is in here. One idea: a big sculpted picture frame with an eye on its crest. It hangs where the
// new view is best seen: the front of the frame turns to the side the camera looks from, and the paper scene in it shows what you will see.
//
// Options (the part's own): size [w, h, d]; view 'side' | 'top' | 'free' | 'first'; direction (degrees, side only: which way the run goes, 90 = +X).
// Nodes: `emblem` > `turn` (rotation.y: towards the camera) > `frame` (leans back for the top view) > `lid` (the eyelid: rotation.x 0 open .. 1.5 shut), `hero` (the card Pip in the scene).
import { THREE, Model, M, mats, C, TAU, V3, clamp, mix, spread, rbox, lathe, ball, tube, ring, extrude, circlePts, rectPts, tint, picture, panel, paint, css } from '../worldkit.js';
import { zone, zoneHitbox, cookie, relief, ZDONE, ZONE } from './_zones.js';
import { poles, topRails, rig, flyBar, cord, lighten, paperPip, drawPip, growth, toyMat, CREAM } from './_papertheatre.js';

const SIZE = [16, 10, 16], VIEWS = ['side', 'top', 'free', 'first'], ROSE = 0xff5f8f, SUN = 0xffd23f, GREEN = 0x59c94a, LIGHT = 0x9be36a;
const DEG = Math.PI / 180, W = 1.62, H = 1.2, IN = 0.15, ACCENT = { side: ROSE, top: 0xffc23a, free: 0x5b7cff, first: 0xa66bff };
const viewOf = (o) => (VIEWS.includes(o.view) ? o.view : 'side'), num = (v, d) => (v == null || v === '' || !Number.isFinite(+v) ? d : +v);

// ------------------------------------------------------------------ floor: one big paper cut-out that says how the ground is used in this view
const arrow = (g, x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.4, s); g.lineTo(-s * 0.4, -s); g.closePath(); g.stroke(); g.fill(); g.restore(); };
const FLOOR = { // 256 px, centre at the origin, up = away from the front
  top: (g, ac, main) => { g.lineWidth = 17; for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + k * TAU / 8, big = k % 2 === 0, r = big ? 72 : 58; g.strokeStyle = g.fillStyle = k ? main : ac; g.lineWidth = big ? 17 : 11; g.beginPath(); g.moveTo(Math.cos(a) * 30, Math.sin(a) * 30); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); g.lineWidth = 7; arrow(g, Math.cos(a) * r, Math.sin(a) * r, a, big ? 20 : 13); } }, // eight ways; the coloured one is "up" on the screen
  free: (g, ac, main) => { g.strokeStyle = g.fillStyle = ac; for (const k of [0, 1]) { g.lineWidth = 17; g.beginPath(); g.arc(0, 0, 72, k * Math.PI + 0.3, k * Math.PI + 2.45); g.stroke(); const a = k * Math.PI + 2.6; g.lineWidth = 7; arrow(g, Math.cos(a) * 72, Math.sin(a) * 72, a + 1.75, 22); } g.fillStyle = main; g.beginPath(); g.arc(0, 0, 24, 0, TAU); g.fill(); },
  first: (g, ac, main) => { g.fillStyle = main; g.beginPath(); g.moveTo(-96, 0); g.quadraticCurveTo(0, -104, 96, 0); g.quadraticCurveTo(0, 104, -96, 0); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-74, 0); g.quadraticCurveTo(0, -76, 74, 0); g.quadraticCurveTo(0, 76, -74, 0); g.fill(); g.fillStyle = ac; g.beginPath(); g.arc(0, 0, 32, 0, TAU); g.fill(); g.fillStyle = '#25305e'; g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-11, -11, 8, 0, TAU); g.fill(); },
};
const floorPic = (view) => picture('vw_view_zone-floor-' + view, 256, 256, (g) => { g.translate(128, 128); g.lineCap = g.lineJoin = 'round'; g.fillStyle = css(ACCENT[view]); g.beginPath(); g.arc(0, 0, 124, 0, TAU); g.fill(); g.fillStyle = '#fff6e2'; g.beginPath(); g.arc(0, 0, 115, 0, TAU); g.fill(); FLOOR[view](g, css(ACCENT[view]), css(tint(ZONE.view, -0.03))); });
function sheet(m, [w, , d], view) { const r = clamp(Math.min(w, d) * 0.32, 0.6, 3.4), g = new THREE.CircleGeometry(r, 40); g.rotateX(-Math.PI / 2); m.add(g, M(0xffffff, { kind: 'glow', tex: floorPic(view), opacity: 0.88, offset: 3 }), { p: [0, 0.03, 0], ao: false, shadow: false }); }
const laneTex = () => paint('vw_view_zone-lane', 128, 128, 0, (g, w, h) => { g.fillStyle = '#fff6e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff5f8f'; g.fillRect(0, 0, w, 11); g.fillRect(0, h - 11, w, 11); g.strokeStyle = '#ff5f8f'; g.lineWidth = 19; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(48, 34); g.lineTo(80, 64); g.lineTo(48, 94); g.stroke(); });
function lane(m, [w, , d], a) { // the run goes through the middle, at any angle; whole arrows only
  const ax = Math.sin(a), az = Math.cos(a), wide = clamp(Math.min(w, d) * 0.16, 0.7, 1.8), px = w / 2 - 0.35 - Math.abs(az) * wide / 2, pz = d / 2 - 0.35 - Math.abs(ax) * wide / 2, half = Math.min(Math.abs(ax) > 1e-3 ? px / Math.abs(ax) : 1e9, Math.abs(az) > 1e-3 ? pz / Math.abs(az) : 1e9), n = Math.max(1, Math.floor(half * 2 / wide)), L = n * wide;
  const g = new THREE.PlaneGeometry(L, wide); g.rotateX(-Math.PI / 2); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * n); const t = laneTex(); if (t) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; }
  m.add(g, M(0xffffff, { kind: 'glow', tex: t, opacity: 0.88, offset: 3 }), { p: [0, 0.03, 0], r: [0, a - Math.PI / 2, 0], ao: false, shadow: false });
}

// ------------------------------------------------------------------ the paper scene in the frame (a shadow box: sheets one behind another)
const w = W - 2 * IN, h = H - 2 * IN; // the opening
const sky = (name, fn) => picture('vw_view_zone-' + name, 256, 176, (g, x, y) => { const q = g.createLinearGradient(0, 0, 0, y); q.addColorStop(0, '#5cc6ff'); q.addColorStop(1, '#d9f6ff'); g.fillStyle = q; g.fillRect(0, 0, x, y); fn(g, x, y); });
const blob = (g, x, y, r, r2 = r) => { g.beginPath(); g.ellipse(x, y, r, r2, 0, 0, TAU); g.fill(); };
const cloud = (g, x, y, s) => { g.fillStyle = '#ffffff'; blob(g, x, y, 20 * s, 13 * s); blob(g, x - 17 * s, y + 5 * s, 14 * s, 9 * s); blob(g, x + 18 * s, y + 5 * s, 15 * s, 9 * s); };
const BACK = {
  side: () => sky('side', (g, x, y) => { g.fillStyle = '#ffe37a'; blob(g, 208, 38, 21); cloud(g, 66, 44, 1); g.fillStyle = '#a4e0b0'; blob(g, 60, y, 90, 74); blob(g, 200, y, 80, 56); }),
  top: () => sky('top', (g, x, y) => { g.fillStyle = '#7fd650'; g.fillRect(0, 0, x, y); g.fillStyle = '#6cc742'; for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) g.fillRect(i * 32, j * 32, 32, 32); g.strokeStyle = '#ffe0a0'; g.lineWidth = 40; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, y + 10); g.lineTo(128, 88); g.lineTo(-10, 88); g.stroke(); g.fillStyle = '#3fb2f2'; blob(g, 214, 128, 46, 34); g.fillStyle = '#8fd8ff'; blob(g, 205, 120, 18, 9); }),
  free: () => sky('free', (g, x, y) => { cloud(g, 200, 40, 1); cloud(g, 52, 62, 0.8); g.fillStyle = '#8fd96a'; g.fillRect(0, 112, x, y); g.fillStyle = '#7ccb58'; blob(g, 128, y + 4, 150, 50); }),
  first: () => sky('first', (g, x, y) => { cloud(g, 60, 36, 0.9); g.fillStyle = '#ffe37a'; blob(g, 214, 34, 18); g.fillStyle = '#a4e0b0'; blob(g, 40, 118, 90, 40); blob(g, 220, 120, 80, 36); g.fillStyle = '#7fd650'; g.fillRect(0, 108, x, y); g.fillStyle = '#ffe0a0'; g.beginPath(); g.moveTo(112, 108); g.lineTo(144, 108); g.lineTo(216, y); g.lineTo(40, y); g.fill(); }),
};
function scene(m, f, view, toy) {
  m.add(panel(w + 0.06, h + 0.06), M(0xffffff, { tex: BACK[view](), glow: 0.25 }), { in: f, p: [0, 0, -0.085], ao: false, shadow: false });
  const add = (g, tone, o = {}) => m.add(g, toy, { in: f, tone, shade: 1.12, ao: false, ...o }), hero = (p, s, o) => { const n = m.node('hero', p, f); paperPip(m, n, { s, flat: true, ...o }); return n; }, tree = (x, y, z, s) => { add(ball(0.17 * s, 10, 6, 1, 1, 0.5), 0x3cae48, { p: [x, y, z] }); add(ball(0.1 * s, 8, 5, 1, 1, 0.5), 0x74d556, { p: [x - 0.03 * s, y + 0.04 * s, z + 0.045 * s] }); };
  if (view === 'side') { // seen from the side: ground steps and a run to the right
    add(extrude([[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, -0.1, 0.03], [0.3, -0.1, 0.05], [0.3, -0.27, 0.05], [-w / 2, -0.27, 0.02]], 0.09, { bevel: 0.02, bseg: 1, steps: 1 }), 0xd89552, { p: [0, 0, 0] });
    add(extrude([[-w / 2, -0.31, 0], [0.33, -0.31, 0.02], [0.33, -0.23, 0.04], [-w / 2, -0.23, 0]], 0.13, { bevel: 0.02, bseg: 1, steps: 1 }), GREEN); add(extrude([[0.27, -0.14, 0.03], [w / 2, -0.14, 0], [w / 2, -0.06, 0], [0.27, -0.06, 0.04]], 0.13, { bevel: 0.02, bseg: 1, steps: 1 }), GREEN);
    hero([-0.18, -0.215, 0.05], 0.31);
    add(extrude([[-0.13, -0.045], [0.02, -0.045], [0.02, -0.1], [0.14, 0], [0.02, 0.1], [0.02, 0.045], [-0.13, 0.045]], 0.07, { bevel: 0.02, bseg: 1, round: 0.02, steps: 1 }), ROSE, { p: [0.33, 0.17, 0.03] });
  } else if (view === 'top') { // straight down: hat, tree tops, a path
    const n = m.node('hero', [0, -0.04, 0], f), a = (g, tone, o) => m.add(g, toy, { in: n, tone, shade: 1.1, ao: false, ...o }), up = { r: [Math.PI / 2, 0, 0] };
    a(ball(0.1, 8, 5, 1.7, 1, 0.5), 0xff8a34, { p: [0, 0, -0.02] }); a(lathe([[0, 0], [0.17, 0], [0.18, 0.04], [0.14, 0.07], [0.09, 0.12], [0, 0.14]], { seg: 14, fillet: 0.02, steps: 1 }), 0x21c6b3, up); a(ring(0.035, 0.165, 0.165, 0.022, 0.035, { seg: 5, rings: 14, n: 8 }), CREAM, up); a(ball(0.06, 8, 6), SUN, { p: [0, 0, 0.15] });
    tree(-0.45, 0.29, -0.03, 1); tree(-0.22, 0.34, -0.03, 0.8); tree(0.48, 0.28, -0.03, 1.1); tree(-0.46, -0.32, -0.03, 1.05);
  } else if (view === 'free') { // the view swings all the way round him
    const n = hero([0, -0.29, 0.02], 0.31); n.userData.spin = true; const A = [], R = (q, y = 0) => [Math.cos(q) * 0.47, -0.2 + Math.sin(q) * 0.14 + y, Math.sin(q) * -0.1 + 0.09];
    for (let i = 0; i <= 10; i++) A.push(R(-Math.PI * 1.13 + i / 10 * Math.PI * 1.2));
    add(tube(A, 0.03, 0.045, { seg: 6, rings: 14, square: 3 }), ACCENT.free); add(extrude([[-0.11, -0.08], [0.11, -0.08], [0, 0.11]], 0.09, { bevel: 0.02, bseg: 1, round: 0.02, steps: 1 }), ACCENT.free, { p: [0.475, -0.14, 0.07], r: [0, 0, 0.12] });
    tree(-0.48, 0.0, -0.05, 0.8); tree(0.5, 0.05, -0.05, 0.7);
  } else { // through his own eyes: his mittens at the bottom, an aiming ring in the middle
    for (const s of [-1, 1]) { const o = (x, y, z, r = 0) => ({ p: [s * x, y, z], r: [0, 0, s * r] });
      add(ball(0.15, 12, 8, 1, 1.12, 0.75), 0xffe066, o(0.38, -0.3, 0.14, 0.25)); add(ball(0.065, 8, 6, 1, 1.5, 1), 0xffe066, o(0.25, -0.25, 0.17, 0.7)); add(lathe([[0.1, 0], [0.125, 0.03], [0.125, 0.09], [0.1, 0.12]], { seg: 12, fillet: 0.02, steps: 1 }), 0xffc93a, { p: [s * 0.425, -0.5, 0.13], r: [0, 0, s * 0.2] }); }
    add(extrude(circlePts(0.14, 18), 0.05, { holes: [circlePts(0.1, 18).reverse()], bevel: 0.012, bseg: 1, round: 0, steps: 0 }), CREAM, { p: [0, 0.03, 0.05] }); add(ball(0.03, 7, 5), ROSE, { p: [0, 0.03, 0.05] });
    for (let k = 0; k < 4; k++) add(rbox(0.035, 0.09, 0.04, 0.012, { seg: 1 }), CREAM, { p: [Math.sin(k * TAU / 4) * 0.12, 0.03 + Math.cos(k * TAU / 4) * 0.12, 0.05], r: [0, 0, -k * TAU / 4] });
  }
}

// ------------------------------------------------------------------ the frame and its eye. Front = +Z, the back is plain wood with a hanging wire
const rigOf = (size, view) => rig(size, 1.8, view === 'top' ? 1.0 : 1.32, view === 'top' ? 0.5 : 0.7);
function frame(view, yaw, pitch, hung) {
  return (m, node, P) => {
    const tn = m.node('turn', [0, 0, 0], node, [0, yaw, 0]), f = m.node('frame', [0, 0, 0], tn, [-pitch, 0, 0]), I = (o) => ({ in: f, shade: 1.12, ...o }), ac = ACCENT[view];
    const outer = [[-W / 2, -H / 2, 0.16], [-0.3, -H / 2 - 0.05, 0.2], [0.3, -H / 2 - 0.05, 0.2], [W / 2, -H / 2, 0.16], [W / 2 + 0.03, 0, 0.3], [W / 2, H / 2, 0.16], [0.3, H / 2 + 0.05, 0.2], [-0.3, H / 2 + 0.05, 0.2], [-W / 2, H / 2, 0.16], [-W / 2 - 0.03, 0, 0.3]];
    m.add(extrude(outer, 0.26, { holes: [rectPts(w, h).reverse().map((p) => [...p, 0.05])], bevel: 0.055, bseg: 2, steps: 2 }), P.toy, I({ tone: P.color, p: [0, 0, 0] }));
    m.add(extrude(rectPts(w + 0.1, h + 0.1), 0.12, { holes: [rectPts(w - 0.03, h - 0.03).reverse().map((p) => [...p, 0.05])], bevel: 0.03, bseg: 1, steps: 2, round: 0.07 }), P.toy, I({ tone: CREAM, p: [0, 0, 0.09] }));
    for (const x of [-1, 1]) for (const y of [-1, 1]) { m.add(lathe([[0, 0], [0.13, 0], [0.13, 0.05], [0.08, 0.09], [0, 0.1]], { seg: 10, fillet: 0.02, steps: 1 }), P.toy, I({ tone: ac, p: [x * (W / 2 - 0.09), y * (H / 2 - 0.09), 0.1], r: [Math.PI / 2, 0, 0] })); }
    m.add(rbox(w + 0.12, h + 0.12, 0.05, 0.02, { seg: 1 }), mats.wood(0xffd592), I({ p: [0, -h / 2 - 0.06, -0.12], shade: 1.4 })); // backing board
    m.add(tube([[-0.5, 0.18, -0.16], [0, 0.4, -0.19], [0.5, 0.18, -0.16]], 0.018, 0.018, { seg: 5, rings: 6 }), P.toy, I({ tone: CREAM })); for (const x of [-0.5, 0.5]) m.add(ball(0.045, 7, 5), P.toy, I({ p: [x, 0.18, -0.15], tone: ac }));
    if (hung) for (const s of [-1, 1]) view === 'top' ? cord(m, tn, [s * (W / 2 + 0.02), 0, 0], [0, 1.0, 0], 0.022) : cord(m, tn, [s * 0.62, H / 2 - 0.02, -0.14], [0, 1.32, 0], 0.022);
    scene(m, f, view, P.toy);
    // the eye on the crest: it sits in a rounded saddle and blinks
    const y = H / 2 + 0.2, eye = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [Math.cos(a) * 0.4, y - 0.01 + Math.sin(a) * (0.27 - 0.07 * Math.cos(a) ** 2), 0]; });
    m.add(extrude(eye, 0.24, { bevel: 0.06, bseg: 2, round: 0, steps: 0 }), P.toy, I({ tone: P.color }));
    m.add(ball(0.215, 16, 10, 1.12, 1, 0.8), P.toy, I({ p: [0, y, 0.05], tone: 0xffffff, ao: false }));
    m.add(ball(0.115, 12, 6, 1, 1.08, 0.4), P.toy, I({ p: [0, y, 0.195], tone: ac, ao: false })); m.add(ball(0.064, 10, 6, 1, 1.08, 0.4), P.toy, I({ p: [0, y, 0.227], tone: C.ink, ao: false })); m.add(ball(0.028, 7, 5, 1, 1, 0.5), M(0xffffff, { kind: 'glow' }), I({ p: [-0.04, y + 0.05, 0.245], ao: false, shadow: false, shade: 1 }));
    const lid = m.node('lid', [0, y, 0.05], f), g = new THREE.SphereGeometry(0.245, 14, 5, 0, TAU, 0, Math.PI * 0.42); g.scale(1.12, 1, 0.86); m.add(g, M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.02, side: THREE.DoubleSide }), { in: lid, tone: tint(P.color, -0.06), ao: false, shade: 1.12 });
    for (const a of [-0.62, 0, 0.62]) m.add(tube([[Math.sin(a) * 0.23, 0.16, 0.12], [Math.sin(a) * 0.33, 0.22 + 0.05 * Math.cos(a), 0.2]], (v) => 0.034 * (1 - 0.45 * v), undefined, { seg: 6, rings: 2 }), P.toy, { in: lid, tone: ac, ao: false });
  };
}

function facing(opts) { // which way the front of the frame looks: at the camera of that view
  const v = viewOf(opts); if (v === 'side') return [num(opts.direction, 90) * DEG - Math.PI / 2, 0.12]; if (v === 'top') return [0, 62 * DEG]; return [0, 0.12];
}

export default {
  id: 'vw_view_zone', label: 'View Zone', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), size = opts.size || SIZE, view = viewOf(opts), [yaw, pitch] = facing(opts), R = rigOf(size, view);
    const z = zone(m, { size, color: ZONE.view, accent: ACCENT[view], motif: null, emblem: frame(view, yaw, pitch, R.hung), emblemScale: R.scale }); lighten(m);
    poles(m, size, [CREAM, ZONE.view]); topRails(m, size, toyMat(), { tone: ZONE.view, shade: 1.16 }); flyBar(m, R, z.emblem, ZONE.view);
    if (view === 'side') lane(m, size, num(opts.direction, 90) * DEG); else sheet(m, size, view);
    return m.done(ZDONE);
  },
  animate(group, t, opts = {}) {
    const g = (n) => group.getObjectByName(n), f = g('turn'), lid = g('lid'), hero = g('hero'), view = viewOf(opts), [yaw] = facing(opts); if (!f) return;
    f.rotation.y = yaw + (view === 'free' ? t * TAU / 12 : 0.1 * Math.sin(t * TAU / 6)); // free: the camera may be anywhere, so the frame goes all the way round
    const q = t % 4, blink = q > 3.4 && q < 3.75 ? Math.sin((q - 3.4) / 0.35 * Math.PI) : 0; lid.rotation.x = -0.42 + 1.5 * blink;
    if (hero) { hero.userData.p ??= hero.position.clone(); const p = hero.userData.p; if (view === 'side') { hero.position.y = p.y + 0.03 * Math.abs(Math.sin(t * 7)); hero.position.x = p.x + 0.12 * Math.sin(t * TAU / 6); hero.rotation.z = 0.05 * Math.sin(t * 7); } else if (view === 'top') { hero.position.x = p.x - 0.13 + 0.13 * Math.cos(t * TAU / 6); hero.rotation.z = 0.15 * Math.sin(t * 6); } }
  },
  variants: [
    { label: 'Side view, run to the right, 16 x 10 x 16 m', opts: {} },
    { label: 'Side view, run turned 45 degrees', opts: { direction: 45 } },
    { label: 'Top view', opts: { view: 'top' } },
    { label: 'Free 3D view', opts: { view: 'free' } },
    { label: "First person, through Pip's eyes", opts: { view: 'first' } },
    { label: 'Small, 3 x 3 x 3 m', opts: { size: [3, 3, 3] } },
    { label: 'Long, 20 x 6 x 4 m', opts: { size: [20, 6, 4] } },
    { label: 'Big, 24 x 12 x 18 m, top view', opts: { size: [24, 12, 18], view: 'top' } },
  ],
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'touch only: the view changes while Pip is inside'),
  notes: "A big picture frame with a blinking eye hangs in the middle. Its front turns to the side the camera looks from, and the paper scene inside shows the view you will get: side, top, free or through Pip's own eyes. For the side view a paper lane on the floor shows exactly where and which way the run goes, at any angle. The back is plain wood, so you always know which side is the front. Nothing is solid.",
};
