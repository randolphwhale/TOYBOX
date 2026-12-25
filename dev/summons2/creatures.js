// The new creatures of the second prototype. Same kit and same shape of module as the successor's models: { build, animate, anims }.
// One small rig serves all of them: hop > body, with arms, feet and one moving extra (`x`) named on the group.
import * as THREE from 'three';
import * as K from '../../src/successor/models/kit.js';
const { V3, TAU } = K, { sin, cos, abs, max, min, PI } = Math, INK = '#231a2e';
const me = (g, m, p = [0, 0, 0], r = [0, 0, 0], s = null) => { const o = new THREE.Mesh(g, typeof m === 'string' ? K.mat(m, g.attributes.color ? { vertexColors: true } : {}) : m); o.position.set(...p); o.rotation.set(...r); if (s) o.scale.set(...(typeof s === 'number' ? [s, s, s] : s)); o.castShadow = o.receiveShadow = true; return o; };
const jo = (parent, p = [0, 0, 0], ...kids) => { const g = new THREE.Group(); g.position.set(...p); g.userData.home = g.position.clone(); if (kids.length) g.add(...kids); parent?.add(g); return g; };
const rig = () => { const root = new THREE.Group(), hop = jo(root), body = jo(hop); return { root, J: { hop, body, lids: [] } }; };
const smooth = { seg: 26, rings: 18 };
// an eye that sits on the surface: white, dark, spark; the dark one can be squeezed shut
function eye(R, on, x, y, z, w, h, { white = '#ffffff', ink = INK, yaw = x * 1.3, pitch = 0, look = 0 } = {}) {
  const g = jo(on, [x, y, z]); g.rotation.set(pitch, yaw, 0, 'YXZ'); if (white) g.add(me(K.ball(w, h, w * 0.42), white)); const k = white ? 0.62 : 1, p = jo(g, [look * w * 0.3, 0, white ? w * 0.22 : 0]); p.add(me(K.ball(w * k, h * k, w * 0.3), typeof ink === 'string' ? K.mat(ink) : ink), me(K.ball(w * 0.24 * k * 1.4, h * 0.22 * k * 1.4, w * 0.1), K.glow('#ffffff'), [w * 0.24 * k, h * 0.36 * k, w * 0.27])); R.J.lids.push(g); return g;
}
const curve = (pts, r, c) => me(K.tube(pts.map((p) => V3(...p)), r, r, { seg: 6, rings: 12 }), c);
const smile = (on, y, z, w, d = 0.05, c = INK, r = 0.016) => on.add(curve([[-w, y, z - w * w * 0.9], [-w * 0.5, y - d * 0.8, z], [0, y - d, z + 0.01], [w * 0.5, y - d * 0.8, z], [w, y, z - w * w * 0.9]], r, c));
const horn = (l, r) => K.loft([[0, r, r], [l * 0.4, r * 0.78, r * 0.78, l * 0.03], [l * 0.8, r * 0.36, r * 0.36, l * 0.12], [l, 0.004, 0.004, l * 0.2]], { seg: 10, rings: 8 });
const leaf = (l, w) => K.loft([[0, 0.02, 0.02], [l * 0.25, w * 0.7, 0.035], [l * 0.55, w, 0.03], [l * 0.85, w * 0.45, 0.02], [l, 0.004, 0.004]], { seg: 10, rings: 10 });

