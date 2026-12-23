// Seller: a merchant's barrow with a big balance scale: goods on one pan, coins on the other. Moving nodes: 'beam' (tips about z at the
// top of the column), 'panL' and 'panR' (hang from the beam ends, always level).
import { Model, THREE, M, C, V3, TAU, mix, rng, rbox, lathe, tube, ball, ring, extrude, warp, paint, smooth } from '../worldkit.js';
import { wood, toy, metal, cloth, W, GOLD, slat, cbox, turned, bigCoin, hoop, coin, coinStack, fruit, crate, sack } from './_market.js';

const BLUE = 0x3fa4ff, BLUE2 = 0x6cc0ff, CREAM = 0xffeec2, BRASS = 0xf0b040;
const PIVOT = [0, 2.42, -0.06], ARM = 0.93, DROP = 0.86, MAT = [0, 0, 1.9], MR = 1.37;

const braid = () => paint('seller_braid', 128, 64, [0.32, 1], (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; for (let i = -1; i < 5; i++) { g.strokeStyle = 'rgba(70,40,110,0.22)'; g.lineWidth = 7; g.beginPath(); g.moveTo(i * 32, -4); g.lineTo(i * 32 + 32, h + 4); g.stroke(); } });
// round braided rug with a petal edge: fat coils from the outside in, [colour, inner radius]
function rug(coils) {
  const pos = [], uv = [], col = [], idx = [], seg = 42, k = new THREE.Color(); let row = 0, r0 = MR;
  coils.forEach(([c, r1], i) => { const w = r0 - r1; [[r0, 0.012], [r0 - w * 0.25, 0.055], [r0 - w * 0.75, 0.055], [r1, 0.012]].forEach(([r, y], j) => { if (i && !j) y = 0.0125; k.set(c); for (let a = 0; a <= seg; a++) { const t = a / seg * TAU, q0 = i ? r : r * (1 - 0.055 * (1 - j / 3) * (1 - Math.abs(Math.sin(t * 7)))); pos.push(Math.sin(t) * q0, y, Math.cos(t) * q0); uv.push(a / seg * Math.round(TAU * r1 / 0.32) * 0.32, (i % 2 ? 1 : -1) * j * 0.33); col.push(k.r, k.g, k.b); if (j && a < seg) { const q = row * (seg + 1) + a, p = q - seg - 1; idx.push(p, p + 1, q + 1, p, q + 1, q); } } row++; }); r0 = r1; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return smooth(g, 0.2);
}
// shoe print, toe towards -Z, left (s = -1) or right: a sole and a heel, lying flat
function print(s) {
  const sole = [[-0.1, -0.02], [0.09, -0.02], [0.15, 0.14], [0.155, 0.3], [0.09, 0.43], [-0.02, 0.45], [-0.12, 0.36], [-0.14, 0.18]], heel = [[-0.1, -0.09], [-0.1, -0.2], [-0.05, -0.27], [0.05, -0.27], [0.1, -0.2], [0.1, -0.09]];
  return [sole, heel.reverse()].map((o) => { o = o.map(([x, y]) => [-s * x, y, 0]); if (THREE.ShapeUtils.area(o.map(([x, y]) => new THREE.Vector2(x, y))) < 0) o.reverse(); return extrude(o.map(([x, y]) => [x, y, 0.05]), 0.03, { bevel: 0.01, bseg: 1, steps: 1 }).rotateX(-Math.PI / 2); });
}
function wheel(m, x, y, z, r) { // spoked cartwheel facing +-Z
  const T = wood();
  m.add(hoop(r - 0.12, r - 0.012, 0.12, 22), T, { p: [x, y, z], tone: W.honey });
  m.add(ring(0, r - 0.02, r - 0.02, 0.03, 0.05, { seg: 4, rings: 20, n: 14 }), toy(), { p: [x, y, z], r: [Math.PI / 2, 0, 0], tone: 0xff6a5a });
  for (let i = 0; i < 4; i++) m.add(slat(r * 1.8, 0.095, 0.055, 'x', i, 0.018), T, { p: [x, y, z], r: [0, 0, i * Math.PI / 4 + 0.2], tone: W.pale });
  const s = Math.sign(z); m.add(lathe([[0.13, -0.05], [0.13, 0.04], [0.09, 0.075], [0.05, 0.1], [0, 0.105]], { seg: 10, fillet: 0.015, steps: 1 }).rotateX(Math.PI / 2 * s), metal(), { p: [x, y, z], tone: BRASS });
}

export default {
  id: 'md_seller', label: 'Seller', family: 'Signs and shops', size: [3.2, 2.9, 4.2],
  build() {
    const m = new Model(), wd = wood(), ty = toy(), mt = metal(), lean = (v) => { const k = 1 + 0.12 * (v.y - 0.25); v.x *= k; v.z *= k; v.y += 0.03 * (v.x / 1.2) ** 2; };
    // ---- barrow body: two fat painted boards, flared, with a cream rail and a plank deck
    m.add(warp(rbox(2.04, 0.3, 0.84, 0.05, { seg: 1 }), lean, 0.75), ty, { p: [0, 0.4, 0], tone: BLUE, shade: 1.15 }); m.add(warp(rbox(2.2, 0.3, 0.92, 0.05, { seg: 1 }), lean, 0.75), ty, { p: [0, 0.69, 0], tone: BLUE2, shade: 1.15 });
    for (const s of [-1, 1]) { m.add(cbox(2.44, 0.14, 0.13, 0.035), wd, { p: [0, 0.99, s * 0.455], tone: W.pale }); m.add(cbox(0.13, 0.145, 0.82, 0.035), wd, { p: [s * 1.16, 0.988, 0], tone: W.pale }); }
    m.add(cbox(2.26, 0.06, 0.84, 0.02), wd, { p: [0, 0.98, 0], tone: W.honey });
    m.add(cbox(1.9, 0.1, 0.7, 0.03), wd, { p: [0, 0.33, 0], tone: W.mid });
    // wheels, axle, prop legs, handles
    for (const s of [-1, 1]) {
      wheel(m, -0.48, 0.58, s * 0.575, 0.58);
      m.add(lathe([[0.08, 0], [0.11, 0.04], [0.07, 0.12], [0.1, 0.24], [0.085, 0.4]].map((p) => [...p, 0]), { seg: 9, fillet: 0, cos: 0 }), wd, { p: [0.86, 0, s * 0.32], tone: W.honey });
      m.add(tube([[0.95, 0.6, s * 0.36], [1.25, 0.68, s * 0.37], [1.45, 0.84, s * 0.37], [1.62, 0.9, s * 0.37]], 0.042, 0.042, { seg: 7, rings: 7 }), wd, { tone: W.mid });
      m.add(tube([[1.46, 0.848, s * 0.37], [1.56, 0.886, s * 0.37], [1.66, 0.9, s * 0.37]], 0.056, 0.056, { seg: 7, rings: 3 }), ty, { tone: 0xff6a5a });
    }
    // ---- cash drawer, open and brimming
    m.add(cbox(0.86, 0.38, 0.08, 0.03), wd, { p: [0.55, 0.545, 0.455], tone: W.mid });
    const at = (x, y, z) => [0.55 + x, 0.585 + y, 0.5 + z];
    m.add(cbox(0.78, 0.31, 0.08, 0.035), wd, { p: at(0, 0, 0.27), tone: W.pale }); for (const s of [-1, 1]) m.add(cbox(0.06, 0.22, 0.5, 0.02), wd, { p: at(s * 0.32, 0.03, 0.02), tone: W.honey });
    m.add(cbox(0.6, 0.12, 0.5, 0.03), mt, { p: at(0, 0.03, 0), tone: GOLD });
    m.add(ball(0.06, 9, 6), mt, { p: at(0, 0.15, 0.335), tone: 0xff6a5a });
    { const R = rng(4); for (let i = 0; i < 7; i++) m.add(coin(0.13, 0.055), mt, { p: at(-0.2 + (i % 3) * 0.2 + (i > 5 ? 0.08 : 0), 0.15 + R() * 0.04 + (i > 5 ? 0.07 : 0), 0.14 - (Math.floor(i / 3) % 2) * 0.15), r: [0.35 + R() * 0.6, R() * 6, 0], tone: i % 3 ? GOLD : 0xffdc68 }); }
    // ---- the balance: turned column, coin crest, swan beam
    m.add(lathe([[0, 0], [0.3, 0], [0.3, 0.07], [0.2, 0.12], [0.11, 0.2], [0.13, 0.3], [0.095, 0.42], [0.08, 1.2], [0.11, 1.26], [0.11, 1.32], [0.06, 1.38], [0, 1.4]], { seg: 14, steps: 1, fillet: 0, cos: 0.4 }), mt, { p: [0, 1.03, -0.06], tone: BRASS });
    m.add(lathe([[0.32, 0], [0.36, 0], [0.36, 0.06], [0.3, 0.06]], { seg: 14, fillet: 0.02, steps: 1 }), wd, { p: [0, 1.035, -0.06], tone: W.mid });
    const bm = m.node('beam', PIVOT), B = { in: bm };
    for (const s of [-1, 1]) {
      m.add(tube([[0, 0.02, 0], [s * 0.3, 0.13, 0], [s * 0.62, 0.1, 0], [s * 0.86, 0.02, 0], [s * 1.0, 0.05, 0], [s * 1.0, 0.16, 0], [s * 0.91, 0.17, 0]], (v) => mix(0.05, 0.04, v), (v) => mix(0.1, 0.035, Math.min(1, v * 1.15)), { seg: 7, rings: 15 }), mt, { ...B, tone: BRASS });
      m.add(ball(0.055, 8, 6), mt, { ...B, p: [s * ARM, -0.0, 0], tone: 0xffd070 });
    }
    m.add(hoop(0.235, 0.33, 0.2, 22), mt, { ...B, p: [0, 0.19, 0], tone: BLUE, shade: 1.25 }); bigCoin(m, { ...B, p: [0, 0.19, 0] }, 0.25, 0.17, { seg: 18, mat: mt });
    for (const [n, s] of [['panL', -1], ['panR', 1]]) {
      const p = m.node(n, [PIVOT[0] + s * ARM, PIVOT[1], PIVOT[2]]), P = { in: p };
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + Math.PI / 3; m.add(tube([[0, -0.04, 0], [Math.sin(a) * 0.38, -DROP + 0.05, Math.cos(a) * 0.4]], 0.021, 0.021, { seg: 4, rings: 1, caps: false }), mt, { ...P, tone: 0xffd070 }); }
      m.add(lathe([[0, -0.09], [0.22, -0.08, 0], [0.4, 0, 0], [0.47, 0.05, 0], [0.47, 0.085, 0], [0.41, 0.075, 0], [0.22, -0.02, 0], [0, -0.04]], { seg: 18, fillet: 0, cos: 0.2 }), mt, { ...P, p: [0, -DROP, 0], tone: BRASS });
    }
    const L = m.root.getObjectByName('panL'), Rn = m.root.getObjectByName('panR');
    sack(m, 0.33, 0.74, 0xffd79a, { in: L, p: [0, -DROP - 0.04, -0.03], shade: 1.15 }, { tie: 0xff5a6a, patch: BLUE2 });
    { const st = [[-0.2, 0.12, 3], [0.21, 0.1, 4], [0.03, -0.2, 6], [0, 0.24, 2], [-0.22, -0.13, 4]], R = rng(9); for (const [x, z, n] of st) coinStack(m, n, 0.125, 0.06, { in: Rn, p: [x, -DROP - 0.04, z], r: [0, R() * 6, 0] }, n + x); }
    // ---- goods already bought: a crate of turnips on the ground, apples on the deck
    crate(m, 0.5, 0.44, 0.44, { p: [-1.35, 0, 0.16], r: [0, 0.18, 0], seed: 6 });
    for (const [i, x, z] of [[0, -0.11, 0.09], [1, 0.12, 0.05], [2, -0.02, -0.11]]) fruit(m, 'turnip', 0.125, { p: [-1.35 + x, 0.47 + (i % 2) * 0.02, 0.16 + z], r: [0.4 - i * 0.3, i * 2, 0.3 - i * 0.3] });
    fruit(m, 'apple', 0.12, { p: [0.72, 1.14, 0.18], r: [0.2, 0.5, 0.2] }); fruit(m, 'pear', 0.11, { p: [0.98, 1.13, 0.05], r: [0, 1, 0] }); fruit(m, 'orange', 0.115, { p: [-0.74, 1.15, 0.2], r: [0, 2, 0] });
    // ---- the rug: stand here to sell
    const M2 = M(0xffffff, { tex: braid() });
    m.add(rug([[BLUE, 1.14], [CREAM, 1.04], [BLUE2, 0.72], [CREAM, 0.63]]), M2, { p: MAT, ao: false, shade: 1.12 });
    m.add(lathe([[0.64, 0.01], [0.6, 0.05], [0, 0.05]].map((p) => [...p, 0]), { seg: 28, fillet: 0, cos: 0.2 }), M2, { p: MAT, ao: false, tone: 0xffd45a, shade: 1.1 });
    for (const s of [-1, 1]) for (const g of print(s)) m.add(g, M2, { p: [s * 0.2, 0.056, MAT[2] + 0.08], r: [0, -s * 0.1, 0], ao: false, tone: 0xe8742c, shade: 1.1 });
    return m.done({ ao: 0.5 });
  },
  animate(g, t) {
    const b = g.getObjectByName('beam'), a = 0.05 + 0.075 * Math.sin(t * TAU / 4); if (!b) return; b.rotation.z = a;
    for (const [n, s] of [['panL', -1], ['panR', 1]]) { const p = g.getObjectByName(n); p.position.set(PIVOT[0] + s * ARM * Math.cos(a), PIVOT[1] + s * ARM * Math.sin(a), PIVOT[2]); p.rotation.z = 0.035 * Math.sin(t * TAU / 2 + s); }
  },
  hitbox: [
    { type: 'box', size: [2.46, 1.12, 1.2], pos: [0, 0, 0], note: 'solid barrow, can be stood on' },
    { type: 'box', size: [0.56, 0.6, 0.5], pos: [-1.37, 0, 0.16], note: 'crate' },
    { type: 'box', size: [0.44, 0.35, 0.86], pos: [1.45, 0.65, 0], note: 'handles' },
    { type: 'cylinder', size: [0.14, 1.55], pos: [0, 1.1, -0.06], note: 'scale column' },
    { type: 'cylinder', size: [0.42, 0.7], pos: [-0.93, 1.5, -0.06], note: 'goods pan' }, { type: 'cylinder', size: [0.42, 0.5], pos: [0.93, 1.5, -0.06], note: 'coin pan' },
    { type: 'cylinder', size: [1.5, 2], pos: MAT, sensor: true, note: 'stand on the rug to sell what you carry' },
  ],
  notes: 'A merchant\'s blue barrow with a big brass balance: a sack of goods on one side, coins on the other, gently tipping up and down. A cash drawer full of coins stands open. Stand on the round braided rug with the shoe prints to sell what you carry. The barrow and the scale are solid, the rug is flat.',
};
