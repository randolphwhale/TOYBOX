// The successor's water: the same bodies as parts/water.js (levels, currents, rules, swimming), drawn by src/water/look.js. Each is a piece of its own
// beside the legacy one, which keeps its look. Waiting for w's approval: not in any toyset yet.
import * as THREE from 'three';
import waterDefs from './water.js';
import { scaleOf } from '../gfx/partkit.js';
import { waterCollider } from '../water/index.js';
import { gridSurface, discSurface, polySurface, polyContains, walls, rectPts, circlePts, seaSurface, blobSphere, tubeGeometry } from '../water/render.js';
import { newWater, setBed, rideBed, waterMesh, TONES } from '../water/look.js';
import { bedMap, solidsAround } from '../water/bed.js';
import { lakePoints } from '../water/presets.js';

const OLD = Object.fromEntries(waterDefs.map((d) => [d.id, d])), P = (part) => part?.props || {};
const SWELL = { calm: 0.015, ripple: 0.045, choppy: 0.11 };
const swellOf = (part) => SWELL[P(part).surface] ?? SWELL.ripple;
const flowOf = (part) => { const f = +P(part).flow || 0, y = ((+part.yaw || 0) * Math.PI) / 180; return [Math.sin(y) * f, Math.cos(y) * f]; };
const group = (kit) => (kit?.group ? kit.group() : new THREE.Group());
const tag = (g, o) => { g.userData.water = { fresh: true, tint: TONES.water[1], deep: TONES.water[2], ...o }; return g; };
const wallGeo = (pts, surf) => { // sides, and the underside for water that hangs in the air
  const g = walls(pts, true), n = g.attributes.position.count, y = g.attributes.position; g.setAttribute('aLow', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => 1 - y.getY(i)), 1)); void surf; return g;
};
const underGeo = (surf) => { const g = surf.clone(), n = g.attributes.position.count; g.deleteAttribute('aEdge'); for (let i = 0; i < n; i++) g.attributes.normal.setXYZ(i, 0, -1, 0); g.setAttribute('aLow', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); return g; };

function pool(part, kit, surf, pts, full) {
  const g = group(kit), o = { swell: swellOf(part), flow: flowOf(part) }, top = waterMesh(surf, newWater('top', o), 2), side = newWater('wall', o);
  top.name = 'waterSurface'; top.position.y = full;
  const sides = new THREE.Group(); sides.name = 'waterSides'; sides.scale.y = full; sides.add(waterMesh(wallGeo(pts), side, 1), waterMesh(underGeo(surf), side, 1));
  g.add(sides, top); return tag(g, { surfaces: [top], sides: [sides], mats: [top.material, side] });
}

// the bed map of a body in play, worked out once everything stands in the world, and again when the water has moved to a new level
export function watchBed(body, outline) {
  const mats = body.object3D?.userData?.water?.mats; if (!mats) return;
  let at = NaN, wait = 0, from = null; const spot = () => ({ x: body.pos.x, y: body.pos.y, z: body.pos.z, yaw: body.yaw }), rides = !!P(body.part).$motion;
  const tick = body.tick?.bind(body);
  body.tick = (dt, ctx) => {
    tick?.(dt, ctx); const y = body.worldSurface(), now = spot(); wait -= dt;
    if (from && (now.x !== from.x || now.y !== from.y || now.z !== from.z || now.yaw !== from.yaw)) { for (const m of mats) rideBed(m, from, now); if (rides) return; }
    if (outline === null) { from ||= now; return; } // a ball or tube has no map, only its pattern to take along
    if (from && rides) return; // water that travels knows its own edges, not the land it passes
    if (y === at || (wait > 0 && at === at)) return; const all = ctx.world?.collision?.all || ctx.world?.all; if (!all) return;
    at = y; wait = 0.2; from = now; const b = bedOf(body, outline, rides ? [] : all, y); for (const m of mats) { setBed(m, b); rideBed(m, now, now); }
  };
}
export function bedOf(body, outline, all, top) {
  const { x, y, z } = body.pos, sx = Math.abs(body.scale.x), sz = Math.abs(body.scale.z), c = Math.cos(body.yaw), s = Math.sin(body.yaw);
  if (!outline) { // a sea: as far as there is land
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const q of all) if (q.solid && q.minY < top && q.maxY > top - 12 && q.maxX - q.minX < 1500) { x0 = Math.min(x0, q.minX); x1 = Math.max(x1, q.maxX); z0 = Math.min(z0, q.minZ); z1 = Math.max(z1, q.maxZ); }
    if (!(x1 > x0)) return null; const box = { x0: x0 - 9, z0: z0 - 9, w: x1 - x0 + 18, d: z1 - z0 + 18, top, low: top - 12 };
    const m = bedMap({ ...box, bottom: top - 7, inside: () => true, solids: solidsAround(all, box), under: [...all].filter((q) => q.flags?.water && q.owner !== body && q.flags.waterMode !== 'blob'), texels: 384, finest: 0.15 }); return m;
  }
  const pts = outline.map(([a, b]) => [a * sx, b * sz]), W = pts.map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]), xs = W.map((p) => p[0]), zs = W.map((p) => p[1]);
  const box = { x0: Math.min(...xs), z0: Math.min(...zs), top, low: y - 0.05 }; box.w = Math.max(...xs) - box.x0; box.d = Math.max(...zs) - box.z0;
  const pools = [...all].filter((q) => q.flags?.water && q.owner !== body && q.flags.waterMode !== 'blob' && q.maxX > box.x0 - 1 && q.minX < box.x0 + box.w + 1 && q.maxZ > box.z0 - 1 && q.minZ < box.z0 + box.d + 1);
  return bedMap({ ...box, bottom: y, inside: (px, pz) => polyContains(W, px, pz), solids: solidsAround(all, box), pools, texels: 224 });
}

