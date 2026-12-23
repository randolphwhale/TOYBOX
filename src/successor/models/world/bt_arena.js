// Battle Pad: a giant round play mat for pal battles. Quilted wedges, a fat bolster round the rim (blue half = yours, coral half = theirs),
// a paw emblem in the middle, a round cushion for each pal (z = -3.1 and +3.1, where the game stands them) and a box with shoe prints for each trainer.
import { Model, THREE, V3, M, TAU, clamp, mix, sstep, smooth, lathe, circlePts, ball } from '../worldkit.js';
import { felt, paw } from './_palfelt.js';

const YOU = { main: 0x3c8bff, dark: 0x2a68dd, pale: 0xa9d4ff }, FOE = { main: 0xff6357, dark: 0xe23f4c, pale: 0xffc6b4 }, CREAM = 0xfff4d6, GOLD = 0xffc23a;
// two tones of quilting for each ground look
const FIELD = { grass: [0xfaffd2, 0xc4f08a], sand: [0xfff6d6, 0xffd584], water: [0xe6fbff, 0x9ae2fa], cave: [0xf0eaff, 0xc3b2f6], snow: [0xffffff, 0xcfe6ff], sky: [0xfff6ff, 0xf4c8f4] };
const SLOT = 3.1, TOP = 0.16, PADS = 12;

