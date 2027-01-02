// How hard Lad hits: what his effects (play/effects.js) add to every hit of his on an enemy, whoever gave them: a level, clothes, a weapon, a rule.
import { isHeroHit } from '../systems/hitKinds.js';

export const heroPower = (ctx) => ctx.effects?.total('damage') ?? 1;
const isFoe = (e) => !!e && !e.isPal && !e.friendly && (e.isEnemy || e.def?.category === 'enemies');
// A stomp that finishes a foe has no damage to raise; on a tougher foe it becomes a blow (systems/toughness.js), which asks heroPower itself.
export const heroHits = (ctx) => ({ name: 'heroHits', pre(e, hit) {
  if (!hit || hit.powered || hit.damage === 0 || !isFoe(e) || !isHeroHit(ctx, hit)) return undefined; const k = heroPower(ctx); if (k === 1) return undefined;
  return { hit: { ...hit, damage: (Number.isFinite(hit.damage) ? hit.damage : 1) * k, powered: true } };
} });
