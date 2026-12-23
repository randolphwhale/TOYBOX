import * as THREE from 'three';
import springModel, { plan as springPlan, COLOURS as SPRING } from '../successor/models/world/spring.js';
import doorModel, { plan as doorPlan, COLOURS as DOOR } from '../successor/models/world/locked_door.js';
import { template } from './modelTemplate.js';
// The Spring Pad and the Locked Door in the game and the editor. Both are built at their real size, so a resized one keeps the thickness
// of its wire, frame and boards. The group undoes the part's own stretch; `real(part)` gives that stretch, for code that moves the nodes.
const S = (part, i) => { const v = Math.abs(+part.scale?.[i] || 1); return +Math.max(0.05, v).toFixed(3); };
const fit = (vis, x, y, z) => { const g = new THREE.Group(); vis.name = 'vis'; vis.scale.set(1 / x, 1 / y, 1 / z); g.add(vis); return g; };
const slot = (key, label, design) => ({ key, label, design, shades: [] });

export const springSize = (part) => springPlan(S(part, 0), S(part, 1));
export const SPRING_PALETTE = [slot('cushion', 'Cushion', SPRING.cushion), slot('star', 'Star', SPRING.star), slot('coil', 'Coil', SPRING.coil), slot('foot', 'Foot', SPRING.foot)];
export function springMesh(part) {
  const P = springSize(part);
  return fit(template(['spring', P.sr, P.sh].join(), () => springModel.build({ sr: P.sr, sh: P.sh })).clone(), P.sr, P.sh, P.sr);
}

export const DOOR_SIZE = [3, 3.5, 0.7];
const doorReal = (part) => DOOR_SIZE.map((v, i) => +(v * S(part, i)).toFixed(3));
export const doorSize = (part) => ({ ...doorPlan({ size: doorReal(part) }), s: [0, 1, 2].map((i) => S(part, i)) });
export const DOOR_PALETTE = [slot('frame', 'Frame and lock', DOOR.frame), { key: 'boards', label: 'Boards', design: DOOR.wood }];
export function lockedDoorMesh(part) {
  const size = doorReal(part), wood = part.props?.$look?.palette?.boards;
  return fit(template(['locked_door', ...size, wood].join(), () => doorModel.build({ size, wood })).clone(), ...[0, 1, 2].map((i) => S(part, i)));
}
