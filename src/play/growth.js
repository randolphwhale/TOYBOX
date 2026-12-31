// ctx.growth: how Lad grows: XP and levels (core/levels.js), stats and skills (core/stats.js), each only where a level uses it. What he gets goes through the one list of effects (play/effects.js), from the sources
// 'levels', 'stats' and 'skills'.
//   .hasLevels level xp next (XP this level needs) part (0..1 on the way to the next) top L     giveXp(n, why) -> XP he got
//   .stats [records] or null   value(id): his points and what he wears   own(id): his points alone   spend(id)   raise(id, n): for nothing
//   .skills [records] or null  knows(id)   whyNot(id) -> words or null   learn(id, { gift })          points('stat' | 'skill') to spend   givePoints(n, kind)
//   be(id, level): the player plays this one of the party now (play/crew.js)   meet(id, level): someone who joins at that level   levelOf(id)   pointsOf(id)
//   .respec() -> points back   once(key) -> true the first time (a shrine)   version, onChange(fn)
//   events 'growth' { xp, level?, why }     rules: 'levelReached', 'skillLearned'
// Each character has a record of its own in the save: data.growth = { v: 1, who: { me: { lvl, xp, put, plus, extra, skills, used } } }. `me` is the player's own.
import { levelsOf, levelsHere, xpFor, givenBy } from '../core/levels.js';
import { skillsHere, skillsOf, statGives, statsHere, statsOf } from '../core/stats.js';
import { effectText, nameStats } from './effects.js';
import { moveLabel } from './player/moveset.js';

