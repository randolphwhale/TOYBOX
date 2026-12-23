// View Room: one room, one picture. One idea: a dolls' room seen through a viewfinder. The whole zone is an open dolls' room (low papered walls
// with doorways, door mats, a beam on top) with chunky corner marks on the side the camera looks through; a tiny dolls' house hangs in the middle
// with a toy camera on a hoop at the angle of the shot.
//
// Options (the part's own): size [w, h, d]; camera 'level' | 'angled' | 'top' | 'side' | 'follow'; transition 'level' | 'scroll' | 'flip' | 'cut'
// (printed on the door mats); lock 'off' | 'clear' (barred doorways with a padlock); reset 'level' | 'yes' | 'no' (a turning arrow on the emblem).
// Nodes: `emblem` > `hoop` (slides along x for 'follow') > `cam` (the toy camera), `doll` (card Pip in the dolls' house); `marks` (the corner marks, slide along x for 'follow').
import { THREE, Model, M, mats, C, TAU, V3, clamp, mix, spread, rbox, lathe, ball, tube, ring, extrude, circlePts, rectPts, tint, paint, picture, panel, metreUV } from '../worldkit.js';
import { zone, zoneHitbox, ZDONE, ZONE, MOTIF } from './_zones.js';
import { block, poles, topRails, rig, flyBar, cord, lighten, paperPip, growth, toyMat, CREAM } from './_papertheatre.js';

const SIZE = [20, 8, 14], CAMS = ['level', 'angled', 'top', 'side', 'follow'], BERRY = ZONE.viewRoom, BLUE = 0x9fdcf5, SUN = 0xffd23f, DEG = Math.PI / 180, DOOR = 2.4;
const camOf = (o) => (CAMS.includes(o.camera) ? o.camera : 'level');

const wallpaper = () => paint('vw_room_zone-paper', 128, 128, 1, (g, w, h) => { g.fillStyle = '#b9e8fa'; g.fillRect(0, 0, w, h); g.fillStyle = '#d6f3fd'; g.fillRect(0, 0, w / 2, h); g.fillStyle = '#e8588f'; // broad stripes with a little heart in each
  for (const [x, y] of [[32, 40], [96, 104]]) { g.beginPath(); g.moveTo(x, y + 13); g.bezierCurveTo(x - 22, y - 3, x - 10, y - 17, x, y - 6); g.bezierCurveTo(x + 10, y - 17, x + 22, y - 3, x, y + 13); g.fill(); } });
const slab = (x, y, z) => metreUV(new THREE.BoxGeometry(x, y, z).translate(0, y / 2, 0)); // core of a wall: its edges are under the trim
const boards = () => mats.wood(0xffd592);
const mat = (kind) => picture('vw_room_zone-mat-' + kind, 192, 96, (g, w, h) => { // scroll: slide over; flip: turn the page; cut: scissors line
  g.fillStyle = '#fff6e2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d6457f'; g.lineWidth = 8; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#d6457f'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 9;
  const L = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
  if (kind === 'scroll') { L([46, 48], [128, 48]); g.stroke(); L([124, 27], [152, 48], [124, 69]); g.closePath(); g.stroke(); g.fill(); }
  else if (kind === 'flip') { L([96, 72], [46, 64], [46, 26], [96, 34]); g.closePath(); g.stroke(); L([96, 72], [146, 64], [146, 26], [96, 34]); g.closePath(); g.stroke(); g.fill(); }
  else if (kind === 'cut') { for (const s of [-1, 1]) { g.beginPath(); g.arc(58, 48 + s * 17, 10, 0, TAU); g.stroke(); L([66, 48 + s * 11], [128, 48 - s * 15]); g.stroke(); } }
  else { for (const x of [66, 96, 126]) { g.beginPath(); g.arc(x, 48, 8, 0, TAU); g.fill(); } }
});

