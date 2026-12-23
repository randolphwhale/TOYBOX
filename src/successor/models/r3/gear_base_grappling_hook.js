// Grappling Hook: a hand launcher with an open reel on its back. The rope is wound on the reel, runs over the top through a steel
// guide into the barrel and out to a forged steel hook: a spear point with three sickle claws that cage the muzzle when stowed.
// Dark body, orange band, slanted red grip and a pale barbed head, as the Build 42 one had. Grip at the origin (middle of the fist), points along +Z.
import * as K from '../kit.js';
import { atlas, gearMat, colours, crisp, block, fill, fade, wood } from './_weapons_gear.js';
import { makePip } from '../pip.js';
const { V3, TAU, THREE, clamp, mix, sstep } = K;

const CY = 0.235, DY = 0.335, DZ = -0.045;         // height of the barrel's axis; middle of the reel
const FLANGE = 0.153, WOUND = 0.114, ROPE_R = 0.019; // reel: outside, and the middle of the rope wound on it
export const MUZZLE = [0, CY, 0.332], STOW = 0.33;  // mouth of the collar; where the hook's eye sits when stowed
const DESIGN = { body: '#46546f', band: '#f48c28', grip: '#d5392f', steel: '#cbd6e4' };

// ---------- the painted picture
const INK = '#141a30';
function picture(c) {
  const ring = (g, x, y, r, col, w) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
  return atlas(256, {
    cheek: { at: [0, 0, 112, 100], shine: [0.12, 0.8], paint(g, w, h) { // side plate, seen from the side: z across, y up
      g.scale(w / 80, h / 72); w = 80; h = 72; fill(g, w, h, c('body')); fade(g, 0, 0, w, h * 0.55, c('body', '#6d83a8'), 0.75, 'up'); fade(g, 0, h * 0.45, w, h * 0.55, c('body', '#2a3050'), 0.8, 'down');
      const o = CHEEK.map(([z, y]) => cheekPx(z, y, w, h)); g.lineJoin = 'round'; const rim = (col, wd) => { K.poly(g, o, null); g.strokeStyle = col; g.lineWidth = wd; g.stroke(); }; for (const wd of [14, 11]) rim(K.hex(INK, 0.16), wd); rim(c('body', '#8ea3c6'), 5);
      const [bx, by] = cheekPx(DZ, DY, w, h); K.blob(g, bx, by + 2, 19, INK, 0.7);
    } },
    flange: { at: [112, 0, 96, 96], shine: [0.3, 0.7], paint(g, w, h) {
      g.scale(w / 64, h / 64); w = h = 64; const m = w / 2, disc = (r, col) => K.oval(g, m, m, r, r, col); fill(g, w, h, c('band')); ring(g, m, m, 31, c('band', '#ffc46a'), 2.4); for (const [r, a] of [[28, 0.3], [27.2, 0.4], [26.4, 0.6], [25.6, 0.9]]) disc(r, K.hex(c('body', '#20263f'), a)); for (const [r, a] of [[24.6, 0.4], [23.8, 0.5], [23, 1]]) disc(r, K.hex(c('body', '#56688c'), a));
      const q = g.createRadialGradient(m, m, 8, m, m, 25); q.addColorStop(0, K.hex(c('body', '#252b47'), 0.9)); q.addColorStop(0.65, K.hex(c('body', '#3a4766'), 0.5)); q.addColorStop(1, K.hex(c('body', '#8ea4c8'), 0.65)); g.fillStyle = q; g.beginPath(); g.arc(m, m, 24, 0, TAU); g.fill();
      const slot = (col, wd, r = 17) => { for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(m, m, r, (i - 0.27) * TAU / 3, (i + 0.27) * TAU / 3); g.strokeStyle = col; g.lineWidth = wd; g.lineCap = 'round'; g.stroke(); } }; // three openings: the rope shows through
      slot(c('body', '#232a45'), 9); slot('#8f6843', 6, 17.4);
      slot(K.hex(c('body', '#a4b8d8'), 0.5), 11, 17); slot(c('body', '#94a8ca'), 9.8, 17); slot(c('body', '#1b2038'), 8.2); slot('#8a6240', 6.2, 17.3); slot('#b98d58', 3.4, 17.7);
    } },
    barrel: { at: [0, 156, 56, 72], shine: [0.12, 0.85], paint(g, w, h) { // round it, from the top (left) to the underside (right); up = towards the muzzle
      fill(g, w, h, c('body')); fade(g, 0, 0, w * 0.4, h, c('body', '#6d83a8'), 0.7, 'left'); fade(g, w * 0.45, 0, w * 0.55, h, c('body', '#2a3050'), 0.85, 'right');
      fade(g, 0, h - 16, w, 16, INK, 0.6, 'down'); fade(g, 0, 0, w, 10, INK, 0.55, 'up');
    } },
    band: { at: [160, 100, 24, 56], shine: [0.1, 0.9], paint(g, w, h) { fill(g, w, h, c('band')); fade(g, 0, 0, w, h * 0.45, c('band', '#ffbd5c'), 0.7, 'up'); fade(g, 0, h * 0.5, w, h * 0.5, c('band', '#b04a22'), 0.85, 'down'); g.fillStyle = c('band', '#ffd489'); g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h); } },
    claw: { at: [208, 0, 24, 100], shine: [0.42, 0.35], paint(g, w, h) { // across: inner edge, flank, outer ridge. up = the point
      fill(g, w, h, c('steel', '#a9b9d4')); g.fillStyle = c('steel', '#dde6f2'); g.fillRect(w * 0.5, 0, w * 0.5, h); fade(g, 0, 0, w * 0.5, h, c('steel', '#66779d'), 0.75, 'left'); fade(g, w * 0.5, 0, w * 0.34, h, c('steel', '#b3c1d8'), 0.8, 'left');
      fade(g, 0, h * 0.66, w, h * 0.34, c('steel', '#5a6890'), 0.75, 'down'); g.fillStyle = c('steel', '#fbfdff'); g.fillRect(w - 4, 0, 4, h); g.fillRect(w * 0.5 - 1, 0, 2.4, h * 0.86); fade(g, 0, 0, w, h * 0.3, '#ffffff', 0.75, 'up');
    } },
    steel: { at: [232, 0, 24, 100], shine: [0.8, 0.2], paint(g, w, h) { // turned steel: across = round it from the top, up = towards the point
      fill(g, w, h, c('steel')); fade(g, w * 0.4, 0, w * 0.6, h, c('steel', '#8593b3'), 0.7, 'right');
    } },
    edge: { at: [224, 100, 32, 24], shine: [0.1, 0.6], paint(g, w, h) { fill(g, w, h, c('body', '#7d91b5')); } },
    bore: { at: [208, 100, 16, 56], shine: [0.15, 0], paint(g, w, h) { fill(g, w, h, '#1c2138'); fade(g, 0, 0, w, h * 0.5, c('steel', '#7886a6'), 0.9, 'up'); } },
    tip: { at: [168, 160, 40, 72], shine: [0.42, 0.3], paint(g, w, h) { // across: hollow to ridge. up = the point
      fill(g, w, h, c('steel', '#a3b2cf')); fade(g, 0, 0, w * 0.7, h, c('steel', '#7a8ab0'), 0.85, 'left'); fade(g, w * 0.45, 0, w * 0.55, h, c('steel', '#dfe8f4'), 0.9, 'right');
      fade(g, 0, h * 0.6, w, h * 0.4, c('steel', '#66769c'), 0.5, 'down'); fade(g, 0, 0, w, h * 0.35, '#ffffff', 0.7, 'up'); g.fillStyle = c('steel', '#fbfdff'); g.fillRect(w - 7, 0, 7, h);
    } },
    collar: { at: [0, 100, 56, 56], shine: [0.12, 0.6], paint(g, w, h) { // round it, from the top to the underside; up = the mouth
      fill(g, w, h, c('body')); fade(g, 0, 0, w * 0.45, h, c('body', '#7186ab'), 0.8, 'left'); fade(g, w * 0.45, 0, w * 0.55, h, c('body', '#2a3050'), 0.85, 'right'); fade(g, 0, h * 0.55, w, h * 0.45, INK, 0.45, 'down');
    } },
    trigger: { at: [212, 160, 40, 48], shine: [0.1, 0.8], paint(g, w, h) { // across: the back, the side, the front edge
      fill(g, w, h, c('band')); fade(g, 0, 0, w * 0.55, h, c('band', '#c95a1e'), 0.8, 'left'); fade(g, 0, 0, w * 0.8, h * 0.4, c('band', '#9c3f1c'), 0.6, 'up'); g.fillStyle = c('band', '#ffc257'); g.fillRect(w * 0.8, 0, w * 0.2, h);
    } },
    groove: { at: [224, 124, 32, 32], shine: [0.7, 0.2], paint(g, w, h) { fill(g, w, h, c('steel', '#8794b2')); fade(g, w * 0.4, 0, w * 0.6, h, c('steel', '#4a5578'), 0.8, 'right'); fade(g, 0, h * 0.35, w, h * 0.65, c('steel', '#4a5578'), 0.55, 'down'); } },
    frame: { at: [184, 100, 24, 56], shine: [0.1, 0.6], paint(g, w, h) { fill(g, w, h, c('body', '#3b4762')); fade(g, 0, 0, w, h * 0.35, c('body', '#7488ab'), 0.8, 'up'); fade(g, 0, h * 0.5, w, h * 0.5, c('body', '#232842'), 0.8, 'down'); } },
    grip: { at: [64, 156, 96, 84], paint(g, w, h) { // round it, up = the top. Leather tape wound upward, each turn lapping the one below
      fill(g, w, h, c('grip')); const n = 5, p = h / n, sl = p; // the tape climbs one turn each time round, so the ends of the cell meet
      for (let i = -1; i <= n; i++) { const y = i * p, B = (d, col, wd) => K.line(g, [[-2, y + sl + d + 2 * sl / w], [w + 2, y + d - 2 * sl / w]], col, wd); const l = [[0, y + sl], [w, y], [w, y + p], [0, y + sl + p]]; g.save(); K.poly(g, l, null); g.clip(); for (let k = 0; k < 6; k++) B(p * (0.62 + k * 0.08), K.hex(c('grip', '#8e1b2b'), 0.2), p * 0.5); B(p * 0.28, K.hex(c('grip', '#ff7a5c'), 0.6), p * 0.26); g.restore(); B(0, c('grip', '#6d1426'), 2); }
      fade(g, 0, 0, w, 12, c('grip', '#5e1024'), 0.7, 'up'); fade(g, 0, h - 8, w, 8, c('grip', '#5e1024'), 0.5, 'down');
    } },
    coil: { at: [64, 100, 64, 56], paint(g, w, h) { for (const i of [0, 1]) ropeBit(g, 0, i * h / 2, w, h / 2, 8); } }, // two turns, half the way round
    strand: { at: [128, 100, 32, 56], paint(g, w, h) { g.translate(w, 0); g.rotate(Math.PI / 2); ropeBit(g, 0, 0, h, w, 5, 0.35); } },
  });
}
// a piece of twisted rope lying across the cell: n turns of the twist along w, dark where it curves away
function ropeBit(g, x, y, w, h, n, edge = 1) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#f0d8a4'; g.fillRect(x, y, w, h);
  const s = w / n, S = (X, a, b) => [[X + a, y + h], [X + a + s * 0.15, y + h * 0.7, X + a + s * 0.55, y + h * 0.5], [X + a + s * 0.95, y + h * 0.3, X + a + s * 1.1, y], [X + b + s * 1.1, y], [X + b + s * 0.95, y + h * 0.3, X + b + s * 0.55, y + h * 0.5], [X + b + s * 0.15, y + h * 0.7, X + b, y + h]];
  for (let i = -2; i <= n; i++) { const X = x + i * s; K.poly(g, S(X, 0, s * 0.42), K.hex('#d09c58', 0.6)); K.poly(g, S(X, 0, s * 0.17), K.hex('#9a6432', 0.9)); } // each strand: pale crown, tan flank, dark seam
  fade(g, x, y, w, h * 0.32, '#7a4526', 0.8 * edge, 'up'); fade(g, x, y + h * 0.68, w, h * 0.32, '#7a4526', 0.8 * edge, 'down'); g.restore();
}

