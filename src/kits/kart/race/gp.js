// W3-03 Kart race: Grand Prix cups (kart.md 6): 4 rounds, points 15-12-10-9-8-7-6-5-4-3-2-1, trophies for the top 3, star rank
// from points, hits taken and coins. A cup runs either inside one level (race controllers sharing a `cup` name with rounds 1-4;
// nextRound() moves the field to the next grid) or across levels (each controller's `next` link travels on). The session lives in
// module memory (survives App.travel) and mirrors into ctx.save stats when a game save is active.
//   gpSession(race) -> session | null ; recordGpRound(race, rows) -> session ; gpStandings(session) -> rows ; resetGp(cup)
import { pointsFor } from './data.js';
import { rewindTable } from '../../../play/rewindOrder.js';

// Save each round separately so a restart cannot count a result twice.
const live = rewindTable(new WeakMap());
const saveKey = race => race.opts.cup + '/' + race.opts.cls;
const sessions = new Map(); // cup -> {cup, round, rounds, rows:[{name, color, isPlayer, points, places:[]}], startedAt}
export function gpSession(race) {
  const cup = race.opts.cup || (race.mode === 'gp' ? 'cup' : ''); if (!cup) return null;
  const round = race.opts.round || 1;
  const save = race.ctx?.save;
  if (save?.active && save.data) {
    const key = saveKey(race);
    let state = live.get(race);
    if (!state || state.key !== key || state.round !== round) {
      const prev = save.data.kartCups?.[key]?.[round - 1];
      const session = prev ? structuredClone(prev) : { cup, round: 0, rounds: 4, rows: [], lastRoundDone: 0 };
      state = { key, round, session };
      live.set(race, state);
    }
    return state.session;
  }
  let s = sessions.get(cup);
  // a new cup starts whenever round 1 is (re)built by a fresh race (restart = new World = new race uid)
  if (!s || (round === 1 && s.uid !== race.uid)) { s = { cup, uid: race.uid, round: 0, rounds: 4, rows: [], lastRoundDone: 0 }; sessions.set(cup, s); }
  return s;
}
function roundsOf(race, round) {
  const ctrls = (race.ctrls || []).filter((c) => String(c.part.props?.cup || '') === race.opts.cup);
  if (ctrls.length >= 2) return Math.max(...ctrls.map((c) => +c.part.props?.round || 1));
  return race.opts.next ? Math.max(4, round + 1) : round; // linked levels: a 4-race cup; a lone race tagged with a cup ends there
}
export function recordGpRound(race, rows) {
  const s = gpSession(race); if (!s) return null;
  const round = race.opts.round || s.round + 1;
  if (s.lastRoundDone >= round) return s; // already counted (results card reopened)
  s.round = round; s.lastRoundDone = round; s.rounds = roundsOf(race, round);
  rows.forEach((x, i) => {
    let r = s.rows.find((y) => y.name === x.name); if (!r) { r = { name: x.name, color: x.color, isPlayer: x.isPlayer, points: 0, places: [] }; s.rows.push(r); }
    r.points += x.points ?? pointsFor(i + 1, rows.length); r.places[round - 1] = i + 1; r.hits = (r.hits || 0) + (x.rec?.hits || 0); r.coins = (r.coins || 0) + (x.rec?.coins || 0);
  });
  const data = race.ctx?.save?.active && race.ctx.save.data;
  if (data) {
    const rounds = ((data.kartCups ??= {})[saveKey(race)] ??= {});
    for (const n of Object.keys(rounds)) if (+n > round) delete rounds[n];
    rounds[round] = structuredClone(s);
  }
  try { const sv = race.ctx.save; if (sv?.active) { sv.setVar?.(`kart.${s.cup}.round`, round); const me = s.rows.find((r) => r.isPlayer); if (me) sv.setVar?.(`kart.${s.cup}.points`, me.points); } } catch (e) {}
  return s;
}
export function gpStandings(s) {
  if (!s) return [];
  const rows = s.rows.slice().sort((a, b) => b.points - a.points || (a.places[a.places.length - 1] ?? 99) - (b.places[b.places.length - 1] ?? 99));
  return rows.map((r, i) => ({ ...r, rank: i + 1, stars: starRank(r, s) }));
}
// 1-3 stars: points share of the maximum, minus hits taken, plus coins
export function starRank(r, s) {
  const max = 15 * Math.max(1, s.round); const share = r.points / max;
  const k = share - Math.min(0.25, (r.hits || 0) * 0.02) + Math.min(0.1, (r.coins || 0) * 0.003);
  return k >= 0.9 ? 3 : k >= 0.7 ? 2 : k >= 0.45 ? 1 : 0;
}
export function resetGp(cup) { if (cup) sessions.delete(cup); else sessions.clear(); }
export function allSessions() { return [...sessions.values()]; }
