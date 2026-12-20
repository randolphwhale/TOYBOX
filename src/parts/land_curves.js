// Stream D owns (land_* prefix). Curved track / road pieces: curved path (with optional rise), banked turn, S-curve,
// spiral ramp, half pipe, round corner, bumpy road. Colliders: chains of circular prisms with analytic top() functions
// (see gfx/curvekit.js), so the walkable surface matches the mesh closely.
// These parts take uniform scale; their props (radius, width, angle...) change the footprint and def.sizeFor(part) reports it.
// V1-08: UVs are in world metres at any scale (sweepGeo scale option), number props carry soft (slider) / hard (typed) ranges
// with no arbitrary caps (spiral up to 40 turns, radius / length / rise up to 64 m); meshes stay inside the triangle budget by
// coarsening their segment length, railings are instanced.
import * as THREE from 'three';
import { surface } from '../collision/shapes.js';
import { sweepGeo, pathChain, cylChain, quarterDiscBoxes } from '../gfx/curvekit.js';
import { sectionBudget } from '../terrain/sectionDetail.js';
import { numProp, segmentsFor } from '../terrain/index.js';
import { P, scaleOf } from '../gfx/partkit.js';

const STYLES = ['grass', 'stone', 'checker', 'sand', 'snow', 'sandstone', 'candy', 'ice', 'dirt', 'castle', 'moss', 'jungle', 'autumn', 'mud', 'rock', 'brick', 'wood', 'metal', 'tiles', 'paper', 'cloud', 'crystal', 'lava', 'neon', 'asphalt'];
const styleProp = (def = 'grass') => ({ type: 'select', label: 'Style', options: STYLES, default: def, tip: 'Look of the top and sides' });
const deg = Math.PI / 180;

function styleMats(kit, style) {
  if (style === 'checker') return { top: kit.texMat('checker', 0xffd27a), side: kit.texMat('checker', 0xf0a04a, { ao: 0.3 }), vTile: 2, sideTile: 2, topTile: 2 };
  return kit.soilInfo(style);
}
function sweptMesh(kit, f, n, m, style, extra = {}) {
  const mm = styleMats(kit, style);
  const geo = sweepGeo(f, n, m, { vTile: mm.vTile, sideTile: mm.sideTile, topTile: mm.topTile, ...extra });
  const mesh = new THREE.Mesh(geo, [mm.top, mm.side]); mesh.castShadow = mesh.receiveShadow = true;
  return kit.group(mesh);
}
// shift a raw f(t,s) so the footprint's bounding box is centred on the origin; returns {f, bx, bz, w, d}
function centre(fRaw, n = 24) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i <= n; i++) for (const s of [-1, 0, 1]) { const [x, , z] = fRaw(i / n, s); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const bx = (x0 + x1) / 2, bz = (z0 + z1) / 2;
  return { f: (t, s) => { const r = fRaw(t, s); return [r[0] - bx, r[1], r[2] - bz, r[3]]; }, bx, bz, w: x1 - x0, d: z1 - z0 };
}

// ---------- arcs (curved path / banked turn) ----------
function arcSpec(pr, defaults) {
  const R = Math.max(1, Math.min(64, pr.radius ?? defaults.radius)), w = Math.min(Math.max(0.5, pr.width ?? defaults.width), 2 * R - 0.2);
  const ang = Math.max(5, Math.min(360, pr.angle ?? defaults.angle)) * deg;
  const rise = pr.rise ?? defaults.rise ?? 0, thick = Math.max(0.2, pr.thick ?? defaults.thick ?? 1), bank = pr.bank ?? defaults.bank ?? 0;
  const bankF = (s) => bank * Math.pow((s + 1) / 2, 1.6);
  // circle centre at (-R, 0): t=0 starts at the origin heading +Z and bends toward -X
  const raw = (t, s) => { const a = ang * t, rho = R + (s * w) / 2; return [-R + Math.cos(a) * rho, thick + rise * t + bankF(s), Math.sin(a) * rho, 0]; };
  const c = centre(raw);
  const angOf = (x, z) => { let a = Math.atan2(z + c.bz, x + c.bx + R); if (a < -Math.PI / 2) a += Math.PI * 2; return Math.min(ang, Math.max(0, a)); };
  const top = (x, z) => { const a = angOf(x, z); const s = Math.max(-1, Math.min(1, (Math.hypot(x + c.bx + R, z + c.bz) - R) / (w / 2))); return thick + rise * (a / ang) + bankF(s); };
  return { ...c, R, w, ang, rise, thick, bank, top, n: segmentsFor(ang * (R + w / 2), 0.5, bank ? 40 : 16, 16000, 8), m: bank ? 8 : 2 };
}
function arcColliders(sp) {
  const flat = !sp.rise && !sp.bank;
  return pathChain((t) => { const [x, , z] = sp.f(t, 0); return [x, z]; }, sp.w, { y0: 0, h: sp.thick + Math.max(0, sp.rise) + Math.max(0, sp.bank), top: flat ? null : sp.top });
}
const sizeOfArc = (d, pr = {}) => { const s = arcSpec(pr, d); return [+s.w.toFixed(2), +(s.thick + Math.max(0, s.rise) + Math.max(0, s.bank)).toFixed(2), +s.d.toFixed(2)]; };

