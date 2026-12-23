import { Model, M, THREE, V3, lathe, ball, clamp, mix, sstep } from '../worldkit.js';
import { crisp } from './_gates_craft.js';
// Four parts: a heavy painted foot, a white pole, a gold ball, a swallowtail flag in one flat colour. The interest is in the shape of the cloth and how it moves.
// Waiting, the flag hangs low, grey and limp. Touched, it dips, shoots up the pole, turns orange, overshoots, settles and flies.
export const LOW = 1.24, HIGH = 1.8, RISE_SECONDS = 1.05;
const MAIN = { flag: '#ff8226', foot: '#8ba3c2', pole: '#fff8ea' }, GREY = '#b9bcc9', FOOT = 0.22, TOP = 2.4;

// ------------------------------------------------------------------ the cloth
// One small grid with a front, a back and a cut edge, moved by formula: a wave runs from the pole to the tails, and `droop` lets it hang.
const LEN = 1.36, NOTCH = 0.4, H0 = 0.5, H1 = 0.46, X0 = 0.03, HALF = 0.021; // X0 is inside the pole, so the cloth simply meets it
const NU = 18, SV = [-1, 0, 1], NV = SV.length - 1, STEPS = 36, id = (i, j) => i * (NV + 1) + j, rowLen = (s) => LEN - NOTCH * (1 - Math.abs(s));
const CORNERS = (() => { // [i, j, side, kind (0 face, 1 long edge, 2 tail edge), column]
  const o = [], quad = (a, b, c, d) => o.push(a, b, c, a, c, d);
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) for (const s of [1, -1]) { const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a, b, s, 0, i]); if (s < 0) p.reverse(); quad(...p); }
  for (let i = 0; i < NU; i++) { quad([i, NV, 1, 1, i], [i + 1, NV, 1, 1, i], [i + 1, NV, -1, 1, i], [i, NV, -1, 1, i]); quad([i, 0, -1, 1, i], [i + 1, 0, -1, 1, i], [i + 1, 0, 1, 1, i], [i, 0, 1, 1, i]); }
  for (let j = 0; j < NV; j++) quad([NU, j, 1, 2, NU - 1], [NU, j, -1, 2, NU - 1], [NU, j + 1, -1, 2, NU - 1], [NU, j + 1, 1, 2, NU - 1]);
  return o; })();
const P = Array.from({ length: (NU + 1) * (NV + 1) }, () => V3()), N = P.map(() => V3()), FOLD = new Float32Array(P.length), E = V3(), T = V3(), X = new Float32Array(STEPS + 1), Y = new Float32Array(STEPS + 1);
const tones = (hex) => { const a = new THREE.Color(hex), h = {}; a.getHSL(h); return [a, new THREE.Color(hex).offsetHSL(h.s > 0.3 ? -0.012 : 0, 0, -0.04)]; }; // the flat colour, and the same colour in a hollow

