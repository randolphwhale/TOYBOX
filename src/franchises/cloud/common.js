// cloud shared helpers: part-def factories, signal access, "struck by the player", E-interactables, per-play wind state.
import { strikeBtn } from '../../input/strike.js';
import * as THREE from 'three';
import { npcHub } from '../../systems/npc.js';

export const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
export const sig = (ctx, ch) => { try { return !!ch && !!ctx.signals?.get(ch); } catch (e) { return false; } };
export const setSig = (ctx, ch, on) => { try { if (ch) ctx.signals?.set(ch, on); } catch (e) {} };
export const sfxAt = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
export const fxAt = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
export const CH = { type: 'channel', label: 'Channel', default: 'A' };
export const CH0 = { type: 'channel', label: 'Channel (empty = none)', default: '' };
export const NUM = (label, d, min, max, step = 1) => ({ type: 'number', label, default: d, min, max, step });
export const BOOL = (label, d) => ({ type: 'bool', label, default: d });
export const SEL = (label, options, d) => ({ type: 'select', label, options, default: d });

export const mech = (id, label, description, size, extra, buildMesh, colliders, Cls) => ({
  id, category: extra.category || 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 0, tags: extra.tags || [], props: extra.props || {},
  buildMesh, colliders, create: Cls ? (part, ctx) => new Cls(part, ctx) : undefined, hidden: !!extra.hidden, editorGizmo: extra.gizmo,
});
export const refs = (g, o) => { g.userData.refs = { ...(g.userData.refs || {}), ...o }; return g; };

const _c = new THREE.Vector3();
// struck by the player: a player projectile nearby, or an attack press within reach
export function struckBy(ent, ctx, r = 1.6, cy = 0.6) {
  const c = ent.world ? ent.world(0, cy, 0) : _c.copy(ent.pos);
  if ((ctx.world?.entitiesInRadius?.(c, r, (e) => e.isProjectile && (e.fromPlayer || e.owner === ctx.player) && e.alive !== false) || []).length) return true;
  const p = ctx.player; if (p && !p.dead && strikeBtn(ctx.input)?.pressed && p.pos.distanceTo(c) < r + 1.2) return true;
  return false;
}
// make a Mech an E-press interactable. Call each step; call unlinkInteract in dispose. Entity needs interact() + talkRange/prompt.
export function linkInteract(ent, ctx, dt, label) {
  try {
    const h = npcHub(ctx); if (h !== ent._hub) { ent._hub?.remove?.(ent); h.add(ent); ent._hub = h; }
    h.tick(dt); ent.bubble = h.near === ent && !h.panel ? label : '';
  } catch (e) { /* hub unavailable */ }
}
export function unlinkInteract(ent) { try { ent._hub?.remove?.(ent); } catch (e) {} ent._hub = null; }

// per-play cloud state: vane settings by channel, lane registry, tailwind timer
export function skyState(ctx) {
  let s = ctx._cloudSky;
  if (!s) s = ctx._cloudSky = { vanes: new Map(), lanes: new Set(), sails: new Set(), tailwindT: 0, decks: new Set() };
  return s;
}
// current level wind (weather system) as a Vector3 (shared, read-only)
const _zero = new THREE.Vector3();
export const levelWind = (ctx) => ctx.weather?.windVec || _zero;
