// Box Machine: a plump toy press. Bits of level tumble in the glass globe, the crank turns, the stamp thumps, a present slides out.
import { Model, M, V3, TAU, THREE, rbox, lathe, extrude, roundPath, ring, tube, ball, metreUV, smooth, rectPts, starPts, heartPts, clamp, sstep, mix } from '../worldkit.js';
import { grow } from './_stickers.js';

const BODY = 0xa77bff, CREAM = 0xfff3d6, PINK = 0xff6f9f, GOLD = 0xffcb2e, BOX = 0x3fb2ff;
const FLOOR = 0.36, ARCH = { w: 0.66, top: 0.92 }, FRONT = 0.42, CRANK = [-0.7, 0.72, 0], GLOBE = 1.465, REST = 0.73;
// the way a present travels: [z, y, tilt], 0 under the stamp .. 1 on the lip of the chute
const PATHZ = [[0.16, FLOOR + 0.01, 0], [0.36, FLOOR, 0.12], [0.5, 0.29, 0.42], [0.62, 0.225, 0.3]];
const along = (u) => { const x = clamp(u) * 3, i = Math.min(2, Math.floor(x)), t = x - i; return PATHZ[i].map((a, k) => mix(a, PATHZ[i + 1][k], t)); };

// die: a cream cube with fat pips
function die(add, s, o) {
  add(rbox(s, s, s, s * 0.17, { seg: 1 }), CREAM, o);
  const q = s * 0.24, h = s / 2 + 0.004, dot = (x, y, z, r) => add(new THREE.CircleGeometry(s * 0.115, 6).applyMatrix4(new THREE.Matrix4().compose(V3(x, y + s / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V3(1, 1, 1))), PINK, { ...o, ao: false });
  for (const [x, y] of [[-q, q], [0, 0], [q, -q]]) dot(x, y, h, [0, 0, 0]);
  for (const [x, y] of [[-q, q], [q, q], [-q, -q], [q, -q], [0, 0]]) dot(-h, y, x, [0, -Math.PI / 2, 0]);
  for (const [x, y] of [[-q, q], [q, -q]]) dot(h, y, x, [0, Math.PI / 2, 0]);
  dot(0, h, 0, [-Math.PI / 2, 0, 0]);
  for (const [x, y] of [[-q, q], [q, q], [-q, -q], [q, -q]]) dot(x, y, -h, [0, Math.PI, 0]);
}

// Fat soft slab: an outline pushed from z = -d/2 to d/2 with a round edge of radius b; the front face has a clean hole in it.
function loafBody(S, d, b, hole, n = 3) {
  const ringAt = (k, side) => { const q = k / n * Math.PI / 2; return grow(S, -b * (1 - Math.cos(q))).map(([x, y]) => [x, y, side * (d / 2 - b + b * Math.sin(q))]); };
  const R = []; for (let k = n; k >= 0; k--) R.push(ringAt(k, -1)); for (let k = 0; k <= n; k++) R.push(ringAt(k, 1));
  const pos = [], N = S.length; for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < N; i++) { const h = (i + 1) % N; pos.push(...R[j][i], ...R[j][h], ...R[j + 1][h], ...R[j][i], ...R[j + 1][h], ...R[j + 1][i]); }
  // back: a plain fan. front: zip the outer edge to the window's edge, both walked by angle, so the hole is always clean
  const cy = 0.63, by = (P) => P.map(([x, y]) => [x, y, d / 2, Math.atan2(y - cy, x)]).sort((p, q) => p[3] - q[3]), O = by(R[R.length - 1]), H = by(hole), back = R[0];
  for (let i = 0; i < N; i++) { const h = (i + 1) % N; pos.push(0, cy, -d / 2, ...back[h], ...back[i]); }
  for (let i = 0, j = 0; i < O.length || j < H.length;) { const p = O[i % O.length], q = H[j % H.length], pn = O[(i + 1) % O.length], qn = H[(j + 1) % H.length], ap = i < O.length ? pn[3] + (i + 1 >= O.length ? TAU : 0) : Infinity, aq = j < H.length ? qn[3] + (j + 1 >= H.length ? TAU : 0) : Infinity;
    if (ap <= aq) { pos.push(...q.slice(0, 3), ...p.slice(0, 3), ...pn.slice(0, 3)); i++; } else { pos.push(...q.slice(0, 3), ...p.slice(0, 3), ...qn.slice(0, 3)); j++; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); metreUV(g); return smooth(g, 0.5);
}

export default {
  id: 'boxgen_machine', label: 'Box Machine', family: 'Waves, stickers and boxes', size: [1.7, 1.9, 1.3],
  build() {
    const m = new Model(), gloss = M(0xffffff, { kind: 'gloss' }), all = m.node('machine'), put = (node) => (g, tone, o = {}) => m.add(g, gloss, { tone, in: node, ...o }), add = put(all);
    for (const x of [-0.44, 0.44]) for (const z of [-0.27, 0.27]) add(lathe([[0, 0], [0.11, 0], [0.155, 0.06], [0.12, 0.17]], { seg: 10, fillet: 0.04, steps: 1, cos: 0 }), GOLD, { p: [x, 0, z] });
    // body: a fat loaf with a cream belt and an arched window
    const S = roundPath([[-0.54, 0.09, 0.2], [0.54, 0.09, 0.2], [0.68, 0.44, 0.3], [0.61, 0.88, 0.3], [0.45, 1.15, 0.2], [-0.45, 1.15, 0.2], [-0.61, 0.88, 0.3], [-0.68, 0.44, 0.3]], 0.1, 3), three = (P) => P.map(([x, y]) => [x, y, 0]);
    const a = ARCH.w / 2, arch = (d, r, sill = d) => { const c = ARCH.top - a, o = [[-a - d, FLOOR - sill, r], [a + d, FLOOR - sill, r]]; for (let i = 0; i <= 8; i++) { const q = i / 8 * Math.PI; o.push([Math.cos(q) * (a + d), c + Math.sin(q) * (a + d), 0]); } return o; };
    add(loafBody(S, FRONT * 2, 0.14, arch(0.03, 0).map(([x, y]) => [x, y])), BODY);
    add(extrude(three(grow(S, 0.03)), 0.14, { bevel: 0.03, bseg: 1, round: 0, holes: [three(grow(S, -0.03)).reverse()] }), CREAM, { p: [0, 0, -0.1] });
    // window: dark lining, press bed, cream frame with bulbs
    add(extrude(arch(0.03, 0.02), 0.03, { bevel: 0, steps: 1 }), 0x5f4bb0, { p: [0, 0, -0.06], ao: false, shade: (x, y) => mix(1.15, 0.75, clamp((y - 0.4) / 0.6)) });
    add(extrude(arch(0.045, 0.05, 0.09), 0.46, { bevel: 0, steps: 1, holes: [arch(0, 0.04, 0.05).reverse()] }), 0x7a63d6, { p: [0, 0, 0.17] });
    add(extrude(arch(0.095, 0.08, 0.13), 0.1, { bevel: 0.032, steps: 1, bseg: 1, holes: [arch(-0.005, 0.03, 0.05).reverse()] }), CREAM, { p: [0, 0, FRONT + 0.015] });
    for (let i = 0; i < 7; i++) { const q = i / 6 * Math.PI, r = a + 0.043; add(ball(0.032, 6, 4), i % 2 ? GOLD : PINK, { p: [Math.cos(q) * r, ARCH.top - a + Math.sin(q) * r, FRONT + 0.066], ao: false }); }
    // chute: a tongue with rolled gold rails
    const P = (dx, dy) => [[dx, FLOOR - 0.022 + dy, -0.03], [dx, FLOOR - 0.022 + dy, 0.36], [dx, 0.245 + dy, 0.54], [dx, 0.18 + dy, 0.68], [dx, 0.185 + dy, 0.74]];
    add(tube(P(0, 0), 0.255, 0.03, { seg: 8, rings: 9, square: 5 }), PINK);
    for (const s of [-1, 1]) add(tube(P(s * 0.25, 0.03).slice(1), 0.036, 0.046, { seg: 6, rings: 6 }), GOLD);
    add(lathe([[0.09, 0], [0.1, 0.03], [0.055, 0.07], [0.05, 0.17]], { seg: 10, fillet: 0.02, steps: 1, cos: 0 }), GOLD, { p: [0, 0, 0.62] });
    // stamp: pivot where the shaft leaves the ceiling
    const st = m.node('stamp', [0, REST, 0.16], all), S1 = put(st);
    S1(lathe([[0.055, 0.1], [0.055, 0.45]], { seg: 10, fillet: 0 }), GOLD); S1(lathe([[0.17, 0.03], [0.19, 0.05], [0.18, 0.1], [0.09, 0.13], [0.06, 0.15]], { seg: 16, fillet: 0.02, steps: 1, cos: 0 }), PINK); S1(lathe([[0, 0], [0.16, 0], [0.16, 0.05]], { seg: 16, fillet: 0.015, steps: 1 }), CREAM);
    // globe: collar, glass, lid and a lucky die on top
    add(lathe([[0.34, 1.1], [0.36, 1.16], [0.3, 1.2], [0.29, 1.235], [0.2, 1.2], [0, 1.19]], { seg: 20, fillet: 0.025, steps: 1, cos: 0.2 }), CREAM);
    m.add(ball(0.37, 18, 10), M(0xd8f4ff, { kind: 'glass', opacity: 0.2 }), { in: all, p: [0, GLOBE, 0], ao: false, shadow: false });
    add(lathe([[0, 0], [0.235, 0], [0.25, 0.03], [0.21, 0.08], [0.08, 0.11], [0, 0.115]], { seg: 16, fillet: 0.03, steps: 1, cos: 0 }), PINK, { p: [0, GLOBE + 0.275, 0] });
    die(add, 0.19, { p: [0, GLOBE + 0.37, 0], r: [0.1, 0.5, 0.16] });
    // what goes in: little bits of level
    const mx = m.node('mix', [0, GLOBE - 0.05, 0], all), I = put(mx), at = (an, r, y, rr = [0, 0, 0]) => ({ p: [Math.sin(an) * r, y, Math.cos(an) * r], r: [rr[0], an + rr[1], rr[2]], ao: false });
    const grass = (o) => { I(rbox(0.16, 0.12, 0.16, 0.025, { seg: 1 }), 0xc07a3c, o); I(rbox(0.18, 0.05, 0.18, 0.024, { seg: 1 }), 0x4fd046, { ...o, p: [o.p[0], o.p[1] + 0.1, o.p[2]] }); };
    grass(at(0.4, 0.15, -0.19, [0, 0.3, 0])); I(extrude(starPts(0.14, 0.078), 0.07, { bevel: 0.02, round: 0.03, steps: 1, bseg: 1 }), GOLD, at(1.7, 0.18, -0.1, [-0.2, 0, 0.3])); I(ball(0.095, 9, 6), 0xff5a5a, at(-0.75, 0.2, -0.13)); I(ball(0.097, 9, 3, 1, 0.35, 1), CREAM, at(-0.75, 0.2, -0.13));
    grass(at(3.5, 0.13, -0.2, [0, 0.2, 0])); I(extrude(heartPts(0.2, 16), 0.08, { bevel: 0.025, bseg: 1 }), PINK, at(2.6, 0.17, 0.0, [-0.3, 0, -0.2])); I(ball(0.09, 8, 6), BOX, at(-2.0, 0.17, -0.09)); die(I, 0.13, at(5.6, 0.05, -0.04, [0.3, 0.4, 0.3]));
    // crank wheel on the side: x is the axle
    const ck = m.node('crank', CRANK, all), K = put(ck), X = [0, 0, Math.PI / 2];
    K(ring(0, 0.33, 0.33, 0.055, 0.05, { n: 12, seg: 6, rings: 20 }), PINK, { p: [-0.07, 0, 0], r: X });
    for (let i = 0; i < 5; i++) { const q = i / 5 * TAU; K(lathe([[0.034, 0.05], [0.03, 0.32]], { seg: 6, fillet: 0 }), PINK, { p: [-0.07, 0, 0], r: [q, 0, 0] }); }
    K(lathe([[0.1, -0.04], [0.1, 0.06], [0.07, 0.115], [0, 0.125]], { seg: 14, fillet: 0.03, steps: 1 }), GOLD, { p: [-0.02, 0, 0], r: X });
    K(lathe([[0.03, 0], [0.03, 0.06], [0.062, 0.08], [0.075, 0.14], [0.045, 0.18], [0, 0.185]], { seg: 9, fillet: 0.02, steps: 1, cos: 0 }), GOLD, { p: [-0.05, 0.33, 0], r: X });
    add(lathe([[0.16, 0], [0.15, 0.06], [0.08, 0.09]], { seg: 14, fillet: 0, steps: 1 }), CREAM, { p: [-0.62, CRANK[1], 0], r: X });
    // ribbon reel on the other side, its end running into the machine
    const RX = [0, 0, -Math.PI / 2]; add(lathe([[0.2, 0], [0.22, 0.02], [0.2, 0.045]], { seg: 18, fillet: 0.01, steps: 1 }), CREAM, { p: [0.64, 0.72, 0], r: RX }); add(lathe([[0.165, 0.03], [0.165, 0.15]], { seg: 18, fillet: 0 }), BOX, { p: [0.64, 0.72, 0], r: RX }); add(lathe([[0.2, 0.14], [0.22, 0.16], [0.2, 0.185], [0, 0.185]], { seg: 18, fillet: 0.01, steps: 1 }), CREAM, { p: [0.64, 0.72, 0], r: RX }); add(lathe([[0.1, 0.18], [0.09, 0.21], [0, 0.22]], { seg: 12, fillet: 0.015, steps: 1 }), PINK, { p: [0.64, 0.72, 0], r: RX });
    add(tube([[0.73, 0.72, 0.165], [0.73, 0.55, 0.17], [0.72, 0.4, 0.15], [0.62, 0.32, 0.12]], 0.05, 0.01, { seg: 6, rings: 6, square: 4, up: V3(0, 0, 1) }), BOX);
    // back hatch
    add(extrude(rectPts(0.72, 0.56), 0.05, { bevel: 0.022, round: 0.12, bseg: 1 }), CREAM, { p: [0, 0.6, -FRONT - 0.01] }); add(extrude(heartPts(0.34, 20), 0.05, { bevel: 0.02, bseg: 1 }), PINK, { p: [0, 0.6, -FRONT - 0.035], r: [0, Math.PI, 0] });
    // the present
    const [z, y, tilt] = along(1), bx = m.node('box', [0, y, z], all, [tilt, 0, 0]), B = put(bx);
    B(rbox(0.27, 0.2, 0.27, 0.03, { seg: 1 }), BOX); B(rbox(0.31, 0.08, 0.31, 0.028, { seg: 1 }), 0x62c4ff, { p: [0, 0.17, 0] });
    for (const r of [0, Math.PI / 2]) { B(new THREE.BoxGeometry(0.07, 0.19, 0.284).translate(0, 0.095, 0), CREAM, { r: [0, r, 0], p: [0, 0.005, 0] }); B(rbox(0.075, 0.085, 0.326, 0.02, { seg: 1 }), CREAM, { r: [0, r, 0], p: [0, 0.172, 0] }); }
    for (const s of [-1, 1]) B(tube([[0, 0, 0], [s * 0.07, 0.075, 0], [s * 0.15, 0.06, 0], [s * 0.13, 0.0, 0], [0, 0, 0]], 0.036, 0.016, { seg: 5, rings: 8, up: V3(0, 0, 1) }), PINK, { p: [0, 0.265, 0], ao: false }); B(ball(0.042, 8, 6), PINK, { p: [0, 0.27, 0], ao: false });
    return m.done();
  },
  animate(g, t) {
    t += 2.6; // start with a finished present on the chute, so a still picture tells the whole story
    const n = (k) => g.getObjectByName(k), T = 4, u = ((t % T) + T) % T, hit = (at) => (u < at ? sstep(at - 0.13, at, u) : 1 - sstep(at + 0.1, at + 0.32, u)), down = Math.max(hit(0.7), hit(1.25));
    n('stamp').position.y = REST - down * 0.29;
    let sq = 0; for (const q of [0.7, 1.25]) if (u > q) { const f = u - q; sq += Math.exp(-f * 7) * Math.cos(f * 26); }
    const work = sstep(0, 0.3, u) * (1 - sstep(1.5, 2, u));
    n('machine').scale.set(1 + sq * 0.022, 1 - sq * 0.04, 1 + sq * 0.022); n('machine').rotation.z = Math.sin(t * 31) * 0.006 * work;
    // the wheel spins up for each box and idles between; whole turns per loop
    const spun = (x) => x * 0.25 + 0.75 * T * sstep(0, 2, x); n('crank').rotation.x = (Math.floor(t / T) + spun(u) / T) * TAU * 2;
    n('mix').rotation.y = -(Math.floor(t / T) + spun(u) / T) * TAU; n('mix').position.y = GLOBE - 0.05 + 0.03 * Math.abs(Math.sin(u * 11)) * work;
    const b = n('box'); let s = 1, wide = 1, y = 0, go = 1;
    if (u < 1.45) { const q = clamp(u / 0.3); s = 1 - q; y = Math.sin(q * Math.PI * 0.7) * 0.22; if (u > 0.3) s = 0.0001; } // the last one hops away
    else { const f = u - 1.45; s = clamp(f / 0.22); s = Math.max(0.0001, s * (1 + 0.15 * Math.exp(-f * 6) * Math.sin(f * 20))); wide = clamp(f / 0.12); go = u < 1.95 ? 0 : sstep(1.95, 2.5, u); if (u > 2.45) { const h = u - 2.45; y = Math.abs(Math.sin(h * 9)) * 0.07 * Math.exp(-h * 4); } }
    const [z, h, tilt] = along(go); b.position.set(0, h + y, z); b.rotation.x = tilt; b.scale.set(Math.max(0.0001, Math.min(wide, u < 1.45 ? s : 1)), s, Math.max(0.0001, Math.min(wide, u < 1.45 ? s : 1)));
  },
  hitbox: [
    { type: 'box', size: [1.32, 1.15, 0.86], pos: [0, 0, 0], note: 'body' }, { type: 'cylinder', size: [0.37, 0.7], pos: [0, 1.15, 0], note: 'globe' },
    { type: 'box', size: [0.58, 0.28, 0.36], pos: [0, 0, 0.58], note: 'chute' }, { type: 'box', size: [0.24, 0.74, 0.74], pos: [-0.76, 0.35, 0], note: 'crank wheel' }, { type: 'box', size: [0.2, 0.44, 0.44], pos: [0.74, 0.5, 0], note: 'ribbon reel' },
  ],
  notes: 'A plump toy press that says what it does: bits of level tumble in the glass globe, the big wheel on the side turns, the stamp thumps twice and a fresh present pops up and slides down the chute. A die sits on the lid because every box is a surprise, and a reel of ribbon feeds in from the other side. The body, globe, wheel and chute are solid.',
};
