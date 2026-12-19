// V2-08 Game editor. Unlock rules as arrows on the Game Board (editor_ux.md 12.2 G7-G9, 12.4). Pure data helpers (node-safe):
// the board draws what arrowsOf() returns and calls the edit helpers, which mutate game.unlocks in place and return a short
// description of what happened (for the toast / undo label).
//
// GameProject unlock = { target: levelId|worldId, needs: { stars?, got?, flag?, cleared?, world?, worldStars?: {world, n} } } (AND).
// A level can also open implicitly: in a chained world ("In order") level N opens when level N-1 is cleared, unless an explicit
// unlock targets it. Those implicit links are returned as arrows with implicit:true (drawn dashed, not editable).
//
//   NEED_KINDS                         the picker rows: cleared · stars · worldStars · got · flag · world
//   arrowsOf(game) -> [{ id, from, fromKind:'level'|'world'|null, to, toKind, kind, implicit, label, tip, needs }]
//   addUnlock(game, from, to) -> { ok, msg, target }   from/to: level or world ids. level->level = "to opens when from is cleared";
//                                    anything->world = "needs 60 % of the previous world's stars" (G9). Merges into an existing rule.
//   removeArrow(game, arrow), setNeedKind(game, target, kind, value), setNeeds(game, target, needs|null)
//   needsOf(game, target) -> merged needs ({} when none);  primaryKind(needs) -> kind id
//   maxStarsFor(game, target) -> stars that exist outside the target (what an unlock could ever ask for)
//   maxGotFor(game, target), maxWorldStars(game, worldId)
//   findLoops(game) -> [[id, id, ...]]  (cleared / world dependency cycles, incl. implicit chain links)
//   wouldLoop(game, from, to) -> bool;  knownFlags(game) -> [names] (unlock flags + flags set by rules in every level)
//   unlockShort(game, needs) -> '★ 5' style pill text
import { levelStats, findWorld, worldOf, isHub, allLevelIds, describeNeeds, getLevel } from '../../game/GameProject.js';
import { rooms } from '../../game/Areas.js';
import { rewardFlags } from '../../game/QuestIndex.js';

export const NEED_KINDS = [
  { id: 'cleared', label: 'Cleared', icon: 'check', tip: 'Opens once the level the arrow comes from is cleared' },
  { id: 'stars', label: 'Stars ≥ N', icon: 'star', tip: 'Opens once the player holds this many stars in total' },
  { id: 'worldStars', label: 'World stars ≥ N', icon: 'starFill', tip: 'Opens once this many stars came from one world' },
  { id: 'got', label: 'Treasures ≥ N', icon: 'coin', tip: 'Opens once this many saved-forever collectibles were found' },
  { id: 'flag', label: 'A story flag', icon: 'flag', tip: 'Opens when Story, a quest or a rule sets this game-wide flag' },
  { id: 'world', label: 'All of a world', icon: 'globe', tip: 'Opens once every level of a world is cleared' },
];
const arr = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
const isWorld = (game, id) => !!findWorld(game, id);
const isLevel = (game, id) => !!id && !!game?.levels?.[id];
const nameOf = (game, id) => findWorld(game, id)?.name || levelStats(game, id)?.name || id;

export function needsOf(game, target) {
  const out = {};
  for (const u of game?.unlocks || []) if (u.target === target) for (const [k, v] of Object.entries(u.needs || {})) {
    if (k === 'cleared' || k === 'flag') { const l = [...arr(out[k]), ...arr(v)]; out[k] = [...new Set(l)]; }
    else if (k === 'stars' || k === 'got') out[k] = Math.max(out[k] || 0, +v || 0);
    else out[k] = v;
  }
  for (const k of ['cleared', 'flag']) if (Array.isArray(out[k])) out[k] = out[k].length === 1 ? out[k][0] : out[k].length ? out[k] : undefined;
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}
// one merged rule per target keeps the data tidy (the board edits targets, not individual rules)
export function setNeeds(game, target, needs) {
  game.unlocks = (game.unlocks || []).filter((u) => u.target !== target);
  const clean = {};
  for (const [k, v] of Object.entries(needs || {})) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
    if ((k === 'stars' || k === 'got') && !(+v > 0)) continue;
    if (k === 'worldStars' && !(v && v.world && +v.n > 0)) continue;
    clean[k] = Array.isArray(v) && v.length === 1 ? v[0] : v;
  }
  if (Object.keys(clean).length) game.unlocks.push({ target, needs: clean });
  return clean;
}
export function primaryKind(needs) {
  if (!needs) return null;
  for (const k of ['cleared', 'worldStars', 'stars', 'got', 'flag', 'world']) if (needs[k] != null) return k;
  return null;
}
export function unlockShort(game, needs) {
  if (!needs) return '';
  const b = [];
  if (needs.cleared) b.push('✓');
  if (needs.stars) b.push(`★ ${needs.stars}`);
  if (needs.worldStars) b.push(`★ ${needs.worldStars.n}`);
  if (needs.got) b.push(`◆ ${needs.got}`);
  if (needs.flag) b.push('⚑');
  if (needs.world) b.push('All');
  return b.join(' · ');
}