const CURVE_D = { radius: 4, width: 2, angle: 90, rise: 0, thick: 1 };
const BANK_D = { radius: 6, width: 4, angle: 90, rise: 0, thick: 0.5, bank: 1.5 };

// ---------- S-curve ----------
function sSpec(pr) {
  const shift = Math.max(-64, Math.min(64, pr.shift ?? 3)), len = Math.max(2, Math.min(64, pr.length ?? 8)), w = Math.max(0.5, Math.min(32, pr.width ?? 2)), rise = Math.max(0, Math.min(64, pr.rise ?? 0)), thick = Math.max(0.2, pr.thick ?? 1);
  const cx = (t) => shift * (0.5 - 0.5 * Math.cos(Math.PI * t)) - shift / 2;
  const f = (t, s) => {
    const dxdt = shift * 0.5 * Math.PI * Math.sin(Math.PI * t), dzdt = len; const l = Math.hypot(dxdt, dzdt);
    const tx = dxdt / l, tz = dzdt / l; // +s = (tz, -tx)
    return [cx(t) + tz * s * (w / 2), thick + rise * t, len * (t - 0.5) - tx * s * (w / 2), 0];
  };
  const top = (x, z) => thick + rise * Math.max(0, Math.min(1, z / len + 0.5));
  return { f, w, len, shift, rise, thick, top, cx };
}

// ---------- spiral ----------
// V2-11: sc = part scale; the start lip stays a 25 cm step-up in world metres at any size (a 16x ramp used to start with a 4 m wall)
function spiralSpec(pr, sc = [1, 1, 1]) {
  const R = Math.max(1.5, Math.min(64, pr.radius ?? 3.5)), w = Math.min(Math.max(1, Math.min(16, pr.width ?? 2)), 2 * R - 0.6), turns = Math.max(0.25, Math.min(40, pr.turns ?? 1)), climb = Math.max(2.6, Math.min(64, pr.climb ?? 4)), th = 0.5;
  const total = Math.PI * 2 * turns, rise = climb * turns;
  const lip = 0.25 / Math.max(1, sc[1] || 1);
  const hAt = (a) => lip + (climb * a) / (Math.PI * 2); // starts low enough to step onto
  const f = (t, s) => { const a = total * t, rho = R + (s * w) / 2; const y = hAt(a); return [Math.cos(a) * rho, y, Math.sin(a) * rho, Math.max(0, y - th)]; };
  return { R, w, turns, climb, th, total, rise, hAt, f, core: Math.max(0.3, R - w / 2) };
}

function halfPipeTop(x) { const ax = Math.abs(x); if (ax <= 1) return 0.25; const t = Math.min(1, (ax - 1) / 3); return 0.25 + 2.75 * (1 - Math.sqrt(Math.max(0, 1 - t * t))); }

