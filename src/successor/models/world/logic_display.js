import { Model, THREE, M, extrude, rectPts, rbox, lathe, picture, panel, clamp } from '../worldkit.js';
// Second round, plain: a plump board on a post with one big white card for every digit. setValue(group, v, k = 1): show v, k 0..1 = how far the hop has got.
import { shine, SKY, YELLOW } from './_plain.js';
const CY = 1.25, CARD = 0.84, CH = '0123456789- ', FRONT = 0.17, INK = '#3a3f8f';
const atlas = () => picture('logic_digits2', 1024, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 7; g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 112px "Arial Rounded MT Bold", ui-rounded, "Nunito", Arial, sans-serif'; const c = w / CH.length; [...CH].forEach((s, i) => { g.fillText(s, (i + 0.5) * c, h * 0.54); if (s !== ' ') g.strokeText(s, (i + 0.5) * c, h * 0.54); }); });
const caption = (s) => picture('logic_display_cap2' + s, 512, 64, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = 56; do g.font = `900 ${z}px "Arial Rounded MT Bold", ui-rounded, Arial, sans-serif`; while (g.measureText(s).width > w - 30 && --z > 14); g.fillText(s, w / 2, h * 0.54); });
const text = (v, n) => { v = clamp(Math.round(+v || 0), -(10 ** (n - 1) - 1), 10 ** n - 1); return v < 0 ? '-' + String(-v).padStart(n - 1, '0') : String(v).padStart(n, '0'); };
function setValue(g, value, k = 1) {
  const u = g.userData.counter, s = text(value, u.n), D = g.getObjectByName('digits'); if (k >= 0.5 && u.shown !== s) { u.shown = s; const uv = D.children[0].geometry.attributes.uv; [...s].forEach((ch, i) => { const c = CH.indexOf(ch), f = u.crop / 2; for (let j = 0; j < 6; j++) { const q = i * 6 + j; uv.setX(q, (c + 0.5 + (u.side[q] ? f : -f)) / CH.length); } }); uv.needsUpdate = true; }
  D.scale.y = k >= 1 ? 1 : Math.max(0.04, Math.abs(Math.cos(k * Math.PI)));
}
export default {
  id: 'logic_display', label: 'Number Display', family: 'Logic', size: [2.2, 1.9, 0.5],
  build({ value = 0, digits = 3, label, color = SKY } = {}) {
    const v = Math.round(value), n = clamp(Math.max(Math.round(digits), Math.min(6, String(v).length)), 1, 6), m = new Model(), blue = shine(color);
    const p = n === 1 ? 1.05 : Math.min(0.85, 1.86 / n), cw = p - 0.06, cy = label ? CY - 0.13 : CY, ch = label ? CARD - 0.14 : CARD;
    m.add(lathe([[0.36, 0], [0.36, 0.08], [0.13, 0.24, 0.1], [0.12, 0.72]], { seg: 14, fillet: 0.04, steps: 1, cos: 0.2 }), shine(YELLOW));
    const o = [[-1, 0.66, 0.2], [1, 0.66, 0.2], [1.1, CY, 0.4], [1, 1.86, 0.2], [0, 1.92, 0.6], [-1, 1.86, 0.2], [-1.1, CY, 0.4]];
    m.add(extrude(o, 0.32, { bevel: 0.09, bseg: 1, steps: 2 }), blue);
    const D = m.node('digits', [0, cy, 0]), pos = [];
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * p; pos.push(x); }
    const hh = Math.min(ch - 0.06, cw * 1.8), cell = Math.min(cw - 0.06, hh * 0.667), geos = pos.map((x) => panel(cell, hh).translate(x, 0, FRONT + 0.042).toNonIndexed());
    const mat = M(0xffffff, { tex: atlas(), glow: 0.25 }), O = { in: D, ao: false }; for (const q of geos) m.add(q, mat, O); // the digits come first in the mesh: setValue moves their UVs
    for (const x of pos) { const q = rbox(cw, ch, 0.08, 0.035, { seg: 1 }), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (CH.length - 0.5) / CH.length, 0.5); m.add(q, mat, { ...O, p: [x, -ch / 2, FRONT] }); }
    if (label) m.add(panel(1.7, 0.21), M(0xffffff, { tex: caption(String(label)), glow: 0.25 }), { p: [0, CY + 0.42, FRONT], ao: false, shadow: false });
    const g = m.done({ ao: 0.35 }), uv = D.children[0].geometry.attributes.uv; g.userData.counter = { n, shown: '', crop: clamp(cell / hh / (1024 / 12 / 128), 0.86, 1), side: Array.from({ length: n * 6 }, (_, i) => uv.getX(i) > 0.5) }; setValue(g, v); return g;
  },
  setValue,
  animate(g, t, { value = 0 } = {}) { const T = 1.6, i = Math.floor(t / T) % 4, k = (t % T) / 0.3; setValue(g, Math.round(value) + i, i === 0 && t < T ? 1 : Math.min(1, k)); },
  variants: [{ label: '42', opts: { value: 42 } }, { label: '7, one digit', opts: { value: 7, digits: 1 } }, { label: 'Four digits with a caption', opts: { value: 1980, digits: 4, label: 'TIME', color: 0x5fd24a } }, { label: 'Six digits', opts: { value: 123456, digits: 6 } }],
  hitbox: [{ type: 'box', size: [2.15, 1.25, 0.34], pos: [0, 0.65, 0], note: 'solid board' }, { type: 'cylinder', size: [0.14, 0.7], note: 'solid post' }, { type: 'cylinder', size: [0.36, 0.1], note: 'solid foot' }],
  notes: 'A plump board on a yellow post with one big white card for each digit. The cards flip when the number changes. It shows one to six digits, and a caption appears on top if you type one. All of it is solid.',
};
