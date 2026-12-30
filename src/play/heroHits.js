// What Lad's effects (play/effects.js) do to the hits he gives and takes, whoever gave them: a level, a stat, a skill, clothes, a weapon, a rule.
//   heroPower(ctx, hit)    times the damage of one of his hits     createHeroHits(ctx): the system. It joins ctx.hitHooks and minds mana and what beating a foe gives
//   slipped(ctx, p)        he slips this hit                       harmOf(ctx)     times what a hit takes
//   saved(ctx, p, left)    hearts left after a hit that would have been the last (PlayerController._loseHearts)
// The RPG kit has numbers of its own for its stats and gear (kits/rpg/engine.js); these count on top of them.
import { hitFamily, isHeroHit } from '../systems/hitKinds.js';

const OF = { melee: 'melee', ranged: 'ranged', spell: 'spells', move: 'stomps' };
const isFoe = (e) => !!e && !e.isPal && !e.friendly && (e.isEnemy || e.def?.category === 'enemies');
const total = (ctx, id) => ctx.effects?.total?.(id) ?? (id === 'crit' || id === 'dodge' || id === 'wave' || id === 'spoils' ? 0 : 1);
const chance = (ctx, percent) => percent > 0 && ctx.rng() * 100 < percent;
const ofFriend = (hit) => [hit?.from, hit?.owner].some((x) => x && (x.isPal || x.isHelper || (x.friendly && x.isActor))) || !!hit?.rpgComp;
export const heroPower = (ctx, hit) => total(ctx, 'damage') * total(ctx, OF[hitFamily(hit)]);
export const harmOf = (ctx) => total(ctx, 'harm');
export function slipped(ctx, p) {
  if (!chance(ctx, Math.min(90, total(ctx, 'dodge')))) return false;
  ctx.audio?.play?.('whoosh', { pitch: 1.5 }); ctx.particles?.burst?.('puff', p.pos, { count: 8 }); return true;
}
export function saved(ctx, p, left) {
  if (left > 0 || !ctx.effects?.has?.('revive') || p._gotUp) return left; const g = ctx.game; p._gotUp = true;
  g.hearts = g.healthKind?.points ? 1 / g.healthKind.hit : 1; g.toast?.('Up again!'); ctx.audio?.play?.('oneup'); ctx.particles?.burst?.('sparkle', p.pos, { count: 20 }); return g.hearts;
}
export function createHeroHits(ctx) {
  const offs = [], on = (n, f) => offs.push(ctx.events?.on?.(n, f));
  const hook = {
    name: 'heroHits',
    // A stomp that finishes a foe has no damage to raise; on a tougher foe it becomes a blow (systems/toughness.js), which asks heroPower itself.
    pre(e, hit) {
      if (!hit || hit.powered || !isFoe(e)) return undefined; const his = isHeroHit(ctx, hit); if (!his && !ofFriend(hit)) return undefined;
      const fam = hitFamily(hit), base = Number.isFinite(hit.damage) ? hit.damage : 1, data = { fam, his, kind: hit.kind }; if (his) e._lastFam = fam; if (base <= 0) return { data };
      let k = his ? heroPower(ctx, hit) : total(ctx, 'friends'); if (his && chance(ctx, total(ctx, 'crit'))) { k *= 2; ctx.particles?.burst?.('star', e.pos, { count: 6 }); ctx.audio?.play?.('clang', { pitch: 1.3 }); }
      return k === 1 ? { data } : { hit: { ...hit, damage: base * k, powered: true }, data };
    },
    post(e, hit, data, res) { const r = data?.his && (data.kind === 'stomp' || data.kind === 'pound') && res !== false ? total(ctx, 'wave') : 0; if (r > 0) ring(e, r); },
  };
  // the ring of a stomp hits everyone near it once, and makes no ring of its own
  function ring(e, r) {
    const at = e.pos.clone(); ctx.particles?.burst?.('ring', at.clone().setY(at.y + 0.2), { color: 0xffe9a0, size: r / 3 });
    for (const f of [...(ctx.world?.entitiesInRadius?.(at, r, (x) => x !== e && isFoe(x) && !x.dead && !x.dying && !x.inactive) || [])]) { try { f.onHit?.({ kind: 'blunt', damage: heroPower(ctx, { kind: 'stomp' }), powered: true, from: ctx.player, knock: 4, dir: f.pos.clone().sub(at).setY(0).normalize() }, ctx); } catch (er) { console.error('[ring]', er); } }
  }
  ctx.hitHooks.push(hook);
  on('enemyDied', (p) => { if (isFoe(p?.entity) && ctx.player && !ctx.player.dead && ctx.game && ctx.game.hearts < ctx.game.maxHearts && chance(ctx, total(ctx, 'spoils'))) { ctx.game.heal(1); ctx.audio?.play?.('heart'); } });
  on('respawn', () => { if (ctx.player) ctx.player._gotUp = false; });
  return {
    rewindSkip: true,
    update(dt) {
      const S = ctx.spells; if (!S) return; const m = total(ctx, 'mana'), c = total(ctx, 'cooldown');
      if (m !== 1 && Number.isFinite(S.regen) && S.mana < S.maxMana) S.mana = Math.max(0, Math.min(S.maxMana, S.mana + S.regen * (m - 1) * dt));
      if (c !== 1) for (const d of S.deck || []) if (d?.cd > 0) d.cd = Math.max(0, d.cd - dt * (1 / c - 1));
    },
    dispose() { for (const f of offs) f?.(); const i = ctx.hitHooks.indexOf(hook); if (i >= 0) ctx.hitHooks.splice(i, 1); },
  };
}
