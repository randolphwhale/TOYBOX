import { Model, M, THREE, lathe, ball, clamp, mix, sstep } from '../worldkit.js';
import { crisp, lay, hue, blend } from './_gates_craft.js';
import { MAIN, H0, sheet, woodUV, jointUV, poleUV, clothMaterial, octagon, clothGeometry, shapeCloth } from './_gates_checkpoint.js';
// Third round: an eight-sided wooden foot with mitred boards, a brass socket that holds the pole, and a canvas flag sewn round
// a brass slider. Touched, the slider drops onto the socket and is pressed together, shoots up, knocks the gold ball and settles while the grey runs out of the cloth.
export const LOW = 1.14, HIGH = 1.82, RISE_SECONDS = 1.05;
const POLE_LIGHT = -Math.PI / 8, BRASS = 0xffc83a, REST = 0.5, own = new WeakMap();
const gilt = (g) => hue(g, (p, n) => (n.y < -0.5 ? 0xe09a70 : n.y > 0.75 ? 0xffffff : blend(0xf0b888, 0xffffff, 0.7 + n.y * 0.9))); // brass goes to warm orange underneath

function build({ state = 'on', palette = {} } = {}) {
  const m = new Model(), pal = { ...MAIN, ...palette }, tex = sheet(palette), wood = M(0xffffff, { tex, glow: 0.14 }), brass = M(BRASS, { kind: 'metal', glow: 0.1 });
  // foot: an upright skirt, sloping boards mitred at the corners, a flat top
  m.add(hue(lay(crisp(octagon([[0.47, 0], [0.47, 0.125], [0.452, 0.145], [0.41, 0.15], [0.225, 0.256], [0.205, 0.262]])), (p, f) => {
    const k = Math.round(Math.atan2(f.x, f.z) / (Math.PI / 8)); if (!(p.y > 0.25 && f.y > 0.95) && k & 1) return jointUV(); const b = k * Math.PI / 8, t = p.x * Math.cos(b) - p.z * Math.sin(b);
    return p.y > 0.25 && f.y > 0.95 ? woodUV(0, 0.5 + p.x, 0.55 + p.z * 0.6) : f.y > 0.95 ? woodUV(((k >> 1) + 8) % 8, 0.5 + t / 0.4, 0.29 + (0.452 - p.x * Math.sin(b) - p.z * Math.cos(b)) * 0.8) : woodUV(((k >> 1) + 8) % 8, 0.5 + t / 0.4, p.y < 0.146 && f.y < 0.8 ? p.y / 0.145 * 0.33 : 0.35 + (p.y - 0.145) / 0.117 * 0.65); }), (p, n) => (p.y > 0.25 && n.y > 0.95 ? 0xe2bfa4 : 0xffffff)), wood);
  m.add(gilt(crisp(lathe([[0.168, 0.26], [0.168, 0.288], [0.156, 0.3], [0.116, 0.306], [0.104, 0.324], [0.1, 0.42], [0.128, 0.432], [0.128, 0.482], [0.116, 0.494], [0.06, 0.494]], { seg: 20, fillet: 0, cos: 0.8 }), 0.8)), brass);
  // everything that shivers when the slider hits the top
  const mast = m.node('mast', [0, 0.5, 0]), finial = m.node('finial', [0, 1.84, 0], mast);
  const stick = lathe([[0.066, 0], [0.066, 0.09], [0.066, 1.7], [0.066, 1.82], [0.066, 1.94]], { seg: 16, fillet: 0 }); // shade gathers above the socket and under the ball
  m.add(hue(lay(stick, (p, f) => { const mid = Math.atan2(f.x, f.z) - POLE_LIGHT + Math.PI * 0.75, a = Math.atan2(p.x, p.z) - POLE_LIGHT + Math.PI * 0.75, u = (((mid / (Math.PI * 2)) % 1) + 1) % 1, d = (a - mid) / (Math.PI * 2); return poleUV(u + d - Math.round(d), 0.5); }), (p) => (p.y < 0.05 || p.y > 1.75 ? 0xb98a6c : 0xffffff)), M(0xffffff, { tex, kind: 'gloss', reflect: 0.03, glow: 0.2 }), { in: mast, ao: false });
  m.add(gilt(crisp(lathe([[0.066, -0.03], [0.082, -0.03], [0.092, 0], [0.108, 0.075], [0.1, 0.09], [0.06, 0.09]], { seg: 16, fillet: 0, cos: 0.8 }), 0.8)), brass, { in: finial });
  m.add(gilt(ball(0.135, 16, 10)), brass, { p: [0, 0.19, 0], in: finial, ao: false });
  const flag = m.node('flag', [0, LOW, 0]), cloth = m.node('cloth', [0, 0, 0], flag); mast.attach(flag); flag.position.set(0, LOW - 0.5, 0);
  const collar = () => gilt(crisp(lathe([[0.066, 0], [0.114, 0], [0.122, 0.022], [0.114, 0.045], [0.066, 0.045]], { seg: 16, fillet: 0 }), 0.7));
  m.add(collar(), brass, { in: flag, p: [0, H0 - 0.005, 0], ao: false }).add(collar(), brass, { in: flag, p: [0, -H0 - 0.04, 0], ao: false });
  const g = m.done({ ao: 0.45 }); const mesh = new THREE.Mesh(clothGeometry(), clothMaterial(tex)); mesh.name = 'canvas'; mesh.castShadow = mesh.receiveShadow = true; cloth.add(mesh); own.set(mesh, mesh.geometry);
  pose(g, { rise: state === 'idle' ? 0 : 1, t: 0 }); return g;
}
// rise 0 waiting .. 1 reached, moved evenly over RISE_SECONDS; t = seconds, for the wind. All timing (dip, snap, knock, settle) is in here.
export function pose(g, { rise = 1, t = 0 } = {}) {
  const get = (n) => g.getObjectByName(n), flag = get('flag'), cloth = get('cloth'), mesh = get('canvas'), mast = get('mast'), finial = get('finial'); if (!flag || !mesh) return;
  if (own.get(mesh) !== mesh.geometry) { mesh.geometry = mesh.geometry.clone(); own.set(mesh, mesh.geometry); } // a cloned model gets its own cloth
  const r = clamp(rise), DIP = 0.26, HIT = 0.5, q = clamp((r - HIT) / (1 - HIT)), up = clamp((r - DIP) / (HIT - DIP)), ring = q > 0 && q < 1 ? Math.exp(-5 * q) : 0;
  let y = LOW, droop = 1, sy = 1, squash = 0;
  if (r <= DIP) { squash = sstep(0, DIP * 0.85, r); sy = 1 - 0.2 * squash; y = mix(LOW, REST + 0.44 * sy, squash); droop = 1 + 0.05 * squash; } // drops onto the socket and is pressed together
  else if (r < HIT) { const k = clamp(up / 0.3); squash = 1 - k; sy = up < 0.3 ? mix(0.8, 1.1, k) : mix(1.1, 1, (up - 0.3) / 0.7); y = mix(REST + 0.44 * 0.8, HIGH + 0.05, up ** 1.35); droop = 1.05 - 0.1 * up; }
  else { y = HIGH + 0.05 * ring * Math.cos(q * 15); droop = 0.07 + (0.88 * Math.cos(q * 9) * Math.exp(-3.6 * q)) * (1 - q); }
  flag.scale.set(1 + (1 - sy) * 0.35, sy, 1 + (1 - sy) * 0.35);
  flag.position.y = y - 0.5; mast.rotation.z = 0.03 * ring * Math.sin(q * 22);
  const hop = clamp(q / 0.36); finial.position.y = 1.84 + 0.1 * Math.sin(hop * Math.PI) * (q > 0 ? 1 : 0); const sq = q > 0.36 && q < 0.6 ? Math.sin((q - 0.36) / 0.24 * Math.PI) * 0.14 : 0; finial.scale.set(1 + sq, 1 - sq, 1 + sq);
  cloth.rotation.y = mix(-0.12 + 0.05 * Math.sin(t * 1.3), 0.1 * Math.sin(t * 2.1), sstep(HIT, 1, r));
  shapeCloth(mesh.geometry, { droop, wipe: sstep(DIP, HIT + 0.04, r), t, wind: 1 + 0.35 * ring, squash });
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
    { type: 'cylinder', size: [0.48, 0.15], pos: [0, 0, 0], note: 'solid wooden foot' }, { type: 'cylinder', size: [0.33, 0.12], pos: [0, 0.15, 0], note: 'solid sloping boards' }, { type: 'cylinder', size: [0.12, 2.4], pos: [0, 0.27, 0], note: 'solid pole' },
    { type: 'cylinder', size: [0.7, 2.4], pos: [0, 0, 0], sensor: true, note: 'touch zone: saves the spot' },
  ],
  blurb: 'A flag on a pole that marks the place Pip comes back to. The old one was a plain white pole with a flat grey flag; this one has a wooden foot, a brass ball and a cloth flag that hangs limp and grey until Pip touches it, then shoots up in colour with a tick on it.',
  notes: 'A canvas flag sewn round a brass slider, on a painted pole set in a heavy wooden foot. While it waits, the flag hangs low, grey and limp. Touch it and the slider drops, then shoots up, knocks the gold ball, and the flag fills with colour and flies with a tick on it. The foot and pole are solid, and Pip passes through the cloth.',
};