const slime = (o) => {
  const R = rig(), { body } = R.J, green = o.look === 'green', hi = green ? '#a8ee7c' : '#8fe0ff', lo = green ? '#3fae4c' : '#2f86e6';
  const g = K.loft([[0, 0.34, 0.33], [0.035, 0.46, 0.44], [0.13, 0.5, 0.475], [0.28, 0.455, 0.43], [0.43, 0.34, 0.32], [0.55, 0.2, 0.19, -0.02], [0.66, 0.1, 0.1, -0.05, 2, 0.02], [0.76, 0.045, 0.045, -0.06, 2, 0.07], [0.8, 0.012, 0.012, -0.05, 2, 0.12]], { seg: 32, rings: 26 });
  body.add(me(K.gradY(g, 0.02, 0.62, lo, hi), K.mat('#ffffff', { finish: 'gloss', env: 0.12, vertexColors: true })), me(K.ball(0.075, 0.045, 0.02), K.glow('#ffffff', { opacity: 0.75 }), [-0.2, 0.46, 0.26], [-0.7, -0.5, 0.5]));
  for (const s of [-1, 1]) { eye(R, body, s * 0.16, 0.3, 0.42, 0.075, 0.11, { white: null, yaw: s * 0.32, pitch: -0.24 }); body.add(me(K.ball(0.055, 0.032, 0.012), green ? '#ffd257' : '#ff9ec4', [s * 0.28, 0.19, 0.4], [-0.1, s * 0.6, 0])); }
  smile(body, 0.19, 0.478, 0.075, 0.05);
  if (green) { const x = jo(body, [0.09, 0.74, -0.05]); R.J.x = x; x.add(me(leaf(0.26, 0.1), '#2f9e4a', [0, 0, 0], [0, 0.3, -1.0]), me(leaf(0.24, 0.09), '#58c55a', [0, 0, 0], [0, -0.3, 1.0])); }
  R.J.soft = 1.6; return R;
};
const gloomp = () => {
  const R = rig(), { body } = R.J;
  const g = K.loft([[0.16, 0.02, 0.02, -0.2], [0.22, 0.12, 0.11, -0.13], [0.32, 0.27, 0.25, -0.04], [0.48, 0.37, 0.34], [0.66, 0.39, 0.36], [0.84, 0.32, 0.3], [0.98, 0.19, 0.19, -0.05], [1.08, 0.095, 0.095, -0.13], [1.12, 0.05, 0.05, -0.23], [1.08, 0.012, 0.012, -0.31]], { seg: 30, rings: 28 });
  body.add(me(K.gradY(g, 0.2, 1.0, '#8468c4', '#3a2d58'), K.mat('#ffffff', { rim: 0.35, vertexColors: true })));
  for (const s of [-1, 1]) { eye(R, body, s * 0.145, 0.72, 0.325, 0.085, 0.115, { white: null, ink: K.glow('#ffe06a'), yaw: s * 0.4 }); body.add(me(K.ball(0.032, 0.062, 0.02), INK, [s * 0.135, 0.71, 0.352], [0, s * 0.4, 0])); }
  // a wide grin with two teeth
  const mouth = K.extrude([[-0.17, 0.05], [-0.08, 0.015], [0, 0.005], [0.08, 0.015], [0.17, 0.05], [0.12, -0.06], [0, -0.115], [-0.12, -0.06]], 0.05, { bevel: 0.012, curve: true }); body.add(me(mouth, '#1c1430', [0, 0.555, 0.335], [0.06, 0, 0])); for (const s of [-1, 1]) body.add(me(new THREE.ConeGeometry(0.032, 0.07, 8), '#ffffff', [s * 0.075, 0.545, 0.366], [PI, 0, 0]));
  for (const s of [-1, 1]) { const a = jo(body, [s * 0.36, 0.52, 0.08]); a.add(me(K.loft([[0, 0.05, 0.05], [0.09, 0.075, 0.07], [0.19, 0.105, 0.085], [0.26, 0.07, 0.06], [0.285, 0.02, 0.02]], { seg: 14, rings: 10 }), '#7a5fb8', [0, 0, 0], [0.5, 0, -s * 1.9])); R.J[s < 0 ? 'armL' : 'armR'] = a; }
  R.J.float = 0.06; return R;
};
const flurry = () => {
  const R = rig(), { body } = R.J, W = '#f6fbff', S = '#c9e2f5', B = '#5fa8dc';
  body.add(me(K.gradY(K.loft([[0.14, 0.3, 0.27], [0.22, 0.46, 0.4], [0.42, 0.53, 0.46], [0.64, 0.5, 0.43], [0.86, 0.42, 0.37], [1.06, 0.33, 0.3], [1.2, 0.18, 0.17], [1.25, 0.05, 0.05]], { seg: 34, rings: 26, f: (u, v) => 1 + 0.035 * sin(u * TAU * 9) * K.sstep(0.02, 0.2, v) * (1 - K.sstep(0.35, 0.6, v)) }), 0.15, 0.75, S, W), '#ffffff'));
  body.add(me(K.ball(0.25, 0.225, 0.1), B, [0, 0.86, 0.315], [-0.12, 0, 0])); // face
  for (const s of [-1, 1]) { eye(R, body, s * 0.095, 0.9, 0.405, 0.055, 0.07, { yaw: s * 0.2 }); body.add(me(horn(0.24, 0.07), '#ffd98a', [s * 0.22, 1.08, 0], [0, s * 0.4, -s * 0.75]), me(K.ball(0.095, 0.034, 0.045), W, [s * 0.1, 1.0, 0.39], [0, 0, -s * 0.16])); }
  body.add(me(K.extrude([[-0.12, 0.025], [0, 0.005], [0.12, 0.025], [0.08, -0.055], [0, -0.08], [-0.08, -0.055]], 0.04, { bevel: 0.01, curve: true }), '#24405c', [0, 0.785, 0.405], [0.1, 0, 0])); for (const s of [-1, 1]) body.add(me(new THREE.ConeGeometry(0.024, 0.06, 8), '#ffffff', [s * 0.065, 0.765, 0.435]));
  for (let i = 0; i < 3; i++) body.add(me(leaf(0.24 - i * 0.03, 0.07), W, [(i - 1) * 0.07, 1.18, 0], [0.1, 0, (1 - i) * 0.55]));
  for (const s of [-1, 1]) { const a = jo(body, [s * 0.4, 0.82, 0.04]); a.add(me(K.gradY(K.loft([[-0.56, 0.05, 0.05], [-0.52, 0.15, 0.14], [-0.4, 0.185, 0.17], [-0.22, 0.15, 0.15], [0, 0.14, 0.15], [0.09, 0.06, 0.06]], { seg: 18, rings: 14 }), -0.5, -0.1, S, W), '#ffffff', [0, 0, 0], [0, 0, s * 0.42]), me(K.ball(0.1, 0.085, 0.05), B, [s * 0.2, -0.43, 0.13])); R.J[s < 0 ? 'armL' : 'armR'] = a; const f = jo(R.J.hop, [s * 0.23, 0, 0.05]); f.add(me(K.loft([[0, 0.17, 0.22, 0.03], [0.07, 0.19, 0.25, 0.03], [0.17, 0.14, 0.16], [0.24, 0.05, 0.05]], { seg: 18, rings: 10 }), S)); for (let i = -1; i < 2; i++) f.add(me(K.ball(0.05, 0.045, 0.05), B, [i * 0.095, 0.05, 0.255 - abs(i) * 0.03])); R.J[s < 0 ? 'footL' : 'footR'] = f; }
  return R;
};
const gumbo = () => {
  const R = rig(), { body } = R.J, P = '#ffa6cb', D = '#f0679f', H = '#ffc7de';
  body.add(me(K.gradY(K.loft([[0.12, 0.2, 0.2], [0.19, 0.36, 0.34], [0.36, 0.44, 0.41], [0.56, 0.42, 0.39], [0.74, 0.31, 0.29], [0.84, 0.15, 0.14], [0.87, 0.03, 0.03]], { seg: 30, rings: 20 }), 0.15, 0.8, '#ff8dbb', H), '#ffffff'));
  body.add(me(K.loft([[0, 0.125, 0.09], [0.07, 0.14, 0.105], [0.11, 0.125, 0.09]], { seg: 20, rings: 8 }), D, [0, 0.47, 0.355], [PI / 2, 0, 0])); for (const s of [-1, 1]) body.add(me(K.ball(0.026, 0.038, 0.012), '#a23468', [s * 0.048, 0.47, 0.472]));
  for (const s of [-1, 1]) { eye(R, body, s * 0.165, 0.62, 0.325, 0.065, 0.085, { yaw: s * 0.42, pitch: -0.25 }); const e = jo(body, [s * 0.23, 0.76, 0.02]); e.add(me(K.loft([[0, 0.09, 0.04], [0.09, 0.115, 0.04, 0.02], [0.19, 0.08, 0.03, 0.07], [0.25, 0.01, 0.01, 0.14]], { seg: 14, rings: 10 }), D, [0, 0, 0], [0.25, s * 0.35, -s * 0.5])); }
  // the bubble: it grows, wobbles and pops
  const x = jo(body, [0, 0.35, 0.43]); x.add(me(K.ball(0.17), K.mat('#ff4f9d', { finish: 'gloss', env: 0.1 }), [0, 0, 0.15]), me(K.ball(0.04, 0.03, 0.01), K.glow('#ffffff'), [-0.06, 0.08, 0.285], [-0.4, -0.4, 0.5])); R.J.bubble = x;
  body.add(curve([[0, 0.42, -0.38], [0.05, 0.46, -0.45], [0.02, 0.52, -0.47], [-0.04, 0.48, -0.49], [0, 0.42, -0.54]], 0.028, D));
  for (const s of [-1, 1]) { const a = jo(body, [s * 0.36, 0.44, 0.12]); a.add(me(K.ball(0.1, 0.16, 0.1), P, [s * 0.05, -0.07, 0.03], [0, 0, s * 0.6]), me(K.ball(0.065, 0.055, 0.065), '#a23468', [s * 0.125, -0.19, 0.045])); R.J[s < 0 ? 'armL' : 'armR'] = a; const f = jo(R.J.hop, [s * 0.18, 0, 0.04]); f.add(me(K.loft([[0, 0.1, 0.12, 0.02], [0.05, 0.115, 0.135, 0.02]], { seg: 14, rings: 4 }), '#a23468'), me(K.loft([[0.05, 0.11, 0.13, 0.02], [0.15, 0.12, 0.13], [0.23, 0.08, 0.08]], { seg: 14, rings: 6 }), P)); R.J[s < 0 ? 'footL' : 'footR'] = f; }
  return R;
};
const munch = () => { // a treasure chest that bites
  const R = rig(), { body } = R.J, C = '#e2558f', D = '#a92f66', G = K.mat('#ffc93c', { finish: 'metal' }), base = jo(body, [0, 0.1, 0]);
  base.add(me(K.rbox(0.92, 0.36, 0.64, 0.07, 3), C, [0, 0.18, 0]), me(K.rbox(0.8, 0.05, 0.52, 0.02), '#5a1636', [0, 0.35, 0])); for (const s of [-1, 1]) base.add(me(K.rbox(0.12, 0.39, 0.68, 0.045, 2), G, [s * 0.36, 0.18, 0])); base.add(me(K.rbox(0.96, 0.08, 0.68, 0.035), D, [0, 0.33, 0]));
  const lid = jo(base, [0, 0.36, -0.3]); R.J.x = lid; const arch = (r, w) => { const p = []; for (let i = 0; i <= 14; i++) { const a = PI * i / 14; p.push([cos(a) * r, sin(a) * r * 0.82]); } return K.extrude(p, w, { bevel: 0.03 }); };
  lid.add(me(arch(0.33, 0.86), C, [0, 0.02, 0.3], [0, PI / 2, 0])); for (const s of [-1, 1]) lid.add(me(arch(0.35, 0.1), G, [s * 0.36, 0.02, 0.3], [0, PI / 2, 0])); lid.add(me(K.rbox(0.96, 0.08, 0.68, 0.035), D, [0, 0.03, 0.3]), me(K.rbox(0.17, 0.17, 0.07, 0.03), G, [0, 0.12, 0.62]), me(K.ball(0.03, 0.04, 0.02), '#5a1636', [0, 0.12, 0.66]));
  const tooth = new THREE.ConeGeometry(0.052, 0.12, 8); for (let i = 0; i < 6; i++) { lid.add(me(tooth, '#ffffff', [-0.35 + i * 0.14, -0.045, 0.59], [PI, 0, 0])); if (i < 5) base.add(me(tooth, '#ffffff', [-0.28 + i * 0.14, 0.41, 0.29])); }
  for (const s of [-1, 1]) eye(R, base, s * 0.18, 0.5, 0.05, 0.085, 0.1, { yaw: s * 0.1, white: '#fff3a8', pitch: -0.15 });
  const t = jo(base, [0.02, 0.37, 0.1]); R.J.tongue = t; t.add(me(K.tube([V3(0, 0, 0), V3(0, 0.05, 0.16), V3(0.01, 0.02, 0.29), V3(0.03, -0.12, 0.34)], (v) => 0.1 * (1 - 0.35 * v), 0.03, { seg: 10, rings: 14 }), '#ff7aa8'));
  for (const [x, z, k] of [[-1, 1, 'footL'], [1, 1, 'footR'], [-1, -1, 'backL'], [1, -1, 'backR']]) { const f = jo(R.J.hop, [x * 0.32, 0, z * 0.2]); f.add(me(K.ball(0.1, 0.085, 0.1), G, [0, 0.075, 0])); R.J[k] = f; }
  return R;
};
const robinette = () => {
  const R = rig(), { body } = R.J, B = '#a9744a', L = '#c8945f', BR = '#ea4b34', GR = '#2f8f55';
  body.add(me(K.loft([[0.13, 0.12, 0.12], [0.2, 0.27, 0.26, 0.02], [0.36, 0.345, 0.33, 0.02], [0.54, 0.32, 0.3], [0.7, 0.29, 0.275], [0.84, 0.23, 0.22], [0.94, 0.1, 0.1], [0.96, 0.02, 0.02]], { seg: 28, rings: 22 }), B), me(K.ball(0.245, 0.27, 0.12), BR, [0, 0.4, 0.262], [-0.06, 0, 0]), me(K.ball(0.225, 0.14, 0.1), '#ffe9cf', [0, 0.69, 0.2], [-0.15, 0, 0]));
  for (const s of [-1, 1]) eye(R, body, s * 0.115, 0.72, 0.262, 0.05, 0.072, { white: null, yaw: s * 0.4, pitch: -0.1 }); body.add(me(new THREE.ConeGeometry(0.058, 0.15, 10), '#ffb52e', [0, 0.645, 0.36], [PI / 2 + 0.12, 0, 0]));
  // cap: a long green peak, a rolled brim and a red feather
  const cap = jo(body, [0, 0.82, 0]); cap.rotation.set(-0.1, 0, 0.1); cap.add(me(K.loft([[0, 0.28, 0.34, 0.05], [0.05, 0.25, 0.31, 0.03], [0.14, 0.2, 0.24, -0.02], [0.24, 0.1, 0.13, -0.1], [0.29, 0.02, 0.03, -0.18]], { seg: 22, rings: 14 }), GR), me(K.ring(0.02, 0.285, 0.335, 0.035, 0.05, { cz: 0.04 }), '#1f6b3d')); const x = jo(cap, [0.24, 0.05, -0.04]); x.add(me(leaf(0.38, 0.065), '#ff5a4d', [0, 0, 0], [-0.55, 0, -0.35])); R.J.x = x;
  body.add(me(leaf(0.4, 0.13), B, [0, 0.3, -0.26], [-1.25, 0, 0]));
  // quiver
  const q = jo(body, [-0.16, 0.56, -0.3]); q.rotation.set(-0.25, 0, 0.45); q.add(me(new THREE.CylinderGeometry(0.075, 0.06, 0.34, 14), '#7a4a2a')); for (const [a, b] of [[-0.03, 0], [0.03, 0.02], [0, -0.03]]) q.add(me(K.ball(0.026, 0.06, 0.026), '#ffffff', [a, 0.22, b]));
  for (const s of [-1, 1]) { const a = jo(body, [s * 0.3, 0.56, 0.04]); a.add(me(K.loft([[-0.36, 0.01, 0.02], [-0.28, 0.035, 0.08], [-0.14, 0.05, 0.125], [0, 0.045, 0.09], [0.04, 0.01, 0.02]], { seg: 12, rings: 12 }), L, [0, 0, 0], [0, 0, s * 0.35])); R.J[s < 0 ? 'armL' : 'armR'] = a; if (s > 0) { const b = jo(a, [0.13, -0.2, 0.15]); b.add(curve([[0, 0.36, -0.12], [0, 0.24, 0.02], [0, 0.09, 0.06], [0, 0, 0.03], [0, -0.09, 0.06], [0, -0.24, 0.02], [0, -0.36, -0.12]], 0.027, '#ffd257'), curve([[0, 0.355, -0.12], [0, 0, -0.13], [0, -0.355, -0.12]], 0.008, '#ffffff')); } const f = jo(R.J.hop, [s * 0.12, 0, 0.03]); f.add(me(new THREE.CylinderGeometry(0.026, 0.03, 0.18, 8), '#ffb52e', [0, 0.1, 0])); for (let i = -1; i < 2; i++) f.add(me(K.ball(0.028, 0.022, 0.07), '#ffb52e', [i * 0.045, 0.022, 0.055], [0, i * 0.5, 0])); R.J[s < 0 ? 'footL' : 'footR'] = f; }
  return R;
};
const mole = () => {
  const R = rig(), { body } = R.J, B = '#6f5a78', L = '#bda3b4', Y = '#ffc52e';
  body.add(me(K.gradY(K.loft([[0.05, 0.24, 0.23], [0.12, 0.36, 0.34], [0.32, 0.4, 0.38], [0.52, 0.36, 0.35], [0.7, 0.29, 0.29], [0.8, 0.13, 0.13], [0.82, 0.03, 0.03]], { seg: 28, rings: 18 }), 0.05, 0.7, '#574463', '#857090'), '#ffffff'), me(K.ball(0.25, 0.2, 0.1), L, [0, 0.24, 0.31], [0.1, 0, 0]));
  body.add(me(K.loft([[0, 0.13, 0.12], [0.1, 0.115, 0.1], [0.19, 0.065, 0.06], [0.23, 0.02, 0.02]], { seg: 16, rings: 10 }), L, [0, 0.49, 0.28], [PI / 2 - 0.08, 0, 0]), me(K.ball(0.065, 0.055, 0.05), '#ff7f9e', [0, 0.52, 0.51]));
  for (const s of [-1, 1]) { const g = jo(body, [s * 0.125, 0.61, 0.285]); g.rotation.y = s * 0.3; g.add(me(new THREE.TorusGeometry(0.08, 0.022, 8, 20), '#3b3f58'), me(K.ball(0.078, 0.078, 0.02), K.mat('#bfeeff', { finish: 'gloss' }))); R.J.lids.push(jo(g, [0, 0, 0.02], me(K.ball(0.028, 0.042, 0.014), INK, [0, 0, 0.012]))); body.add(me(new THREE.CylinderGeometry(0.022, 0.012, 0.055, 6), '#ffffff', [s * 0.03, 0.405, 0.42])); }
  // hard hat with a lamp
  const h = jo(body, [0, 0.7, -0.01]); R.J.x = h; h.add(me(K.loft([[0, 0.31, 0.31], [0.09, 0.3, 0.3], [0.19, 0.22, 0.22], [0.25, 0.08, 0.08], [0.26, 0.01, 0.01]], { seg: 24, rings: 12 }), K.mat(Y, { finish: 'satin' })), me(K.loft([[0, 0.34, 0.36, 0.05], [0.035, 0.345, 0.37, 0.05], [0.05, 0.31, 0.32, 0.03]], { seg: 24, rings: 5 }), '#e39a17'), me(K.rbox(0.07, 0.07, 0.4, 0.03), '#e39a17', [0, 0.235, -0.02]), me(new THREE.CylinderGeometry(0.075, 0.06, 0.08, 14), '#5b6076', [0, 0.13, 0.3], [PI / 2, 0, 0]), me(K.ball(0.062, 0.062, 0.025), K.glow('#fff7bf'), [0, 0.13, 0.342]));
  body.add(me(K.ring(0.19, 0.4, 0.38, 0.03, 0.045), '#8a4f2a'), me(K.rbox(0.12, 0.1, 0.05, 0.02), Y, [0, 0.19, 0.4]));
  for (const s of [-1, 1]) { const a = jo(body, [s * 0.34, 0.46, 0.08]); a.add(me(K.ball(0.1, 0.17, 0.1), B, [s * 0.06, -0.1, 0.04], [0, 0, s * 0.55]), me(K.ball(0.12, 0.1, 0.075), '#ffa9b8', [s * 0.15, -0.23, 0.09])); for (let i = -1; i < 2; i++) a.add(me(new THREE.ConeGeometry(0.027, 0.11, 8), '#ffffff', [s * 0.15 + i * 0.068, -0.31, 0.13], [PI - 0.35, 0, 0])); R.J[s < 0 ? 'armL' : 'armR'] = a; if (s > 0) { const w = jo(a, [0.17, -0.2, 0.15]); w.rotation.set(0.7, 0, -0.15); w.add(me(K.rbox(0.06, 0.36, 0.045, 0.02), K.mat('#c9d2e0', { finish: 'metal' }), [0, 0.14, 0]), me(new THREE.TorusGeometry(0.075, 0.032, 8, 16, TAU * 0.76), K.mat('#c9d2e0', { finish: 'metal' }), [0, 0.38, 0], [0, 0, PI / 2 + 0.42 * 1.8])); } const f = jo(R.J.hop, [s * 0.17, 0, 0.08]); f.add(me(K.ball(0.11, 0.06, 0.16), '#ffa9b8', [0, 0.055, 0.05])); R.J[s < 0 ? 'footL' : 'footR'] = f; }
  return R;
};

