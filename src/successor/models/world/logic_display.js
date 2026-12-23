// Number Display: a flip counter in a mantel-clock frame of honey wood. Every digit is a pair of thick cream cards on a brass rod; the
// top card falls forward and shows the next number, like an old station clock. A little crank on the side turns with each flip.
// setValue(group, v, k = 1): show v; k 0..1 is how far the cards have fallen on the way from the value shown before. Digits are real shapes.
import { Model, M, V3, TAU, THREE, rbox, lathe, tube, extrude, rectPts, heartPts, ball, cyl, mergeGeos, picture, panel, mix, clamp, sstep, turnUV, shiftUV } from '../worldkit.js';
import { honey, enamel, brass, terminal, puff, halo, blend, CREAM, WARM } from './_logictoy.js';

const WIN = [1.62, 0.8], CY = 1.02, FACE = 0.02, BLUE = 0x2f86f0, INK = 0x2a3a86, HOLD = 2.2, FLIP = 0.45; // window size and centre, plane of the cards, seconds
const W = 1, H = 1.36; // digit box: strokes are drawn in x -0.5..0.5, y -0.68..0.68
const arc = (cx, cy, rx, ry, a, b, n = 9) => Array.from({ length: n }, (_, i) => { const t = mix(a, b, i / (n - 1)) * Math.PI / 180; return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]; });
const DIGIT = {
  0: [{ loop: arc(0, 0, 0.36, 0.54, 90, 450 - 24, 15) }],
  1: [[[-0.24, 0.32], [0.04, 0.54], [0.04, 0], [0.04, -0.54]], [[-0.22, -0.54], [0.3, -0.54]]],
  2: [[...arc(0, 0.2, 0.34, 0.34, 165, -30, 9), [0.08, -0.2], [-0.34, -0.54]], [[-0.34, -0.54], [0.36, -0.54]]],
  3: [arc(-0.03, 0.27, 0.32, 0.27, 150, -80, 9), arc(-0.03, -0.25, 0.37, 0.29, 80, -150, 10)],
  4: [[[0.12, 0.54], [-0.12, 0.18], [-0.38, -0.2]], [[-0.38, -0.2], [0.4, -0.2]], [[0.16, 0.14], [0.16, -0.54]]],
  5: [[[0.32, 0.54], [-0.26, 0.54]], [[-0.26, 0.54], [-0.3, 0.08]], [[-0.3, 0.06], ...arc(-0.02, -0.19, 0.37, 0.35, 105, -145, 10)]],
  6: [[[0.2, 0.54], [-0.1, 0.32], [-0.32, 0.02], [-0.36, -0.2]], { loop: arc(0, -0.2, 0.36, 0.34, 180, 516, 13) }],
  7: [[[-0.36, 0.54], [0.36, 0.54]], [[0.36, 0.54], [0.1, 0.06], [-0.1, -0.54]]],
  8: [{ loop: arc(0, 0.28, 0.29, 0.26, 90, 426, 12) }, { loop: arc(0, -0.25, 0.36, 0.3, 90, 426, 13) }],
  9: [[[-0.2, -0.54], [0.1, -0.32], [0.32, -0.02], [0.36, 0.2]], { loop: arc(0, 0.2, 0.36, 0.34, 0, 336, 13) }],
  '-': [[[-0.28, 0], [0.28, 0]]], ' ': [],
};
// domed strokes, like fat paint squeezed on the card. sx, sy = metres per digit unit, w = half stroke, h = height
function digitGeo(ch, sx, sy, w, h) {
  const out = [];
  for (const s of DIGIT[ch] || []) {
    const closed = !!s.loop, P = (s.loop || s).map(([x, y]) => V3(x * sx, y * sy, 0)), straight = P.length === 2;
    out.push(tube(P, w, h, { closed, seg: 6, rings: closed ? 18 : straight ? 1 : 12, up: V3(0, 0, 1), caps: false, square: 2.4 }));
    if (!closed) for (const e of [P[0], P[P.length - 1]]) { const b = ball(1, 8, 4); b.rotateX(Math.PI / 2); b.scale(w, w, h); b.translate(e.x, e.y, 0); out.push(b); }
  }
  return out;
}
// card paint: the enamel with a little light of its own, in its own colours, so the number never sinks into the shade of the frame
let CARD; const cardMat = () => { if (CARD) return CARD; const b = enamel(); CARD = b.clone(); CARD.emissive.set(0xfff0d0); CARD.emissiveIntensity = 0.3; CARD.onBeforeCompile = (s, r) => { b.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;'); }; CARD.customProgramCacheKey = () => 'tbLogicCard'; return CARD; };
// keep the part of a triangle soup on one side of y = c
function clip(g, side, c = 0, get1 = 'getY') {
  g = g.index ? g.toNonIndexed() : g; const A = ['position', 'normal', 'uv'].map((k) => g.attributes[k]), out = [[], [], []], y = (i) => side * (A[0][get1](i) - c);
  const get = (i) => A.map((a) => Array.from(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize))), cut = (p, q, t) => p.map((v, k) => v.map((x, j) => mix(x, q[k][j], t)));
  for (let i = 0; i < A[0].count; i += 3) { const poly = []; for (let j = 0; j < 3; j++) { const a = i + j, b = i + (j + 1) % 3, ya = y(a), yb = y(b); if (ya >= 0) poly.push(get(a)); if ((ya >= 0) !== (yb >= 0)) poly.push(cut(get(a), get(b), ya / (ya - yb))); }
    for (let j = 1; j < poly.length - 1; j++) for (const v of [poly[0], poly[j], poly[j + 1]]) v.forEach((x, k) => out[k].push(...x)); }
  const o = new THREE.BufferGeometry(); ['position', 'normal', 'uv'].forEach((k, n) => o.setAttribute(k, new THREE.Float32BufferAttribute(out[n], n === 2 ? 2 : 3))); return o;
}
const paintV = (g, fn) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { const [hex, k] = fn(p.getX(i), p.getY(i), p.getZ(i)); q.set(hex).multiplyScalar(k).toArray(c, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
// drop the faces that look backwards: another card always covers them
function noBack(g) { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.normal, A = ['position', 'normal', 'uv'], out = [[], [], []]; for (let i = 0; i < n.count; i += 3) if (n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2) > -2.5) A.forEach((k, j) => { const a = g.attributes[k]; out[j].push(...a.array.slice(i * a.itemSize, (i + 3) * a.itemSize)); }); const o = new THREE.BufferGeometry(); A.forEach((k, j) => o.setAttribute(k, new THREE.Float32BufferAttribute(out[j], j === 2 ? 2 : 3))); return o; }
// Half a card with its half of the digit: side 1 top, -1 bottom. Card front on z = 0. Cached per size and colour.
const HALF = new Map(), GAP = 0.01, THICK = 0.034;
function half(ch, side, cw, chh, ink) {
  const key = [ch, side, cw.toFixed(3), ink].join(); if (HALF.has(key)) return HALF.get(key);
  const x = cw / 2, y = chh / 2, r = Math.min(0.07, cw * 0.18), o = [[-x, GAP, 0.012], [x, GAP, 0.012], [x, y, r], [-x, y, r]].map(([a, b, c]) => [a, b * side, c]); if (side < 0) o.reverse();
  const card = extrude(o, THICK, { bevel: 0.012, bseg: 1, steps: 3 }); card.translate(0, 0, -THICK / 2);
  const sy = (chh - 0.13) / H, sx = Math.min(sy * 0.98, (cw - 0.08) / W), w = Math.min(0.074, sx * 0.17), L = [paintV(noBack(card), (a, b) => [CREAM, side > 0 ? mix(0.93, 1.04, sstep(0, y, b)) : mix(0.8, 1, sstep(0, y * 0.45, -b))])];
  for (const g of digitGeo(ch, sx, sy, w, 0.022)) { const q = clip(clip(g, 1, 0, 'getZ'), side, side * GAP); if (q.attributes.position.count) L.push(paintV(q, () => [ink, 1])); }
  const g = mergeGeos(L); HALF.set(key, g); return g;
}
const layout = (n) => { n = n === 1 ? 3 : n; const gap = n > 4 ? 0.04 : 0.055, cw = Math.min(n < 3 ? 0.7 : 0.56, (WIN[0] - 0.1 - gap * (n - 1)) / n), p = cw + gap; return { cw, ch: WIN[1] - 0.08, xs: Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * p), p }; };
const text = (v, n) => { v = Math.round(+v || 0); const top = 10 ** n - 1, low = n > 1 ? -(10 ** (n - 1) - 1) : 0; v = clamp(v, low, top); const s = v < 0 ? '-' + String(-v).padStart(n - 1, '0') : String(v).padStart(n, '0'); return n === 1 ? ` ${s} ` : s; };
const empty = () => mergeGeos([]);
const put = (g, x) => { const q = g.clone(); q.translate(x, 0, 0); return q; };

function setValue(group, value, k = 1) {
  const u = group.userData.counter, to = text(value, u.n); if (k >= 1) { u.from = to; } const from = u.from, key = from + '>' + to; const cards = group.getObjectByName('cards'), flap = group.getObjectByName('flap'), moving = from !== to && k > 0 && k < 0.97, shown = k >= 0.97 ? to + '>' + to : k <= 0 ? from + '>' + from : key;
  if (u.key !== shown) {
    u.key = shown; const [a, b] = shown.split('>'), rest = [], fl = [];
    u.xs.forEach((x, i) => { rest.push(put(half(b[i], 1, u.cw, u.ch, u.ink), x), put(half(a[i], -1, u.cw, u.ch, u.ink), x)); if (a[i] !== b[i]) { const back = half(b[i], -1, u.cw, u.ch, u.ink).clone(); back.rotateX(Math.PI); back.translate(x, 0, -THICK); fl.push(put(half(a[i], 1, u.cw, u.ch, u.ink), x), back); } });
    for (const [n, L] of [[cards, rest], [flap, fl]]) { const m = n.children[0]; m.geometry.dispose(); m.geometry = L.length ? mergeGeos(L) : empty(); }
  }
  flap.visible = moving; flap.rotation.x = Math.PI * k * k * (3 - 2 * k);
  group.getObjectByName('lamp').scale.setScalar(1 + (moving ? 0.14 * Math.sin(k * Math.PI) : 0)); group.getObjectByName('halo').material.opacity = moving ? 0.85 : 0.45;
}
const captionTex = (s) => picture('logic_display_cap' + s, 256, 45, (g, w, h) => { g.fillStyle = '#fff3d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a3a86'; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = 42; do g.font = `900 ${z}px "Arial Rounded MT Bold", ui-rounded, sans-serif`; while (g.measureText(s).width > w - 20 && --z > 12); g.fillText(s, w / 2, h / 2 + 2); });

export default {
  id: 'logic_display', label: 'Number Display', family: 'Logic', size: [2.2, 1.9, 0.4],
  build(opts = {}) {
    const m = new Model(), E = enamel(), B = brass(), wood = honey(), blue = opts.color ?? BLUE, v = Math.round(opts.value ?? 0), n = clamp(Math.max(Math.round(opts.digits ?? 3), Math.min(6, String(v).length)), 1, 6), D = 0.26;
    // frame: plump sides, a wave of a crest, and a window cut right through
    const [ww, wh] = WIN, side = [[1.0, 0.44, 0.13], [1.06, 1.0, 0.5], [1.01, 1.52, 0.14], [0.62, 1.57, 0.16], [0.3, 1.86, 0.2]];
    const out = [...side, ...side.map(([x, y, r]) => [-x, y, r]).reverse()];
    m.add(extrude(out, D, { bevel: 0.05, steps: 4, bseg: 2, holes: [rectPts(ww + 0.06, wh + 0.06, 0, CY).map((p) => [...p, 0.09])] }), wood);
    // enamel lining of the window, front and back of the cards
    m.add(extrude(rectPts(ww + 0.2, wh + 0.2, 0, CY).map((p) => [...p, 0.15]), 0.1, { bevel: 0.035, bseg: 2, steps: 3, holes: [rectPts(ww, wh, 0, CY).map((p) => [...p, 0.08])] }), E, { p: [0, 0, D / 2 - 0.005], tone: blue });
    m.add(rbox(ww + 0.05, wh + 0.05, 0.03, 0.01, { seg: 1 }), E, { p: [0, CY - wh / 2 - 0.025, -0.055], tone: blend(blue, 0x1c2a66, 0.45) });
    // feet: two rockers of wood across the depth with blue toe caps
    for (const s of [-1, 1]) {
      m.add(extrude([[-0.24, 0, 0.05], [0.24, 0, 0.05], [0.25, 0.11, 0.06], [0.13, 0.2, 0.06], [0.11, 0.5, 0.03], [-0.11, 0.5, 0.03], [-0.13, 0.2, 0.06], [-0.25, 0.11, 0.06]], 0.24, { bevel: 0.04, steps: 2, bseg: 1 }), wood, { p: [s * 0.68, 0, 0], r: [0, Math.PI / 2, 0], tone: 0xf2d0a4 });
    }
    m.add(turnUV(rbox(1.2, 0.1, 0.1, 0.03, { seg: 1 })), wood, { p: [0, 0.2, 0], tone: 0xf2d0a4 });
    // crest: warm lamp in a brass cup between two carved leaf sprays
    m.add(lathe([[0, 0], [0.15, 0], [0.165, 0.03], [0.12, 0.05]], { seg: 18, fillet: 0.015, steps: 1 }), B, { p: [0, 1.665, D / 2 - 0.02], r: [Math.PI / 2, 0, 0] });
    const lamp = m.node('lamp', [0, 1.665, D / 2 + 0.01]); m.add(ball(0.12, 14, 8, 1, 1, 0.62), M(0xffdc4a, { kind: 'gloss', glow: 0.6 }), { in: lamp, ao: false });
    const leaf = (L, w) => Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU, x = (1 - Math.cos(a)) / 2; return [x * L, -Math.sin(a) * w * Math.pow(1 - x, 0.45) * 1.25, 0]; });
    for (const f of [1, -1]) for (const s of [-1, 1]) for (const [x, y, a, L, w] of [[0.2, 1.635, -0.03, 0.34, 0.062], [0.175, 1.72, 0.42, 0.17, 0.05]]) m.add(puff(leaf(L, w), 0.035, { round: 0 }), E, { p: [s * x, y, f * D / 2], r: f > 0 ? [0, 0, s > 0 ? a : Math.PI - a] : [0, Math.PI, s > 0 ? Math.PI - a : a], tone: blue });
    for (const s of [-1, 1]) terminal(m, [s * 0.86, 1.54, 0]);
    // back: boards, a rail, and a heart so it is never just a back
    for (let i = 0; i < 5; i++) m.add(shiftUV(rbox(0.342, wh + 0.08, 0.05, 0.022, { seg: 1 }), i * 0.37, i * 0.6), wood, { p: [(i - 2) * 0.342, CY - wh / 2 - 0.04, -0.095], tone: i % 2 ? 0xf2cfa4 : 0xffe9cc });
    m.add(puff(heartPts(0.36, 18), 0.045, { round: 0 }), E, { p: [0, CY, -0.12], r: [0, Math.PI, 0], tone: blue });
    for (const x of [-1, 1]) for (const y of [-1, 1]) m.add(ball(0.045, 8, 4, 1, 1, 0.6), B, { p: [x * 0.72, CY + y * 0.33, -0.122] });
    // rod with a spool on each side of every card
    const L = layout(n), hinge = [0, CY, FACE + 0.055], rod = (x, r, w) => m.add(lathe([[0, 0], [r, 0], [r, w], [0, w]], { seg: 8, fillet: 0.012, steps: 1 }), B, { p: [x + w / 2, CY, FACE + 0.01], r: [0, 0, Math.PI / 2] });
    m.add(cyl(0.014, 0.014, ww, { seg: 6, bevel: 0.002 }), B, { p: [ww / 2, CY, FACE - 0.045], r: [0, 0, Math.PI / 2] });
    for (let i = 0; i <= L.xs.length; i++) { const x = L.xs[0] - L.p / 2 + i * L.p, w = L.p - L.cw - 0.012; rod(x, 0.034, w); }
    // crank
    const ck = m.node('crank', [1.02, CY, 0]); m.add(lathe([[0, 0], [0.09, 0], [0.09, 0.03], [0.045, 0.045], [0.04, 0.08], [0, 0.08]], { seg: 14, fillet: 0.012, steps: 1 }), B, { in: ck, r: [0, 0, -Math.PI / 2] });
    m.add(extrude([[-0.035, -0.04, 0.03], [0.035, -0.04, 0.03], [0.03, 0.2, 0.03], [-0.03, 0.2, 0.03]], 0.035, { bevel: 0.01, bseg: 1, steps: 2 }), B, { in: ck, p: [0.075, 0, 0], r: [0, Math.PI / 2, 0] });
    m.add(lathe([[0, 0], [0.03, 0], [0.052, 0.045], [0.048, 0.08], [0, 0.095]], { seg: 10, fillet: 0.02, steps: 1 }), E, { in: ck, p: [0.085, 0.165, 0], r: [0, 0, -Math.PI / 2], tone: blue });
    if (opts.label) { m.add(rbox(0.98, 0.23, 0.06, 0.03), E, { p: [0, 0.35, D / 2 + 0.005], tone: blue }); m.add(panel(0.87, 0.153), M(0xffffff, { tex: captionTex(String(opts.label)), glow: 0.3 }), { p: [0, 0.465, D / 2 + 0.066], ao: false, shadow: false }); }
    const cards = m.node('cards', [0, CY, FACE]), flap = m.node('flap', hinge), root = m.done();
    for (const q of [cards, flap]) { const k = new THREE.Mesh(empty(), cardMat()); k.castShadow = q === flap; k.receiveShadow = true; q.add(k); }
    halo(root, [0, 1.665, D / 2 + 0.04], 0.62, WARM, 0.45); root.userData.counter = { n, ...L, ink: INK, from: text(v, n), key: '' }; setValue(root, v, 1); return root;
  },
  setValue,
  // demo: counts up three times from the value, then flips back to it
  animate(group, t, opts = {}) {
    const v = Math.round(opts.value ?? 0), T = HOLD + FLIP, i = Math.floor(t / T) % 4, q = t % T, a = v + i, b = v + (i + 1) % 4, k = clamp((q - HOLD) / FLIP), u = group.userData.counter;
    u.from = text(a, u.n); if (k > 0 && k < 1) setValue(group, b, k); else setValue(group, k >= 1 ? b : a, 1);
    group.getObjectByName('crank').rotation.x = TAU * (i + sstep(0, 1, k));
  },
  variants: [{ label: '42', opts: { value: 42 } }, { label: '7, one digit', opts: { value: 7, digits: 1 } }, { label: '365', opts: { value: 365 } }, { label: 'Four digits with a caption, green', opts: { value: 1980, digits: 4, label: 'TIME', color: 0x2fb84a } }, { label: 'Six digits', opts: { value: 123456, digits: 6 } }],
  hitbox: [
    { type: 'box', size: [2.1, 1.12, 0.32], pos: [0, 0.44, 0], note: 'solid frame' },
    { type: 'box', size: [0.8, 0.32, 0.28], pos: [0, 1.54, 0], note: 'solid crest' },
    { type: 'box', size: [0.26, 0.46, 0.5], pos: [-0.68, 0, 0], note: 'solid foot' }, { type: 'box', size: [0.26, 0.46, 0.5], pos: [0.68, 0, 0], note: 'solid foot' },
  ],
  notes: 'A flip counter in a wooden frame shaped like a mantel clock. Thick cards with big rounded digits fall over a brass rod when the number changes, a small crank on the side turns with them and the lamp on top blinks. It shows one to six digits, and a caption plate appears if you type one. All of it is solid.',
};
