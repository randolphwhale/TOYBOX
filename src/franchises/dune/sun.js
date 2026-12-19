// dune SUN: one shared notion of "where the sun is" so shadows are a mechanic (Wave 4). The sun is the level clock
// (src/systems/clock.js) when one runs (a Sun Wheel switches it on and steps it), else the sky preset's sun direction.
//   sunHours(ctx) -> hours | null       sunDir(ctx, out) -> unit Vector3 toward the sun, or null at night / in an eclipse
//   sunPhase(ctx) -> 'dawn'|'day'|'dusk'|'night'
//   inShade(ctx, pos, {ignore, hero}) -> true when something solid (or the hero, when hero !== false) blocks the sun at pos
//   litByBeam(e, ctx) -> true when a sunbeam touched e in the last 0.25 s (beams.js calls e.onBeam / beamHit: see markBeam)
//   markBeam(e, ctx)  -> stamp e as beam-lit now (entities call it from their onBeam / beamHit)
//   lightAt(ctx, pos, e?) -> 0 (dark) | 0.5 (shade, daylight) | 1 (direct sun) | 1.5 (in a sunbeam)
// The answers match what the renderer draws: environment.js uses the same hours -> direction formula, clamped to 0.3 elevation.
import * as THREE from 'three';
import { MASK } from '../../core/constants.js';
import { eclipse } from './common.js';

const PRESET_DIR = { day: [0.45, 0.85, 0.35], dawn: [0.8, 0.3, 0.3], sunset: [-0.75, 0.32, -0.45] };
const NIGHT_SKIES = new Set(['night', 'neon', 'space', 'nebula', 'void', 'haunt']);
const _o = new THREE.Vector3(), _d = new THREE.Vector3();

export function sunHours(ctx) { const c = ctx?.clock; return c?.active && Number.isFinite(c.hours) ? c.hours : null; }
export function sunPhase(ctx) {
  const h = sunHours(ctx);
  if (h != null) return ctx.clock.phase || 'day';
  const sky = ctx?.level?.settings?.sky || 'day';
  return NIGHT_SKIES.has(sky) ? 'night' : sky === 'sunset' ? 'dusk' : sky === 'dawn' ? 'dawn' : 'day';
}
export function sunDir(ctx, out = new THREE.Vector3()) {
  if (eclipse(ctx).on) return null;
  const h = sunHours(ctx);
  if (h != null) {
    if (!(h >= 5.2 && h < 18.8)) return null;
    const th = ((h - 6) / 12) * Math.PI;
    return out.set(Math.cos(th) * 0.85, Math.max(0.3, Math.sin(th)), 0.32 + 0.1 * Math.sin(th)).normalize();
  }
  const sky = ctx?.level?.settings?.sky || 'day';
  if (NIGHT_SKIES.has(sky)) return null;
  const d = PRESET_DIR[sky] || PRESET_DIR.day; return out.set(d[0], d[1], d[2]).normalize();
}
// segment (origin -> origin + dir * L) passes through the hero's body capsule?
function heroBlocks(ctx, o, d, L) {
  const p = ctx?.player; if (!p || p.dead || !p.pos) return false;
  const r = (p.radius ?? 0.4) + 0.05, h = p.height ?? 1.6;
  for (const fy of [0.35, 0.8, 1.25]) { // three spheres along the body
    if (fy > h) break;
    const cx = p.pos.x - o.x, cy = p.pos.y + fy - o.y, cz = p.pos.z - o.z;
    const t = cx * d.x + cy * d.y + cz * d.z; if (t < 0.2 || t > L) continue;
    const qx = cx - d.x * t, qy = cy - d.y * t, qz = cz - d.z * t;
    if (qx * qx + qy * qy + qz * qz < r * r) return true;
  }
  return false;
}
export function inShade(ctx, pos, o = {}) {
  const d = sunDir(ctx, _d); if (!d) return true;
  _o.set(pos.x, pos.y + (o.lift ?? 0.15), pos.z);
  if (o.hero !== false && heroBlocks(ctx, _o, d, 40)) return true;
  let hit = null; try { hit = ctx.world?.raycast?.(_o, d, 60, MASK.SOLID, { ignore: o.ignore }); } catch (e) { hit = null; }
  if (!hit) return false;
  const ow = hit.collider?.owner;
  if (ow && (ow.letsLight || ow.def?.letsLight)) return false; // glass, lattices, the shade of a parasol is its own part
  return true;
}
export function markBeam(e, ctx) { if (e) e._duneBeamT = ctx?.time ?? 0; }
export function litByBeam(e, ctx) { return !!e && e._duneBeamT != null && (ctx?.time ?? 0) - e._duneBeamT < 0.25; }
// carried light / shade from dune items (sunmechs.js duneRuntime counts the timers down)
export const heroShade = (ctx, pos) => { const p = ctx?.player; return !!p && p._duneShadeT > 0 && Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < 1.3 && p.pos.y > pos.y - 0.3; };
export const heroLight = (ctx, pos, r = 3.5) => { const p = ctx?.player; return !!p && p._duneSeedT > 0 && Math.hypot(p.pos.x - pos.x, p.pos.y + 1 - pos.y, p.pos.z - pos.z) < r; };
export function lightAt(ctx, pos, e) {
  if (e && litByBeam(e, ctx)) return 1.5;
  if (heroLight(ctx, pos)) return 1.5;
  if (heroShade(ctx, pos)) return 0.5;
  if (sunPhase(ctx) === 'night' || !sunDir(ctx, _d)) return 0;
  return inShade(ctx, pos, { ignore: e }) ? 0.5 : 1;
}
// a soft dark disc that shows where a part's shadow logic will read (Shadow Plate, Sundial Sentinel)
export const SUN_STEPS_DEFAULT = '6.2, 9, 12, 15, 17.8, 22';
export function parseSteps(s) { const a = String(s ?? SUN_STEPS_DEFAULT).split(/[ ,;]+/).map(Number).filter((h) => Number.isFinite(h)).map((h) => ((h % 24) + 24) % 24); return a.length ? a : [12]; }
export function hourLabel(h) { const ph = h >= 5 && h < 7.5 ? 'Dawn' : h >= 7.5 && h < 11 ? 'Morning' : h >= 11 && h < 13.5 ? 'Noon' : h >= 13.5 && h < 17 ? 'Afternoon' : h >= 17 && h < 19.5 ? 'Dusk' : 'Night'; return ph; }
