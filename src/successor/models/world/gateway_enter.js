// Travel Zone: an arch made of one endless strip of giant tickets, folded zigzag like a paper fan, with a curtain of stars and a paper plane on top.
// Nodes: 'stars0..2' (strands of the curtain, swing about x), 'plane' (bobs on its wire). A deep zone gets one arch every 2.4 m.
import { M, THREE, TAU, mix, clamp, spread, rbox, ball, tube, extrude, V3 } from '../worldkit.js';
import { Kit, CREAM, CREAM2, PLUM, PLUM2, PLUMLITE, MINT, MINT2, BRASS, SLEEPY, card, toy, veil, sheet, star, flatUp, ticketPts } from './_travel.js';

const SIZE = [4, 3, 2], FOOT = 0.3, FOLD = 0.115, TH = 0.17;
const dims = (o = {}) => { const [w, h, d] = o.size || SIZE, hw = clamp(w * 0.09, 0.2, 0.32); return { w, h, d, hw, rc: Math.min(1.05, w / 2 - hw, h * 0.4), arches: Math.max(1, Math.round(d / 2.4)) }; };
// centre line of the strip, left foot to right foot: distance s -> point and outward normal
function line({ w, h, hw, rc }) {
  const X = w / 2 - hw, Y = h - hw, up = Y - rc - FOOT, arc = rc * Math.PI / 2, top = 2 * (X - rc), len = 2 * (up + arc) + top;
  const half = (s) => { if (s <= up) return [-X, FOOT + s, -1, 0]; s -= up; if (s <= arc) { const a = s / rc; return [-X + rc - Math.cos(a) * rc, Y - rc + Math.sin(a) * rc, -Math.cos(a), Math.sin(a)]; } return [-X + rc + s - arc, Y, 0, 1]; };
  return { len, at: (s) => { if (s <= len / 2) return half(s); const q = half(len - s); return [-q[0], q[1], -q[2], q[3]]; } };
}
const innerTop = ({ w, h, hw, rc }, x) => { const X = w / 2 - 2 * hw, r = Math.max(0.05, rc - hw), k = Math.max(0, Math.abs(x) - (X - r)); return h - 2 * hw - r + Math.sqrt(Math.max(0, r * r - k * k)); };

function planeGeo() { // folded paper dart, nose to +z, about 1.1 m long
  const wing = (s) => { const g = flatUp(extrude([[0, -0.55, 0.01], [0.5, 0.42, 0.03], [0.05, 0.5, 0.01]].map(([x, y, r]) => [x * s, y, r])[s > 0 ? 'slice' : 'reverse'](), 0.05, { bevel: 0.015, bseg: 1, steps: 1 })); return g.rotateZ(s * 0.24); };
  const keel = extrude([[-0.52, 0, 0.01], [0.5, 0, 0.01], [0.42, -0.24, 0.02]], 0.05, { bevel: 0.015, bseg: 1, steps: 1 }); keel.rotateY(Math.PI / 2);
  return { wings: [wing(-1), wing(1)], keel };
}

export function pose(g, t, asleep = false) {
  const k = asleep ? 0.3 : 1; for (let i = 0; i < 3; i++) { const n = g.getObjectByName('stars' + i); if (n) { n.rotation.x = Math.sin(t * TAU / 4 + i * 2.1) * 0.09 * k; n.rotation.z = Math.sin(t * TAU / 8 + i * 1.7) * 0.015 * k; } }
  const p = g.getObjectByName('plane'); if (p) { p.position.y = p.userData.y + Math.sin(t * TAU / 4) * 0.05 * k; p.rotation.set(-0.16 + Math.sin(t * TAU / 4 + 1) * 0.08 * k, 0.9 + Math.sin(t * TAU / 8) * 0.12 * k, Math.sin(t * TAU / 8 + 0.6) * 0.16 * k); }
}