// ------------------------------------------------------------------ totals
function levelStarsMax(game, id) { const s = levelStats(game, id); if (!s) return 0; return isHub(game, id) ? s.stars.length : s.starsMax; }
export function maxWorldStars(game, worldId) { const w = findWorld(game, worldId); if (!w) return 0; return [w.hub, ...w.levels].filter(Boolean).reduce((a, id) => a + levelStarsMax(game, id), 0); }
export function maxStarsFor(game, target) {
  const skip = new Set(isWorld(game, target) ? [findWorld(game, target).hub, ...findWorld(game, target).levels].filter(Boolean) : [target]);
  return allLevelIds(game).filter((id) => !skip.has(id)).reduce((a, id) => a + levelStarsMax(game, id), 0);
}
export function maxGotFor(game, target) {
  const skip = new Set(isWorld(game, target) ? [findWorld(game, target).hub, ...findWorld(game, target).levels].filter(Boolean) : [target]);
  return allLevelIds(game).filter((id) => !skip.has(id)).reduce((a, id) => a + (levelStats(game, id)?.pids.length || 0), 0);
}
function prevWorld(game, worldId) { const i = (game.worlds || []).findIndex((w) => w.id === worldId); return i > 0 ? game.worlds[i - 1] : null; }

// ------------------------------------------------------------------ arrows
export function arrowsOf(game) {
  const out = [];
  if (!game) return out;
  const targets = new Set((game.unlocks || []).map((u) => u.target));
  for (const t of targets) {
    if (!isLevel(game, t) && !isWorld(game, t)) continue;
    const needs = needsOf(game, t); const toKind = isWorld(game, t) ? 'world' : 'level';
    const label = unlockShort(game, needs); const tip = describeNeeds(game, needs);
    let drew = false;
    for (const c of arr(needs.cleared)) if (isLevel(game, c)) { out.push({ id: `c:${c}>${t}`, from: c, fromKind: 'level', to: t, toKind, kind: 'cleared', implicit: false, label, tip, needs }); drew = true; }
    if (needs.world && isWorld(game, needs.world)) { out.push({ id: `w:${needs.world}>${t}`, from: needs.world, fromKind: 'world', to: t, toKind, kind: 'world', implicit: false, label, tip, needs }); drew = true; }
    if (needs.worldStars && isWorld(game, needs.worldStars.world) && needs.worldStars.world !== t) { out.push({ id: `ws:${needs.worldStars.world}>${t}`, from: needs.worldStars.world, fromKind: 'world', to: t, toKind, kind: 'worldStars', implicit: false, label, tip, needs }); drew = true; }
    // stars / got / flag only: no source card; the board shows a badge on the target
    if (!drew) out.push({ id: `n:${t}`, from: null, fromKind: null, to: t, toKind, kind: primaryKind(needs), implicit: false, label, tip, needs });
  }
  // implicit chain links
  for (const w of game.worlds || []) {
    if (!w.chain) continue;
    w.levels.forEach((id, i) => { if (i === 0 || targets.has(id)) return; const p = w.levels[i - 1]; out.push({ id: `i:${p}>${id}`, from: p, fromKind: 'level', to: id, toKind: 'level', kind: 'chain', implicit: true, label: '', tip: `In order: opens after ${nameOf(game, p)} is cleared`, needs: { cleared: p } }); });
  }
  return out;
}

// ------------------------------------------------------------------ editing
export function wouldLoop(game, from, to) {
  if (!from || !to || from === to) return true;
  // does `from` (transitively) need `to`?  graph: target -> things it needs
  const deps = depGraph(game);
  const seen = new Set(); const stack = [from];
  while (stack.length) { const n = stack.pop(); if (n === to) return true; if (seen.has(n)) continue; seen.add(n); for (const d of deps.get(n) || []) stack.push(d); }
  // a level inside a world that needs that level
  const w = worldOf(game, from); if (w && w.id === to) return true;
  return false;
}
function depGraph(game) {
  const g = new Map(); const add = (a, b) => { if (!g.has(a)) g.set(a, new Set()); g.get(a).add(b); };
  for (const a of arrowsOf(game)) if (a.from) { add(a.to, a.from); if (a.fromKind === 'world') { const w = findWorld(game, a.from); for (const id of w?.levels || []) add(a.to, id); } }
  // a level needs its world to be open
  for (const w of game.worlds || []) for (const id of [w.hub, ...w.levels].filter(Boolean)) add(id, w.id);
  return g;
}
export function findLoops(game) {
  const g = depGraph(game); const loops = []; const state = new Map(); const path = [];
  const key = (c) => [...c].sort().join('|'); const seen = new Set();
  const dfs = (n) => {
    state.set(n, 1); path.push(n);
    for (const d of g.get(n) || []) {
      if (state.get(d) === 1) { const c = path.slice(path.indexOf(d)); const k = key(c); if (!seen.has(k)) { seen.add(k); loops.push(c); } }
      else if (!state.get(d)) dfs(d);
    }
    path.pop(); state.set(n, 2);
  };
  for (const n of g.keys()) if (!state.get(n)) dfs(n);
  return loops;
}

