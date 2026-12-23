// Slalom Ring Gate. One idea: a giant blow-up hoop, carried through the sky by four little hot-air balloons.
// Fat stripes and the number face the pilot who should come in; the back is plain. Streamers blow out behind it: fly in the way they point.
//
// Game use: setState(group, 'waiting' | 'next' | 'passed'); pose(group, { t, state, squash }) moves balloons, lamps and streamers.
// `turn` holds everything: set turn.rotation.y = Math.PI when pilots come from the other side (the old test accepts both directions).
// opts: radius 2..16 (the old maker setting), index, state. Nodes: `badge` (with `number`, `tick`), `halo`, `hoop`, `streamers`, instanced `balloons`, `flames`, `lamps`.
import { Model, M, V3, TAU, THREE, mix, clamp, sstep, tube, ball, lathe, loft, smooth, paint, css, tint } from '../worldkit.js';
import { PAL, stateOf, tagRoles, swapRoles, copies, medal, film } from './_airrings.js';

const T0 = 0.32;                      // half thickness of the old rim: opening and height of the centre depend on it
const dims = (o) => { const R = clamp(+o?.radius || 6, 2, 16); return { R, CY: R + T0, k: clamp(R / 6, 0.42, 1.5), n: Math.max(4, Math.round(R * TAU / 1.57 / Math.max(1, R / 6) / 2)) * 2 }; };
const FAT = 0.45, fat = (up, R) => FAT * R / 6 * (R > 6 ? 1.35 : 1) * sstep(-1, 0.1, up); // the rim swells outwards towards the balloons (up = cosine from the top); inside it keeps the old circle
const LAMPS = 16, FLAGS = 12, FSEG = 10;

const hoopTex = (s) => paint('slalom-hoop-' + s, 256, 256, 0, (g, w, h) => { // u: round the section (front lip in the middle), v: along the rim, one cream + one coloured stripe
  const p = PAL[s], V = (y0, y1, dy) => { g.beginPath(); g.moveTo(w * 0.24, y0 + dy); g.lineTo(w * 0.5, y0); g.lineTo(w * 0.76, y0); g.lineTo(w * 0.76, y1); g.lineTo(w * 0.5, y1); g.lineTo(w * 0.24, y1 + dy); g.fill(); };
  g.fillStyle = css(p.a); g.fillRect(0, 0, w, h); g.fillStyle = css(p.b); V(0, h / 2, 0);
  g.fillStyle = css(p.deep, 0.18); for (const y of [0, h / 2, h]) g.fillRect(w * 0.24, y - 4, w * 0.52, 8);
  g.fillStyle = css(tint(p.b, s === 'next' ? -0.02 : 0.03)); g.fillRect(0, 0, w * 0.22, h); g.fillRect(w * 0.78, 0, w * 0.22, h);   // the plain back
  g.fillStyle = css(p.trim); g.fillRect(w * 0.21, 0, w * 0.035, h); g.fillRect(w * 0.755, 0, w * 0.035, h);
});
const balloonTex = (s) => paint('slalom-balloon-' + s, 256, 128, 0, (g, w, h) => { // top: striped cloth, one repeat round; bottom rows: plain, tinted by vertex colour
  const p = PAL[s], N = 10; for (let i = 0; i < N; i++) { g.fillStyle = css(i % 2 ? p.a : p.b); g.fillRect(i / N * w, 0, w / N + 1, h); g.fillStyle = css(p.deep, 0.2); g.fillRect(i / N * w - 1.5, 0, 3, h); }
  g.fillStyle = css(p.trim); g.fillRect(0, h * 0.42, w, h * 0.09); g.fillStyle = css(s === 'passed' ? 0xb9aecb : 0xe2a05a); g.fillRect(0, h * 0.8, w, h * 0.2);
});
const table = (s) => { const p = PAL[s], e = p.glow; return {
  hoop: M(0xffffff, { tex: hoopTex(s), kind: 'gloss', glow: e + 0.06, reflect: 0.05 }),
  balloon: M(0xffffff, { tex: balloonTex(s), glow: e * 0.8 + 0.06 }),
  flag: M(0xfffffd, { tex: 'cloth', emissive: { waiting: 0x9a80ff, next: 0xff7a3a, passed: 0x8078b0 }[s], glow: 0.2, side: THREE.DoubleSide }),
  badge: M(s === 'passed' ? 0xe6e2f6 : 0xfffffe, { kind: 'gloss', glow: s === 'next' ? 0.06 : 0.04, emissive: s === 'next' ? 0xffa040 : 0xc8a0ff, reflect: 0.03 }),
}; };
const uvAt = (g, u, v) => { const q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, u, v); return g; };

