import { box, cyl } from '../collision/shapes.js';
// Furniture remade for the successor: colours, looks and solid shape, for its models (kits/home/models/remade.js, loaded with the home kit)
// and its pieces (parts/kit_home.js, always loaded). Each stands beside its legacy piece: 'pine_bed' is the remade 'base_pine_bed'.
//   variant  the three colourways of the home system's own decorating (0, 1, 2)
// dev/qa/successor/remadeFurniture.test.mjs holds these to the models' own numbers.
const v = (part) => +part?.props?.variant || 0, by = (...c) => (part) => c[v(part)] || c[0], slot = (key, label, design) => ({ key, label, design });
const SOFT = 9; // m/s: a soft seat gives a little less than an NPC's head
const soft = { bouncy: SOFT };
const legs = (x, z, h) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(0.14, h, 0.14, [a * x, 0, b * z]));
export const REMADE_FURNITURE = {
  bookcase: {
    size: [1, 1.8, 0.4], palette: [slot('wood', 'Wood', '#e6b272'), slot('inside', 'Inside', '#80502f'), slot('books', 'Books', '#ea5240'), slot('books2', 'More books', '#22b0ac')],
    look: { key: 'fill', label: 'Books', tip: 'How many books stand on it when you have written none yourself', options: [['full', 'Full'], ['half', 'Half full'], ['empty', 'Empty']] },
    cols: () => [box(0.94, 1.69, 0.378, [0, 0, -0.011]), box(1, 0.11, 0.4, [0, 1.69, 0])],
  },
  dining_table: {
    size: [1.5, 0.78, 1], palette: [slot('wood', 'Wood', '#dea75f'), slot('runner', 'Runner', by('#6db4e6', '#d9443c')), slot('vase', 'Vase', '#2f62b8')],
    look: { key: 'runner', label: 'Table top', tip: 'With a cloth and a vase of flowers, or bare so that things can stand on all of it', options: [['laid', 'Runner and vase'], ['bare', 'Bare wood']] },
    cols: (part) => [box(1.5, 0.09, 1, [0, 0.69, 0]), ...legs(0.653, 0.411, 0.69), ...(part?.props?.runner === 'bare' ? [] : [cyl(0.096, 0.235, [-0.37, 0.78, 0])])],
  },
  floor_lamp: {
    size: [0.54, 1.7, 0.54], palette: [slot('wood', 'Wood', '#b0783e'), slot('shade', 'Shade', by('#5f98f2', '#ffc736', '#ff7f9d'))],
    cols: () => [cyl(0.235, 0.075), cyl(0.046, 1.105, [0, 0.075, 0]), cyl(0.265, 0.445, [0, 1.18, 0])],
  },
  pine_bed: {
    size: [1.5, 1, 2], palette: [slot('wood', 'Wood', '#f2bd68'), slot('quilt', 'Quilt', by('#3f74dc', '#ef6486', '#8f62d6')), slot('linen', 'Sheet and pillows', '#fbf1df')],
    cols: () => [box(1.4, 0.54, 1.7, [0, 0, 0], soft), box(1.5, 0.7, 0.15, [0, 0, -0.925]), box(0.47, 0.87, 0.15, [-0.515, 0, -0.925]), box(0.47, 0.87, 0.15, [0.515, 0, -0.925]), box(1.5, 0.54, 0.15, [0, 0, 0.925])],
  },
  stool: {
    size: [0.5, 0.6, 0.5], seat: { y: 0.57 }, palette: [slot('wood', 'Wood', '#dea75f'), slot('cushion', 'Cushion', by('#f0606a', '#4a74dc', '#a681e4'))],
    cols: () => [cyl(0.23, 0.44), cyl(0.22, 0.168, [0, 0.44, 0], soft)],
  },
  stove: {
    size: [0.8, 1, 0.6], palette: [slot('enamel', 'Enamel', by('#0899e2', '#d92a35', '#74c795')), slot('trim', 'Control strip', '#ffeabc'), slot('pot', 'Saucepan', by('#f04a30', '#2f6fc4', '#f04a30'))],
    look: { key: 'state', label: 'Stove', tip: 'Cooking: the window glows and the pan steams', options: [['cooking', 'Cooking'], ['off', 'Off']] },
    cols: () => [box(0.8, 0.95, 0.58, [0, 0, -0.01]), box(0.74, 0.115, 0.035, [0, 0.95, -0.2725]), cyl(0.12, 0.2, [0.185, 0.964, 0])],
  },
};
export const lookOf = (key, part) => { const l = REMADE_FURNITURE[key].look, p = part?.props?.[l?.key]; return l && (l.options.some(([x]) => x === p) ? p : l.options[0][0]); };

// ---- movement. The model's builder leaves userData.lively = { nodes, pose(root, t), always } on a piece that moves:
// a bed or a stool gives way when Lad lands on it, a lamp nods when it is switched or bumped, a stove cooks.
const DONE = 2.7; // seconds until a piece is at rest again
export function bringAlive(ent) {
  const l = ent.object3D?.userData?.lively; if (!l) return;
  const nodes = l.nodes.map((n) => ent.object3D.getObjectByName(n)).filter(Boolean); if (!nodes.length) return;
  ent.unbatchedNodes = new Set([...(ent.unbatchedNodes || []), ...nodes]);
  const live = ent.lively = { t: l.always ? (Math.abs(ent.pos.x * 1.3 + ent.pos.z * 0.7) % 5) : DONE, lit: null }, glow = l.glow && ent.object3D.getObjectByName(l.glow);
  // several pieces share one model: whatever fades by itself needs a paint of its own
  const paints = []; ent.object3D.traverse((o) => { if (o.isSprite) paints.push(o.material = o.material.clone()); });
  const stir = () => { if (live.t > 0.25) live.t = 0; };
  ent.update = (dt) => {
    if (l.always) { const p = ent.ctx?.player?.pos; live.t += dt; if (!p || p.distanceToSquared(ent.pos) < 2500) l.pose(ent.object3D, live.t); return; }
    if (glow && glow.visible !== live.lit) { if (live.lit !== null) stir(); live.lit = glow.visible; }
    if (live.t >= DONE) return;
    live.t = Math.min(DONE, live.t + dt); l.pose(ent.object3D, live.t >= DONE ? 0 : live.t);
  };
  if (!l.always) ent.onPlayerContact = (p, k) => { if (l.soft ? k.kind === 'ground' && k.collider?.flags?.bouncy : k.kind === 'side') stir(); };
  const free = ent.dispose; ent.dispose = function () { for (const m of paints) m.dispose(); free?.call(this); };
}
