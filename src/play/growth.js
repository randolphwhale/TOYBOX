// ctx.growth: how Lad grows. XP and levels (core/levels.js). It runs only where a level uses it, and stands back where the older RPG kit runs,
// which has levels of its own. What it gives him goes through the one list of effects (play/effects.js, source 'levels').
//   ctx.growth.level, xp, next (XP this level needs), part (0..1 on the way to the next), top, L (the settings)
//   giveXp(n, why) -> XP he got     onChange(fn)     ctx.events 'growth' { xp, level?, why }     rules: 'levelReached'
// Each character has a record of its own in the save: data.growth = { v: 1, who: { me: { lvl, xp } } }. `me` is the player's own Lad or Lass.
import { levelsOf, levelsHere, xpFor, givenBy } from '../core/levels.js';
import { effectText } from './effects.js';
import { moveLabel } from './player/moveset.js';

const BOSS = 10; // a boss is worth this many enemies
export function createGrowth(ctx) {
  const save = () => ctx.save?.data || (ctx._growthMem ||= {}), L = levelsOf(ctx.settings), before = Object.values(save().growth?.who || {}).some((w) => w.lvl > 1 || w.xp > 0);
  if (ctx.kits?.rpg || L.on === false || !(before || levelsHere(ctx.level))) return null; // what he learned earlier in the game comes along
  const subs = new Set(), offs = [];
  let who = 'me', queue = [], paid = new WeakSet();
  const S = () => { const d = save(); if (d.growth?.v !== 1) d.growth = { v: 1, who: {} }; return (d.growth.who[who] ||= { lvl: 1, xp: 0 }); };
  const level = () => Math.min(L.top, Math.max(1, S().lvl | 0));
  const tell = (p) => { for (const f of [...subs]) { try { f(p); } catch (e) { console.error('[growth]', e); } } ctx.events?.emit('growth', p); };
  const dress = () => ctx.effects?.set('levels', givenBy(L, level()));
  const given = (a, b) => { // what is new between two levels, in words
    const was = new Map(givenBy(L, a).map((e) => [e.id, e.value])), now = givenBy(L, b), fresh = now.filter((e) => !e.id.startsWith('move:') && e.value !== (was.get(e.id) || 0)).map((e) => ({ id: e.id, value: e.value - (was.get(e.id) || 0) }));
    return [effectText(fresh, ctx.game?.healthKind), ...now.filter((e) => e.id.startsWith('move:') && e.value && !was.get(e.id)).map((e) => moveLabel(e.id.slice(5)))].filter(Boolean).join(', ');
  };
  const G = {
    rewindSkip: true, L, got: 0, get level() { return level(); }, get top() { return L.top; }, get xp() { return level() >= L.top ? 0 : S().xp; }, get next() { return xpFor(L, level()); }, get part() { return level() >= L.top ? 1 : Math.min(1, S().xp / G.next); },
    giveXp(n, why = '') {
      n = Math.max(0, Math.round((+n || 0) * (ctx.effects?.total('xp') ?? 1))); const s = S(); if (!n || level() >= L.top) return 0;
      const from = s.lvl = level(); s.xp += n; G.got += n; while (s.lvl < L.top && s.xp >= xpFor(L, s.lvl)) { s.xp -= xpFor(L, s.lvl); s.lvl++; } if (s.lvl >= L.top) s.xp = 0;
      if (s.lvl > from) { dress(); queue.push([from, s.lvl]); } tell({ xp: n, why, level: s.lvl > from ? s.lvl : undefined }); return n;
    },
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    // the moment itself waits until he stands or swims, so that it never gets in the way of a jump
    update() {
      const p = ctx.player; if (!queue.length || !p || p.dead || !(p.grounded || p.state === 'swim')) return; const from = queue[0][0], to = queue.at(-1)[1]; queue = [];
      const what = given(from, to); ctx.game?.toast?.(`Level ${to}!${what ? ' ' + what[0].toUpperCase() + what.slice(1) : ''}`); ctx.audio?.play('oneup'); ctx.particles?.burst('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 24 }); ctx.particles?.burst('ring', p.pos.clone().setY(p.pos.y + 0.1), { color: 0xffd23f, size: 2 });
      for (const e of givenBy(L, to)) if (e.id.startsWith('move:') && e.value && !givenBy(L, from).some((x) => x.id === e.id && x.value)) p._emit?.('playerKnack', { name: e.id.slice(5), on: true });
      for (let n = from + 1; n <= to; n++) ctx.rules?.fire?.('levelReached', { value: n, n, group: String(n), groups: Array.from({ length: n }, (_, i) => String(i + 1)) });
    },
    dispose() { for (const f of offs) f?.(); subs.clear(); ctx.effects?.clear('levels'); },
  };
  const on = (name, f) => offs.push(ctx.events?.on?.(name, f));
  const beaten = (e) => { if (!e || paid.has(e) || e.isPal || e.friendly || !(e.isEnemy || e.def?.category === 'enemies')) return; paid.add(e); G.giveXp(L.from.enemy * (e.strength?.xp ?? 1) * (e.isBoss || e.def?.boss ? BOSS : 1), 'enemy'); };
  on('enemyDied', (p) => beaten(p?.entity)); on('defeated', (p) => beaten(p?.entity));
  on('coin', (p) => { if (p?.added > 0) G.giveXp(L.from.coin * p.added, 'coin'); }); on('star', () => G.giveXp(L.from.star, 'star')); on('objective', (p) => { if (p?.done && p.index != null) G.giveXp(L.from.goal, 'goal'); });
  // a death that goes back to the checkpoint takes back what he learned since (the save goes back with it), unless enemies or goals stay as they are
  ctx.rewind?.add({ name: 'growth', after: () => { paid = new WeakSet(); queue = []; dress(); tell({ xp: 0, why: 'rewind' }); } });
  dress(); return G;
}
