// Rest Spring: a little hot spring for tired pals. Milky mint water in a ring of warm stones, under one huge heart-shaped leaf.
import { Model, THREE, V3, M, TAU, clamp, mix, sstep, rng, skinGrid, smooth, tube, ball, lathe, loft, extrude, heartPts, picture, mergeGeos, ring, css } from '../worldkit.js';
import { poolWater, tickWater } from './_water.js';
import { riverStone, tuft, dye, bloom } from './_homeyard.js';

const CZ = -0.22, TOP = 0.36, RW = 1.09; // centre of the pool, height of the water, radius of the water
const K = (h) => new THREE.Color(h);
const wob = (a) => 1 + 0.03 * Math.sin(a * 2 + 0.6) + 0.025 * Math.sin(a * 3 + 2);

// ------------------------------------------------------------------ mint milk: the game's shared water with its own three colours
const own = { uShal: { value: K(0xa8ffe0) }, uMid: { value: K(0x5cecc0) }, uDeep: { value: K(0x22cfa6) }, uSkyC: { value: K(0xf4fff8) } }, MINT = new Map();
function mint(base) { // same shader, same clock; only the colours are swapped
  if (MINT.has(base)) return MINT.get(base); const m = base.clone(); m.defines = base.defines; m.onBeforeCompile = (s, r) => { base.onBeforeCompile(s, r); Object.assign(s.uniforms, own); }; m.customProgramCacheKey = () => base.customProgramCacheKey(); m.userData.water = true; MINT.set(base, m); return m;
}

// ------------------------------------------------------------------ the leaf: heart-shaped, coral in the middle, green round the edge
const LEAF = 1.86;
const leafTex = () => picture('restleaf', 256, 256, (g, w, h) => {
  const X = (x) => (x / 1.04 + 0.5) * w, Y = (y) => (0.5 - y / 1.04) * h, P = heartPts(1, 72), shape = (k, c, dy = 0) => { g.fillStyle = c; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(X(x * k), Y(y * k + dy)) : g.moveTo(X(x * k), Y(y * k + dy)))); g.closePath(); g.fill(); };
  g.fillStyle = '#4cc24a'; g.fillRect(0, 0, w, h); shape(0.97, '#7ed957'); g.filter = 'blur(3px)'; shape(0.83, '#d9f59a', -0.004); shape(0.76, '#ff9db0', -0.006); g.filter = 'blur(9px)'; shape(0.58, '#ff6f91', -0.01); g.filter = 'none';
  g.lineCap = 'round'; const vein = (a, b, c, l) => { g.strokeStyle = '#fff3e4'; g.lineWidth = l; g.beginPath(); g.moveTo(X(a[0]), Y(a[1])); g.quadraticCurveTo(X(b[0]), Y(b[1]), X(c[0]), Y(c[1])); g.stroke(); };
  vein([0, 0.19], [0, 0], [0, -0.36], 7); for (const s of [-1, 1]) { vein([0, 0.17], [s * 0.14, 0.27], [s * 0.27, 0.32], 5); vein([0, 0.14], [s * 0.2, 0.17], [s * 0.38, 0.1], 5); vein([0, 0.02], [s * 0.13, 0.02], [s * 0.27, -0.07], 4); vein([0, -0.12], [s * 0.08, -0.12], [s * 0.16, -0.2], 4); }
});
const leafY = (x, y) => { const d = Math.hypot(x, y), e = x / 0.5; return -0.62 * d * d + 0.03 * sstep(0, 0.09, Math.abs(x)) - 0.12 * e * e * 0.5 + 0.02 * Math.cos(Math.atan2(y, x) * 9) * sstep(0.25, 0.48, d); }; // domed, creased along the rib, wavy at the edge
function leafGeo() { // tip towards +Z
  const N = 34, H = heartPts(1, N), at = (u, k) => { const [x, y] = H[Math.round(u * N) % N]; return [x * k, y * k]; }, rows = [[1e-3, 0], [0.25, 0], [0.5, 0], [0.74, 0], [0.92, 0], [1, -0.012], [0.985, -0.034], [0.9, -0.03], [1e-3, -0.024]];
  const g = skinGrid(N, rows.length - 1, (u, v) => { const [k, o] = rows[Math.round(v * (rows.length - 1))], [x, y] = at(u, k); return V3(x * LEAF, (leafY(x, y) + o) * LEAF, -y * LEAF); }), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / LEAF / 1.04 + 0.5, -p.getZ(i) / LEAF / 1.04 + 0.5); return smooth(g, 0.1);
}