function walls(m, [w, h, d], o) { // knee-high papered walls behind and at the sides, open to the camera; a doorway in the middle of each side
  const toy = toyMat(), pap = M(0xffffff, { tex: wallpaper() }), H = clamp(h * 0.12, 0.42, 0.85), T = 0.14, IN = 0.42, lock = o.lock === 'clear';
  for (const [len, dist, yaw, wall] of [[w, d, Math.PI, 1], [d, w, Math.PI / 2, 1], [d, w, -Math.PI / 2, 1], [w, d, 0, 0]]) {
    const D = len > 5.4 ? DOOR : 0, z = dist / 2 - IN, at = (x, y, dz = 0) => { const q = z + dz, c = Math.cos(yaw), s = Math.sin(yaw); return { p: [x * c + q * s, y, -x * s + q * c], r: [0, yaw, 0] }; }, half = (len / 2 - 0.62 - D / 2);
    if (wall) for (const s of D ? [-1, 1] : [0]) {
      const L = D ? half : len - 1.24, x = s * (D / 2 + L / 2); if (L < 0.3) continue;
      m.add(slab(L, H, T), pap, { ...at(x, 0.02), shade: 1.1 }); // the paper repeats every metre
      m.add(block(L + 0.04, 0.13, T + 0.1, 0.035, true), toy, { ...at(x, H), tone: CREAM, shade: 1.12 });
      m.add(block(L + 0.02, 0.14, T + 0.08, 0.035), toy, { ...at(x, 0), tone: BERRY, shade: 1.14 });
    }
    if (D && (wall || lock)) for (const s of [-1, 1]) { const a = at(s * (D / 2), 0); m.add(lathe([[0.17, 0], [0.17, 0.12], [0.11, 0.18], [0.13, H * 0.6], [0.1, H + 0.1], [0.16, H + 0.16], [0.16, H + 0.24], [0, H + 0.26]], { seg: 8, fillet: 0.025, steps: 1 }), toy, { ...a, tone: BERRY, shade: 1.14 }); m.add(ball(0.13, 8, 5), toy, { ...at(s * D / 2, H + 0.34), tone: SUN }); }
    // door mat, arrow side pointing in
    if (!D && wall) continue; // a small room has one mat, at its open front
    const mw = Math.min(1.7, len * 0.35), a = at(0, 0.0, -0.75); m.add(block(mw, 0.05, mw / 2, 0.02), toy, { ...a, tone: BERRY });
    const f = panel(mw - 0.06, mw / 2 - 0.06); f.rotateX(-Math.PI / 2); m.add(f, M(0xffffff, { tex: mat(o.transition || 'level'), glow: 0.15 }), { ...a, p: [a.p[0], 0.054, a.p[2]], ao: false, shadow: false });
    if (lock && !D) padlock(m, m.root, toy, at(0, 0.12), 0.85); else if (lock) { // shutters: little bars that stay down until the room is clear
      const n = Math.round(D / 0.4); for (let i = 1; i < n; i++) m.add(lathe([[0.055, 0], [0.055, H + 0.24], [0, H + 0.36]], { seg: 6, fillet: 0, cos: 0.3 }), toy, { ...at(-D / 2 + i * D / n, 0.06), tone: 0x7d8df0, shade: 1.14 });
      for (const y of [0.2, H]) m.add(block(D - 0.2, 0.11, 0.15, 0.03, true), toy, { ...at(0, y), tone: 0x7d8df0, shade: 1.14 });
      padlock(m, m.root, toy, at(0, H * 0.5 - 0.1), 0.85); // chunky enough to show on both faces
    }
  }
}
function padlock(m, node, toy, o, s) { const b = V3(...o.p), yaw = o.r[1], P = (y, z) => { return [b.x + Math.sin(yaw) * z * s, b.y + y * s, b.z + Math.cos(yaw) * z * s]; };
  m.add(tube([[-0.17, 0.4, 0], [-0.17, 0.62, 0], [0, 0.78, 0], [0.17, 0.62, 0], [0.17, 0.4, 0]], 0.055, 0.055, { seg: 6, rings: 6 }), toy, { in: node, p: P(0, 0), r: [0, yaw, 0], s, tone: CREAM });
  m.add(rbox(0.56, 0.48, 0.3, 0.09), toy, { in: node, p: P(0, 0), r: [0, yaw, 0], s, tone: SUN, shade: 1.08 });
  for (const z of [-1, 1]) { m.add(ball(0.075, 8, 5, 1, 1, 0.35), toy, { in: node, p: P(0.29, z * 0.145), s, tone: C.navy, ao: false }); m.add(rbox(0.07, 0.15, 0.05, 0.02, { seg: 1 }), toy, { in: node, p: P(0.12, z * 0.145), s, tone: C.navy, ao: false }); } }