export function addUnlock(game, from, to) {
  if (!game || !from || !to) return { ok: false, msg: 'Drop the arrow on a level card or a world header' };
  if (from === to) return { ok: false, msg: 'A level cannot unlock itself' };
  const toW = isWorld(game, to), fromW = isWorld(game, from);
  if (!toW && !isLevel(game, to)) return { ok: false, msg: 'Drop the arrow on a level card or a world header' };
  if (!toW && isHub(game, to)) return { ok: false, msg: 'Hubs are always open when their world is: gate the world instead' };
  if (toW && worldOf(game, from)?.id === to) return { ok: false, msg: 'A world cannot wait for one of its own levels' };
  if (wouldLoop(game, from, to)) return { ok: false, msg: `That would make a loop: ${nameOf(game, from)} already waits for ${nameOf(game, to)}` };
  const cur = needsOf(game, to);
  if (toW) {
    // G9: "needs 60 % of the previous world's stars" (the world the arrow comes from, else the one before the target)
    const src = fromW ? findWorld(game, from) : worldOf(game, from) || prevWorld(game, to);
    if (!src) return { ok: false, msg: 'Nothing to count stars from yet' };
    const max = maxWorldStars(game, src.id); const n = Math.max(1, Math.ceil(max * 0.6));
    setNeeds(game, to, { ...cur, worldStars: { world: src.id, n } });
    return { ok: true, target: to, msg: `${nameOf(game, to)} opens with ${n} of ${max} ★ from ${src.name}` };
  }
  if (fromW) { setNeeds(game, to, { ...cur, world: from }); return { ok: true, target: to, msg: `${nameOf(game, to)} opens once all of ${nameOf(game, from)} is cleared` }; }
  const cl = [...new Set([...arr(cur.cleared), from])];
  setNeeds(game, to, { ...cur, cleared: cl });
  return { ok: true, target: to, msg: `${nameOf(game, to)} opens when ${nameOf(game, from)} is cleared` };
}
export function removeArrow(game, a) {
  if (!a || a.implicit) return false;
  const cur = needsOf(game, a.to);
  if (a.kind === 'cleared') { const l = arr(cur.cleared).filter((x) => x !== a.from); cur.cleared = l.length ? l : undefined; }
  else if (a.kind === 'world') delete cur.world;
  else if (a.kind === 'worldStars') delete cur.worldStars;
  else return setNeeds(game, a.to, null), true;
  setNeeds(game, a.to, cur); return true;
}
// change what an unlock needs from the arrow popover: one kind at a time (the old kind goes, sources stay where sensible)
export function setNeedKind(game, target, kind, value, from = null) {
  const cur = needsOf(game, target); const keepSrc = from || arr(cur.cleared)[0] || cur.world || cur.worldStars?.world || null;
  const n = {};
  if (kind === 'cleared') { const src = isLevel(game, keepSrc) ? keepSrc : null; if (src) n.cleared = src; }
  else if (kind === 'stars') n.stars = Math.max(1, Math.round(+value || 1));
  else if (kind === 'got') n.got = Math.max(1, Math.round(+value || 1));
  else if (kind === 'flag') n.flag = String(value || 'story flag').trim() || 'story flag';
  else if (kind === 'world') { const w = isWorld(game, value) ? value : isWorld(game, keepSrc) ? keepSrc : worldOf(game, keepSrc)?.id || prevWorld(game, target)?.id; if (w) n.world = w; }
  else if (kind === 'worldStars') {
    const w = isWorld(game, value?.world) ? value.world : isWorld(game, keepSrc) ? keepSrc : worldOf(game, keepSrc)?.id || prevWorld(game, target)?.id || game.worlds[0]?.id;
    if (w) n.worldStars = { world: w, n: Math.max(1, Math.round(+value?.n || Math.ceil(maxWorldStars(game, w) * 0.6) || 1)) };
  }
  return setNeeds(game, target, n);
}
export function knownFlags(game) {
  const s = rewardFlags(game?.options?.threads, game?.story?.quests);
  for (const u of game?.unlocks || []) for (const f of arr(u.needs?.flag)) s.add(f);
  for (const id of allLevelIds(game)) {
    let lvl = null; try { lvl = getLevel(game, id); } catch (e) {}
    for (const area of [lvl, ...rooms(lvl).map(r => r?.level)]) {
      if (!area) continue;
      for (const f of rewardFlags(null,area.ext?.rpg?.quests)) s.add(f);
      for (const r of arr(area.ext?.rules)) {
        if (r?.when?.flag) s.add(String(r.when.flag));
        for (const a of [...arr(r?.then), ...arr(r?.else)]) if (a && a.do === 'setGameFlag' && a.value !== false && (a.flag ?? a.value)) s.add(String(a.flag ?? a.value));
      }
    }
  }
  return [...s].sort();
}