export default {
  id: 'gateway_enter', label: 'Travel Zone', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const D = dims(opts), { w, h, d, hw, arches } = D, m = new Kit(), P = card(), T = toy(), off = !!opts.asleep, L = line(D);
    let n = Math.round(L.len / 0.52); if (n % 2 === 0) n++; const pitch = L.len / n;
    const swing = [0, 1, 2].map((i) => m.node('stars' + i, [0, h - 2 * hw + 0.05, 0]));
    for (const { x: z, i: a } of spread(d, d / arches)) {
      // the strip: every ticket spans one fold
      for (let i = 0; i < n; i++) {
        const A = L.at(i * pitch), B = L.at((i + 1) * pitch), s = i % 2 ? 1 : -1, c = Math.abs(i - (n - 1) / 2), tone = [PLUM, CREAM, MINT, CREAM][c % 4];
        const fold = (g) => { const p = g.attributes.position; for (let j = 0; j < p.count; j++) { const t = p.getY(j) / pitch, u = p.getX(j); p.setXYZ(j, mix(A[0], B[0], t) - u * mix(A[2], B[2], t) * -1, mix(A[1], B[1], t) + u * mix(A[3], B[3], t), p.getZ(j) + z + s * mix(-FOLD, FOLD, t)); } return g; };
        const flip = (g) => { const p = g.attributes.position; for (let j = 0; j < p.count; j += 3) for (const at of Object.values(g.attributes)) for (let k = 0; k < at.itemSize; k++) { const x = (j + 1) * at.itemSize + k, y = (j + 2) * at.itemSize + k, q = at.array[x]; at.array[x] = at.array[y]; at.array[y] = q; } g.computeVertexNormals(); return g; };
        const put = (g, tn) => m.add(flip(fold(g.index ? g.toNonIndexed() : g)), P, { tone: tn, shade: i % 2 ? 1.14 : 1 });
        put(extrude(ticketPts(hw, pitch, 0.09, 0.006, 2), TH, { bevel: 0.035, round: 0, bseg: 1 }), tone);
        const mark = tone === CREAM ? PLUMLITE : CREAM; // a star on every coloured ticket, a printed bar on the cream ones
        const em = tone === CREAM ? extrude([[-hw * 0.5, -0.045], [hw * 0.5, -0.045], [hw * 0.5, 0.045], [-hw * 0.5, 0.045]], TH + 0.05, { bevel: 0.015, round: 0.03, steps: 1, bseg: 1 }) : star(0.16, TH + 0.05, { round: 0 });
        em.translate(0, pitch / 2, 0); put(em, mark);
      }
      // feet: a slotted plum block the strip comes out of
      for (const s of [-1, 1]) { const x = s * (w / 2 - hw);
        m.add(rbox(hw * 2 + 0.14, 0.26, 0.82, 0.07), T, { p: [x, 0, z], tone: PLUM }); m.add(rbox(hw * 2 + 0.02, 0.12, 0.64, 0.045), T, { p: [x, 0.23, z], tone: CREAM });
        for (const f of [-1, 1]) m.add(ball(0.06, 8, 5, 1, 1, 0.6), T, { p: [x, 0.13, z + f * 0.41], tone: BRASS }); }
    }
    // floor: the whole zone as one flat ticket
    const mw = w - 4 * hw - 0.2, ml = d; const mat = (hx, hz, y, t, tone, bite) => m.add(flatUp(extrude(ticketPts(hx, hz * 2, bite, 0, 4).map(([x, v]) => [x, v - hz]), t, { bevel: Math.min(0.02, t / 3), round: 0, bseg: 1 })), P, { p: [0, y, 0], tone });
    if (mw > 0.4) { mat(mw / 2, ml / 2, 0.03, 0.06, CREAM, 0.22); mat(mw / 2 - 0.13, ml / 2 - 0.13, 0.055, 0.045, off ? SLEEPY : PLUM, 0.2);
      for (const { x } of spread(ml - 0.5, 1.5)) m.add(flatUp(star(Math.min(0.42, mw * 0.24), 0.05)), P, { p: [0, 0.08, x], tone: CREAM }); }
    // curtain
    const inW = w - 4 * hw, R = off ? 0.1 : 0.13;
    for (const { i, x } of spread(inW - 0.16, 0.36, 2)) {
      const top = innerTop(D, x), e = Math.abs(x) / (inW / 2), len = mix(0.62, 1.5, e ** 1.5) * Math.min(1, h / 3) * (i % 2 ? 1 : 0.84), y0 = top - (h - 2 * hw + 0.05), node = swing[i % 3], k = Math.max(2, Math.round(len / 0.34));
      m.add(tube([[x, y0 + 0.06, 0], [x, y0 - len / 2, 0], [x, y0 - len, 0]], 0.016, 0.016, { seg: 4, rings: 2 }), T, { in: node, tone: CREAM2, ao: false });
      for (let j = 1; j <= k; j++) { const y = y0 - j / k * len, last = j === k; if (last || j % 2 === 0) m.add(star(last ? R * 1.35 : R, 0.07, { round: 0 }), T, { in: node, p: [x, y, 0], r: [0, 0, (i + j) * 0.7], tone: off ? SLEEPY : last ? BRASS : MINT, ao: false }); else m.add(ball(0.06, 7, 5), T, { in: node, p: [x, y, 0], tone: off ? CREAM2 : PLUMLITE, ao: false }); }
    }
    if (!off) { const o = [[-inW / 2, 0.09]]; for (let i = 0; i <= 18; i++) { const x = mix(-1, 1, i / 18) * inW / 2; o.push([x, innerTop(D, x)]); } o.push([inW / 2, 0.09]); m.add(sheet(o.reverse(), inW, h - 2 * hw), M(0xffffff, { tex: veil(), kind: 'glow', opacity: 0.5, side: THREE.DoubleSide }), { ao: false, shadow: false }); }
    // paper plane on a wire
    const wire = m.root, pl = m.node('plane', [0, h + 0.42, 0]); pl.userData.y = h + 0.42; const pg = planeGeo();
    m.add(tube([[0, h - 0.06, 0], [0.05, h + 0.14, 0], [0, h + 0.36, 0]], 0.03, 0.03, { seg: 6, rings: 6 }), T, { in: wire, tone: BRASS });
    pg.wings.forEach((g, i) => m.add(g, P, { in: pl, tone: i ? CREAM : 0xffffff, ao: false })); m.add(pg.keel, P, { in: pl, tone: PLUM, ao: false });
    const g = m.done({ ao: 0.45 }); pose(g, 0, off); return g;
  },
  pose,
  animate(g, t, opts = {}) { pose(g, t, !!opts.asleep); },
  variants: [{ label: 'Asleep (waiting for its signal)', opts: { asleep: true } }, { label: 'Small', opts: { size: [2.4, 2.8, 1.2] } }, { label: 'Wide', opts: { size: [7, 3.4, 2] } }, { label: 'Long tunnel', opts: { size: [4, 3, 6] } }],
  hitbox: (opts = {}) => { const D = dims(opts), { w, h, d, hw, rc } = D, out = [], q = rc - hw * 0.7, c = rc * Math.PI / 4 + 0.1; for (const { x: z } of spread(d, d / D.arches)) {
    for (const s of [-1, 1]) { out.push({ type: 'box', size: [2 * hw + 0.1, 0.35, 0.82], pos: [s * (w / 2 - hw), 0, z], note: 'foot' }, { type: 'box', size: [2 * hw, h - hw - rc - 0.3, 0.42], pos: [s * (w / 2 - hw), 0.35, z], note: 'post' });
      for (const a of [Math.PI / 8, Math.PI * 3 / 8]) { const R = rc - hw, y = h - hw - rc + Math.sin(a) * R, x = w / 2 - hw - rc + Math.cos(a) * R; out.push({ type: 'box', size: [rc * 0.86, 2 * hw, 0.42], pos: [s * x, y, z], rot: [0, 0, s * (a - Math.PI / 2)], note: 'curve' }); } }
    out.push({ type: 'box', size: [Math.max(0.3, w - 2 * rc - 2 * hw + 0.1), 2 * hw, 0.42], pos: [0, h - 2 * hw, z], note: 'top of the arch, stand on it' }); }
    out.push({ type: 'box', size: [w - 4 * hw, h - 2 * hw, d], pos: [0, 0, 0], sensor: true, note: 'walk in to travel' }); return out; },
  notes: 'One endless strip of giant tickets, folded zigzag into an arch, with a curtain of hanging stars and a paper plane bobbing on a wire. The strands swing and the light behind them shows that it works; without its signal the light is out and the stars are pale. The posts and the top are solid, the rest is open. Bigger zones get more tickets and more strands, and a long one becomes a tunnel of arches.',
};