// ---------- shapes
const TURNS = 4;
const own = (g, i) => [g.attributes.uv.getX(i), g.attributes.uv.getY(i)];
const alongZ = (g) => g.rotateX(Math.PI / 2), alongX = (g) => g.rotateZ(-Math.PI / 2);
const round = (x, y, cy = 0) => Math.abs(Math.atan2(x, y - cy)) / Math.PI; // 0 at the top, 1 underneath, the same on both sides
// a turned shape along +Z, no empty triangles at its poles. Hard edges wherever two bands meet at more than 30 degrees
const lathe = (prof, seg) => { const g = K.lathe(prof, { seg, smoothing: 1 }).toNonIndexed(), p = g.attributes.position, u = g.attributes.uv, P = [], U = [], A = V3(), B = V3(), C = V3(); for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A); if (B.cross(C).length() > 1e-8) for (let k = i; k < i + 3; k++) { P.push(p.getX(k), p.getY(k), p.getZ(k)); U.push(u.getX(k), u.getY(k)); } } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return o; };
const turn = (prof, seg = 16, deg = 30) => crisp(alongZ(lathe(prof, seg)), deg), reel = (prof, seg = 20, deg = 30) => crisp(alongX(lathe(prof, seg)), deg);
const rod = (a, b, r, seg = 7) => { const A = V3(...a), B = V3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())); A.add(B).multiplyScalar(0.5); return g.translate(A.x, A.y, A.z); };

