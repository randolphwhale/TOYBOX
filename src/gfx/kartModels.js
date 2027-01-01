import * as THREE from 'three';
import lad from '../successor/models/pieces/ladmobile.js';
import lass from '../successor/models/pieces/lassmobile.js';
import { template } from './modelTemplate.js';
import { pickedColour } from './paletteShades.js';
// The Ladmobile and the Lassmobile that w approved, as karts to drive. Each choice of colours is built once and shared.
export const KART_MODELS = { ladmobile: lad, lassmobile: lass };
const NAMES = { wheel: 'helm', guards: 'wheelguards' }; // a bounce lifts what is named "wheel..." off the sinking body: mudguards yes, the steering wheel no

export function ownKartMesh(part, id) {
  const M = KART_MODELS[id], picked = part?.props?.$look?.palette || {}, colors = {};
  for (const { key } of M.palette) if (picked[key]) colors[key] = pickedColour(picked[key]);
  const vis = template(id + JSON.stringify(colors), () => {
    const m = M.build({ colors }), { radii } = m.userData.model; m.userData = { radii: [radii.F, radii.F, radii.R, radii.R] };
    m.traverse((o) => { if (NAMES[o.name]) o.name = NAMES[o.name]; if (o.isBone && /^wheelF/.test(o.name)) o.rotation.order = 'YXZ'; }); return m;
  }).clone(), g = new THREE.Group(), at = (n) => vis.getObjectByName(n); g.add(vis);
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((k) => at('wheel' + k));
  g.userData.refs = { vis, body: at('body'), wheels, fronts: wheels.slice(0, 2), radii: vis.userData.radii, helm: at('helm'), fx: { ...M.fx, color: colors.shell || M.palette[0].design },
    boxes: M.hitbox.map(({ size: [w, h, d], pos: [x, y, z] }) => ({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2 })) }; // what a hero on foot bumps into
  return g;
}
