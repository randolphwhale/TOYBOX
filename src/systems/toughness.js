// An enemy with a level or a rank in a level that has no RPG: it only has more health (w's decision 4, 2026-12-23). The amounts are the
// RPG kit's own, so turning RPG on later does not change how long a fight lasts. A stomp then takes health off instead of finishing it.
import { enemyHpMul } from './enemyLevels.js';

const INSTANT = new Set(['stomp', 'pound', 'dive', 'head']);
const isFoe = (e) => !!e && (e.isEnemy || e.def?.category === 'enemies');
// times the damage of the enemy that hits Lad (props.$power). A blow that does not say whose it is counts as the nearest enemy's, as in the RPG kit
export function powerOf(ctx, by) {
  const of = (e) => +e?.part?.props?.$power || 0, own = [by, by?.owner, by?.source].find(isFoe); if (own) return of(own) || 1;
  const at = ctx.player?.pos; if (!at || !ctx.worldRef?._power) return 1; // no such enemy here
  let best = null, near = 16; for (const e of ctx.worldRef.entities) if (isFoe(e) && !e.dead && e.alive !== false && !e.inactive) { const d = e.pos.distanceToSquared(at); if (d < near) { near = d; best = e; } }
  return of(best) || 1;
}
const hook = {
  name: 'tough',
  pre(e, hit) {
    if (!e?.tough || !hit || !INSTANT.has(hit.kind) || !(e.hp > 0)) return undefined;
    return { hit: { ...hit, kind: 'blunt', damage: hit.kind === 'pound' ? 3 : 2, knock: 0, pierceInvuln: true } };
  },
};
export function toughen(e, ctx) {
  const p = e?.part?.props; if (!p || !isFoe(e)) return; if (p.$power > 0 && p.$power !== 1 && ctx.worldRef) ctx.worldRef._power = true;
  if (ctx.kits?.rpg || !(e.hp > 0)) return;
  const lvl = Math.max(1, Math.min(50, Math.round(+p.$lvl || 1))), rank = p.$rank, more = p.$hp > 0 ? +p.$hp : 1;
  if (lvl < 2 && more === 1 && rank !== 'elite' && rank !== 'boss') return;
  const mul = enemyHpMul(lvl) * (rank === 'elite' ? 2.2 : rank === 'boss' ? 1.5 : 1) * more, hp = mul > 1 ? Math.max(e.hp + 1, Math.round(e.hp * mul)) : Math.max(1, Math.round(e.hp * mul));
  e.hp = hp; if ('maxHp' in e || e.isBoss) e.maxHp = hp; if (e._w3maxHp != null) e._w3maxHp = hp; if (e._bbMax != null) e._bbMax = hp;
  if (mul <= 1) return; e.tough = true; if (Array.isArray(ctx.hitHooks) && !ctx.hitHooks.includes(hook)) ctx.hitHooks.push(hook);
}