// side plate of the reel's cradle, [z, y]: a wide foot that narrows to a round eye for the axle
const CHEEK = [[0.105, 0.145], [0.105, 0.27], ...[50, 80, 110, 140, 170].map((a) => [DZ + Math.cos(a * Math.PI / 180) * 0.056, DY + Math.sin(a * Math.PI / 180) * 0.056]), [-0.138, 0.2], [-0.138, 0.145]];
const cheekPx = (z, y, w, h) => [(z + 0.15) / 0.268 * w, h - (y - 0.135) / 0.268 * h];
function plate(pts, x0, x1, b) { // flat plate standing in the z-y plane, bevelled on its outer face (x1) only. The outline must be convex
  const n = pts.length, pos = [], inn = pts.map((p, i) => { const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], e = [p[0] - a[0], p[1] - a[1]], f = [c[0] - p[0], c[1] - p[1]], le = Math.hypot(...e), lf = Math.hypot(...f), n1 = [-e[1] / le, e[0] / le], n2 = [-f[1] / lf, f[0] / lf], k = b / (1 + n1[0] * n2[0] + n1[1] * n2[1]); return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k]; });
  const xb = x1 - Math.sign(x1 - x0) * b, V = (p, x) => [x, p[1], p[0]], tri = (a, q, c) => pos.push(...a, ...q, ...c);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (i && j) { tri(V(inn[i], x1), V(inn[j], x1), V(inn[0], x1)); tri(V(pts[j], x0), V(pts[i], x0), V(pts[0], x0)); } for (const [p, xp, q, xq] of [[pts, x0, pts, xb], [pts, xb, inn, x1]]) { tri(V(p[i], xp), V(p[j], xp), V(q[j], xq)); tri(V(p[i], xp), V(q[j], xq), V(q[i], xq)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); if (x1 > x0) K.flip(g); return crisp(g, 28);
}
// one claw, [out, along, half width, outer height, inner height]: a kite section with a sharp ridge outside and a sharp edge inside
const CLAW = [[0.028, 0.098, 0.036, 0.03, 0.03], [0.075, 0.139, 0.037, 0.035, 0.032], [0.115, 0.158, 0.038, 0.039, 0.032], [0.152, 0.163, 0.038, 0.041, 0.032], [0.186, 0.156, 0.038, 0.041, 0.031], [0.215, 0.138, 0.037, 0.04, 0.029], [0.238, 0.111, 0.033, 0.035, 0.025], [0.252, 0.075, 0.027, 0.029, 0.02], [0.255, 0.025, 0.017, 0.019, 0.013], [0.238, -0.05, 0, 0, 0]];
function claw() {
  const pos = [], uv = [], n = CLAW.length, R = CLAW.map(([r, z, w, o, i], k) => { const a = CLAW[Math.max(0, k - 1)], b = CLAW[Math.min(n - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nr = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; return [[0, r + nr * o, z + nz * o], [w, r, z], [0, r - nr * i, z - nz * i], [-w, r, z]]; }), U = [1, 0.5, 0, 0.5];
  const put = (k, e) => { pos.push(...R[k][e]); uv.push(U[e], k / (n - 1)); };
  for (let k = 0; k < n - 1; k++) for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; put(k, e); put(k, f); put(k + 1, f); if (k < n - 2) { put(k, e); put(k + 1, f); put(k + 1, e); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return crisp(g, 30);
}

function build(A) { // the three meshes: body, reel, hook
  const U = A.uv, onto = (g, name, fn) => U(g, name, fn ?? ((...a) => own(g, a[6]))), up = (g, name, k = 1) => { g.computeBoundingBox(); const { min, max } = g.boundingBox; return U(g, name, (x, y) => [0.5, (y - min.y) / (max.y - min.y) * k]); };
  const steel = (prof, seg, deg, name = 'steel') => { const g = turn(prof, seg, deg); return U(g, name, (x, y, z) => [round(x, y), 0.5]); };
  const barrel = U(turn([[0.088, 0.1], [0.088, 0.285]], 16), 'barrel', (x, y, z) => [round(x, y), (z - 0.1) / 0.185]);
  const band = U(turn([[0.086, 0.176], [0.101, 0.18], [0.101, 0.23], [0.086, 0.234]], 16), 'band', (x, y, z) => [(z - 0.172) / 0.066, 1 - round(x, y)]);
  const collar = [U(turn([[0.086, 0.258], [0.114, 0.274], [0.114, 0.332]], 16), 'collar', (x, y, z) => [round(x, y), (z - 0.258) / 0.074]), steel([[0.114, 0.332], [0.084, 0.332]], 16, 60, 'edge'), U(turn([[0.084, 0.332], [0, 0.262]], 16), 'bore', (x, y, z) => [0.5, (z - 0.262) / 0.07])];
  const cheeks = [1, -1].map((s) => U(plate(CHEEK, s * 0.087, s * 0.111, 0.008), 'cheek', (x, y, z) => { const [a, b] = cheekPx(z, y, 1, 1); return [a, 1 - b]; }));
  const bolts = [1, -1].map((s) => up(K.place(reel([[0.036, 0], [0.03, 0.02], [0, 0.02]], 6), { p: [s * 0.109, DY, DZ], s: [s, 1, 1] }), 'steel'));
  const slab = new THREE.BoxGeometry(0.204, 0.036, 0.25).translate(0, 0.152, -0.014); slab.setIndex([...slab.index.array].slice(12).filter((_, i) => i < 12 || i >= 18)); // no sides or front: the cheeks and the front block cover them
  const floor = up(slab, 'frame', 0.42), front = up(block(0.206, 0.176, 0.036, 0.008).translate(0, 0.222, 0.116), 'frame');
  const G0 = V3(0, 0.352, 0.166), G1 = V3(0, 0.318, 0.212), top = V3(0, DY + WOUND, DZ + 0.03), dir = G1.clone().sub(G0).normalize();
  const guide = U(rod(G0.toArray(), G0.clone().addScaledVector(dir, 0.09).toArray(), 0.035, 7), 'band', (x, y, z) => [0.5, 0.75]), lip = U(new THREE.RingGeometry(0.018, 0.035, 7, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), dir.clone().negate())).translate(...G0.toArray()), 'edge');
  const link = rod(top.toArray(), G0.clone().addScaledVector(dir, 0.03).toArray(), ROPE_R, 6); onto(link, 'strand');
  const grip = K.loft([[-0.18, 0.056, 0.07, -0.092, 3], [-0.09, 0.047, 0.054, -0.05, 2.8], [0.02, 0.046, 0.05, -0.008, 2.8], [0.142, 0.055, 0.078, 0.04, 3]], { seg: 12, capA: false, capB: false }); onto(grip, 'grip');
  const butt = up(crisp(K.loft([[-0.206, 0.064, 0.08, -0.104, 3], [-0.176, 0.064, 0.08, -0.091, 3], [-0.17, 0.05, 0.062, -0.088, 3]], { seg: 12, capB: false }), 28), 'frame');
  const trigger = crisp(K.extrude([[0.078, 0.14], [0.13, 0.14], [0.116, 0.114], [0.109, 0.088], [0.111, 0.06], [0.098, 0.05], [0.086, 0.072], [0.08, 0.1]], 0.042, { bevel: 0.007, bevelSeg: 1 }).rotateY(-Math.PI / 2), 28); U(trigger, 'trigger', (x, y, z, nx, ny, nz) => [nz > 0.3 ? 0.95 : nz < -0.3 ? 0.1 : 0.5, (y - 0.05) / 0.09]);
  const body = K.merge([barrel, band, ...collar].map((g) => g.translate(0, CY, 0)).concat(cheeks, bolts, floor, front, guide, lip, link, grip, butt, trigger));
  // the reel, round its own axle
  const flange = (s) => { const g = reel([[0.1, -0.008], [FLANGE, -0.008], [FLANGE, 0.009], [0, 0.009]], 20); if (s < 0) K.place(g, { s: [-1, 1, 1] }); g.translate(s * 0.074, 0, 0); return U(g, 'flange', (x, y, z) => [0.5 + z / FLANGE * 0.5, 0.5 + y / FLANGE * 0.5]); };
  const cp = [], cw = 0.134; for (let i = 0; i < TURNS; i++) cp.push([WOUND - 0.006, -cw / 2 + i * cw / TURNS], [WOUND + 0.011, -cw / 2 + (i + 0.5) * cw / TURNS]); cp.push([WOUND - 0.006, cw / 2]);
  const raw = alongX(lathe(cp, 12)), ru = raw.attributes.uv, coil = (() => { // the cell holds two turns and half the way round, so every turn is painted at twice the size
    U(raw, 'coil', (x, y, z, a, b, c, i) => { const t = i - i % 3, mu = (ru.getX(t) + ru.getX(t + 1) + ru.getX(t + 2)) / 3, mv = (ru.getY(t) + ru.getY(t + 1) + ru.getY(t + 2)) / 3; return [ru.getX(i) * 2 - Math.floor(mu * 2), ru.getY(i) * TURNS / 2 - Math.floor(mv * TURNS / 2)]; }); return crisp(raw, 75); })();
  const drum = K.merge([flange(1), flange(-1), coil]);
  const bone = (g, k) => { const n = g.attributes.position.count, a = new Uint16Array(n * 4), w = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = k; w[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return g; }; // body and reel are one mesh on two joints: one draw call
  // the hook. Its origin is the eye, where the rope is tied
  const tipR = turn([[0.074, 0.172], [0.05, 0.226], [0, 0.335]], 6, 25), tp = tipR.attributes.position, third = (x, y) => Math.abs(((Math.atan2(x, y) / TAU * 3) % 1 + 1) % 1 - 0.5) * 2; // three ridges, in line with the claws, and three hollows
  const tip = U(tipR, 'tip', (x, y, z) => [Math.hypot(x, y) < 0.001 ? 0.9 : third(x, y), (z - 0.172) / 0.163]); for (let i = 0; i < tp.count; i++) { const k = 1 - 0.3 * (1 - third(tp.getX(i), tp.getY(i))); tp.setXY(i, tp.getX(i) * k, tp.getY(i) * k); } const tipG = crisp(tip, 25);
  const hub = [steel([[0, -0.066], [0.042, -0.012]], 8, 30, 'groove'), steel([[0.042, -0.012], [0.042, 0.012], [0.027, 0.024]], 8), steel([[0.027, 0.024], [0.027, 0.088]], 8, 30, 'groove'), steel([[0.027, 0.088], [0.07, 0.1], [0.07, 0.172], [0.045, 0.176]], 9)];
  const one = claw(); U(one, 'claw', (x, y, z, a, b, c, i) => own(one, i));
  const hook = K.merge([tipG, ...hub, ...[0, 1, 2].map((i) => K.place(one.clone(), { r: [0, 0, i * TAU / 3] }))]);
  return { body: K.merge([bone(body, 0), bone(drum.translate(0, DY, DZ), 1)]), hook };
}
const cordGeo = () => { const g = new THREE.CylinderGeometry(ROPE_R, ROPE_R, 1, 7, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5); return g; }; // from 0 to 1 along +Z
const ropeTexture = () => K.paint(16, 32, (g, w, h) => { g.translate(w, 0); g.rotate(Math.PI / 2); ropeBit(g, 0, 0, h, w, 2, 0.25); }, { wrap: true });

// one picture and one material for every copy with the same colours
const sets = new Map(); let SHAPES, CORD;
function look(palette) {
  const key = Object.keys(DESIGN).map((k) => palette?.[k] || '').join(); if (sets.has(key)) return sets.get(key);
  const A = picture(colours(DESIGN, palette)); SHAPES ??= build(A); const s = gearMat({ map: A.map, shine: A.shine }); sets.set(key, s); return s;
}
// Nodes: launcher (still part), drum (the reel, turns on X), claw (the hook), rope, muzzle
function addWeapon(M, parent = null, palette = null) {
  const w = M.joint('launcher', parent), mat = look(palette); CORD ??= gearMat({ map: ropeTexture() });
  const drum = M.joint('drum', w, [0, DY, DZ]), body = new THREE.SkinnedMesh(SHAPES.body, mat); body.name = 'body'; body.castShadow = body.receiveShadow = true; body.userData.keep = true; w.add(body);
  body.bind(new THREE.Skeleton([w, drum], [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, -DY, -DZ)]), new THREE.Matrix4()); // drawn in the launcher's own space, wherever that is
  const claw = M.joint('claw', w, [0, CY, STOW]); M.add(SHAPES.hook, mat, claw, { name: 'hook' });
  const rope = M.joint('rope', w, [0, CY, 0.262]); M.add(cordGeo(), CORD, rope, { name: 'cord' }); rope.visible = false;
  M.socket('muzzle', w, MUZZLE); return w;
}
// puts the hook's eye at `at` (launcher space; none = stowed), turned by twist about its own axis, stretches the rope to it and
// turns the reel by as much as has run off it
const _d = V3(0, 0, 0), _t = new THREE.Quaternion(), FWD = V3(0, 0, 1), HOME = V3(0, CY, STOW);
export function poseWeapon(J, at = null, twist = 0) {
  J.claw.position.copy(at || HOME); _d.subVectors(J.claw.position, J.rope.position); const l = _d.length(); _d.divideScalar(l);
  J.rope.quaternion.setFromUnitVectors(FWD, _d); J.claw.quaternion.copy(J.rope.quaternion).multiply(_t.setFromAxisAngle(FWD, twist)); J.rope.scale.set(1, 1, l); J.rope.visible = !!at && l > 0.08;
  J.drum.rotation.x = at ? (l - (STOW - 0.262)) / WOUND : 0;
  if (J.rope.visible) { const g = J.rope.children[0].geometry, p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, p.getZ(i) * l / 0.09); u.needsUpdate = true; } // the twist keeps its size
}
export function weapon(opts = {}) { const M = new K.Model('base_grappling_hook'); addWeapon(M, null, opts.palette); return M.bake(); }

