// Scuffle Table: a quilted games table held up by two rival mascots, with a stool and an elbow pad for each player.
// The felt is flat at 0.86 m. opts.table: 'felt' (raspberry) | 'wood' (caramel leather) | 'night' (midnight blue).
import { Model, M, V3, TAU, paint, rbox, lathe, loft, skinGrid, pillow, circlePts, starPts, heartPts, ball, tube, THREE } from '../worldkit.js';
import { card, cardMat, softWood, plain, slot, flat, coin, starSprite, blob, VIOLET, MINT, IVORY, BRASS } from './_cards.js';

const W = 2, D = 1.2, TOP = 0.86, IN = [1.76, 0.94], CWI = 0.26, CHI = 0.35, LANE = [-0.6, -0.2, 0.2], DECK = 0.63, ROW = 0.265;
const CLOTH = { felt: 0xff3f88, wood: 0xffb060, night: 0x6078ff };

// quilting: soft diamond cushions with a stitched valley. 0.34 m tile, so it never changes size
const quilt = () => paint('cardquilt', 128, 128, 0.32, (g, w, h) => {
  const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = ((x + y) / 128) % 1, b = ((x - y) / 128 + 2) % 1, k = Math.min(a, 1 - a, b, 1 - b) * 2, v = Math.min(255, 168 + 92 * Math.min(1, Math.pow(k, 0.55) * 1.25)), i = (y * w + x) * 4; im.data[i] = Math.min(255, v + 14); im.data[i + 1] = v; im.data[i + 2] = v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0);
  g.strokeStyle = 'rgba(255,235,240,.75)'; g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([7, 9.0]); for (const o of [-128, 0, 128]) { g.beginPath(); g.moveTo(o, 0); g.lineTo(o + 128, 128); g.moveTo(o + 128, 0); g.lineTo(o, 128); g.stroke(); } });
// wooden rail swept round a rounded rectangle; grain runs along it
function rail(w, d, r, sec) {
  const st = []; [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]].forEach(([sx, sz, q]) => { for (let i = 0; i <= 5; i++) { const a = -q * Math.PI / 2 + Math.PI / 2 - i / 5 * Math.PI / 2 + Math.PI / 2 - Math.PI / 2; st.push([sx * (w / 2 - r), sz * (d / 2 - r), q, i]); } });
  const P = st.map(([x, z, q, i]) => { const a = q * Math.PI / 2 + i / 5 * Math.PI / 2; return [x, z, Math.sin(a), Math.cos(a)]; }); P.push(P[0]);
  return skinGrid(sec.length, P.length - 1, (u, v) => { const [x, z, nx, nz] = P[Math.round(v * (P.length - 1))], s = sec[Math.round(u * sec.length) % sec.length]; return V3(x + nx * (r + s[0]), s[1], z + nz * (r + s[0])); });
}