const col = (h) => new THREE.Color(h);
const team = (z) => (z < 0 ? YOU : FOE);
// open sheet of nu x nv patches, turned to face up and out. hue(centre of the triangle, i, j) -> colour, one flat colour per patch, or per vertex when soft
function sheet(nu, nv, pt, hue, { soft = false, crisp = 0.3 } = {}) {
  const P = [], pos = [], uv = [], c = [], k = V3(); for (let j = 0; j <= nv; j++) { P.push([]); for (let i = 0; i <= nu; i++) P[j].push(pt(i / nu, j / nv)); }
  const A = V3(), B = V3(); let face = 0; for (const [i, j] of [[0, 0], [nu >> 1, nv >> 1], [nu - 1, nv - 1]]) { A.copy(P[j][i + 1]).sub(P[j][i]); B.copy(P[j + 1][i]).sub(P[j][i]); A.cross(B); face += A.y + (A.x * P[j][i].x + A.z * P[j][i].z) * 0.02; }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = P[j][i], b = P[j][i + 1], d = P[j + 1][i], e = P[j + 1][i + 1], q = face > 0 ? [a, b, e, a, e, d] : [a, e, b, a, d, e]; k.copy(a).add(b).add(d).add(e).multiplyScalar(0.25); const h = soft ? null : col(hue(k, i, j)); for (const v of q) { pos.push(v.x, v.y, v.z); uv.push(v.x, v.z); const o = h || col(hue(v, i, j)); c.push(o.r, o.g, o.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return smooth(g, crisp);
}
const polar = (r, a, y) => V3(Math.sin(a) * r, y, Math.cos(a) * r);
// profile of the bolster, outside foot -> over the top -> inside: [radius, height]
const ROLL = [[6.5, 0], [6.62, 0.05], [6.64, 0.14], [6.54, 0.23], [6.33, 0.275], [6.1, 0.255], [5.94, 0.18], [5.9, 0.09]];
const pinch = (a) => 1 - Math.pow(Math.abs(Math.cos(a * PADS / 2)), 8); // 0 at a strap, 1 along a pad
const roll = (v, a, out = 0) => { const x = v * (ROLL.length - 1), i = Math.min(ROLL.length - 2, Math.floor(x)), t = x - i, r = mix(ROLL[i][0], ROLL[i + 1][0], t), y = mix(ROLL[i][1], ROLL[i + 1][1], t), k = 0.72 + 0.28 * pinch(a) + out; return polar(6.3 + (r - 6.3) * k, a, y * k); };
const SOLE = [[-0.1, -0.06], [0.1, -0.05], [0.17, 0.14], [0.155, 0.32], [0.03, 0.37], [-0.12, 0.31], [-0.15, 0.13]], HEEL = [[-0.1, -0.27], [0.1, -0.27], [0.115, -0.12], [-0.115, -0.12]];
const flipX = (o) => o.map(([x, y]) => [-x, y]).reverse();

export default {
  id: 'bt_arena', label: 'Battle Pad', family: 'Pets, quests and exploration', size: [13.2, 0.2, 13.2],
  build(opts = {}) {
    const m = new Model(), [F1, F2] = FIELD[opts.surface] || FIELD.grass, quilt = M(0xffffff, { tex: 'cloth', rim: 0.06, emissive: 0xfff6e8, glow: 0.17 }), cloth = M(0xffffff, { tex: 'cloth', rim: 0.08, emissive: 0xffffff, glow: 0.035 }), toy = M(0xffffff, { kind: 'gloss', reflect: 0.05 }), flat = { ao: false };
    // quilted field: sixteen puffy wedges in two rows, sunk a little along the seams
    const W = 16, RAD = [1.75, 1.95, 2.35, 3.2, 3.95, 4.15, 4.4, 5.1, 5.75, 6.05], seam = (x) => Math.pow(Math.abs(Math.cos(x)), 10);
    const puff = (r, a) => TOP - 0.004 - 0.06 * Math.max(seam(a * W / 2), 1 - sstep(0, 0.16, Math.abs(r - 4.15)), sstep(5.75, 6.05, r));
    m.add(sheet(W * 4, RAD.length - 1, (u, v) => { const r = RAD[Math.round(v * (RAD.length - 1))], a = u * TAU; return polar(r, a, puff(r, a)); }, (p, i, j) => col((Math.floor(i / 4) + (j > 4 ? 1 : 0)) % 2 ? F1 : F2).multiplyScalar(1.06 - 0.42 * clamp((TOP - 0.004 - p.y) / 0.06)), { soft: true }), quilt, flat);
    for (let i = 0; i < W; i++) { const p = polar(4.15, i / W * TAU, TOP - 0.05); if (Math.hypot(p.x, Math.abs(p.z) - SLOT) > 1.4 && Math.abs(p.z) > 0.3) m.add(lathe([[0.13, 0], [0.115, 0.05], [0.07, 0.068], [0, 0.055]], { seg: 9, fillet: 0, cos: 0.2 }), cloth, { p: p.toArray(), tone: team(p.z).main, ...flat, shade: 1.1 }); } // tufting buttons
    // bolster round the rim, in twelve pads, half blue and half coral
    m.add(sheet(PADS * 6, 10, (u, v) => roll(v, u * TAU), (p, i, j) => { const t = team(Math.cos((i + 0.5) / (PADS * 6) * TAU)); return j < 1 || j > 8 ? t.dark : t.main; }), cloth, { ...flat, shade: (x, y) => mix(0.86, 1.08, sstep(0, 0.2, y)) });
    // cream straps over every pinch, a lamp on eight of them, a big toggle where the two colours meet, a badge front and back
    const lampsA = m.node('lampsA'), lampsB = m.node('lampsB'); let lamp = 0;
    for (let i = 0; i < PADS; i++) {
      const a = i / PADS * TAU, side = i % 6 === 3, end = i % 6 === 0, wide = side ? 0.075 : 0.032, t = team(Math.cos(a));
      m.add(sheet(4, 7, (u, v) => roll(mix(0.02, 0.98, v), a + (u - 0.5) * 2 * wide, u === 0 || u === 1 ? 0.02 : 0.14), () => CREAM), quilt, { ...flat, shade: (x, y) => mix(0.9, 1.06, sstep(0, 0.2, y)) });
      const c = polar(6.31, a, 0.25);
      if (side) { m.add(lathe([[0.27, 0], [0.27, 0.05], [0.2, 0.075], [0.13, 0.05], [0, 0.05]], { seg: 16, fillet: 0.02, steps: 1 }), toy, { p: c.toArray(), tone: GOLD, ...flat, shade: 1.1 }); for (const s of [-1, 1]) m.add(ball(0.055, 8, 5), toy, { p: [c.x, c.y + 0.052, c.z + s * 0.065], tone: 0xa8641e, ...flat }); }
      else if (end) { m.add(lathe([[0.25, 0], [0.25, 0.045], [0.2, 0.065], [0, 0.065]], { seg: 14, fillet: 0.02, steps: 1 }), toy, { p: c.toArray(), tone: t.main, ...flat, shade: 1.1 }); for (const q of paw(0.18)) m.add(felt(q.filter((_, k) => k % 2 === 0), 0.03), toy, { p: [c.x, c.y + 0.07, c.z + 0.01], tone: CREAM, ...flat }); }
      else { m.add(lathe([[0.225, 0], [0.215, 0.04], [0.165, 0.062], [0.1, 0.062]], { seg: 12, fillet: 0, cos: 0.3 }), toy, { p: c.toArray(), tone: GOLD, ...flat, shade: 1.1 }); const dome = new THREE.SphereGeometry(0.14, 10, 4, 0, TAU, 0, Math.PI / 2); m.add(dome, toy, { p: [c.x, c.y + 0.06, c.z], tone: 0xffdf8a, ...flat }); m.add(new THREE.SphereGeometry(0.148, 10, 4, 0, TAU, 0, Math.PI / 2), M(0xfff6a0, { kind: 'glow' }), { in: lamp++ % 2 ? lampsA : lampsB, p: [c.x, c.y + 0.061, c.z], ...flat, shadow: false }); }
    }
    // centre band from the emblem to the rim, with its pals' colours along either side
    for (const s of [-1, 1]) { m.add(felt([[-1.98, -0.17], [1.98, -0.17], [1.98, 0.17], [-1.98, 0.17]], 0.035), quilt, { p: [s * 3.95, TOP - 0.006, 0], tone: CREAM, ...flat, shade: 1.05 }); for (const k of [-1, 0, 1]) m.add(felt([[-0.16, 0], [0, -0.16], [0.16, 0], [0, 0.16]], 0.03, { round: 0.02 }), cloth, { p: [s * (3.95 + k * 1.05), TOP + 0.012, 0], tone: k ? GOLD : 0xf0a020, ...flat }); }
    // emblem: a cream disc, two swirling halves and a big paw
    m.add(felt(circlePts(2.08, 48), 0.05, { round: 0 }), quilt, { p: [0, TOP - 0.012, 0], tone: CREAM, ...flat, shade: 1.05 });
    const R = 1.8, swirl = (flip) => { const o = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI; o.push([Math.cos(a) * R, Math.sin(a) * R, 0]); } for (let i = 1; i < 12; i++) { const a = Math.PI + i / 12 * Math.PI; o.push([-R / 2 + Math.cos(a) * R / 2, Math.sin(a) * R / 2 * 0.62, 0]); } for (let i = 0; i < 12; i++) { const a = Math.PI - i / 12 * Math.PI; o.push([R / 2 + Math.cos(a) * R / 2, Math.sin(a) * R / 2 * 0.62, 0]); } return flip ? o.map(([x, y]) => [-x, -y, 0]) : o; };
    m.add(felt(swirl(false), 0.035, { round: 0 }), cloth, { p: [0, TOP + 0.016, 0], tone: YOU.main, ...flat, shade: 1.05 }); m.add(felt(swirl(true), 0.035, { round: 0 }), cloth, { p: [0, TOP + 0.016, 0], tone: FOE.main, ...flat, shade: 1.05 });
    for (const q of paw(1.42)) m.add(felt(q, 0.12, { round: 0, plump: 0.11 }), quilt, { p: [0, TOP + 0.075, 0.1], tone: 0xfffaec, ...flat, shade: 1.08 });
    // a cushion for each pal and a box for each trainer
    for (const s of [-1, 1]) {
      const T = team(s), ring = m.node(s < 0 ? 'ringYou' : 'ringFoe', [0, TOP, s * SLOT]);
      m.add(lathe([[1.14, -0.03], [1.13, 0.015], [1.08, 0.04], [0.95, 0.04], [0.9, 0.014]], { seg: 36, fillet: 0, cos: 0.4 }), cloth, { in: ring, tone: T.main, ...flat, shade: 1.06 });
      m.add(lathe([[0.93, 0.008], [0.8, 0.018], [0, 0.02]], { seg: 28, fillet: 0, steps: 1 }), quilt, { p: [0, TOP, s * SLOT], tone: T.pale, ...flat, shade: 1.04 });
      for (const q of paw(0.52)) m.add(felt(q.filter((_, k) => k % 2 === 0), 0.026, { round: 0 }), cloth, { p: [0, TOP + 0.03, s * SLOT + 0.02], tone: T.main, ...flat, shade: 1.06 });
      if (opts.state === 'battle') m.add(sheet(40, 1, (u, v) => polar(mix(1.17, 1.4, v), u * TAU, 0.03), () => 0xffffff), M(0xffec6a, { kind: 'glow' }), { in: m.node(s < 0 ? 'liveYou' : 'liveFoe', [0, TOP, s * SLOT]), ...flat, shadow: false }); // halo round the pal whose turn it is
      // trainer box: a slice of the mat that follows the rim
      const box = (r0, r1, w, y, tone, n, mat) => m.add(sheet(n, 5, (u, v) => { const e = v === 0 || v === 1 || u === 0 || u === 1, r = [r0, r0 + 0.03, mix(r0, r1, 0.5), r1 - 0.03, r1, r1][Math.round(v * 5)], a = (s < 0 ? Math.PI : 0) + (u - 0.5) * 2 * (w / 5.1); return polar(r, a, TOP + (e ? -0.012 : y)); }, () => tone), mat, { ...flat, shade: 1.05 });
      box(4.48, 5.82, 1.95, 0.02, CREAM, 12, quilt); box(4.62, 5.68, 1.81, 0.032, T.main, 12, cloth);
      for (const f of [-1, 1]) for (const o of [SOLE, HEEL]) m.add(felt((f < 0 ? o : flipX(o)).map(([x, y]) => [x * 1.35, y * 1.35, 0.09]), 0.028, { round: 0.09 }), quilt, { p: [f * 0.27, TOP + 0.04, s * 5.14], r: [0, (s > 0 ? 0 : Math.PI) - f * (s > 0 ? 1 : 1) * 0.14, 0], tone: CREAM, ...flat, shade: 1.06 });
    }
    // big running stitches
    const pos = [], uv = [], cc = [], dash = (p, dx, dz, tone, y) => { const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, h = [-0.095, 0.095], w = 0.03, c = col(tone), q = []; for (const [a, b] of [[h[0], -w], [h[0], w], [h[1], w], [h[1], -w]]) q.push([p.x + ux * a - uz * b, y ?? p.y, p.z + uz * a + ux * b]); for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); uv.push(q[i][0], q[i][2]); cc.push(c.r, c.g, c.b); } };
    const hoop = (r, y, tone, n, x = 0, z = 0, skip = null) => { for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, p = polar(r, a, y); if (skip && skip(p)) continue; p.x += x; p.z += z; dash(p, Math.cos(a), -Math.sin(a), typeof tone === 'function' ? tone(p) : tone); } };
    hoop(5.62, TOP + 0.012, (p) => team(p.z).main, 112, 0, 0, (p) => Math.abs(p.z) < 0.3 || Math.abs(p.x) < 2.35);
    hoop(1.94, TOP + 0.022, GOLD, 40);
    for (const s of [-1, 1]) { for (let i = 0; i < 13; i++) for (const k of [-1, 1]) dash(V3(s * (2.25 + i * 0.283), TOP + 0.018, k * 0.115), 1, 0, GOLD); }
    const st = new THREE.BufferGeometry(); st.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); st.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); st.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); st.computeVertexNormals(); if (st.attributes.normal.getY(0) < 0) { for (const a of [st.attributes.position, st.attributes.uv]) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) { const x = (i + 1) * a.itemSize + k, y = x + a.itemSize, h = a.array[x]; a.array[x] = a.array[y]; a.array[y] = h; } st.computeVertexNormals(); }
    m.add(st, cloth, { ...flat, shade: 1.06, shadow: false });
    return m.done({ ao: 0 });
  },
  animate(g, t, { state } = {}) {
    const A = g.getObjectByName('lampsA'), B = g.getObjectByName('lampsB'), on = state === 'battle', f = ((t / (on ? 0.5 : 2)) % 1 + 1) % 1; A.visible = f < 0.5; B.visible = !A.visible;
    const you = ((t / 3) % 1 + 1) % 1 < 0.5; for (const n of ['liveYou', 'liveFoe']) { const o = g.getObjectByName(n); if (o) { o.visible = (n === 'liveYou') === you; const k = 1 + 0.03 * Math.sin(t * TAU * 2); o.scale.set(k, 1, k); } }
    for (const [n, ph] of [['ringYou', 0], ['ringFoe', 0.5]]) { const o = g.getObjectByName(n), k = on ? Math.pow(Math.max(0, Math.sin((t + ph) * TAU)), 2) : 0; o.scale.set(1 + 0.05 * k, 1 + 1.2 * k, 1 + 0.05 * k); }
  },
  variants: [{ label: 'Meadow', opts: {} }, { label: 'Battle on', opts: { state: 'battle' } }, { label: 'Sand', opts: { surface: 'sand' } }, { label: 'Water', opts: { surface: 'water' } }, { label: 'Cave', opts: { surface: 'cave' } }, { label: 'Snow', opts: { surface: 'snow' } }, { label: 'Sky', opts: { surface: 'sky' } }],
  hitbox: [{ type: 'cylinder', size: [6.6, TOP], pos: [0, 0, 0], note: 'flat floor, one low step up; the soft rim and lamps give way underfoot' }],
  notes: 'A giant padded play mat for pal battles, stitched together like a quilt. Your half of the fat rim is blue and the other half is coral, so you can tell the sides apart from far away. Each pal gets a round paw cushion and each trainer a box with shoe prints, exactly where the game stands them. The little lamps blink, and in a battle they blink faster while a bright ring shows whose turn it is. The top is flat and safe to walk on.',
};