// ------------------------------------------------------------------ bamboo along +Y: gently waisted sections with a raised joint
function bamboo(len, r, { pitch = 0.34, seg = 8, open = false, a = 0xffdc6a, b = 0x8fc93e } = {}) {
  const n = Math.max(1, Math.round(len / pitch)), p = len / n, P = [[0, 0], [r * 0.94, 0, 0.01]];
  for (let i = 0; i < n; i++) { const y = i * p; if (i) P.push([r * 0.93, y - 0.09, 0], [r * 0.98, y - 0.025, 0], [r * 1.2, y, 0], [r * 0.98, y + 0.025, 0], [r * 0.93, y + 0.09, 0]);  }
  P.push([r, len, 0.012]); open ? P.push([r * 0.74, len, 0.012], [r * 0.7, len - 0.16, 0.01], [0, len - 0.16]) : P.push([0, len]);
  const A = K(a), B = K(b), k = K(0); return dye(lathe(P, { seg, steps: 1, cos: 0.2 }), (x, y) => { const f = (y / p) % 1, d = Math.min(f, 1 - f) * p; return k.copy(A).lerp(B, 0.95 * sstep(0.1, 0.02, y < 0.03 || y > len - 0.03 ? 1 : d)); });
}
const lash = (r, col = 0xff7f7a) => dye(lathe([-0.034, 0, 0.034].flatMap((y) => [[r, y - 0.017, 0], [r + 0.022, y - 0.007, 0], [r + 0.022, y + 0.007, 0]]).concat([[r, 0.051, 0]]), { seg: 8, cos: -0.2 }), () => col);

const PIV = [1.17, 0.83, -0.34], TL = 0.92, FEED = [0.66, 1.29, -0.34]; // tipping spout: pivot, length, where the water comes out above it
const P0 = [[-0.62, 0.45, 0.35], [0.12, 0.3, 0.9], [0.5, 0.75, 0.62], [-0.15, 0.6, 0.3], [-0.72, 0.1, 0.7]]; // steam: x, z, phase