// Viewfinder corner marks round a w x h picture, centred, in the xy plane
function corners(m, node, w, h, arm, wide, deep, toy) {
  const L = [[0, 0, 0.06], [arm, 0, 0.05], [arm, wide, 0.05], [wide, wide, 0.03], [wide, arm, 0.05], [0, arm, 0.05]], e = wide * 0.24, big = [[-e, -e, 0.09], [arm + e, -e, 0.07], [arm + e, wide + e, 0.07], [wide + e, wide + e, 0.03], [wide + e, arm + e, 0.07], [-e, arm + e, 0.07]], a = extrude(big, deep, { bevel: Math.min(0.04, deep * 0.3), bseg: 1, steps: 2 }), b = extrude(L, deep * 1.45, { bevel: Math.min(0.04, deep * 0.3), bseg: 1, steps: 2 });
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const [g, tone] of [[a, BERRY], [b, 0xffffff]]) m.add(g, toy, { in: node, p: [x * -w / 2, y * -h / 2, 0], s: [x, y, 1], tone, shade: 1.14, ao: false, shadow: false });
}

// ------------------------------------------------------------------ the little dolls' house, its toy camera and the hoop it rides on
const RW = 1.5, RD = 1.0, RH = 0.78, HOOP = 1.02, UP = 1.5, DOWN = 0.42, ANGLE = { angled: 52, follow: 38, top: 84, side: 6 };
const seat = (deg) => [0, -0.1 + Math.sin(deg * DEG) * HOOP, Math.cos(deg * DEG) * HOOP];
function dollhouse(o, hung) {
  return (m, node, P) => {
    const toy = P.toy, I = (q) => ({ in: node, shade: 1.12, ...q }), pap = M(0xffffff, { tex: wallpaper() }), y0 = -0.36, cam = camOf(o);
    m.add(rbox(RW + 0.14, 0.12, RD + 0.14, 0.045), toy, I({ p: [0, y0 - 0.06, 0], tone: BERRY })); m.add(slab(RW, 0.05, RD), boards(), I({ p: [0, y0 + 0.04, 0] }));
    const wall = (len, x, z, yaw, holes) => { const F = [[-len / 2, 0, 0], [len / 2, 0, 0], [len / 2, RH, 0.03], [-len / 2, RH, 0.03]]; m.add(extrude(F, 0.09, { holes, bevel: 0.015, bseg: 1, steps: 1 }), pap, I({ p: [x, y0 + 0.06, z], r: [0, yaw, 0] })); };
    wall(RW, 0, -RD / 2 + 0.045, 0, [[[-0.52, 0.3, 0.02], [-0.52, 0.6, 0.02], [-0.18, 0.6, 0.02], [-0.18, 0.3, 0.02]], [[0.2, 0.02, 0.01], [0.2, 0.56, 0.1], [0.52, 0.56, 0.1], [0.52, 0.02, 0.01]]]);
    for (const s of [-1, 1]) wall(RD - 0.09, s * (RW / 2 - 0.045), 0.045, Math.PI / 2, []);
    for (const [len, x, z, yaw] of [[RW + 0.05, 0, -RD / 2 + 0.045, 0], [RD, -RW / 2 + 0.045, 0.02, 1], [RD, RW / 2 - 0.045, 0.02, 1]]) m.add(rbox(yaw ? 0.15 : len, 0.075, yaw ? len : 0.15, 0.025, { seg: 1 }), toy, I({ p: [x, y0 + 0.06 + RH - 0.02, z], tone: CREAM }));
    // window with a cross, door frame, bed, round rug
    m.add(slab(0.035, 0.32, 0.05), toy, I({ p: [-0.35, y0 + 0.35, -RD / 2 + 0.045], tone: CREAM })); m.add(slab(0.36, 0.035, 0.05), toy, I({ p: [-0.35, y0 + 0.5, -RD / 2 + 0.045], tone: CREAM })); m.add(rbox(0.42, 0.05, 0.13, 0.02, { seg: 1 }), toy, I({ p: [-0.35, y0 + 0.32, -RD / 2 + 0.07], tone: CREAM }));
    m.add(tube([[0.18, 0, 0], [0.18, 0.46, 0], [0.36, 0.6, 0], [0.54, 0.46, 0], [0.54, 0, 0]], 0.03, 0.03, { seg: 6, rings: 12 }), toy, I({ p: [0, y0 + 0.07, -RD / 2 + 0.1], tone: SUN }));
    m.add(rbox(0.36, 0.1, 0.56, 0.035, { seg: 1 }), boards(), I({ p: [-0.46, y0 + 0.08, -0.1] })); m.add(rbox(0.33, 0.1, 0.36, 0.045), toy, I({ p: [-0.46, y0 + 0.16, 0.0], tone: BERRY })); m.add(rbox(0.26, 0.09, 0.15, 0.04), toy, I({ p: [-0.46, y0 + 0.17, -0.27], tone: 0xffffff }));
    m.add(lathe([[0, 0], [0.24, 0], [0.24, 0.02], [0, 0.025]], { seg: 16, fillet: 0.01, steps: 1 }), toy, I({ p: [0.2, y0 + 0.09, 0.12], tone: 0xff9cc0 }));
    paperPip(m, m.node('doll', [0.2, y0 + 0.11, 0.12], node), { s: 0.3 });
    // hoop from the front step to right above, and the camera on it
    const hp = m.node('hoop', [0, 0, 0], node), Q = (q) => ({ in: hp, shade: 1.12, ao: false, ...q });
    m.add(tube(Array.from({ length: 9 }, (_, i) => seat(-8 + i * 98 / 8)), 0.024, 0.024, { seg: 6, rings: 14 }), toy, Q({ tone: CREAM }));
    m.add(tube([[0, y0 + 0.02, RD / 2 + 0.05], seat(-8)], 0.03, 0.03, { seg: 6, rings: 1 }), toy, Q({ tone: CREAM }));
    m.add(ball(0.05, 8, 6), toy, Q({ p: seat(90), tone: SUN }));
    if (cam === 'level') for (const a of [6, 45, 84]) m.add(ball(0.06, 8, 6), toy, Q({ p: seat(a), tone: SUN })); // the level decides: three empty seats
    else { const a = ANGLE[cam], c = m.node('cam', seat(a), hp, [-a * DEG, 0, 0]), J = (q) => ({ in: c, shade: 1.12, ao: false, ...q }); // looks along -Z of its own node, at the room
      m.add(rbox(0.26, 0.24, 0.36, 0.07), toy, J({ p: [0, -0.02, 0], tone: 0x7d8df0 })); m.add(lathe([[0.07, 0], [0.08, 0.05], [0.13, 0.15], [0.13, 0.19], [0.1, 0.19], [0.08, 0.12], [0, 0.12]], { seg: 12, fillet: 0.015, steps: 1 }), toy, J({ p: [0, 0.1, -0.16], r: [-Math.PI / 2, 0, 0], tone: SUN }));
      for (const [z, r] of [[-0.08, 0.11], [0.11, 0.09]]) m.add(lathe([[0, -0.06], [r, -0.06], [r, 0.06], [0, 0.06]], { seg: 12, fillet: 0.02, steps: 1 }), toy, J({ p: [0, 0.26 + (r - 0.09), z], r: [0, 0, Math.PI / 2], tone: BERRY })); }
    if (o.reset === 'yes') { const ax = RW / 2 - 0.045, ay = y0 + RH + 0.34, A = Array.from({ length: 9 }, (_, i) => { const a = -0.5 + i / 8 * 4.9; return [ax + Math.cos(a) * 0.17, ay + Math.sin(a) * 0.17, 0]; }); m.add(tube(A, 0.035, 0.05, { seg: 6, rings: 12 }), toy, I({ tone: SUN, ao: false })); m.add(extrude([[-0.09, -0.06], [0.09, -0.06], [0, 0.1]], 0.1, { bevel: 0.02, bseg: 1, round: 0.02, steps: 1 }), toy, I({ p: [ax + Math.cos(4.4) * 0.17, ay + Math.sin(4.4) * 0.17, 0], r: [0, 0, 4.5], tone: SUN, ao: false })); m.add(lathe([[0.07, 0], [0.035, 0.06], [0.035, 0.13]], { seg: 8, fillet: 0 }), toy, I({ p: [ax, y0 + RH + 0.1, 0], tone: SUN, ao: false })); }
    if (hung) for (const x of [-1, 1]) for (const z of [-1, 1]) cord(m, node, [x * (RW / 2 - 0.05), y0 + RH + 0.08, z * (RD / 2 - 0.06)], [0, UP, 0], 0.016);
  };
}

