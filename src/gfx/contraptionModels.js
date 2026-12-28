import * as THREE from 'three';
import fan, { GUARD, SPIN, SPIN_LIFT, driveWind } from '../successor/models/pieces/updraft_fan.js';
import crumble from '../successor/models/pieces/crumble_block.js';
import { template, own } from './modelTemplate.js';
import { pickedColour, shadeOf } from './paletteShades.js';
// The Updraft Fan and the Crumble Block that w approved, in the game and the editor. Each look and size is built once and shared.
export const FAN_PALETTE = fan.palette, FAN_TOP = 0.6, CRUMBLE_PALETTE = crumble.palette;
const colours = (part, slots) => { const p = part?.props?.$look?.palette || {}, c = {}; for (const { key } of slots) if (p[key]) c[key] = pickedColour(p[key]); return c; };

// ---- Updraft Fan. The strokes of air reach as high as the lift does
export function updraftFanMesh(part) {
  const windHeight = Math.max(1, (+(part?.props?.height ?? 8) || 8) - FAN_TOP), colors = colours(part, FAN_PALETTE); if (colors.body) colors.guard = shadeOf(GUARD, FAN_PALETTE[1].design, colors.body);
  const g = template('updraft_fan' + JSON.stringify([windHeight, colors]), () => {
    const m = fan.build({ windHeight, colors }); m.getObjectByName('wind').traverse((o) => { o.userData.passable = 'moving air'; }); return m;
  }).clone();
  g.userData.refs = { blades: g.getObjectByName('blades'), wind: g.getObjectByName('wind') }; return g;
}
// its own copy of the air, before it starts to move. Returns what frees it
export function ownWind(g) { const m = g.getObjectByName('windRibbons'); if (!m) return () => {}; m.geometry = m.geometry.clone(); own(m.geometry, false); return () => m.geometry.dispose(); }
export { SPIN, SPIN_LIFT, driveWind };

// ---- Crumble Block. Built at its real size: a larger one has more pieces, not larger ones
const real = (part, i) => 2 * Math.max(0.05, Math.abs(+part?.scale?.[i] || 1)), snap = (v) => Math.max(0.8, Math.round(v * 20) / 20);
export function crumbleBlockMesh(part) {
  const w = real(part, 0), d = real(part, 2), W = snap(w), D = snap(d), palette = colours(part, CRUMBLE_PALETTE);
  const vis = template('crumble_block' + JSON.stringify([W, D, palette]), () => crumble.build({ size: [W, 0.5, D], palette })).clone(), g = new THREE.Group();
  vis.name = 'slab'; vis.scale.set(2 / W, 1, 2 / D); g.add(vis); return g; // the part's own scale brings it back to its real size
}
export const crumblePose = crumble; // poseIdle, poseShake, poseFall, poseGone, poseRegrow, times