export default {
  id: 'bt_healer', label: 'Rest Spring', family: 'Pets, quests and exploration', size: [3, 2.3, 3.4],
  build() {
    const m = new Model(), R = rng(8), k = K(0), toy = M(0xffffff, { rim: 0.24, emissive: 0xa08878, glow: 0.1 }), st = M(0xffffff, { tex: 'stone', emissive: 0xc08a94, glow: 0.26 }), wd = M(0xffffff, { tex: 'wood', emissive: 0x9a7040, glow: 0.14 });
    const at = (a, r) => [Math.sin(a) * r, CZ + Math.cos(a) * r];
    // bed and bank under the stones, pale mineral white where the water has been
    const S = [[1.4, 0], [1.36, 0.14], [1.24, 0.27], [1.08, 0.24], [0.9, 0.09], [0.001, 0.05]];
    m.add(dye(skinGrid(24, S.length - 1, (u, v) => { const a = u * TAU, [r, y] = S[Math.round(v * (S.length - 1))], q = Math.min(u, 1 - u), [x, z] = at(a, r * wob(a) * (r > 1 ? mix(0.86, 1, sstep(0.05, 0.12, q)) : 1)); return V3(x, y, z); }), (x, y, z) => (Math.hypot(x, z - CZ) > 1.2 ? k.set(0x58b84a) : k.set(0x7df0cc))), toy, { ao: false });
    // warm stones, big and small by turns, glazed mint where they meet the water
    const sizes = [1.02, 0.66, 0.86, 0.58, 0.96, 0.7, 0.8, 0.6, 0.92, 0.66], sum = sizes.reduce((a, b) => a + b), pal = [[0xfff6e4, 0xf0c0bc], [0xffe6d0, 0xeab0b0], [0xfff0ee, 0xe0b8cc]]; let a = -0.5 * sizes[0] / sum * TAU;
    sizes.forEach((w, i) => { const da = w / sum * TAU, c = a + da / 2; a += da; const r = i ? 1.24 * wob(c) : 1.13, h = i ? 0.4 + 0.12 * w + R() * 0.06 : 0.4, d = i ? 0.44 + (w - 0.6) * 0.16 : 0.32, [x, z] = at(c, r), lean = i ? 0.1 : 0, [t, f] = pal[i % 3].map(K);
      const g = riverStone(da * 1.24 * 1.07, h, d, R, { seg: 12, rings: 4 }); g.deleteAttribute('color'); const G = K(0xaef5dc);
      m.add(dye(g, (px, py, pz, nx, ny, nz) => k.copy(f).lerp(t, sstep(-0.15, 0.75, ny * 0.7 + py / h * 0.4)).lerp(G, 0.8 * sstep(-0.05, -0.16, pz) * sstep(TOP + 0.1, TOP, py))), st, { p: [x, 0, z], r: [lean, c, (R() - 0.5) * 0.08] }); });
    // the stepping stone: a fat coral heart with a paw print, so a pal knows the way in
    const hs = 0.78, HT = heartPts(hs, 20), sp = [0, 0, 1.41];
    m.add(extrude(HT.map(([x, y]) => [x * 1.1, Math.max(y, -0.27 - (y + 0.34) * 0.2), 0]), 0.18, { bevel: 0.065, bseg: 2, round: 0 }), toy, { p: [sp[0], 0.09, sp[2] - 0.03], r: [-Math.PI / 2, 0, 0], tone: 0xff86a0 });
    const paw = (x, y, r, ry) => m.add(ball(1, 8, 4, r, 0.022, ry), toy, { p: [x, 0.18, sp[2] - y - 0.03], tone: 0xfff4e6, ao: false }); paw(0, -0.045, 0.105, 0.08); for (const [x, y] of [[-0.135, 0.045], [-0.05, 0.1], [0.05, 0.1], [0.135, 0.045]]) paw(x, y, 0.043, 0.052);

    // water
    const w = poolWater({ outline: Array.from({ length: 32 }, (_, i) => { const q = -i / 32 * TAU; const [x, z] = at(q, RW * wob(q)); return [x, z]; }), h: TOP - 0.06, y: 0.06, swell: 0.02, scale: 0.55 }); w.children.forEach((q) => { q.material = mint(q.material); }); m.root.add(w);

    // leaf stalk, with a tendril that holds the lantern
    const root = [-0.3, 0, -1.47], join = V3(0, 1.98, -0.93), sc = (y) => K(0x3f9f46).lerp(K(0xff8fa4), sstep(0.7, 1.9, y));
    m.add(dye(tube([root, [-0.4, 0.6, -1.5], [-0.32, 1.3, -1.45], [-0.12, 1.8, -1.2], join], (v) => mix(0.105, 0.055, v), (v) => mix(0.105, 0.055, v), { seg: 9, rings: 10 }), (x, y) => sc(y)), toy);
    m.add(dye(tube([[-0.36, 1.14, -1.46], [-0.62, 1.32, -1.36], [-0.95, 1.5, -1.2], [-1.13, 1.4, -1.1], [-1.06, 1.27, -1.06], [-0.97, 1.33, -1.06]], (v) => mix(0.042, 0.022, v), (v) => mix(0.042, 0.022, v), { seg: 6, rings: 13 }), () => 0x6cc24e), toy);
    for (const [q, l] of [[-0.9, 0.5], [0.7, 0.42]]) m.add(dye(ball(1, 8, 5, 0.13, 0.035, l / 2), (x, y, z) => k.set(0x2f9d45).lerp(K(0x9be04a), sstep(-0.2, 0.2, z))), toy, { p: [root[0] + Math.sin(q) * 0.17, 0.42 + l * 0.12, root[2] + 0.08 + Math.cos(q) * 0.17], r: [-0.6, q, 0] });
    const leaf = m.node('leaf', join.toArray(), null, [0.5, -0.1, 0]); m.add(leafGeo(), M(0xffffff, { tex: leafTex(), rim: 0.3, emissive: 0x806058, glow: 0.12 }), { in: leaf, p: [0, 0.075, 0.2 * LEAF], ao: false });
    const lan = m.node('lantern', [-1.09, 1.285, -1.075]); // little round paper lantern
    m.add(tube([[0, 0, 0], [0, -0.14, 0]], 0.012, 0.012, { seg: 4, rings: 1 }), wd, { in: lan, tone: 0xa9673a, ao: false });
    for (const [y, r] of [[-0.17, 0.1], [-0.54, 0.09]]) m.add(lathe([[0, 0], [r, 0], [r * 0.9, 0.055], [0, 0.055]], { seg: 10, fillet: 0.015, steps: 1 }), wd, { in: lan, p: [0, y - 0.03, 0], tone: 0xc9763f, ao: false });
    m.add(dye(loft([[-0.5, 0.09, 0.09], [-0.44, 0.17, 0.17], [-0.33, 0.21, 0.21], [-0.22, 0.17, 0.17], [-0.16, 0.09, 0.09]], { seg: 10, rings: 10, f: (u, v) => 1 + 0.035 * Math.cos(v * TAU * 6) }), (x, y) => k.set(0xffb45e).lerp(K(0xfff3b8), sstep(0.2, 0.0, Math.abs(y + 0.34)))), M(0xffffff, { kind: 'glow' }), { in: lan, ao: false });
    m.add(extrude(heartPts(0.17, 14), 0.03, { bevel: 0.01, bseg: 1 }), toy, { in: lan, p: [0, -0.33, 0.215], tone: 0xff5f80, ao: false });

    // bamboo: post with a feed pipe, and the tipping spout in its fork
    m.add(bamboo(1.42, 0.085), toy, { p: [1.36, 0, -0.62], r: [0, 0, 0.03] });
    { const A = V3(1.36, 1.24, -0.62), B = V3(FEED[0], FEED[1] + 0.02, FEED[2]), d = B.clone().sub(A), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().normalize()), 'YXZ'); A.addScaledVector(d, -0.16); m.add(bamboo(d.length() * 1.16, 0.062, { open: true }), toy, { p: A.toArray(), r: [q.x, q.y, q.z] }); m.add(lash(0.1), toy, { p: [1.335, 1.245, -0.61], r: [0.5, 0.2, 0.5] }); }
    for (const s of [-1, 1]) m.add(bamboo(0.96, 0.05, { pitch: 0.48, seg: 6 }), toy, { p: [PIV[0], 0, PIV[2] + s * 0.17], r: [0, 0, 0] });
    m.add(bamboo(0.44, 0.03, { pitch: 0.5, seg: 6 }), toy, { p: [PIV[0], PIV[1], PIV[2] - 0.22], r: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) m.add(lash(0.055), toy, { p: [PIV[0], PIV[1], PIV[2] + s * 0.17] });
    const tip = m.node('tipper', PIV, null, [0, 0, 0.25]); m.add(bamboo(TL, 0.095, { open: true, pitch: 0.31 }), toy, { in: tip, p: [TL * 0.36, 0, 0], r: [0, 0, Math.PI / 2] });
    const wet = M(0xe2fff4, { kind: 'glow', opacity: 0.86 }), feed = m.node('feed', FEED); m.add(tube([[0, 0, 0], [-0.03, -0.3, 0], [-0.035, -1, 0]], 0.026, 0.026, { seg: 6, rings: 5 }), wet, { in: feed, ao: false, shadow: false });
    const pour = m.node('pour', [0.6, 0.5, PIV[2]]); m.add(tube([[0.05, 0.12, 0], [-0.05, 0.1, 0], [-0.13, 0, 0], [-0.16, -0.2, 0]], (v) => mix(0.05, 0.075, v), 0.045, { seg: 6, rings: 6 }), wet, { in: pour, ao: false, shadow: false });

    // towels on a sawn stump, warm and ready
    const tx = [-1.17, 0, 0.86]; m.add(dye(lathe([[0, 0], [0.3, 0, 0.03], [0.25, 0.2, 0.1], [0.27, 0.47, 0.03], [0, 0.47]], { seg: 12, steps: 1 }), (x, y) => (y > 0.455 ? k.set(0xffe3b0) : k.set(0xb9774a))), wd, { p: tx }); m.add(ring(0.471, 0.15, 0.15, 0.012, 0.006, { seg: 4, rings: 18 }), wd, { p: tx, tone: 0xd9a066, ao: false });
    [[0xfffaf0, 0.2], [0x7fe6c0, -0.08]].forEach(([c, y], i) => m.add(dye(tube([[0, 0.024, -0.13], [0, 0.024, 0.09], [0, 0.036, 0.125], [0, 0.06, 0.14], [0, 0.084, 0.125], [0, 0.096, 0.09], [0, 0.096, -0.13]], 0.21, 0.026, { seg: 12, rings: 8, square: 4 }), () => c), toy, { p: [tx[0], 0.472 + i * 0.122, tx[2]], r: [0, 0.55 + y, 0] }));
    m.add(dye(lathe([[0, -0.19], [0.05, -0.19, 0.005], [0.055, -0.175, 0.005], [0.088, -0.18, 0.02], [0.092, 0, 0], [0.088, 0.18, 0.02], [0.055, 0.175, 0.005], [0.05, 0.19, 0.005], [0, 0.19]], { seg: 10, steps: 1 }), (x, y) => (Math.abs(Math.abs(y) - 0.09) < 0.03 ? k.set(0xfff4e6) : k.set(0xff8fa4))), toy, { p: [tx[0], 0.472 + 0.244 + 0.085, tx[2]], r: [0, 0.7, Math.PI / 2] });

    // green round the foot
    for (const [q, r, h] of [[1.15, 1.46, 0.3], [2.75, 1.42, 0.26], [-2.2, 1.44, 0.34], [-1.5, 1.45, 0.26]]) { const [x, z] = at(q, r); tuft(m, toy, x, z, h, R, { n: 2, w: 0.05 }); }
    for (const [q, h] of [[1.05, 0.3], [-1.75, 0.34]]) { const [x, z] = at(q, 1.43); m.add(tube([[x, 0, z], [x * 1.01, h, z]], 0.016, 0.016, { seg: 4, rings: 1, caps: false }), toy, { tone: 0x4fb832, ao: false }); bloom(m, toy, null, [x * 1.01, h, z], [x * 0.4, 1, 0.5], 0.12, { petals: 5, petal: [0xffb0c4, 0xffffff], fine: false }); }

    // steam: soft round puffs, and now and then one shaped like a heart. One mesh, posed in animate
    const puff = mergeGeos([[0, 0.1, 0, 1], [0.75, -0.15, 0.1, 0.72], [-0.72, -0.2, 0, 0.66]].map(([x, y, z, r]) => ball(r, 8, 6).translate(x, y, z))), heart = extrude(heartPts(3.0, 20), 1.1, { bevel: 0.5, bseg: 1, round: 0 }), geos = P0.map((_, i) => (i % 3 === 1 ? heart : puff));
    const group = m.done({ ao: 0.5 }), G = mergeGeos(geos), sm = new THREE.Mesh(G, M(0xffffff, { kind: 'glow', opacity: 0.7, depthWrite: true })); for (let i = 0, c = G.attributes.color, n = G.attributes.normal; i < c.count; i++) { const s = 0.5 + n.getY(i) * 0.5; k.set(0xc6f2e6).lerp(K(0xffffff), sstep(0.15, 0.7, s)); c.setXYZ(i, k.r, k.g, k.b); }
    sm.name = 'steam'; sm.renderOrder = 4; sm.castShadow = sm.receiveShadow = false; sm.frustumCulled = false; G.userData.worldUV = true; sm.userData.rest = G.attributes.position.array.slice(); sm.userData.counts = geos.map((g) => (g.index ? g.index.count : g.attributes.position.count)); group.add(sm); this.animate(group, 0.6); return group;
  },
  animate(group, t) {
    tickWater(t); const get = (n) => group.getObjectByName(n);
    get('leaf').rotation.set(0.5 + Math.sin(t * 1.1) * 0.02, -0.1 + Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.9 + 1) * 0.025); get('lantern').rotation.set(Math.sin(t * 1.3) * 0.05, 0, Math.sin(t * 1.7) * 0.07);
    // the spout fills for a while, tips, pours, and knocks back with a little bounce
    const T = 5, u = (((t / T) % 1) + 1) % 1, UP = -0.28, DN = 0.42; let r = UP; if (u < 0.6) r = UP + 0.05 * u; else if (u < 0.67) r = mix(UP + 0.03, DN, ((u - 0.6) / 0.07) ** 2); else if (u < 0.86) r = DN - 0.05 * Math.abs(Math.sin((u - 0.67) * 50)) * sstep(0.76, 0.67, u); else if (u < 0.91) r = mix(DN, UP, ((u - 0.86) / 0.05) ** 1.5); else r = UP + 0.1 * Math.abs(Math.sin((u - 0.91) * 60)) * sstep(1, 0.91, u);
    get('tipper').rotation.z = r; const mouth = PIV[1] - Math.sin(r) * (PIV[0] - FEED[0] + 0.03), f = get('feed'); f.scale.y = Math.max(0.05, FEED[1] - Math.max(TOP, mouth - 0.02));
    const p = get('pour'), on = sstep(0.65, 0.69, u) * (1 - sstep(0.8, 0.86, u)); p.visible = on > 0.02; p.scale.set(1, 1, Math.max(0.05, on)); p.position.set(PIV[0] - Math.cos(DN) * TL * 0.64, PIV[1] - Math.sin(DN) * TL * 0.64 - 0.04, PIV[2]);
    const s = get('steam'), P = s.geometry.attributes.position, B = s.userData.rest; let o = 0;
    P0.forEach(([x, z, ph], i) => { const k = (((t / 5.2 + ph) % 1) + 1) % 1, q = (i % 3 === 1 ? 0.14 : 0.16) * sstep(0, 0.25, k) * (1 - sstep(0.72, 1, k)) * mix(0.8, 1.25, k), X = x + Math.sin(t * 1.1 + i * 2) * 0.05 + k * 0.1, Y = TOP + 0.08 + k * 1.05, Z = z + CZ * 0.5 + 0.1 * k; for (let j = 0; j < s.userData.counts[i]; j++, o++) P.setXYZ(o, X + B[o * 3] * q, Y + B[o * 3 + 1] * q, Z + B[o * 3 + 2] * q); }); P.needsUpdate = true;
  },
  hitbox: [
    ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return { type: 'box', size: [1.06, 0.45, 0.44], pos: [Math.sin(a) * 1.22, 0, CZ + Math.cos(a) * 1.22], rot: [0, a, 0], note: 'stone rim: solid, step over it' }; }),
    { type: 'cylinder', size: [1.05, TOP], pos: [0, 0, CZ], sensor: true, note: 'warm water: touch only, wade right in' },
    { type: 'box', size: [0.64, 0.17, 0.6], pos: [0, 0, 1.4], note: 'heart stepping stone' },
    { type: 'cylinder', size: [0.27, 0.86], pos: [-1.17, 0, 0.86], note: 'towel stump' },
    { type: 'box', size: [0.4, 1.4, 0.62], pos: [1.27, 0, -0.42], note: 'bamboo spout' },
    { type: 'cylinder', size: [0.12, 1.85], pos: [-0.33, 0, -1.45], note: 'leaf stalk' },
    { type: 'box', size: [1.6, 0.1, 1.3], pos: [0.03, 1.8, -0.7], rot: [0.5, 0, 0], oneWay: true, note: 'leaf: jump up through it and land on top' },
  ],
  notes: 'A tiny hot spring for tired pals: milky mint water steaming in a ring of warm stones, shaded by one huge heart-shaped leaf. The bamboo spout fills, tips and knocks back, the lantern sways, and some of the steam puffs are hearts. The stones, stump, bamboo and heart step are solid; the water is touch only, so Pip can wade in.',
};