// ---------- views
function buildField(opts = {}) {
  const M = new K.Model('gear_base_grappling_hook'), f = M.joint('float', null, [0, 0.72, 0]), tilt = M.joint('tilt', f); tilt.rotation.set(-0.3, -0.9, 0, 'YXZ'); tilt.scale.setScalar(1.15); tilt.userData.rest.r.copy(tilt.rotation); tilt.userData.rest.s.copy(tilt.scale);
  const w = addWeapon(M, tilt, opts.palette); w.position.set(0, -0.16, -0.17); w.userData.rest.p.copy(w.position); return M.root;
}
function buildHeld(opts = {}) {
  const M = new K.Model('held'), pip = makePip(); M.pip = pip; M.root.add(pip.root); M.grip = V3(0.59, 0.93, 3.5);
  const w = addWeapon(M, null, opts.palette); pip.J.handR.add(w); M.gun = w; return M;
}
// the same shot, 3 m to the top of a low board wall, so the whole flight is in the picture. One claw comes down behind the beam and its point goes into the wood
let BOARDS; const WALL_D = 0.3, WALL_BACK = -0.002; // the beam's depth; its back face, seen from the hook's eye
function buildWall(opts) {
  const M = buildHeld(opts); M.pip.root.position.z = -1.6; M.grip.z -= 1.6; BOARDS ??= gearMat({ map: K.paint(128, 128, (g, w, h) => { wood(g, w, h, { base: '#c08a54', dark: '#8a5630', light: '#e6bb84', n: 8, seed: 9 }); }) });
  const top = M.grip.y - ROPE_R, z = M.grip.z + WALL_BACK - WALL_D / 2, w = M.joint('wall', null, [M.grip.x, 0, z]), lay = (g, u, along) => { // the grain runs along the beam and up the boards; cut ends show plain wood
    const p = g.attributes.position, n = g.attributes.normal, a = g.attributes.uv; for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), end = (along ? nx : ny) > 0.8, q = along ? [end ? z * 0.1 : nz > ny ? y : z, x] : [nx > nz ? z : x, y]; a.setXY(i, 0.5 + u + q[0] * 0.8, end ? 0.5 : 0.5 + q[1] * 0.85); } return g; };
  const parts = [lay(block(1.0, 0.27, WALL_D, 0.02), 0, true).translate(0, top - 0.135, 0)]; for (const i of [-1, 0, 1]) parts.push(lay(block(0.29, top - 0.24, 0.17, 0.014), 0.3 * i, false).translate(i * 0.3, (top - 0.24) / 2, 0));
  const g = K.merge(parts); M.add(K.shadeBelow(g, 0, 0.5, 0.72), BOARDS, w, { name: 'wall' });
  M.chips = [0, 1, 2, 3, 4].map((i) => { const c = M.joint('chip' + i, w, [0, top - 0.2, -WALL_BACK]); M.add(lay(block(0.075, 0.03, 0.045, 0.008), 0.1 * i, true), BOARDS, c, { name: 'chip' }); c.visible = false; return c; }); return M;
}
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), E = new THREE.Euler();
// one hand forward and a little out to the side, the other back for balance. The launcher stays level
function holdPose(M, t, dt, { kick = 0, lean = 0 } = {}) {
  const { pip } = M, J = pip.joints; pip.pose(t, 'stand', dt); const b = Math.sin(t * 2.1);
  J.head.rotation.set(-0.04, 0.03, 0.11 + 0.02 * b); J.spine.rotation.set(0.03 - lean * 0.2 - kick * 0.1, 0.05, 0.03); // he leans his head a little away, so the reel stays clear of his cheek
  J.armR.rotation.set(-1.17 - 0.03 * b - kick * 0.1, 0, 1.08); J.foreR.rotation.set(-0.12 + lean * 0.05, 0, 0); J.handR.rotation.set(0, -0.8, 0);
  J.armL.rotation.set(0.5 + lean * 0.35 + 0.03 * b, 0, -0.75 - lean * 0.2); J.foreL.rotation.set(-0.7, 0, 0);
  J.legL.rotation.set(-0.3 - lean * 0.1, 0, -0.05); J.footL.rotation.x = 0.3 + lean * 0.1; J.shinL.rotation.x = 0; J.legR.rotation.set(0.28, 0, 0.06); J.shinR.rotation.x = 0.05; J.footR.rotation.x = -0.3;
  J.hips.position.y -= 0.012; pip.root.updateMatrixWorld(true); const w = M.gun; w.parent.getWorldQuaternion(q1).invert(); pip.root.getWorldQuaternion(q2); q1.multiply(q2).multiply(q2.setFromEuler(E.set(-kick * 0.18, 0, 0))); w.quaternion.copy(q1); w.position.set(0, 0, 0); w.updateMatrixWorld(true);
}
const bump = (t, a, b, c, d) => sstep(a, b, t) * (1 - sstep(c, d, t));
const T_FIRE = 2.8, _p = V3(0, 0, 0); // seconds
function animFire(group, t, dt) { // 0.4 shoot, 0.85 lands, 1.0 grips and pulls tight, 1.75 lets go, 2.4 home
  const M = group.userData.model, u = t % T_FIRE; M.rest();
  const wall = !!M.chips, off = wall ? 1.75 : 0.95, home = off + 0.65; // with nothing to grip it comes straight back
  const taut = wall ? bump(u, 1.0, 1.12, 1.6, 1.75) : 0, kick = bump(u, 0.39, 0.44, 0.48, 0.75) + 0.6 * bump(u, home - 0.04, home, home + 0.02, home + 0.25);
  holdPose(M, t, dt, { kick, lean: taut });
  const f = clamp((u - 0.4) / 0.45, 0, 1), back = clamp((u - off) / 0.65, 0, 1), out = u < off, go = out ? 1 - (1 - f) ** 1.5 : 1 - back ** 1.6;
  _p.copy(M.grip); M.root.localToWorld(_p); M.gun.worldToLocal(_p); _p.z += out ? 0.1 * (1 - sstep(0.95, 1.05, u)) : 0; _p.lerp(HOME, 1 - go);
  _p.y += 0.34 * (out ? Math.sin(Math.PI * Math.min(1, f * 0.8)) * (1 - sstep(0.85, 0.95, u)) : 1.4 * Math.sin(Math.PI * Math.sqrt(back)) * (1 - back)); // over the top, then down behind it
  poseWeapon(M.J, go > 0.001 ? _p : null, Math.PI * (out ? sstep(0, 0.7, f) : 1 - sstep(0.4, 1, back)));
  if (wall) M.chips.forEach((c, i) => { const k = (u - 1.0) / 0.45, a = i - 2; c.visible = k > 0 && k < 1; if (!c.visible) return; c.position.x += a * 0.2 * k; c.position.y += 0.5 * k - 0.85 * k * k + 0.03 * (i % 2); c.position.z += (0.14 + 0.05 * (i % 2)) * k; c.rotation.set(k * 7 + i, k * 5 * a, 0); c.scale.setScalar(1 - k * k); }); // splinters where the point goes in
}

