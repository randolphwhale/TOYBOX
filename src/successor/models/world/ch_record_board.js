import { THREE, Model, M, TAU, rectPts, roundPath, extrude, smooth, tube, V3, sstep } from '../worldkit.js';
// Second round, plain: a plump purple board on two white posts, your best time in big numerals, three medals below it.
import { shine, WHITE } from './_plain.js';
import { coin, writeTime } from './_p_gates.js';
const PW = 2.6, PH = 1.72, PY = 2.36, ZF = 0.2, MY = 2.18, MX = 0.84, METAL = [0xffc824, 0xc4cfe8, 0xe58a45], EMPTY = 0xf5dfae;
const goals = (o) => [o.gold ?? 42.5, o.silver ?? 53, o.bronze ?? 70], earned = (o) => goals(o).map((x) => o.best != null && o.best <= x);
const fmt = (s) => { if (s == null) return '-:--'; const c = Math.round(s * 100); return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
const short = (s) => { const c = Math.round(s * 10); return `${Math.floor(c / 600)}:${String(Math.floor(c / 10) % 60).padStart(2, '0')}${c % 10 ? '.' + c % 10 : ''}`; };
const medal = (i, on) => shine(on ? METAL[i] : EMPTY, on ? { reflect: 0.1, glow: 0.2 } : {});
function draw(c, o) {
  const g = c.getContext('2d'), k = c.width / PW, Y = (y) => (PY + PH / 2 - y) * k; g.fillStyle = '#fff3d6'; g.fillRect(0, 0, c.width, c.height);
  writeTime(g, fmt(o.best), c.width / 2, Y(2.84), 0.44 * k, '#4a3b52'); goals(o).forEach((t, i) => writeTime(g, short(t), c.width / 2 + (i - 1) * MX * k, Y(1.68), 0.17 * k, '#4a3b52'));
}
// { best, gold, silver, bronze } in seconds; best = null before the first run
export function setTimes(g, o) { const t = g.userData.board; if (t) { draw(t.image, o); t.needsUpdate = true; } earned(o).forEach((on, i) => { const n = g.getObjectByName('medal' + i); if (n) n.scale.z = on ? 1 : 0.5; if (n) n.traverse((q) => { if (q.isMesh) q.material = medal(i, on); }); }); }
function build(opts = {}) {
  const m = new Model(), W = 1.6, white = shine(WHITE);
  for (const s of [-1, 1]) m.add(tube([V3(s * 1.12, 0, 0), V3(s * 1.12, 1.5, 0)], (v) => 0.2 - 0.04 * v, undefined, { seg: 8, rings: 1, up: V3(0, 0, 1) }), white);
  const top = Array.from({ length: 7 }, (_, i) => { const x = 1 - i / 3; return [x * W, 3.72 - 0.26 * x * x, i % 6 ? 0 : 0.28]; });
  m.add(smooth(extrude([[-W + 0.06, 1.22, 0.26], [W - 0.06, 1.22, 0.26], ...top], 0.4, { bevel: 0.1, steps: 2, bseg: 2 }), 0.6), shine(0x9a63e0));
  let tex = null; if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * PH / PW); draw(c, opts); tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; }
  const S = new THREE.Shape(roundPath(rectPts(PW, PH), 0.18, 3).map(([x, y]) => new THREE.Vector2(x, y))), face = new THREE.ShapeGeometry(S), uv = face.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / PW + 0.5, uv.getY(i) / PH + 0.5);
  m.add(face, M(WHITE, { tex, glow: 0.2 }), { p: [0, PY, ZF + 0.008], ao: false, shadow: false });
  earned(opts).forEach((on, i) => m.add(coin(0.3, 0.16, 14), medal(i, on), { in: m.node('medal' + i, [(i - 1) * MX, MY, ZF + 0.07]), ao: false }));
  const g = m.done({ ao: 0.35 }); g.userData.board = tex; setTimes(g, opts); return g;
}
export default {
  id: 'ch_record_board', label: 'Record Board', family: 'Racing', size: [3.2, 3.72, 0.44], build, setTimes,
  animate(g, t, opts = {}) { const on = earned(opts), u = t % 3; for (let i = 0; i < 3; i++) { const n = g.getObjectByName('medal' + i), v = u - i * 0.2, h = opts.fresh && on[i] && v > 0 && v < 0.9; n.rotation.y = h ? sstep(0, 0.9, v) * TAU : 0; n.position.z = ZF + 0.07 + (h ? Math.sin(v / 0.9 * Math.PI) * 0.36 : 0); } },
  variants: [{ label: 'No time yet', opts: {} }, { label: 'Bronze earned', opts: { best: 61.8 } }, { label: 'Silver earned', opts: { best: 48.3 } }, { label: 'New record, all three', opts: { best: 39.6, fresh: true } }],
  hitbox: [...[-1, 1].map((s) => ({ type: 'box', size: [0.4, 1.3, 0.4], pos: [s * 1.12, 0, 0], note: 'post' })), { type: 'box', size: [3.2, 2.4, 0.42], pos: [0, 1.22, 0], note: 'board' }],
  notes: 'A plump purple board on two white posts. Your best time stands in big numerals, with the gold, silver and bronze medals below it and the time each one needs. A medal stays blank until you earn it, and new ones pop out and turn over. Posts and board are solid.',
};
