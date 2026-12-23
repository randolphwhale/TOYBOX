import { Model, M, THREE, lathe, ball, clamp, mix, sstep } from '../worldkit.js';
import { crisp, lay, hue, blend } from './_gates_craft.js';
import { MAIN, H0, sheet, woodUV, octagon, clothGeometry, shapeCloth } from './_gates_checkpoint.js';
// Third round: a heavy steel plate, an eight-sided wooden foot with mitred boards, a brass socket that clamps the pole, and a canvas flag sewn round
// a brass slider. Touched, the slider dips onto the socket, shoots up, knocks the gold ball and settles while the grey runs out of the cloth.
export const LOW = 1.02, HIGH = 1.82, RISE_SECONDS = 0.9;
const BRASS = 0xffc83a, own = new WeakMap();
const gilt = (g) => hue(g, (p, n) => (n.y < -0.5 ? 0xe09a70 : n.y > 0.75 ? 0xffffff : blend(0xf0b888, 0xffffff, 0.7 + n.y * 0.9))); // brass goes to warm orange underneath

function build({ state = 'on', palette = {} } = {}) {
  const m = new Model(), pal = { ...MAIN, ...palette }, tex = sheet(palette), wood = M(0xffffff, { tex, glow: 0.14 }), brass = M(BRASS, { kind: 'metal', glow: 0.1 }), steel = M(0x8a95ad, { kind: 'metal', reflect: 0.3, glow: 0.08 });
  // foot
  m.add(crisp(lathe([[0, 0], [0.5, 0], [0.5, 0.055], [0.478, 0.078], [0.36, 0.09]], { seg: 24, fillet: 0, cos: 0.8 }), 0.8), steel);
  const oct = hue(lay(crisp(octagon([[0.4, 0.08], [0.4, 0.158], [0.388, 0.172], [0.33, 0.18], [0.33, 0.214], [0.316, 0.23], [0.19, 0.325], [0.16, 0.327]])), (p, f) => {
    const a = Math.atan2(f.x, f.z), i = Math.round(a / (Math.PI / 4)), b = i * Math.PI / 4, r = p.x * Math.sin(b) + p.z * Math.cos(b), t = p.x * Math.cos(b) - p.z * Math.sin(b);
    return woodUV((i + 8) % 8, 0.5 + t / (r * 0.8284), p.y < 0.176 && f.y < 0.8 ? (p.y - 0.08) / 0.1 * 0.33 : f.y > 0.95 ? 0.4 : 0.34 + (p.y - 0.18) / 0.145 * 0.66); }), (p, n) => { const i = Math.round(Math.atan2(n.x, n.z) / (Math.PI / 4)); return n.y > 0.95 ? 0xc99a86 : (i & 1 ? 0xffffff : 0xf3dccb); });
  m.add(oct, wood);
  m.add(gilt(crisp(lathe([[0.2, 0.315], [0.2, 0.345], [0.188, 0.357], [0.128, 0.37], [0.107, 0.42], [0.107, 0.488], [0.132, 0.5], [0.132, 0.545], [0.06, 0.553]], { seg: 14, fillet: 0, cos: 0.8 }), 0.8)), brass);
  // the round screw that clamps the pole
  m.add(crisp(lathe([[0.028, 0], [0.028, 0.05], [0.07, 0.052], [0.07, 0.095], [0.056, 0.108], [0, 0.108]], { seg: 10, fillet: 0, cos: 0.8 }), 0.8), steel, { p: [0, 0.45, 0.095], r: [Math.PI / 2, 0, 0] });
  // everything that shivers when the slider hits the top
  const mast = m.node('mast', [0, 0.5, 0]), finial = m.node('finial', [0, 1.84, 0], mast);
  m.add(hue(lathe([[0.066, 0], [0.066, 1.94]], { seg: 12, fillet: 0 }), (p) => (p.y > 1.7 ? 0xd9c9d6 : 0xffffff)), M(pal.pole, { kind: 'gloss', reflect: 0.05, glow: 0.2 }), { in: mast });
  m.add(gilt(crisp(lathe([[0.066, -0.03], [0.082, -0.03], [0.092, 0], [0.108, 0.075], [0.1, 0.09], [0.06, 0.09]], { seg: 14, fillet: 0, cos: 0.8 }), 0.8)), brass, { in: finial });
  m.add(gilt(ball(0.135, 14, 9)), brass, { p: [0, 0.19, 0], in: finial, ao: false });
  const flag = m.node('flag', [0, LOW, 0]), cloth = m.node('cloth', [0, 0, 0], flag); mast.attach(flag); flag.position.set(0, LOW - 0.5, 0);
  const collar = () => gilt(crisp(lathe([[0.066, 0], [0.114, 0], [0.122, 0.022], [0.114, 0.045], [0.066, 0.045]], { seg: 12, fillet: 0 }), 0.7));
  m.add(collar(), brass, { in: flag, p: [0, H0 - 0.005, 0], ao: false }).add(collar(), brass, { in: flag, p: [0, -H0 - 0.04, 0], ao: false });
  const g = m.done({ ao: 0.45 }); const mesh = new THREE.Mesh(clothGeometry(), M(0xffffff, { tex, glow: 0.24 })); mesh.name = 'canvas'; mesh.castShadow = mesh.receiveShadow = true; cloth.add(mesh); own.set(mesh, mesh.geometry);
  pose(g, { rise: state === 'idle' ? 0 : 1, t: 0 }); return g;
}
// rise 0 waiting .. 1 reached, moved evenly over RISE_SECONDS; t = seconds, for the wind. All timing (dip, snap, knock, settle) is in here.
export function pose(g, { rise = 1, t = 0 } = {}) {
  const get = (n) => g.getObjectByName(n), flag = get('flag'), cloth = get('cloth'), mesh = get('canvas'), mast = get('mast'), finial = get('finial'); if (!flag || !mesh) return;
  if (own.get(mesh) !== mesh.geometry) { mesh.geometry = mesh.geometry.clone(); own.set(mesh, mesh.geometry); } // a cloned model gets its own cloth
  const r = clamp(rise), DIP = 0.16, HIT = 0.42, q = clamp((r - HIT) / (1 - HIT)), up = clamp((r - DIP) / (HIT - DIP)), ring = q > 0 && q < 1 ? Math.exp(-5 * q) : 0;
  let y = LOW, droop = 1;
  if (r <= DIP) { const k = Math.sin(r / DIP * Math.PI / 2); y = LOW - 0.045 * k; droop = 1 + 0.08 * k; }
  else if (r < HIT) { y = mix(LOW - 0.045, HIGH + 0.05, up ** 1.35); droop = 1.08 - 0.13 * up; }
  else { y = HIGH + 0.05 * ring * Math.cos(q * 15); droop = 0.07 + (0.88 * Math.cos(q * 9) * Math.exp(-3.6 * q)) * (1 - q); }
  flag.position.y = y - 0.5; mast.rotation.z = 0.03 * ring * Math.sin(q * 22);
  const hop = clamp(q / 0.36); finial.position.y = 1.84 + 0.1 * Math.sin(hop * Math.PI) * (q > 0 ? 1 : 0); const sq = q > 0.36 && q < 0.6 ? Math.sin((q - 0.36) / 0.24 * Math.PI) * 0.14 : 0; finial.scale.set(1 + sq, 1 - sq, 1 + sq);
  cloth.rotation.y = mix(-0.12 + 0.05 * Math.sin(t * 1.3), 0.1 * Math.sin(t * 2.1), sstep(HIT, 1, r));
  shapeCloth(mesh.geometry, { droop, wipe: sstep(DIP, HIT + 0.04, r), t, wind: 1 + 0.35 * ring });
}
export default {
  id: 'checkpoint', label: 'Checkpoint', family: 'Level flow', size: [1, 2.6, 1], build, pose,
  // opts.rise 0..1 raises the flag
  animate(g, t, { state = 'on', rise } = {}) {
    if (state === 'moving') { const u = t % 4.5; return pose(g, { rise: u < 1.2 ? 0 : (u - 1.2) / RISE_SECONDS, t }); }
    pose(g, { rise: rise ?? (state === 'idle' ? 0 : 1), t });
  },
  variants: [{ label: 'Reached', opts: { state: 'on' } }, { label: 'Waiting', opts: { state: 'idle' } }, { label: 'Being touched', opts: { state: 'moving' } }],
  palette: [{ key: 'flag', label: 'Flag', design: MAIN.flag }, { key: 'wood', label: 'Wooden foot', design: MAIN.wood }, { key: 'pole', label: 'Pole', design: MAIN.pole }],
  hitbox: [
    { type: 'cylinder', size: [0.5, 0.1], pos: [0, 0, 0], note: 'solid steel plate' }, { type: 'cylinder', size: [0.36, 0.25], pos: [0, 0.1, 0], note: 'solid wooden foot' }, { type: 'cylinder', size: [0.11, 2.25], pos: [0, 0.35, 0], note: 'solid pole' },
    { type: 'cylinder', size: [0.7, 2.4], pos: [0, 0, 0], sensor: true, note: 'touch zone: saves the spot' },
  ],
  notes: 'A canvas flag sewn round a brass slider, on a pole clamped into a heavy wooden foot. While it waits, the flag hangs low, grey and limp. Touch it and the slider shoots up, knocks the gold ball, and the flag fills with colour and flies with a tick on it. The foot and pole are solid, and Pip passes through the cloth.',
};