function clothGeometry() {
  const g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(CORNERS.length * s), s)); return g;
}
// One material for every flag: the vertex colour lights itself a little, so the flat colour stays clean on the shaded side.
let CLOTH; const clothMaterial = () => { if (CLOTH) return CLOTH; const base = M(0xffffff, { rim: 0.12 }); CLOTH = base.clone();
  CLOTH.onBeforeCompile = (s, r) => { base.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * 0.3;'); };
  CLOTH.customProgramCacheKey = () => 'tbFlagCloth'; return CLOTH; };
// droop 0 flying, 1 hanging, below 0 thrown upward. wipe 0 grey, 1 coloured. squash 0..1 bunches the hanging folds.
// The cloth never stretches: whatever a wave uses up sideways, and whatever falls, is taken off its reach from the pole.
function shapeCloth(mesh, { droop = 0, wipe = 1, t = 0, wind = 1, squash = 0 }) {
  const g = mesh.geometry, D = clamp(droop, -0.6, 1.1), hang = clamp(D), dl = LEN / STEPS;
  const wave = (d, s) => { const u = d / LEN, root = sstep(0, 0.4, u), w1 = Math.sin(d * 5.4 - t * 5.6 + s * 0.3), w2 = Math.sin(d * 8.2 + s * 0.5 - 0.4 + Math.sin(t * 1.6) * 0.2);
    return [root * ((1 - hang) * wind * mix(0.07, 0.12, u) * w1 + hang * (0.085 + 0.035 * squash) * w2), root * mix(w1, w2, hang)]; };
  X[0] = Y[0] = 0; for (let k = 0; k < STEPS; k++) { const d = (k + 0.5) / STEPS, a = D * (0.55 + 0.47 * sstep(0, 0.3, d)) + (1 - hang) * 0.09 * Math.sin(d * 4 - t * 5.6 - 0.6) * d, dz = (wave((k + 1) * dl, 0)[0] - wave(k * dl, 0)[0]) / dl;
    X[k + 1] = X[k] + Math.sqrt(Math.max(0.1, Math.cos(a) ** 2 - dz * dz)) * dl; Y[k + 1] = Y[k] - Math.sin(a) * dl * mix(1, 0.58 - 0.2 * squash, hang); }
  const look = (A, d) => { const x = clamp(d / LEN) * STEPS, i = Math.min(STEPS - 1, x | 0); return mix(A[i], A[i + 1], x - i); };
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const s = SV[j], d = i / NU * mix(rowLen(s), LEN - 0.22 * (1 - Math.abs(s)), hang), u = d / LEN, [z, f] = wave(d, s); FOLD[id(i, j)] = f;
    P[id(i, j)].set(X0 + look(X, d), look(Y, d) + s * mix(H0, H1, u) * mix(1, 0.66, hang * sstep(0.1, 1, u)), z); }
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { E.copy(P[id(Math.min(NU, i + 1), j)]).sub(P[id(Math.max(0, i - 1), j)]); T.copy(P[id(i, Math.min(NV, j + 1))]).sub(P[id(i, Math.max(0, j - 1))]); N[id(i, j)].copy(E).cross(T).normalize(); }
  const { position: p, normal: nn, color: c } = g.attributes, cols = wipe * (NU + 1.5) - 1, on = tones(mesh.userData.flag), off = tones(GREY), q3 = new THREE.Color();
  CORNERS.forEach(([i, j, sd, kind, col], k) => { const q = id(i, j), n = N[q], h = HALF * sd; p.setXYZ(k, P[q].x + n.x * h, P[q].y + n.y * h, P[q].z + n.z * h);
    if (kind) { E.copy(P[q]).sub(P[kind === 1 ? id(i, 1) : id(NU - 1, j)]).normalize(); nn.setXYZ(k, E.x, E.y, E.z); } else nn.setXYZ(k, n.x * sd, n.y * sd, n.z * sd);
    const [a, b] = col < cols ? on : off; q3.copy(a).lerp(b, kind ? 0.6 : clamp(0.5 - FOLD[q] * sd * 0.6)); c.setXYZ(k, q3.r, q3.g, q3.b); });
  for (const b of [p, nn, c]) b.needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null;
}

