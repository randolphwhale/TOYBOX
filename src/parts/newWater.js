// The successor's water: the same bodies as parts/water.js (levels, currents, rules, swimming), drawn by src/water/look.js. Each is a piece of its own
// beside the legacy one, which keeps its look (systems/pieceEra.js).
import * as THREE from 'three';
import waterDefs from './water.js';
import { scaleOf } from '../gfx/partkit.js';
import { waterSolid } from '../water/solid.js';
import { polyContains, rectPts, circlePts, seaSurface, liquidOf } from '../water/render.js';
import { bodyMaterials, setBed, rideBed, waterMesh, TONES, tonesOf } from '../water/look.js';
import { bedMap, solidsAround } from '../water/bed.js';
import { lakePoints } from '../water/presets.js';

const OLD = Object.fromEntries(waterDefs.map((d) => [d.id, d])), P = (part) => part?.props || {};
const SWELL = { calm: 0.012, ripple: 0.03, choppy: 0.09 };
const swellOf = (part) => SWELL[P(part).surface] ?? SWELL.ripple;
const flowOf = (part) => { const f = +P(part).flow || 0, y = ((+part.yaw || 0) * Math.PI) / 180; return [Math.sin(y) * f, Math.cos(y) * f]; };
const group = (kit) => (kit?.group ? kit.group() : new THREE.Group());
// Its colour is one of the piece's own colours, in Appearance (`tint`, the legacy pieces' setting, still counts where a level has one)
const PLAIN = '#3fb8ff', hex = (n) => '#' + n.toString(16).padStart(6, '0'), own = (part) => P(part).$look?.palette?.water || (String(P(part).tint || PLAIN).toLowerCase() !== PLAIN ? P(part).tint : null);
const tones = (part) => (own(part) ? tonesOf(own(part)) : TONES.water), plain = (part) => (P(part).liquid || 'water') === 'water';
const COLOUR = [{ key: 'water', label: 'Water', design: (part) => hex(plain(part) ? TONES.water[1] : liquidOf(P(part).liquid).tint) }];
const tag = (part, g, o) => { const t = tones(part); g.userData.water = { fresh: true, ...o, tint: t[1], deep: t[2] }; return g; };

function pool(part, kit, pts, full) {
  const g = group(kit), [sx, sy, sz] = scaleOf(part).map(Math.abs), W = waterSolid(pts, { sx, sz, height: full * sy }), xs = pts.map((p) => p[0] * sx), zs = pts.map((p) => p[1] * sz);
  const M = bodyMaterials('solid', { tones: tones(part), swell: swellOf(part), flow: flowOf(part), thick: Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), full * sy * 2) }), body = new THREE.Group(); body.name = 'waterBody'; body.scale.y = full;
  const inner = waterMesh(W.geometry, M.back); body.add(inner, waterMesh(W.geometry, M.front)); g.add(body); return tag(part, g, { sides: [body], mats: [M.front], inner });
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

// goo, lava and the other liquids keep the look they had until they get a new one of their own
const make = (from, id, label, water, outline) => { const old = OLD[from], buildMesh = (part, kit) => (plain(part) ? water(part, kit) : old.buildMesh(own(part) ? { ...part, props: { ...part.props, tint: own(part) } } : part, kit)); return { ...old, id, label, buildMesh, noBatch: true, palette: COLOUR, props: { ...old.props, tint: { ...old.props.tint, hidden: true } },
  // in the editor there is no body in play: the scene hands over the model and all that stands around it
  ...(outline === null ? null : { lieOn: (model, owner, all) => { const mats = model.userData.water?.mats || [], pts = outline?.(owner.part), high = id === 'water_ocean' ? 0 : id === 'water_lake' ? 2 : 1, b = bedOf(owner, pts, all, owner.pos.y + high * Math.abs(owner.scale.y)); for (const m of mats) setBed(m, b); } }), create: (part, ctx) => { const b = old.create(part, ctx); watchBed(b, outline && outline(part)); return b; } }; };

export default [
  make('water', 'water_block', 'Water', (part, kit) => { return pool(part, kit, rectPts(2, 2), 1); }, () => rectPts(2, 2)),
  make('water_round', 'water_pond', 'Round Pool', (part, kit) => { return pool(part, kit, circlePts(2, 64), 1); }, () => circlePts(2, 64)),
  make('water_poly', 'water_lake', 'Lake', (part, kit) => { const pts = lakePoints(P(part)); return pool(part, kit, pts, 2); }, (part) => lakePoints(P(part))),
  make('water_sea', 'water_ocean', 'Sea', (part, kit) => { const g = OLD.water_sea.buildMesh(part, kit), was = g.userData.water.surfaces[0], top = waterMesh(seaSurface(), bodyMaterials('sea', { tones: tones(part), swell: swellOf(part), flow: flowOf(part) }).front); top.name = 'seaSurface'; top.frustumCulled = false; top.raycast = () => {}; g.remove(was); g.add(top); return tag(part, g, { surfaces: [top], mats: [top.material] }); }, () => undefined),
  make('water_blob', 'water_ball', 'Water Ball', (part, kit) => { const g = OLD.water_blob.buildMesh(part, kit), fill = g.userData.water.fills[0], s = scaleOf(part); return skin(part, g, fill, 4 * Math.min(...s)); }, null),
  make('water_tube', 'water_pipe', 'Water Tube', (part, kit) => { const g = OLD.water_tube.buildMesh(part, kit), fill = g.userData.water.fills[0]; return skin(part, g, fill, 2 * (+P(part).radius || 1.6) * scaleOf(part)[0]); }, null),
];
function skin(part, g, fill, thick) {
  const geo = fill.children[0].geometry, wob = 0.05 * (P(part).wobble ?? 0.4) / 0.4, o = { tones: tones(part), swell: wob, thick }; fill.clear();
  const { front, back } = bodyMaterials('skin', o); const inner = waterMesh(geo, back); fill.add(inner, waterMesh(geo, front));
  return tag(part, g, { ...g.userData.water, mats: [front], inner });
}
