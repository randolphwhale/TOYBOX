// Map room: this box is one room on the map. Parchment and red ink, room plans on the floor, a folded treasure map on top.
import { THREE, Model, M, TAU, clamp, smooth, picture } from '../worldkit.js';
import { zone, zoneAnimate, zoneHitbox, zoneVariants, relief, ZDONE, ZONE, MOTIF } from './_zones.js';
import { frameLines } from './_zonebox.js';

const SIZE = [16, 8, 16], INK = 0xd8483a;
function trail(g, w, h) { // a strip of the map: dashes of red ink, then a cross, every metre
  g.fillStyle = '#fff3d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9b06a'; g.fillRect(0, 0, w, 11); g.fillRect(0, h - 11, w, 11);
  g.fillStyle = g.strokeStyle = '#d8483a'; for (const x of [14, 72, 130]) { g.beginPath(); g.roundRect(x, h / 2 - 7, 38, 14, 7); g.fill(); }
  g.lineCap = 'round'; g.lineWidth = 11; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(203, h / 2 - 12 * s); g.lineTo(227, h / 2 + 12 * s); g.stroke(); }
}
const chart = () => picture('mv_room-map', 256, 192, (g, w, h) => {
  g.translate(w, 0); g.scale(-1, 1); // drawn the other way round: the cross ends up left of the palm
  g.fillStyle = '#7fd6e8'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 5; g.lineCap = 'round';
  for (const [x, y] of [[28, 28], [210, 160], [30, 150], [226, 30]]) { g.beginPath(); g.moveTo(x - 14, y); g.quadraticCurveTo(x - 7, y - 8, x, y); g.quadraticCurveTo(x + 7, y + 8, x + 14, y); g.stroke(); }
  const isle = () => { g.beginPath(); g.moveTo(40, 116); g.bezierCurveTo(26, 60, 78, 26, 118, 44); g.bezierCurveTo(150, 14, 226, 34, 222, 88); g.bezierCurveTo(238, 140, 176, 166, 140, 146); g.bezierCurveTo(100, 182, 48, 164, 40, 116); g.closePath(); };
  isle(); g.fillStyle = '#ffe9ae'; g.strokeStyle = '#ffe9ae'; g.lineWidth = 16; g.stroke(); g.fill(); g.save(); isle(); g.clip(); g.fillStyle = '#8fd45a'; isle(); g.fill(); g.fillStyle = '#6cbd4a'; for (const [x, y, r] of [[60, 84, 14], [196, 126, 15], [176, 134, 11]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } g.restore();
  g.strokeStyle = '#d8483a'; g.lineWidth = 9; g.setLineDash([12, 16]); g.beginPath(); g.moveTo(66, 136); g.bezierCurveTo(92, 106, 122, 136, 140, 112); g.bezierCurveTo(150, 98, 154, 94, 166, 86); g.stroke(); g.setLineDash([]);
  g.strokeStyle = '#fff3d2'; g.lineWidth = 14; g.strokeRect(5, 5, w - 10, h - 10);
});
const N = 4, PW = 0.31, PH = 0.86, ZIG = 0.052, HX = N * PW / 2, zAt = (i) => (i % 2 ? -ZIG : ZIG), hang = (i) => (i % 2 ? -0.03 : 0.03);
function folded(front, back, y0, y1, faces) { // zigzag sheet between z offsets back..front; faces: only the two printed sides, UV 0..1
  const pos = [], uv = [], q = (...P) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(P[k][0], P[k][1], P[k][2]); uv.push(P[k][3] ?? P[k][0], P[k][4] ?? P[k][1]); } };
  for (let i = 0; i < N; i++) { const a = -HX + i * PW, b = a + PW, za = zAt(i), zb = zAt(i + 1), u = i / N, v = (i + 1) / N, h = hang(i), k = hang(i + 1);
    q([a, y0 + h, za + front, u, 0], [b, y0 + k, zb + front, v, 0], [b, y1 + k, zb + front, v, 1], [a, y1 + h, za + front, u, 1]); q([b, y0 + k, zb + back, 1 - v, 0], [a, y0 + h, za + back, 1 - u, 0], [a, y1 + h, za + back, 1 - u, 1], [b, y1 + k, zb + back, 1 - v, 1]);
    if (!faces) { q([a, y1 + h, za + front], [b, y1 + k, zb + front], [b, y1 + k, zb + back], [a, y1 + h, za + back]); q([a, y0 + h, za + back], [b, y0 + k, zb + back], [b, y0 + k, zb + front], [a, y0 + h, za + front]); } }
  if (!faces) for (const [i, s] of [[0, -1], [N, 1]]) { const x = -HX + i * PW, z = zAt(i), h = hang(i), P = [[x, y0 + h, z + back], [x, y0 + h, z + front], [x, y1 + h, z + front], [x, y1 + h, z + back]]; q(...(s < 0 ? P : P.reverse())); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, 0.98);
}
const arm = (a, l = 0.15, w = 0.05) => [[-l, -w], [l, -w], [l, w], [-l, w]].map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), 0.035]);
function emblem(m, node, P) {
  const n = m.node('map', [0, 0, 0], node); n.scale.setScalar(0.95);
  m.add(folded(0.04, -0.04, -PH / 2, PH / 2, false), P.toy, { in: n, tone: 0xffe9b8, shade: 1.22 });
  const e = 0.045; m.add(folded(e, -e, -PH / 2 + 0.035, PH / 2 - 0.035, true), M(0xffffff, { tex: chart(), glow: 0.4 }), { in: n, shade: 1.05, ao: false });
  // the cross that marks the spot, standing proud on the second fold, on both sides
  const i = 1, th = Math.atan2(-(zAt(i + 1) - zAt(i)), PW); for (const a of [0.75, -0.75]) m.add(relief(arm(a), 0.2, { bevel: 0.03 }), P.toy, { in: n, p: [-HX + (i + 0.5) * PW, 0.07, 0], r: [0, th, 0], tone: INK, shade: 1.14 });
  // a little palm that stands up from the third fold, like a page in a pop-up book
  const palm = (g, tone) => m.add(g, P.toy, { in: n, p: [-HX + 2.5 * PW, 0.03, 0], r: [0, Math.atan2(-(zAt(3) - zAt(2)), PW), 0], tone, shade: 1.14 });
  palm(relief([[-0.045, -0.1, 0.02], [0.035, -0.1, 0.02], [0.03, 0.12, 0], [-0.02, 0.12, 0]], 0.17, { bevel: 0.02 }), 0xc07a3c);
  for (const [a, z] of [[0.35, 0.2], [Math.PI - 0.35, 0.2], [1.25, 0.22], [Math.PI - 1.25, 0.22], [-0.5, 0.185], [Math.PI + 0.5, 0.185]]) palm(relief([[0, -0.02], [0.08, -0.055], [0.17, 0.0], [0.08, 0.05], [0, 0.02]].map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), 0.14 + x * Math.sin(a) + y * Math.cos(a), 0.02]), z, { bevel: 0.02, steps: 1 }), 0x2fa84a);
}

export default {
  id: 'mv_room', label: 'Map Room', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), size = opts.size || SIZE, s = Math.min(size[0], size[2]);
    zone(m, { size, color: ZONE.room, accent: INK, motif: MOTIF.room, pitch: s >= 8 ? 2 : 1, emblem, edge: trail, emblemScale: clamp(0.7 + s * 0.09, 1.1, 2) });
    frameLines(m, { size, color: 0xfff0c8 });
    return m.done(ZDONE);
  },
  animate(group, t, opts) { zoneAnimate(group, t, opts); const n = group.getObjectByName('map'); if (n) { const q = Math.sin(t * TAU / 3); n.scale.set(0.95 - 0.05 * q, 0.95, 0.95 * (1 + 0.35 * q)); } }, // the folds breathe
  variants: zoneVariants(SIZE),
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'touch only: the room appears on the map once visited'),
  notes: 'Lay this box over a room and it becomes one room on the map, shown once the hero has been inside. A folded treasure map breathes gently at the top, with a red cross on its island. The floor is stencilled with little room plans, and the ribbon is a trail of red dashes and crosses. Nothing is solid.',
};
