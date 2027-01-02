// Gives every enemy its strength as it comes into the level: more or less health, and what it does to Lad (the numbers: enemyLevels.js).
// It needs no RPG. An enemy tougher than as made loses health to a stomp instead of being finished by it.
import { strengthOf, wholeLevel, placeLevel } from './enemyLevels.js';
import { heroPower } from '../play/heroHits.js';
import { partYaw } from '../core/math.js';

const INSTANT = new Set(['stomp', 'pound', 'dive', 'head']);
const isFoe = (e) => !!e && (e.isEnemy || e.def?.category === 'enemies');
// the Level Zones placed here (piece rpg_level_zone): enemies on Auto that start inside one get a level between its two
function zonesOf(ctx) {
  const W = ctx.worldRef || ctx; return (W._levelZones ||= (ctx.level?.parts || []).filter((p) => p.type === 'rpg_level_zone').map((p) => {
    const s = p.scale || [1, 1, 1], a = Math.round(+p.props?.min || 3), b = Math.round(+p.props?.max || 5), yaw = -partYaw(p);
    return { pos: p.pos, c: Math.cos(yaw), s: Math.sin(yaw), hx: 4 * s[0], h: 4 * s[1], hz: 4 * s[2], lo: Math.max(1, Math.min(a, b)), hi: Math.max(1, a, b), hp: p.props?.elite ? 2.2 : 1 };
  }));
}
function zoneAt(ctx, p) {
  for (const z of zonesOf(ctx)) { const dx = p.x - z.pos[0], dz = p.z - z.pos[2]; if (Math.abs(dx * z.c + dz * z.s) <= z.hx && Math.abs(dz * z.c - dx * z.s) <= z.hz && p.y >= z.pos[1] - 1.5 && p.y <= z.pos[1] + z.h + 1.5) return z; }
  return null;
}
export const ladLevel = (ctx) => Math.max(1, +(ctx.growth?.level ?? ctx.kits?.rpg?.level) || 1);
// times the damage of the enemy that hits Lad. A blow that does not say whose it is counts as the nearest enemy's, as in the RPG kit
export function powerOf(ctx, by) {
  const of = (e) => +(e?.strength?.damage ?? e?.part?.props?.$power) || 0, own = [by, by?.owner, by?.source].find(isFoe); if (own) return of(own) || 1;
  const at = ctx.player?.pos; if (!at || !ctx.worldRef?._power) return 1; // no such enemy here
  let best = null, near = 16; for (const e of ctx.worldRef.entities) if (isFoe(e) && !e.dead && e.alive !== false && !e.inactive) { const d = e.pos.distanceToSquared(at); if (d < near) { near = d; best = e; } }
  return of(best) || 1;
}
const hook = {
  name: 'tough',
  pre(e, hit, ctx) {
    if (!e?.tough || !hit || !INSTANT.has(hit.kind) || !(e.hp > 0)) return undefined;
    return { hit: { ...hit, kind: 'blunt', damage: (hit.kind === 'pound' ? 3 : 2) * (ctx?.effects ? heroPower(ctx, hit) : 1), knock: 0, pierceInvuln: true } };
  },
};
export function toughen(e, ctx) {
  const p = e?.part?.props; if (!p || !isFoe(e)) return;
  if (ctx.kits?.rpg) { const k = +p.$power > 0 ? +p.$power : 1; e.strength = { damage: k }; if (k !== 1 && ctx.worldRef) ctx.worldRef._power = true; return; } // the RPG kit levels its own enemies (kits/rpg/engine.js levelEnemy)
  let lvl = wholeLevel(p.$lvl), zone = null;
  if (!lvl) { zone = e.pos && zoneAt(ctx, e.pos); lvl = zone ? zone.lo + Math.floor(ctx.rng() * (zone.hi - zone.lo + 1)) : placeLevel(ctx.settings || ctx.level?.settings, ctx.level?.ext) || ladLevel(ctx); }
  const S = e.strength = strengthOf(p, lvl); if (zone) S.health *= zone.hp; if (S.damage !== 1 && ctx.worldRef) ctx.worldRef._power = true;
  const mul = S.health; if (!(e.hp > 0) || mul === 1) return;
  const hp = mul > 1 ? Math.max(e.hp + 1, Math.round(e.hp * mul)) : Math.max(1, Math.round(e.hp * mul));
  e.hp = hp; if ('maxHp' in e || e.isBoss) e.maxHp = hp; if (e._w3maxHp != null) e._w3maxHp = hp; if (e._bbMax != null) e._bbMax = hp;
  if (mul <= 1) return; e.tough = true; if (Array.isArray(ctx.hitHooks) && !ctx.hitHooks.includes(hook)) ctx.hitHooks.push(hook);
}