// The blow-up rim, turned round Z: n puffy cushions. Section runs back -> inside -> front lip -> outside -> back.
function hoopGeo(R, n) {
  const P = 12, sub = n < 14 ? 8 : n < 22 ? 6 : 4, seg = n * sub, pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) { const a = (i + sub / 2) / seg * TAU + Math.PI / 2, c = 1 - 0.13 * (1 - Math.abs(Math.sin(i / sub * Math.PI))) ** 1.5 - (i % sub ? 0 : 0.03);
    for (let j = 0; j <= P; j++) { const u = j / P, b = -Math.PI / 2 - u * TAU, x = Math.cos(b), z = Math.sin(b), q = 1 / Math.pow(Math.abs(x) ** 2.6 + Math.abs(z) ** 2.6, 1 / 2.6), r = R + x * q * T0 * c + (x + 1) / 2 * fat(Math.sin(a), R), zz = z * q * 0.56 * Math.max(1, Math.sqrt(R / 6)) * mix(1, c, 0.5); pos.push(Math.cos(a) * r, Math.sin(a) * r, zz); uv.push(u, i / sub / 2); } }
  const w = P + 1; for (let i = 0; i < seg; i++) for (let j = 0; j < P; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g, -0.2);
}
// Balloon, standing on its basket at y = 0. One mesh: cloth, ropes, basket.
function balloonGeo() {
  const m = new Model(), any = M(), prof = [[0.26, 0.98], [0.5, 1.22], [0.86, 1.62], [0.97, 1.9], [0.98, 2.2], [0.86, 2.54], [0.5, 2.84], [0, 2.95]];
  const env = lathe(prof, { seg: 20, fillet: 0, steps: 1 }), P = env.attributes.position, uv = env.attributes.uv, per = uv.getX(20);
  for (let i = 0; i < uv.count; i++) { const a = uv.getX(i) / per, y = P.getY(i); uv.setXY(i, a, 1 - 0.78 * (1 - (y - 0.98) / 1.97)); }
  m.add(env, any, { shade: (x, y) => mix(0.86, 1.06, sstep(1, 2.4, y)) });
  const plain = (g, o) => m.add(uvAt(g, 0.5, 0.08), any, o);
  plain(lathe([[0.2, 0.92], [0.3, 0.92], [0.33, 1.04], [0.24, 1.06]], { seg: 14, fillet: 0.03, steps: 1 }), { tone: 0xffffff, shade: 1.2 });
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) plain(tube([[x * 0.23, 0.42, z * 0.23], [x * 0.2, 1, z * 0.2]], 0.028, 0.028, { seg: 4, rings: 1, caps: false }), { tone: 0xffffff, shade: 1.5 });
  plain(loft([[0, 0.23, 0.23, 0, 5], [0.12, 0.28, 0.28, 0, 5], [0.42, 0.31, 0.31, 0, 5]], { seg: 10, rings: 1 }), { tone: 0xffffff });
  plain(tube([[0.3, 0.44, 0], [0.24, 0.44, 0.24], [0, 0.44, 0.3], [-0.24, 0.44, 0.24], [-0.3, 0.44, 0], [-0.24, 0.44, -0.24], [0, 0.44, -0.3], [0.24, 0.44, -0.24]], 0.065, 0.065, { closed: true, seg: 4, rings: 10 }), { tone: 0xffffff, shade: 1.35 });
  const g = m.done({ ao: 0 }).children[0].geometry; return g;
}
function flagGeo() {
  const N = FLAGS * (FSEG + 1) * 3, uv = [], idx = [];
  for (let i = 0; i < FLAGS; i++) for (let j = 0; j <= FSEG; j++) for (const q of [0, 0.3, 0.6]) { uv.push(q, j * 0.27); if (j < FSEG && q < 0.5) { const a = (i * (FSEG + 1) + j) * 3 + (q ? 1 : 0); idx.push(a, a + 1, a + 4, a, a + 4, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3).fill(1), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), e0 = new THREE.Euler(), col = new THREE.Color();
const ANG = [-0.93, -0.43, 0.43, 0.93], size = (a, k) => k * (Math.abs(a) < 0.6 ? 0.84 : 1.12); // where the balloons are tied, from the top
export function pose(group, { t = 0, state = 'waiting', puff = 0 } = {}) {
  const D = group.userData.gate; if (!D) return; const { R, CY, k } = D, N = (n) => group.getObjectByName(n), next = state === 'next', done = state === 'passed';
  const B = N('balloons'), F = N('flames'), L = N('lamps');
  for (let i = 0; i < 4; i++) { const a = ANG[i], w = Math.sin(t * 1.3 + i * 1.9), s = size(a, k) * (1 + puff * 0.1), r = R + T0 + fat(Math.cos(a), R) - 0.08, roll = -a * 0.32 + w * 0.05;
    e0.set(Math.sin(t * 1.1 + i) * 0.04 - 0.04, 0, roll); q0.setFromEuler(e0); const p = V3(Math.sin(a) * r, Math.cos(a) * r, 0); m4.compose(p, q0, V3(s, s * (done ? 0.93 : 1), s)); B.setMatrixAt(i, m4);
    const f = next ? s * (1 + 0.16 * Math.sin(t * 17 + i * 2) + puff * 0.5) : 0.0001; m4.compose(p.add(V3(0, 0.6 * s, 0).applyQuaternion(q0)), q0, V3(f, f, f)); F.setMatrixAt(i, m4); }
  B.instanceMatrix.needsUpdate = F.instanceMatrix.needsUpdate = true; F.visible = next;
  for (let i = 0; i < LAMPS; i++) { const on = next && ((i - Math.floor(t * 8)) % 4 + 4) % 4 !== 0; col.setHex(done ? 0xb4aed0 : next ? (on ? 0xfffbe0 : 0xff9a3c) : 0xe4dcff); L.setColorAt(i, col); } L.instanceColor.needsUpdate = true;
  // streamers: tied to the back edge, blown away from the pilot (-Z) and a little outwards
  const S = N('streamers').children[0], P = S.geometry.attributes.position, len = 2.7 * k * (done ? 0.75 : 1), g = done ? 0.5 : 1; let v = 0;
  for (let i = 0; i < FLAGS; i++) { const a = mix(-2.35, 2.35, i / (FLAGS - 1)), out = mix(0.1, 0.62, sstep(-0.75, 0.3, Math.cos(a))), W = 0.46 * k, cx = Math.sin(a), cy = Math.cos(a);
    for (let j = 0; j <= FSEG; j++) for (const s of [-1, 0, 1]) { const u = j / FSEG, e = u * len + (j === FSEG && s ? 0.26 * k : 0), wave = Math.sin(u * 6.5 - t * (next ? 7 : 4) + i * 1.7) * 0.2 * u * g * k, r = R + 0.16 + fat(cy, R) * 0.6 + e * out * 0.8 + wave, z = -0.42 * Math.max(1, Math.sqrt(R / 6)) - e * Math.sqrt(1 - (out * 0.8) ** 2), tw = s * W * mix(0.8, 1.1, u);
      P.setXYZ(v++, cx * r + cy * tw, cy * r - cx * tw - u * u * 0.25 * k * (done ? 3 : 1) * sstep(-0.9, 0, cy), z); } }
  P.needsUpdate = true; S.geometry.computeVertexNormals();
}
export function setState(group, s) {
  swapRoles(group, table(s)); const N = (n) => group.getObjectByName(n), c = N('streamers').children[0].geometry.attributes.color, p = PAL[s], per = (FSEG + 1) * 3;
  N('halo').visible = s === 'next'; N('tick').visible = s === 'passed'; N('number').visible = s !== 'passed';
  for (let i = 0; i < c.count; i++) { col.setHex(Math.floor(i / per) % 2 ? p.a : p.b).multiplyScalar(s === 'passed' ? 1 : 1.35); c.setXYZ(i, col.r, col.g, col.b); } c.needsUpdate = true;
}

export default {
  id: 'dogfight_slalom_gate', label: 'Slalom Ring Gate', family: 'Racing', size: [12.6, 13.5, 1],
  build(opts = {}) {
    const s = stateOf(opts), T = table(s), D = dims(opts), { R, CY, k, n } = D, m = new Model(), turn = m.node('turn'), c = m.node('hoop', [0, CY, 0], turn), idx = clamp(Math.round(opts.index || 1), 1, 99);
    m.add(hoopGeo(R, n), T.hoop, { in: c, ao: false });
    medal(m, T.badge, 1.08 * k, idx, [0, 2 * R + T0 * 2 + fat(1, R) + 0.92 * k, 0], { petals: 10, tones: { rim: 0xff4f90, face: 0xfff7e0 }, parent: turn });
    const h = m.node('halo', [0, 0, 0], c), [fg, fm] = film(R - 0.2); m.add(fg, fm, { in: h, ao: false, shadow: false });
    // sandbags on the lower sides keep it steady
    for (const q of [-1, 1]) for (const [a, l] of [[1.78, 0.5], [2.02, 0.3]]) { const x = q * Math.sin(a) * (R + 0.34), y = Math.cos(a) * (R + 0.34);
      m.add(uvAt(tube([[x, y, 0], [x + q * 0.12, y - l * k, 0]], 0.05 * k, 0.05 * k, { seg: 5, rings: 1 }), 0.5, 0.08), T.balloon, { in: c, tone: 0xffffff, shade: 1.5, ao: false });
      m.add(uvAt(loft([[0, 0.12, 0.12], [0.08, 0.27, 0.27], [0.36, 0.26, 0.26], [0.56, 0.09, 0.09], [0.66, 0.15, 0.15]], { seg: 10, rings: 6 }), 0.5, 0.08), T.balloon, { in: c, p: [x + q * 0.12, y - (l + 0.6) * k, 0], s: k, tone: 0xffffff, ao: false }); }
    const g = m.done({ ao: 0 }), ctr = g.getObjectByName('hoop');
    copies('balloons', ctr, balloonGeo(), T.balloon, 4, null);
    copies('flames', ctr, new THREE.LatheGeometry([[0, 0], [0.13, 0.1], [0.15, 0.22], [0.08, 0.42], [0, 0.6]].map(([x, y]) => new THREE.Vector2(x, y)), 8), M(0xffffff, { kind: 'glow' }), 4, (x, y) => (y < 0.3 ? [1, 0.95, 0.5] : [1, 0.55, 0.12]));
    const lamps = copies('lamps', ctr, ball(0.17, 6, 4), M(0xffffff, { kind: 'glow' }), LAMPS); for (let i = 0; i < LAMPS; i++) { const a = (i + 0.5) / LAMPS * TAU; m4.makeScale(k, k, k).setPosition(Math.cos(a) * R, Math.sin(a) * R, 0.54 * Math.max(1, Math.sqrt(R / 6))); lamps.setMatrixAt(i, m4); }
    const st = new THREE.Group(); st.name = 'streamers'; ctr.add(st); st.add(new THREE.Mesh(flagGeo(), T.flag)); st.children[0].castShadow = true; st.children[0].frustumCulled = false;
    g.userData.gate = D; tagRoles(g, T); setState(g, s); pose(g, { state: s }); return g;
  },
  setState, pose,
  animate(group, t, opts = {}) {
    const D = group.userData.gate; if (!D) return; let s = stateOf(opts), puff = 0, spin = 0;
    if (opts.show === 'passing') { const u = t % 5, k = u - 2; s = u < 2.35 ? 'next' : 'passed'; puff = k > 0 && k < 0.7 ? Math.sin(k / 0.7 * Math.PI) : 0; spin = sstep(0, 1.1, k) * TAU; if (group.userData.st !== s) { group.userData.st = s; setState(group, s); } }
    pose(group, { t, state: s, puff });
    const next = s === 'next', c = group.getObjectByName('hoop'), b = group.getObjectByName('badge'), w = 1 + puff * 0.05 + (next ? Math.sin(t * 5) * 0.006 : 0); // the hoop swells as you shoot through
    c.scale.set(w, w, 1 + puff * 0.25); c.position.y = D.CY * w; b.rotation.y = spin + Math.sin(t * 0.9) * 0.2; b.scale.setScalar(1 + (next ? Math.sin(t * 5) * 0.05 : 0));
  },
  variants: [{ label: 'Waiting its turn', opts: { state: 'waiting', index: 2 } }, { label: 'Next gate, or start', opts: { state: 'next', index: 1 } }, { label: 'Passed', opts: { state: 'passed', index: 1 } }, { label: 'Flying through', opts: { state: 'next', show: 'passing', index: 3 } }, { label: 'Small, radius 3', opts: { state: 'next', radius: 3, index: 4 } }, { label: 'Big, radius 10', opts: { state: 'waiting', radius: 10, index: 12 } }],
  hitbox: (opts = {}) => { const { R, CY, k } = dims(opts); return [
    { type: 'cylinder', size: [R + 0.2, 0.6], pos: [0, CY, -0.3], rot: [Math.PI / 2, 0, 0], sensor: true, note: 'counts as passed; the blow-up rim is soft and never stops a craft' },
    ...ANG.map((a) => { const s = size(a, k), r = R + T0 + fat(Math.cos(a), R) - 0.08, l = a * 0.32; return { type: 'sphere', size: [0.94 * s], pos: [Math.sin(a) * r + Math.sin(l) * 2.05 * s, CY + Math.cos(a) * r + Math.cos(l) * 2.05 * s, 0], bouncy: true, note: 'balloon: solid and bouncy' }; }),
  ]; },
  notes: 'A giant blow-up hoop hangs from four little hot-air balloons, so you can spot it from far away. Come in on the striped side with the lamps: the streamers blow out of the back and point the way through. The next gate lights up, fires its burners and chases its lamps; a passed gate turns dusty lilac with a tick. As before you can fly through the rim without a crash, because it is soft; only the balloons on top are solid, and they bounce.',
};