export default {
  id: 'vw_room_zone', label: 'View Room', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), size = opts.size || SIZE, [w, h, d] = size, cam = camOf(opts), R = rig(size, 1.55, UP, DOWN), toy = toyMat();
    const z = zone(m, { size, color: BERRY, accent: SUN, motif: MOTIF.room, pitch: Math.min(w, d) > 8 ? 2 : 1, emblem: dollhouse(opts, R.hung), emblemScale: R.scale }); lighten(m);
    poles(m, size, [CREAM, BERRY]); topRails(m, size, boards(), { wide: 0.17, high: 0.17, shade: 1.12 }); flyBar(m, R, z.emblem, BERRY); walls(m, size, opts);
    // the picture edge: on the side the camera looks through, or on the lid for the top shot
    const arm = clamp(Math.min(w, h) * 0.19, 0.4, 1.6), wide = arm * 0.24, top = cam === 'top', fw = cam === 'follow' ? Math.max(1.6, w * 0.5) : w, fh = top ? d : h;
    const mk = m.node('marks', top ? [0, h + 0.03, 0] : [0, h / 2 + 0.03, d / 2 + 0.02], undefined, [top ? -Math.PI / 2 : 0, 0, 0]); corners(m, mk, fw, fh, arm, wide, 0.11, toy);
    if (cam === 'follow') for (const s of [-1, 1]) m.add(lathe([[wide * 0.2, -fh / 2 + arm - 0.05], [wide * 0.2, fh / 2 - arm + 0.05]], { seg: 8, fillet: 0 }), toy, { in: mk, p: [s * (fw / 2 - wide / 2), 0, 0], tone: CREAM, ao: false, shadow: false }); // one sliding window, not four loose corners
    return m.done(ZDONE);
  },
  animate(group, t, opts = {}) {
    const g = (n) => group.getObjectByName(n), e = g('emblem'), doll = g('doll'), mk = g('marks'), [w] = opts.size || SIZE, k = camOf(opts), s = Math.sin(t * TAU / 6); if (!e) return;
    e.rotation.y = 0.22 * Math.sin(t * TAU / 8);
    if (doll) { doll.position.x = k === 'follow' || k === 'side' ? 0.12 + 0.42 * s : 0.2; doll.rotation.z = 0.06 * Math.sin(t * 5); }
    if (k === 'follow') g('hoop').position.x = 0.42 * s; if (k === 'follow') mk.position.x = s * (w - Math.max(1.6, w * 0.5)) / 2;
  },
  variants: [
    { label: 'The level picks the camera, 20 x 8 x 14 m', opts: {} },
    { label: 'Angled shot, scroll', opts: { camera: 'angled', transition: 'scroll' } },
    { label: 'Top shot, flip', opts: { camera: 'top', transition: 'flip' } },
    { label: 'Side shot, cut', opts: { camera: 'side', transition: 'cut' } },
    { label: 'Camera follows, enemies come back', opts: { camera: 'follow', reset: 'yes' } },
    { label: 'Locks until the room is clear', opts: { camera: 'angled', lock: 'clear' } },
    { label: 'Small, 4 x 3 x 4 m', opts: { size: [4, 3, 4], camera: 'angled' } },
    { label: 'Big, 28 x 10 x 18 m', opts: { size: [28, 10, 18], camera: 'angled' } },
  ],
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'touch only: the camera frames this room while Pip is inside'),
  notes: "The zone is an open dolls' room: low papered walls, doorways, door mats and a wooden beam on top. White corner marks, like in a viewfinder, sit on the side the camera looks through, or on the lid for the top shot. In the small dolls' house a toy camera sits on a hoop at the angle of the shot. The mats show how the screen changes (slide, page turn or cut), and barred doorways with a padlock mean the room locks until it is clear. Nothing is solid; it is a guide in the editor.",
};