// ---------- one set of motions, worn differently by each
const gate = (u, a, b, c, d) => K.sstep(a, b, u) * (1 - K.sstep(c, d, u));
function animate(o, t, { anim = 'idle' } = {}) {
  const J = o.userData.J, soft = J.soft || 1, w = t * TAU * 1.9, hit = anim === 'attack' ? min(1, t / 0.5) : 0, hurt = anim === 'hurt' ? max(0, 1 - t / 0.7) : 0, win = anim === 'happy', go = anim === 'walk';
  const wind = gate(hit, 0, 0.3, 0.3, 0.5), out = gate(hit, 0.35, 0.55, 0.6, 1), hop = J.hop, b = J.body; let sq = 0.022 * sin(t * 2.6) * soft, y = 0, tilt = 0, roll = 0;
  if (go) { y = abs(sin(w)) * 0.09 * soft; sq += 0.07 * cos(w * 2) * soft; roll = J.footL ? sin(w) * 0.08 : 0; tilt = 0.08; } if (win) { const q = (t * 1.7) % 1; y = 0.34 * 4 * q * (1 - q); sq += q < 0.1 || q > 0.9 ? 0.16 : -0.05; }
  sq += 0.18 * wind * soft - 0.12 * out * soft + 0.2 * hurt * sin(t * 22) * soft; tilt += -0.22 * wind + 0.36 * out - 0.3 * hurt; if (J.float) y += J.float * (1 + sin(t * 2.3));
  hop.position.y = y; b.rotation.set(tilt, 0, roll); b.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
  for (const [k, s] of [['L', -1], ['R', 1]]) { const a = J['arm' + k], f = J['foot' + k], q = J['back' + k]; if (a) a.rotation.set((go ? sin(w) * 0.5 * s : 0.05 * sin(t * 2.6 + s)) + 1.0 * wind - 1.9 * out - (win ? 2.5 : 0), 0, s * (0.06 + 0.05 * sin(t * 2.1) + 0.5 * hurt + (win ? 0.4 : 0))); for (const [g, d] of [[f, 0], [q, PI]]) if (g) { const p = w + (s > 0 ? PI : 0) + d; g.position.copy(g.userData.home); if (go) { g.position.z += cos(p) * 0.09; g.position.y += max(0, -sin(p)) * 0.1; } if (win) g.position.y += y; } }
  if (J.x) { if (o.userData.kind === 'munch') { J.x.rotation.x = -(0.42 + 0.06 * sin(t * 2.2) + 0.55 * wind + (go ? 0.16 * abs(sin(w)) : 0) + (win ? 0.25 * abs(sin(t * 9)) : 0)) * (1 - 0.92 * out); J.tongue.scale.z = 1 + 0.08 * sin(t * 3) - 0.6 * out; J.tongue.rotation.y = 0.18 * sin(t * 1.7); } else if (o.userData.kind === 'mole') J.x.position.y = J.x.userData.home.y + 0.05 * (go ? abs(cos(w)) : 0) + 0.16 * hurt; else J.x.rotation.z = 0.12 * sin(t * 2.3) + 0.25 * (go ? sin(w * 2) : 0); }
  if (J.bubble) { const u = (t * 0.32 + 0.35) % 1, k = u < 0.86 ? 0.2 + 0.85 * K.sstep(0, 0.8, u) + 0.03 * sin(t * 9) : max(0.12, 0.2 - (u - 0.86)); J.bubble.scale.setScalar(k * (1 + 0.35 * out)); }
  const shut = hurt > 0.3 || (anim === 'idle' && t % 3.7 > 3.58); for (const l of J.lids) l.scale.y = shut ? 0.14 : 1;
}
const wrap = (kind, f) => ({ id: 'sum_' + kind, build(o = {}) { const R = f(o); R.root.userData.J = R.J; R.root.userData.kind = kind; return R.root; }, animate, anims: ['idle', 'walk', 'attack', 'hurt', 'happy'] });
export const CREATURES = { slime: wrap('slime', slime), gloomp: wrap('gloomp', gloomp), flurry: wrap('flurry', flurry), gumbo: wrap('gumbo', gumbo), munch: wrap('munch', munch), robinette: wrap('robinette', robinette), mole: wrap('mole', mole) };