const BOSS = 10, NEW = () => ({ lvl: 1, xp: 0, put: {}, plus: {}, extra: {}, skills: [], used: {} }); // a boss is worth this many enemies
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
export function createGrowth(ctx) {
  const save = () => ctx.save?.data || (ctx._growthMem ||= {}), set = ctx.settings || {}, place = { ...ctx.level, settings: set }, L = levelsOf(set, place), St = statsOf(set), Sk = skillsOf(set), old = Object.values(save().growth?.who || {});
  nameStats([]); // what he learned earlier in the game comes along
  const hasLevels = L.on !== false && (old.some((w) => w.lvl > 1 || w.xp > 0) || !!levelsHere(place)), hasStats = St.on !== false && (old.some((w) => Object.keys({ ...w.put, ...w.plus }).length || w.extra?.stat) || !!statsHere(place)), hasSkills = Sk.on !== false && (old.some((w) => w.skills?.length || w.extra?.skill) || !!skillsHere(place));
  if (!hasLevels && !hasStats && !hasSkills) return null;
  const subs = new Set(), offs = [], stats = hasStats ? St.list : null, skills = hasSkills ? Sk.list : null, statOf = (id) => stats?.find((s) => s.id === id || s.label.toLowerCase() === String(id).toLowerCase()), skillOf = (id) => skills?.find((s) => s.id === id || s.label.toLowerCase() === String(id).toLowerCase());
  if (stats) nameStats(stats);
  let who = 'me', queue = [], paid = new WeakSet(), felt = '';
  const S = () => { const d = save(); if (d.growth?.v !== 1) d.growth = { v: 1, who: {} }; const r = (d.growth.who[who] ||= NEW()); for (const [k, v] of Object.entries(NEW())) r[k] ??= v; return r; };
  const as = (id, f) => { const was = who; who = id; try { return f(); } finally { who = was; } };
  const level = () => (hasLevels ? Math.min(L.top, Math.max(1, S().lvl | 0)) : 1);
  const tell = (p) => { G.version++; for (const f of [...subs]) { try { f(p); } catch (e) { console.error('[growth]', e); } } ctx.events?.emit('growth', p); };
  const real = (l) => l.filter((e) => !e.id.startsWith('points:')), had = (kind, n = level()) => (hasLevels ? givenBy(L, n).find((e) => e.id === 'points:' + kind)?.value || 0 : 0);
  // the lists he feels. A move that a skill gives is not his before he knows it
  const feelStats = () => { if (!stats) return; const now = stats.map((s) => G.value(s.id)), k = now.join(); if (k === felt) return; felt = k; ctx.effects?.set('stats', stats.flatMap((s, i) => statGives(s, now[i]))); };
  const dress = () => {
    if (hasLevels) ctx.effects?.set('levels', real(givenBy(L, level())));
    if (skills) ctx.effects?.set('skills', skills.flatMap((s) => (G.knows(s.id) ? s.gives : s.gives.filter((g) => g.id.startsWith('move:')).map((g) => ({ id: g.id, value: false })))));
    felt = ''; feelStats();
  };
  const given = (a, b) => { // what is new between two levels, in words
    const was = new Map(givenBy(L, a).map((e) => [e.id, e.value])), now = givenBy(L, b), more = now.filter((e) => !e.id.startsWith('move:') && e.value !== (was.get(e.id) || 0)).map((e) => ({ id: e.id, value: e.value - (was.get(e.id) || 0) })), pts = (k) => more.find((e) => e.id === 'points:' + k)?.value;
    return [effectText(real(more), ctx.game?.healthKind), ...now.filter((e) => e.id.startsWith('move:') && e.value && !was.get(e.id)).map((e) => moveLabel(e.id.slice(5))), stats && pts('stat') && count(pts('stat'), 'stat point'), skills && pts('skill') && count(pts('skill'), 'skill point')].filter(Boolean).join(', ');
  };
  const spent = () => (skills || []).reduce((n, s) => n + (S().skills.includes(s.id) && s.price.of === 'points' && !S().used['gift:' + s.id] ? s.price.n : 0), 0);
  const knack = (list) => { for (const e of list) if (e.id.startsWith('move:') && e.value) ctx.player?._emit?.('playerKnack', { name: e.id.slice(5), on: true }); };
  const taught = (s, f) => { const has = () => statGives(s, G.value(s.id)).filter((e) => e.id.startsWith('move:') && e.value), was = has().map((e) => e.id); f(); knack(has().filter((e) => !was.includes(e.id))); }; // the points that teach a move say so
  const G = {
    rewindSkip: true, version: 0, L, got: 0, hasLevels, stats, skills, statOf, skillOf, get level() { return level(); }, get top() { return L.top; }, get xp() { return level() >= L.top ? 0 : S().xp; }, get next() { return xpFor(L, level()); }, get part() { return level() >= L.top ? 1 : Math.min(1, S().xp / G.next); },
    be(id, lvl) { who = id; if (lvl) G.meet(id, lvl); queue = []; dress(); tell({ xp: 0, why: 'played' }); },
    meet: (id, lvl = 1) => as(id, () => { const s = S(), n = Math.min(L.top, lvl); if (hasLevels && s.lvl < n) { s.lvl = n; s.xp = 0; } }),
    levelOf: (id) => as(id, level), pointsOf: (id) => as(id, () => G.unspent),
    giveXp(n, why = '') {
      if (!hasLevels) return 0; if (L.share === 'all' && ctx.crew?.any) for (const m of ctx.crew.list) if (!m.played) as(m.id, () => { const s = S(), was = level(); let x = s.xp + Math.max(0, Math.round(+n || 0)); s.lvl = was; while (s.lvl < L.top && x >= xpFor(L, s.lvl)) x -= xpFor(L, s.lvl++); s.xp = s.lvl >= L.top ? 0 : x; if (s.lvl > was) ctx.game?.toast?.(`${m.name} is level ${s.lvl} now.`); });
      n = Math.max(0, Math.round((+n || 0) * (ctx.effects?.total('xp') ?? 1))); const s = S(); if (!n || level() >= L.top) return 0;
      const from = s.lvl = level(); s.xp += n; G.got += n; while (s.lvl < L.top && s.xp >= xpFor(L, s.lvl)) { s.xp -= xpFor(L, s.lvl); s.lvl++; } if (s.lvl >= L.top) s.xp = 0;
      if (s.lvl > from) { dress(); queue.push([from, s.lvl]); } tell({ xp: n, why, level: s.lvl > from ? s.lvl : undefined }); return n;
    },
    own(id) { const s = statOf(id), r = S(); return s ? Math.min(s.top, s.start + (r.put[s.id] || 0) + (r.plus[s.id] || 0)) : 0; },
    value(id) { const s = statOf(id); return s ? Math.max(0, G.own(id) + (ctx.effects?.total('stat:' + s.id) || 0)) : 0; },
    points(kind) { const r = S(); if (!(kind === 'skill' ? skills : stats)) return 0; return Math.max(0, had(kind) + (r.extra[kind] || 0) - (kind === 'skill' ? spent() : Object.values(r.put).reduce((a, b) => a + b, 0))); },
    get unspent() { return (stats?.some((s) => G.own(s.id) < s.top) ? G.points('stat') : 0) + (skills?.some((s) => !G.knows(s.id) && !G.whyNot(s.id)) ? G.points('skill') : 0); },
    givePoints(n, kind = 'stat') { n = Math.round(+n || 0); if (!n) return; const e = S().extra; e[kind] = Math.max(0, (e[kind] || 0) + n); tell({ why: 'points' }); },
    spend(id) { const s = statOf(id); if (!s || G.points('stat') < 1 || G.own(s.id) >= s.top) return false; const p = S().put; taught(s, () => { p[s.id] = (p[s.id] || 0) + 1; }); dress(); tell({ why: 'stat', stat: s.id }); return true; },
    raise(id, n = 1) { const s = statOf(id); if (!s) return false; const p = S().plus; taught(s, () => { p[s.id] = (p[s.id] || 0) + Math.round(+n || 0); }); dress(); tell({ why: 'stat', stat: s.id }); return true; },
    knows: (id) => { const s = skillOf(id); return !!s && S().skills.includes(s.id); },
    whyNot(id) {
      const s = skillOf(id); if (!s) return 'No such skill'; if (G.knows(s.id)) return 'Learned'; const b = s.after && skillOf(s.after); if (b && !G.knows(b.id)) return `Needs ${b.label}`;
      if (s.price.of === 'gift') return 'Found along the way'; if (s.price.of === 'coins') return (ctx.game?.coins ?? 0) >= s.price.n ? null : `Costs ${count(s.price.n, 'coin')}`; return G.points('skill') >= s.price.n ? null : `Costs ${count(s.price.n, 'point')}`;
    },
    learn(id, { gift = false } = {}) {
      const s = skillOf(id); if (!s || G.knows(s.id) || (!gift && G.whyNot(s.id))) return false; if (!gift && s.price.of === 'coins' && !ctx.game.spendCoins(s.price.n)) return false;
      S().skills.push(s.id); if (gift) S().used['gift:' + s.id] = true; dress(); knack(s.gives); tell({ why: 'skill', skill: s.id }); ctx.rules?.fire?.('skillLearned', { value: s.id, group: s.id, groups: [s.id, s.label] }); return true;
    },
    // every point he spent back in his hand. What he was given, or paid coins for, stays his
    respec() { const r = S(), was = G.points('stat') + G.points('skill'); r.put = {}; const keep = (s) => s && (s.price.of !== 'points' || r.used['gift:' + s.id]); r.skills = r.skills.filter((id) => keep(skills?.find((s) => s.id === id))); dress(); tell({ why: 'respec' }); return G.points('stat') + G.points('skill') - was; },
    once(key, look = false) { const u = S().used; if (u[key]) return false; if (!look) { u[key] = true; } return true; },
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    // the moment itself waits until he stands or swims, so that it never gets in the way of a jump
    update() {
      feelStats(); const p = ctx.player; if (!queue.length || !p || p.dead || !(p.grounded || p.state === 'swim')) return; const from = queue[0][0], to = queue.at(-1)[1]; queue = [];
      const what = given(from, to); ctx.game?.toast?.(`Level ${to}!${what ? ' ' + what[0].toUpperCase() + what.slice(1) : ''}`); ctx.audio?.play('oneup'); ctx.particles?.burst('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 24 }); ctx.particles?.burst('ring', p.pos.clone().setY(p.pos.y + 0.1), { color: 0xffd23f, size: 2 });
      knack(givenBy(L, to).filter((e) => !givenBy(L, from).some((x) => x.id === e.id && x.value)));
      for (let n = from + 1; n <= to; n++) ctx.rules?.fire?.('levelReached', { value: n, n, group: String(n), groups: Array.from({ length: n }, (_, i) => String(i + 1)) });
    },
    dispose() { for (const f of offs) f?.(); subs.clear(); for (const k of ['levels', 'stats', 'skills']) ctx.effects?.clear(k); },
  };
  const on = (name, f) => offs.push(ctx.events?.on?.(name, f));
  const beaten = (e) => { if (!e || paid.has(e) || e.isPal || e.friendly || !(e.isEnemy || e.def?.category === 'enemies')) return; paid.add(e); G.giveXp(L.from.enemy * (e.strength?.xp ?? 1) * (e.isBoss || e.def?.boss ? BOSS : 1), 'enemy'); };
  on('enemyDied', (p) => beaten(p?.entity)); on('defeated', (p) => beaten(p?.entity));
  on('coin', (p) => { if (p?.added > 0) G.giveXp(L.from.coin * p.added, 'coin'); }); on('star', () => G.giveXp(L.from.star, 'star')); on('objective', (p) => { if (p?.done && p.index != null) G.giveXp(L.from.goal, 'goal'); });
  // a death that goes back to the checkpoint takes back what he learned since (the save goes back with it), unless enemies or goals stay as they are
  ctx.rewind?.add({ name: 'growth', after: () => { paid = new WeakSet(); queue = []; dress(); tell({ xp: 0, why: 'rewind' }); } });
  dress(); return G;
}