export default {
  id: 'card_table', label: 'Scuffle Table', family: 'Cards, arcade, stealth and crafting', size: [2, 1, 2.6],
  build(opts = {}) {
    const m = new Model(), wood = softWood(), calm = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 0.5); return g; }, toy = cardMat(), cloth = M(CLOTH[opts.table] ?? CLOTH.felt, { tex: quilt() });
    const add = (g, tone, o = {}) => m.add(plain(g), toy, { tone, ...o });
    // ---- the top
    const top = new THREE.PlaneGeometry(IN[0], IN[1], 6, 3).rotateX(-Math.PI / 2), u = top.attributes.uv, p = top.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i), -p.getZ(i));
    m.add(top, cloth, { p: [0, TOP, 0], ao: false });
    m.add(new THREE.BoxGeometry(1.84, 0.1, 1.04).translate(0, 0.05, 0), wood, { p: [0, TOP - 0.16, 0], tone: 0xf0cfae });
    const sec = [[-0.125, -0.02], [-0.115, 0.018], [-0.085, 0.034], [-0.03, 0.034], [0, 0.015], [0.012, -0.03], [0.008, -0.09], [-0.03, -0.125], [-0.09, -0.125], [-0.125, -0.09]].map(([x, y]) => [x, TOP + y]);
    m.add(rail(W - 0.02, D - 0.02, 0.13, sec), wood);
    // corner pods with token cups
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const q = [sx * 0.88, 0, sz * 0.485];
      m.add(calm(lathe([[0, TOP - 0.2, 0], [0.07, TOP - 0.2, 0], [0.155, TOP - 0.1], [0.165, TOP + 0.02], [0.145, TOP + 0.058], [0.112, TOP + 0.058]], { seg: 13, fillet: 0.022, steps: 1 })), wood, { p: q });
      add(lathe([[0.12, TOP + 0.05], [0.118, TOP + 0.068, 0], [0.1, TOP + 0.066, 0], [0.085, TOP + 0.01, 0], [0, TOP]], { seg: 14, fillet: 0 }), BRASS, { p: q });
      const mine = sz > 0 ? VIOLET : MINT; for (let i = 0; i < 3; i++) { const a = i * 2.2 + sx + sz * 2, up = i === 2; add(lathe([[0.048, 0], [0.048, 0.022], [0.036, 0.034], [0, 0.034]], { seg: 8, fillet: 0 }), [mine, IVORY, mine][i], { p: [q[0] + (up ? 0 : Math.sin(a) * 0.04), TOP + 0.025 + (up ? 0.045 : i * 0.012), q[2] + (up ? 0 : Math.cos(a) * 0.04)], r: [Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35] }); }
    }
    // ---- each player's side: elbow pad, painted slots, deck, stool. The far side is the same thing turned half round
    for (const s of [1, -1]) {
      const mine = s > 0 ? VIOLET : MINT, R = s > 0 ? 0 : Math.PI, at = (x, y, z) => [x * s, y, z * s];
      add(pillow(1.16, 0.075, 0.15, 0.035, 0.018, 3), mine, { p: at(0, TOP + 0.005, 0.545), r: [0, R, 0] });
      for (const x of [-0.42, 0.42]) add(new THREE.CylinderGeometry(0.062, 0.062, 0.055, 12, 1).rotateZ(Math.PI / 2).scale(1, 0.85, 1.42).translate(0, 0.042, 0), IVORY, { p: at(x, TOP - 0.003, 0.545) });
      for (const x of LANE) add(slot(CWI + 0.07, CHI + 0.045), IVORY, { p: at(x, TOP + 0.006, ROW), ao: false });
      add(slot(CWI + 0.07, CHI + 0.045), BRASS, { p: at(DECK, TOP + 0.006, ROW), ao: false });
      // deck: a leaning pile, heart backs up
      for (let i = 0; i < 3; i++) m.add(card('leaf', CWI, CHI, 0.042, { steps: 1, bseg: 1 }), toy, { p: at(DECK + Math.sin(i * 2.4) * 0.008, TOP + 0.024 + i * 0.041, ROW + Math.cos(i * 3) * 0.006), r: [Math.PI / 2, R + Math.sin(i * 5 + s) * 0.07, 0] });
      // one card lying face up, one empty slot marked with this player's sign
      m.add(card(s > 0 ? 'leaf' : 'cloud', CWI, CHI, 0.032), toy, { p: at(s > 0 ? LANE[0] : LANE[2], TOP + 0.022, ROW), r: [-Math.PI / 2, R + 0.05 * s, 0] });
      const sign = s > 0 ? starPts(0.085, 0.047) : heartPts(0.16); add(flat(sign), 0xffb3cc, { p: at(s > 0 ? LANE[1] : LANE[1], TOP + 0.006, ROW), r: [0, R, 0], ao: false });
      // stool
      m.add(calm(lathe([[0.19, 0], [0.215, 0.05], [0.12, 0.1], [0.062, 0.18], [0.085, 0.27], [0.07, 0.34], [0.2, 0.395], [0.215, 0.42]], { seg: 14, fillet: 0.025, steps: 1 })), wood, { p: [0, 0, s] });
      add(lathe([[0.2, 0.4], [0.245, 0.425], [0.262, 0.465], [0.23, 0.505], [0.12, 0.522], [0, 0.505]], { seg: 16, fillet: 0.03, steps: 1 }), mine, { p: [0, 0, s] });
      add(lathe([[0.205, 0.385], [0.245, 0.395], [0.245, 0.42], [0.205, 0.43]], { seg: 16, fillet: 0 }), IVORY, { p: [0, 0, s] }); add(ball(0.045, 8, 4, 1, 0.5, 1), IVORY, { p: [0, 0.51, s] });
    }
    // ---- trestle: the two rivals stand on long feet and hold the table up
    m.add(rbox(1.2, 0.1, 0.16, 0.035, { seg: 1 }), wood, { p: [0, 0.03, 0], tone: 0xf0cfae });
    for (const s of [-1, 1]) {
      m.add(loft([[0, 0.17, 0.4, 0, 5], [0.045, 0.19, 0.42, 0, 5], [0.09, 0.18, 0.4, 0, 5], [0.12, 0.14, 0.3, 0, 4]], { seg: 14, rings: 3, capA: false }), wood, { p: [s * 0.6, 0, 0] });
      m.add(calm(lathe([[0, 0.6], [0.09, 0.6], [0.11, 0.64], [0.2, 0.69], [0.2, 0.72]], { seg: 12, fillet: 0 })), wood, { p: [s * 0.6, 0, 0], tone: 0xf0cfae });
      const yaw = -s * 0.5, S = new THREE.Matrix4().compose(V3(s * 0.6, 0.115, 0.0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), V3(1, 1, 1));
      const on = (g, tone, { p = [0, 0, 0], r = [0, 0, 0], ...o } = {}) => { const q = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(S.clone().multiply(new THREE.Matrix4().compose(V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), V3(1, 1, 1)))); add(q, tone, { shade: 1.5, ...o }); };
      if (s < 0) starSprite(on, 0.31); else { blob(on, 0.54, { sprout: false, r: 0.265 }); for (const e of [-1, 1]) on(tube([[e * 0.2, 0.2, 0.05], [e * 0.32, 0.27, 0.05], [e * 0.29, 0.45, 0.02]], (v) => 0.052 + v * 0.018, (v) => 0.052 + v * 0.018, { seg: 7, rings: 4 }), MINT); }
    }
    // ---- in play: two standing cards that hop at each other, and the coin that decides who starts
    const stand = (name, kind, tone, x, z, yaw) => { const n = m.node(name, [x, TOP, z], null, [0, yaw, 0]), o = { in: n, ao: false }; add(rbox(0.25, 0.055, 0.15, 0.022, { seg: 1 }), tone, { ...o, p: [0, 0.006, 0] }); m.add(card(kind, 0.32, 0.45, 0.045, { bseg: 2, steps: 3 }), toy, { ...o, p: [0, 0.03 + 0.225, -0.01], r: [-0.03, 0, 0] }); };
    stand('cardA', 'blob', VIOLET, LANE[2], ROW, Math.PI - 0.3); stand('cardB', 'star', MINT, LANE[2] * -1 + 0.0, -ROW, -0.12);
    add(flat(circlePts(0.082, 18)), 0xffb3cc, { p: [0, TOP + 0.005, 0], ao: false }); coin((g, tone, o) => add(g, tone, o), { in: m.node('coin', [0, TOP + 0.026, 0]), ao: false }, 0.082);
    return m.done();
  },
  animate(g, t) {
    const T = 3.2, k = (t % T) / T, n = (s) => g.getObjectByName(s);
    // hop: crouch, jump, squash on landing
    const hop = (o, q, y0, h, z0, dz) => { const d = q < 0 || q > 0.3 ? -1 : q / 0.3; let y = 0, s = 1, f = 0; if (d >= 0) { if (d < 0.2) s = 1 - 0.14 * Math.sin(d / 0.2 * Math.PI); else if (d < 0.75) { const u = (d - 0.2) / 0.55; y = 4 * u * (1 - u) * h; s = 1 + 0.1 * Math.sin(u * TAU / 2); f = Math.sin(u * Math.PI); } else s = 1 - 0.16 * Math.sin((d - 0.75) / 0.25 * Math.PI) * (1 - (d - 0.75) * 2); } o.position.y = y0 + y; o.position.z = z0 + dz * f; o.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); o.rotation.x = f * 0.2; };
    hop(n('cardA'), k, TOP, 0.16, ROW, -0.05); hop(n('cardB'), k - 0.22, TOP, 0.16, -ROW, 0.05);
    const c = n('coin'), u = (k - 0.58) / 0.34, on = u > 0 && u < 1; c.position.y = TOP + 0.026 + (on ? 4 * u * (1 - u) * 0.42 : 0); c.rotation.x = on ? u * TAU * 2 : 0;
  },
  variants: [{ label: 'Raspberry felt', opts: { table: 'felt' } }, { label: 'Caramel', opts: { table: 'wood' } }, { label: 'Midnight', opts: { table: 'night' } }],
  hitbox: [
    { type: 'box', size: [W, 0.16, D], pos: [0, TOP - 0.16, 0], note: 'table top, flat at 0.86 m' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.6, 0.58, 0.5], pos: [s * 0.6, 0.12, 0], note: 'mascot leg' })),
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.38, 0.12, 0.84], pos: [s * 0.6, 0, 0], note: 'wooden foot' })),
    ...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.25, 0.51], pos: [0, 0, s], note: 'stool, stand on it' })),
  ],
  notes: 'A chunky games table with a quilted raspberry top, held up by two rivals who glare at each other: the Star Sprite and the Blob, the same characters you see on the cards. The violet stool and elbow pad belong to one player and the mint ones to the other, each with three lanes and a deck. The two standing cards hop at each other and a coin flips to see who starts. The top, the two mascots and both stools are solid, and the top is flat at the old height.',
};