const curves = [
  {
    id: 'curve_path', category: 'land', label: 'Curved Path', description: 'Quarter-circle path (set radius, width, angle; add rise for a curved ramp)', size: sizeOfArc(CURVE_D), scaleMode: 'uniform',
    props: {
      radius: numProp('Radius', 4, [1.5, 16], [1.5, 64], 0.5, 'Distance from the turn centre to the middle of the path (m)'), width: numProp('Width', 2, [1, 8], [0.5, 32], 0.5, 'Path width (m)'),
      angle: numProp('Angle', 90, [15, 180], [5, 360], 15, 'How far the path bends (degrees); 360 = full ring'), rise: numProp('Rise', 0, [0, 8], [0, 64], 0.5, 'Height gained from start to end: makes a curved ramp (m)'),
      thick: numProp('Height', 1, [0.5, 4], [0.2, 32], 0.5, 'Thickness of the path at its start (m)'), style: styleProp('grass'),
    },
    sizeFor: (part) => sizeOfArc(CURVE_D, P(part)),
    buildMesh: (part, kit) => { const sp = arcSpec(P(part), CURVE_D); return sweptMesh(kit, sp.f, sp.n, sp.m, P(part).style ?? 'grass', { scale: scaleOf(part) }); },
    colliders: (part) => arcColliders(arcSpec(P(part), CURVE_D)),
  },
  {
    id: 'banked_curve', category: 'land', label: 'Banked Turn', description: 'Wide curve whose outer edge tilts up, great for karts', size: sizeOfArc(BANK_D), scaleMode: 'uniform',
    props: {
      radius: numProp('Radius', 6, [3, 20], [1.5, 64], 0.5, 'Distance from the turn centre to the middle of the road (m)'), width: numProp('Width', 4, [2, 12], [0.5, 32], 0.5, 'Road width (m)'),
      angle: numProp('Angle', 90, [30, 180], [5, 360], 15, 'How far the road bends (degrees)'), bank: numProp('Bank height', 1.5, [0, 4], [0, 16], 0.25, 'How much higher the outer edge is than the inner edge (m)'),
      thick: numProp('Base', 0.5, [0.25, 3], [0.2, 32], 0.25, 'Thickness under the inner edge (m)'), style: styleProp('checker'),
    },
    sizeFor: (part) => sizeOfArc(BANK_D, P(part)),
    buildMesh: (part, kit) => {
      const sp = arcSpec(P(part), BANK_D); const g = sweptMesh(kit, sp.f, sp.n, sp.m, P(part).style ?? 'checker', { scale: scaleOf(part) });
      // kerb stripes along the outer lip
      // kerb stripes every 0.8 m of the outer lip (two instanced colours: one draw call each, any length)
      const k = Math.max(4, Math.min(4000, Math.round((sp.ang * (sp.R + sp.w / 2) * scaleOf(part)[0]) / 0.8))); const sk = 1 / scaleOf(part)[0];
      const geo = new THREE.BoxGeometry(0.7 * sk, 0.06, 0.18).translate(0, 0.03, 0); const kerb = new THREE.Group();
      const im = [0xff4d4d, 0xffffff].map((c, ci) => { const m = new THREE.InstancedMesh(geo, kit.mat(c), Math.ceil((k - ci) / 2)); m.receiveShadow = true; kerb.add(m); return m; });
      const o = new THREE.Object3D(); const cnt = [0, 0];
      for (let i = 0; i < k; i++) { const t = (i + 0.5) / k; const [x, y, z] = sp.f(t, 0.97); o.position.set(x, y - 0.02 + (i % 2) * 0.004, z); o.rotation.set(0, -sp.ang * t - Math.PI / 2, 0); o.updateMatrix(); im[i % 2].setMatrixAt(cnt[i % 2]++, o.matrix); }
      g.add(kerb);
      return g;
    },
    colliders: (part) => arcColliders(arcSpec(P(part), BANK_D)),
  },
  {
    id: 's_curve', category: 'land', label: 'S-Curve', description: 'Path that wiggles sideways (set shift, length, width, rise)', size: [5, 1, 8], scaleMode: 'uniform',
    props: {
      shift: numProp('Shift', 3, [-12, 12], [-64, 64], 0.5, 'Sideways offset between the two ends (m); negative wiggles the other way'), length: numProp('Length', 8, [4, 32], [2, 64], 1, 'Distance between the two ends (m)'),
      width: numProp('Width', 2, [1, 8], [0.5, 32], 0.5, 'Path width (m)'), rise: numProp('Rise', 0, [0, 8], [0, 64], 0.5, 'Height gained from start to end (m)'),
      thick: numProp('Height', 1, [0.5, 4], [0.2, 32], 0.5, 'Thickness of the path at its start (m)'), style: styleProp('grass'),
    },
    sizeFor: (part) => { const sp = sSpec(P(part)); return [+(Math.abs(sp.shift) + sp.w).toFixed(2), sp.thick + sp.rise, sp.len]; },
    buildMesh: (part, kit) => { const sp = sSpec(P(part)); return sweptMesh(kit, sp.f, Math.max(12, Math.ceil(sp.len * 2)), 2, P(part).style ?? 'grass', { scale: scaleOf(part) }); },
    colliders: (part) => { const sp = sSpec(P(part)); return pathChain((t) => { const [x, , z] = sp.f(t, 0); return [x, z]; }, sp.w, { y0: 0, h: sp.thick + Math.max(0, sp.rise), top: sp.rise ? sp.top : null }); },
  },
  {
    id: 'spiral_ramp', category: 'land', label: 'Spiral Ramp', description: 'Corkscrew ramp around a tower (set turns, climb per turn, radius)', size: [9, 4.5, 9], scaleMode: 'uniform',
    props: {
      radius: numProp('Radius', 3.5, [2, 16], [1.5, 64], 0.5, 'Distance from the tower centre to the middle of the ramp (m)'), width: numProp('Width', 2, [1, 6], [1, 16], 0.5, 'Ramp width (m)'),
      turns: numProp('Turns', 1, [0.25, 10], [0.25, 40], 0.25, 'How many times the ramp goes round (up to 40)'), climb: numProp('Climb per turn', 4, [3, 12], [2.6, 64], 0.5, 'Height gained by each full turn (m)'),
      style: styleProp('stone'),
    },
    sizeFor: (part) => { const sp = spiralSpec(P(part), scaleOf(part)); const d = 2 * (sp.R + sp.w / 2); return [d, +(sp.hAt(sp.total) + 0.75).toFixed(2), d]; },
    buildMesh: (part, kit) => {
      const sc = scaleOf(part);
      const sp = spiralSpec(P(part), sc); const style = P(part).style ?? 'stone';
      // V2-11: the ramp's inner edge sinks into the tower (twice the tower's facet sagitta) and the tower top stands 4 cm proud,
      // so no two surfaces coincide (they crossed and shimmered, worst when scaled up and seen from far away)
      const coreSeg = Math.max(12, Math.min(48, Math.round(sp.core * 8)));
      const sink = Math.min(sp.w * 0.3, 2 * sp.core * (1 - Math.cos(Math.PI / coreSeg)) + 0.03 / Math.max(sc[0], sc[2]));
      const fIn = (t, s) => { const r = sp.f(t, s); if (s > -1 + 1e-6) return r; const k = (sp.core - sink) / sp.core; return [r[0] * k, r[1], r[2] * k, r[3]]; };
      const g = sweptMesh(kit, fIn, segmentsFor(sp.total * (sp.R + sp.w / 2), 0.4, 12, 15000, 16), 2, style, { scale: sc });
      const mm = styleMats(kit, style === 'grass' || style === 'sand' || style === 'snow' ? 'stone' : style);
      const coreH = sp.hAt(sp.total) + 0.04 / Math.max(1e-3, sc[1]);
      const core = new THREE.CylinderGeometry(sp.core, sp.core, coreH, coreSeg).translate(0, coreH / 2, 0);
      g.add(kit.terrain(core, { top: coreH, scale: sc, topMat: mm.top, sideMat: mm.side, topTile: mm.topTile ?? 1, sideTile: mm.sideTile ?? 1, vTile: mm.vTile ?? 1, radialU: true }));
      // railing posts every 1.6 m on the outer edge: two instanced meshes, so 40 turns cost the same draw calls as one
      // (capped at 160 posts, ~9k triangles: a 40-turn tower spaces them wider instead of blowing the budget)
      const k = Math.max(6, Math.min(160, Math.round((sp.total * (sp.R + sp.w / 2)) / 1.6)));
      const postG = new THREE.CylinderGeometry(0.06, 0.06, 0.7, 5).translate(0, 0.35, 0), knobG = new THREE.SphereGeometry(0.09, 6, 4).translate(0, 0.66, 0);
      const posts = new THREE.InstancedMesh(postG, kit.mat(0xfff3dc), k + 1), knobs = new THREE.InstancedMesh(knobG, kit.mat(0xffc94a), k + 1);
      const o = new THREE.Object3D();
      for (let i = 0; i <= k; i++) { const [x, y, z] = sp.f(i / k, 0.92); o.position.set(x, y, z); o.updateMatrix(); posts.setMatrixAt(i, o.matrix); knobs.setMatrixAt(i, o.matrix); }
      for (const m of [posts, knobs]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); g.add(m); }
      return g;
    },
    colliders: (part) => {
      const sp = spiralSpec(P(part), scaleOf(part)); const r = sp.w / 2;
      const out = [{ shape: 'cyl', offset: [0, 0, 0], radius: sp.core, h: sp.hAt(sp.total), flags: { solid: true } }];
      // overlapping discs every w/3 (coarser only past 6000 discs: a ~40-turn, 60 m radius ramp)
      const len = sp.total * sp.R; const k = Math.max(2, Math.min(Math.ceil(len / (sp.w / 3)), Math.max(6000, Math.ceil(len / (sp.w * 0.9)))));
      const dA = ((r / Math.max(0.5, sp.core)) * sp.climb) / (Math.PI * 2) * 1.25 + 0.05;
      for (let i = 0; i <= k; i++) {
        const ac = (sp.total * i) / k; const x = Math.cos(ac) * sp.R, z = Math.sin(ac) * sp.R;
        const yc = sp.hAt(ac); const y0 = Math.max(0, yc - sp.th - dA), h = yc + dA - y0;
        const aOf = (px, pz) => { let a = Math.atan2(pz, px); a = ac + Math.atan2(Math.sin(a - ac), Math.cos(a - ac)); return Math.min(sp.total, Math.max(0, a)); };
        out.push(...cylChain([[x, z]], r, { y0, h, top: (px, pz) => sp.hAt(aOf(px, pz)), bottom: (px, pz) => Math.max(y0, sp.hAt(aOf(px, pz)) - sp.th) }));
      }
      return out;
    },
  },
  {
    id: 'half_pipe', category: 'land', label: 'Half Pipe', description: 'U-shaped trough with curved walls (runs along Z)', size: [8, 3, 6], scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const s = new THREE.Shape(); s.moveTo(-4, 0); s.lineTo(4, 0); s.lineTo(4, 3);
      for (let i = 0; i <= 40; i++) { const x = 4 - (8 * i) / 40; s.lineTo(x, halfPipeTop(x)); }
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 6, bevelEnabled: false, curveSegments: 4 }); geo.translate(0, 0, -3);
      return kit.group(kit.terrain(geo, { top: (x) => halfPipeTop(x), scale: scaleOf(part), topMat: kit.texMat('checker', 0x7fd0ff), sideMat: kit.texMat('stone', 0xc9ced8, { ao: 0.35 }), topTile: 1, sideTile: 1, vTile: 1, isTop: (n) => Math.abs(n.z) < 0.5 && n.y > 0.05 }));
    },
    colliders: () => [surface(8, 3, 6, (u) => halfPipeTop(u * 4) / 3)],
  },
  {
    id: 'round_corner', category: 'land', label: 'Round Corner', description: 'Quarter-round block for smooth outside corners', size: [2, 1, 2], scaleMode: 'xyz',
    props: { style: styleProp('grass') },
    buildMesh: (part, kit) => {
      const s = new THREE.Shape(); s.moveTo(-1, 1); s.lineTo(1, 1); s.absarc(-1, 1, 2, 0, -Math.PI / 2, true); s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 20 }); geo.rotateX(-Math.PI / 2);
      const mm = styleMats(kit, P(part).style ?? 'grass');
      return kit.group(kit.terrain(geo, { top: 1, scale: scaleOf(part), topMat: mm.top, sideMat: mm.side, vTile: mm.vTile, sideTile: mm.sideTile }));
    },
    colliders: () => quarterDiscBoxes(2, 1, 8),
  },
  {
    id: 'bumpy_road', category: 'land', label: 'Bumpy Road', description: 'Rolling wavy track along Z', size: [2, 1.5, 8], scaleMode: 'xyz',
    props: { bumps: numProp('Bumps', 2, [1, 12], [1, 64], 1, 'Number of humps along the road'), style: styleProp('grass') },
    buildMesh: (part, kit) => {
      const k = Math.round(P(part).bumps ?? 2); const top = (z) => 0.6 + 0.45 * (1 - Math.cos(Math.PI * 2 * k * (z / 8 + 0.5)));
      return sweptMesh(kit, (t, s) => { const z = (t - 0.5) * 8; return [s, top(z), z, 0]; }, Math.max(16, 8*k, Math.min(2048, Math.floor((sectionBudget(part)-4)/12), Math.round(16 * k * Math.sqrt(scaleOf(part)[2])))), 1, P(part).style ?? 'grass', { scale: scaleOf(part) });
    },
    colliders: (part) => { const k = Math.round(P(part).bumps ?? 2); return [surface(2, 1.5, 8, (u, v) => (0.6 + 0.45 * (1 - Math.cos(Math.PI * 2 * k * ((v + 1) / 2)))) / 1.5)]; },
  },
];

export default curves;
