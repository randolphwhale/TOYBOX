// An enemy with a level or a rank in a level that has no RPG: it only has more health (w's decision 4, 2026-12-23). The amounts are the
// RPG kit's own, so turning RPG on later does not change how long a fight lasts. A stomp then takes health off instead of finishing it.
import { enemyHpMul } from './enemyLevels.js';

const INSTANT = new Set(['stomp', 'pound', 'dive', 'head']);
const hook = {
  name: 'tough',
  pre(e, hit) {
    if (!e?.tough || !hit || !INSTANT.has(hit.kind) || !(e.hp > 0)) return undefined;
    return { hit: { ...hit, kind: 'blunt', damage: hit.kind === 'pound' ? 3 : 2, knock: 0, pierceInvuln: true } };
  },
};
export function toughen(e, ctx) {
  const p = e?.part?.props; if (!p || ctx.kits?.rpg || !(e.isEnemy || e.def?.category === 'enemies') || !(e.hp > 0)) return;
  const lvl = Math.max(1, Math.min(50, Math.round(+p.$lvl || 1))), rank = p.$rank;
  if (lvl < 2 && rank !== 'elite' && rank !== 'boss') return;
  const hp = Math.max(e.hp + 1, Math.round(e.hp * enemyHpMul(lvl) * (rank === 'elite' ? 2.2 : rank === 'boss' ? 1.5 : 1)));
  e.hp = hp; if ('maxHp' in e || e.isBoss) e.maxHp = hp; if (e._w3maxHp != null) e._w3maxHp = hp; if (e._bbMax != null) e._bbMax = hp;
  e.tough = true; if (Array.isArray(ctx.hitHooks) && !ctx.hitHooks.includes(hook)) ctx.hitHooks.push(hook);
}