const make = (from, id, label, buildMesh, outline) => { const old = OLD[from]; return { ...old, id, label, buildMesh, noBatch: true,
  // in the editor there is no body in play: the scene hands over the model and all that stands around it
  ...(outline === null ? null : { lieOn: (model, owner, all) => { const mats = model.userData.water?.mats || [], pts = outline?.(owner.part), high = id === 'water_ocean' ? 0 : id === 'water_lake' ? 2 : 1, b = bedOf(owner, pts, all, owner.pos.y + high * Math.abs(owner.scale.y)); for (const m of mats) setBed(m, b); } }), create: (part, ctx) => { const b = old.create(part, ctx); watchBed(b, outline && outline(part)); return b; } }; };

export default [
  make('water', 'water_block', 'Water', (part, kit) => { const [sx, , sz] = scaleOf(part); return pool(part, kit, gridSurface(4, 4, sx, sz), rectPts(2, 2), 1); }, () => rectPts(2, 2)),
  make('water_round', 'water_pond', 'Round Pool', (part, kit) => { const [sx, , sz] = scaleOf(part); return pool(part, kit, discSurface(2, sx, sz), circlePts(2, 64), 1); }, () => circlePts(2, 64)),
  make('water_poly', 'water_lake', 'Lake', (part, kit) => { const [sx, , sz] = scaleOf(part), pts = lakePoints(P(part)); return pool(part, kit, polySurface(pts, sx, sz), pts, 2); }, (part) => lakePoints(P(part))),
  make('water_sea', 'water_ocean', 'Sea', (part, kit) => { const g = OLD.water_sea.buildMesh(part, kit), was = g.userData.water.surfaces[0], top = waterMesh(seaSurface(), newWater('top', { swell: swellOf(part), flow: flowOf(part) }), 1); top.name = 'seaSurface'; top.frustumCulled = false; top.raycast = () => {}; g.remove(was); g.add(top); return tag(g, { surfaces: [top], mats: [top.material] }); }, () => undefined),
  make('water_blob', 'water_ball', 'Water Ball', (part, kit) => { const g = OLD.water_blob.buildMesh(part, kit), fill = g.userData.water.fills[0], s = scaleOf(part); return skin(part, g, fill, 4 * Math.min(...s)); }, null),
  make('water_tube', 'water_pipe', 'Water Tube', (part, kit) => { const g = OLD.water_tube.buildMesh(part, kit), fill = g.userData.water.fills[0]; return skin(part, g, fill, 2 * (+P(part).radius || 1.6) * scaleOf(part)[0]); }, null),
];
function skin(part, g, fill, thick) {
  const geo = fill.children[0].geometry, wob = 0.05 * (P(part).wobble ?? 0.4) / 0.4, o = { swell: wob, thick }; fill.clear();
  const back = newWater('skin', o), front = newWater('skin', o); back.side = THREE.BackSide; front.side = THREE.FrontSide; fill.add(waterMesh(geo, back, 1), waterMesh(geo, front, 2));
  return tag(g, { ...g.userData.water, tint: TONES.water[1], deep: TONES.water[2], mats: [back, front] });
}
void blobSphere; void tubeGeometry; void waterCollider;