// ------------------------------------------------------------------ the model
const own = new WeakMap();
function build({ state = 'on', palette = {} } = {}) {
  const m = new Model(), pal = { ...MAIN, ...palette };
  // foot: one turned block with a sloping side and one narrow cut edge
  m.add(crisp(lathe([[0.49, 0], [0.425, FOOT - 0.03], [0.395, FOOT], [0.16, FOOT], [0, FOOT]], { seg: 32, fillet: 0 })), M(pal.foot, { glow: 0.12 }),
    { ao: false, shade: (x, y, z) => (y < 0.01 ? 0.8 : Math.hypot(x, z) < 0.2 ? 0.86 : 1) });
  const mast = m.node('mast', [0, FOOT, 0]), finial = m.node('finial', [0, TOP - FOOT, 0], mast); // the pole shivers when the flag reaches the top
  m.add(lathe([[0.082, 0], [0.079, 0.14], [0.056, TOP - FOOT]], { seg: 16, fillet: 0 }), M(pal.pole, { kind: 'gloss', reflect: 0.03, glow: 0.2 }), { in: mast });
  m.add(ball(0.15, 16, 10), M(0xffc430, { kind: 'metal', glow: 0.22 }), { p: [0, 0.1, 0], in: finial, ao: false });
  const flag = m.node('flag', [0, LOW - FOOT, 0], mast), cloth = m.node('cloth', [0, 0, 0], flag), g = m.done({ ao: 0.45 });
  const mesh = new THREE.Mesh(clothGeometry(), clothMaterial()); mesh.name = 'canvas'; mesh.userData.flag = pal.flag; mesh.castShadow = mesh.receiveShadow = true; cloth.add(mesh); own.set(mesh, mesh.geometry);
  pose(g, { rise: state === 'idle' ? 0 : 1, t: 0 }); return g;
}
// rise 0 waiting .. 1 reached, moved evenly over RISE_SECONDS; t = seconds, for the wind. All timing (dip, snap, overshoot, settle) is in here.
export function pose(g, { rise = 1, t = 0 } = {}) {
  const get = (n) => g.getObjectByName(n), flag = get('flag'), cloth = get('cloth'), mesh = get('canvas'), mast = get('mast'), finial = get('finial'); if (!flag || !mesh) return;
  if (own.get(mesh) !== mesh.geometry) { mesh.geometry = mesh.geometry.clone(); own.set(mesh, mesh.geometry); } // a cloned model gets its own cloth
  const r = clamp(rise), DIP = 0.26, HIT = 0.5, DOWN = LOW - 0.2, q = clamp((r - HIT) / (1 - HIT)), up = clamp((r - DIP) / (HIT - DIP)), ring = q > 0 && q < 1 ? Math.exp(-5 * q) * (1 - q) : 0;
  let y, droop, sy = 1, squash = 0;
  if (r <= DIP) { squash = sstep(0, DIP * 0.85, r); sy = 1 - 0.2 * squash; y = mix(LOW, DOWN, squash); droop = 1 + 0.05 * squash; } // sinks and gathers
  else if (r < HIT) { const k = clamp(up / 0.3); squash = 1 - k; sy = up < 0.3 ? mix(0.8, 1.1, k) : mix(1.1, 1, (up - 0.3) / 0.7); y = mix(DOWN, HIGH + 0.06, up ** 1.35); droop = 1.05 - 0.1 * up; } // shoots up, cloth trailing
  else { y = HIGH + 0.06 * ring * Math.cos(q * 15); droop = 0.07 + 0.88 * Math.cos(q * 9) * Math.exp(-3.6 * q) * (1 - q); } // overshoots, throws the cloth up, settles
  flag.scale.set(1 + (1 - sy) * 0.35, sy, 1 + (1 - sy) * 0.35);
  flag.position.y = y - FOOT; mast.rotation.z = 0.03 * ring * Math.sin(q * 22);
  const sq = 0.16 * ring * Math.sin(q * 15); finial.scale.set(1 - sq, 1 + sq, 1 - sq);
  cloth.rotation.y = mix(-0.12 + 0.05 * Math.sin(t * 1.3), 0.1 * Math.sin(t * 2.1), sstep(HIT, 1, r));
  shapeCloth(mesh, { droop, wipe: sstep(DIP, HIT + 0.04, r), t, wind: 1 + 0.35 * ring, squash });
}
export default {
  id: 'checkpoint', label: 'Checkpoint', family: 'Level flow', size: [1, 2.6, 1], build, pose,
  // opts.rise 0..1 raises the flag
  animate(g, t, { state = 'on', rise } = {}) {
    if (state === 'moving') { const u = t % 4.5; return pose(g, { rise: u < 1.2 ? 0 : (u - 1.2) / RISE_SECONDS, t }); }
    pose(g, { rise: rise ?? (state === 'idle' ? 0 : 1), t });
  },
  variants: [{ label: 'Reached', opts: { state: 'on' } }, { label: 'Waiting', opts: { state: 'idle' } }, { label: 'Being touched', opts: { state: 'moving' } }],
  palette: [{ key: 'flag', label: 'Flag', design: MAIN.flag }, { key: 'foot', label: 'Foot', design: MAIN.foot }, { key: 'pole', label: 'Pole', design: MAIN.pole }],
  hitbox: [
    { type: 'cylinder', size: [0.46, 0.22], pos: [0, 0, 0], note: 'solid foot' }, { type: 'cylinder', size: [0.1, 2.42], pos: [0, 0.22, 0], note: 'solid pole and ball' },
    { type: 'cylinder', size: [0.7, 2.4], pos: [0, 0, 0], sensor: true, note: 'touch zone: saves the spot' },
  ],
  blurb: 'A flag on a pole that marks the place Pip comes back to. It hangs low, grey and limp until Pip touches it, then shoots up the pole and flies orange.',
  notes: 'Four plain parts: a heavy painted foot, a white pole, a gold ball and a swallowtail cloth flag in one colour. While it waits, the flag hangs low, grey and limp. Touch it and it dips, shoots up, turns orange, overshoots and settles into the wind. The foot and pole are solid, and Pip passes through the cloth.',
};