export default {
  id: 'gear_base_grappling_hook', label: 'Grappling Hook', family: 'Weapons', old: 'gear_base_grappling_hook',
  blurb: 'A dark steel launcher with an open reel of rope on its back, an orange band and a red wrapped grip. The rope runs over the reel, through the barrel and out to a bright steel hook with a spear point and three claws.',
  palette: [{ key: 'body', label: 'Body', design: DESIGN.body }, { key: 'band', label: 'Reel and band', design: DESIGN.band }, { key: 'grip', label: 'Grip', design: DESIGN.grip }, { key: 'steel', label: 'Hook', design: DESIGN.steel }],
  build: buildField, anims: ['idle'],
  animate(group, t) { const J = group.userData.model.rest(); J.float.position.y += 0.035 * Math.sin(t * 2.2); J.float.rotation.y = t * 1.1; },
  hitbox: [{ type: 'cylinder', size: [0.6, 1.35], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: (o) => buildHeld(o).root, anims: ['idle', 'fire'], hitbox: [], animate(group, t, { anim, dt }) { if (anim === 'fire') return animFire(group, t, dt); const M = group.userData.model; M.rest(); holdPose(M, t, dt); poseWeapon(M.J); } },
    { label: 'Firing at a wall', build: (o) => buildWall(o).root, anims: ['fire'], hitbox: [], animate(group, t, { dt }) { animFire(group, t, dt); } },
  ],
  notes: 'weapon({ palette }) returns the bare launcher: grip at the origin (middle of the fist), points along +Z. Nodes: launcher, drum (the reel, turns on X; it is a joint of the one skinned launcher mesh, so copy the weapon with weapon() or SkeletonUtils.clone, not with .clone()), claw (the hook; its origin is the eye the rope is tied to, reparent it to the world while it flies), '
    + 'rope (a cylinder 1 m long along +Z: aim it and set scale.z to the length), muzzle (0, 0.235, 0.332). poseWeapon(J, at, twist) does all of it for a hook position in launcher space, turns the reel by the rope that has run out and keeps the twist of the rope its true size; no position = stowed. '
    + 'The claws curve back and bite when pulled: land the hook past the edge, turned so that one claw points down, then pull. '
    + 'The game looks up no node by name today; weapons.js takes the tip of the bounding box as the muzzle, so give the record a muzzle. '
    + 'In the Held views the right hand is turned 0.8 rad about the forearm and the launcher is then levelled; the grip needs the same in the game. In the field it is shown at 1.15 times its held size. The wall and its splinters belong to the preview.',
};
