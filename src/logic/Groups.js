// Wave 1 Rules stream owns (signatures from stream 0B; see CONTRACTS3.md section 4).
// Named groups of live entities. References between parts are by group NAME only.
// Group names an entity belongs to:
//   - every entry of part.props.$group (string | string[])
//   - auto-group '#<type>' for every part type (e.g. '#coin'), so "all coins" rules work without tagging
//   - 'tag:<t>' for every entry of part.props.$tags, and 'cat:<category>' for the def's palette category (e.g. 'cat:enemies')
//   - the part's props.name when its def sets nameIsGroup (trigger zones, timers, displays: name it once, use it in rules)
//
// createGroups(ctx) -> Groups
//   Groups = {
//     rebuild()                 re-index ctx.entities (World calls it after build; also listens to entitySpawned / entityRemoved)
//     get(name) -> Entity[]     members ever indexed this run, in level / spawn order (including dead / collected / hidden ones)
//     names() -> string[]       explicit names ($group and named parts; no auto-groups)
//     count(name)               total members (the "N" in "collect all N"); hidden members count (a hidden coin can still be collected later)
//     alive(name)               members still alive, active and not collected / defeated / broken
//     present(name)             members still alive and not gone (hidden ones included)
//     collected(name)           members gone this run for any reason (collected + defeated + broken + despawned): contract meaning
//     got(name)                 members collected (pickups, or despawned non-enemy members)
//     defeated(name) / broken(name)
//     markCollected(entity) / markDefeated(entity) / markBroken(entity) -> true the first time (false if already counted)
//     markGone(entity, kind?)   generic: kind 'collected' | 'defeated' | 'broken' | 'gone' (World removal; kind guessed when omitted)
//     isGone(entity) -> kind | null
//     forEach(name, fn(entity)), has(entity, name) -> bool, namesOf(entity) -> string[]
//     add(entity) / remove(entity) / drop(entity) (forget without counting: a part rebuilt in place)
//   Things spawned during play are let go when they leave (a turret left alone would otherwise pile up every shot it ever fired):
//   shots vanish from the lists, anything else leaves a small record {alive: false, spawned, def, part} so counts stay the same.
//     onChange(fn(entity, kind, names)) -> unsubscribe     (kind: 'collected' | 'defeated' | 'broken' | 'gone' | 'added')
//     ignoreRemovals            set true while the World tears down (restart / dispose) so mass removal does not count
//     dispose()                 unsubscribes from ctx.events
//   }
import { partGroups } from '../core/LevelStore.js';

export const autoGroupName = (type) => '#' + type;
// every name a rule can call this part by
export function namesOfPart(part, def) {
  const g = partGroups(part), pr = part.props || {};
  if (def?.nameIsGroup && typeof pr.name === 'string' && pr.name.trim()) g.push(pr.name.trim());
  if (Array.isArray(pr.$tags)) for (const t of pr.$tags) if (t != null && t !== '') g.push('tag:' + t);
  if (part.type) g.push(autoGroupName(part.type));
  if (def?.category) g.push('cat:' + def.category);
  return [...new Set(g)];
}
const KINDS = ['collected', 'defeated', 'broken', 'gone'];

// Guess why an entity left the world: enemies are defeated, breakables broken, everything else collected (pickups) or just gone.
export function goneKind(e) {
  if (!e) return 'gone';
  if (e.isProjectile || (typeof e.part?.type === 'string' && e.part.type.startsWith('proj_'))) return 'gone';
  if (e.broken === true || typeof e.breakApart === 'function' || typeof e.smash === 'function' || (Array.isArray(e.def?.tags) && e.def.tags.includes('breakable'))) return 'broken';
  if (e.isEnemy || e.def?.category === 'enemies' || e.isBoss) return 'defeated';
  if (e.collected === true || typeof e.collect === 'function' || e.def?.category === 'items' || e.def?.category === 'pickups' || e.def?.collectible) return 'collected';
  return 'gone';
}

export function createGroups(ctx) {
  const map = new Map(); const explicit = new Set(); const goneBy = new WeakMap(); const tallies = new Map(); const cache = new WeakMap();
  const listeners = new Set();
  const namesOf = (e) => {
    if (!e?.part) return [];
    const c = cache.get(e); if (c) return c;
    const out = namesOfPart(e.part, e.def); cache.set(e, out); return out;
  };
  const tally = (n) => { let t = tallies.get(n); if (!t) tallies.set(n, (t = { collected: 0, defeated: 0, broken: 0, gone: 0 })); return t; };
  const emit = (e, kind, names) => { for (const fn of [...listeners]) { try { fn(e, kind, names); } catch (err) { console.error('[groups]', err); } } };
  const mark = (e, kind) => {
    if (!e?.part || goneBy.has(e)) return false;
    if (!KINDS.includes(kind)) kind = goneKind(e);
    goneBy.set(e, kind);
    const names = namesOf(e);
    for (const n of names) { if (!map.get(n)?.includes(e)) G.add(e); tally(n)[kind]++; }
    emit(e, kind, names);
    return true;
  };
  // counts and tallies outlive a spawned entity; its meshes and body must not
  const bury = (e) => {
    const names = namesOf(e), shot = e.isProjectile || String(e.part.type || '').startsWith('proj_');
    const rec = shot ? null : { alive: false, spawned: true, id: e.id, def: e.def, part: e.part, pos: e.pos?.clone?.() || null };
    if (rec) { goneBy.set(rec, goneBy.get(e)); cache.set(rec, names); }
    for (const n of names) { const a = map.get(n), i = a ? a.lastIndexOf(e) : -1; if (i < 0) continue; if (rec) a[i] = rec; else a.splice(i, 1); }
  };
  const isLive = (e) => e.alive !== false && !goneBy.has(e);
  const G = {
    ignoreRemovals: false,
    add(e) {
      if (!e?.part) return;
      let added = false;
      for (const n of namesOf(e)) { let a = map.get(n); if (!a) map.set(n, (a = [])); if (!a.includes(e)) { a.push(e); added = true; } if (n[0] !== '#' && !n.startsWith('cat:') && !n.startsWith('tag:')) explicit.add(n); }
      if (added && listeners.size) emit(e, 'added', namesOf(e));
    },
    remove(e) { if (!G.ignoreRemovals && e?.part && !e._ruleReplaced) { mark(e, goneKind(e)); if (e.part.spawned) bury(e); } },
    drop(e) { for (const a of map.values()) { const i = a.indexOf(e); if (i >= 0) a.splice(i, 1); } },
    rebuild() { map.clear(); explicit.clear(); tallies.clear(); for (const e of ctx?.entities || []) G.add(e); },
    get: (n) => map.get(String(n)) || [],
    names: () => [...explicit],
    namesOf,
    count: (n) => G.get(n).length,
    alive: (n) => { let k = 0; for (const e of G.get(n)) if (isLive(e) && !e.inactive) k++; return k; },
    present: (n) => { let k = 0; for (const e of G.get(n)) if (isLive(e)) k++; return k; },
    collected: (n) => { const t = tallies.get(String(n)); return t ? t.collected + t.defeated + t.broken + t.gone : 0; },
    got: (n) => { const t = tallies.get(String(n)); return t ? t.collected + t.gone : 0; },
    defeated: (n) => tallies.get(String(n))?.defeated || 0,
    broken: (n) => tallies.get(String(n))?.broken || 0,
    markCollected: (e) => mark(e, 'collected'),
    markDefeated: (e) => mark(e, 'defeated'),
    markBroken: (e) => mark(e, 'broken'),
    stay(e, kind) { if (!e?.part || !kind || goneBy.has(e)) return; goneBy.set(e, kind); for (const n of namesOf(e)) if (map.get(n)?.includes(e)) tally(n)[kind]++; }, // gone still, after a rewind that brought others back: counted, and no rule hears of it again
    markGone: (e, kind) => mark(e, kind),
    isGone: (e) => goneBy.get(e) || null,
    forEach(n, fn) { for (const e of [...G.get(n)]) { try { fn(e); } catch (err) { console.error('[groups]', err); } } },
    has: (e, n) => G.get(n).includes(e),
    onChange(fn) { if (typeof fn !== 'function') return () => {}; listeners.add(fn); return () => listeners.delete(fn); },
    dispose() { for (const u of subs) u(); subs.length = 0; listeners.clear(); },
  };
  const subs = [];
  if (ctx?.events?.on) {
    subs.push(ctx.events.on('entitySpawned', (e) => G.add(e)));
    subs.push(ctx.events.on('entityRemoved', (e) => G.remove(e)));
  }
  ctx.rewind?.add({ name: 'groups', roots: [map, explicit, goneBy, tallies] }); // checkpoint rewind (play/rewind.js)
  return G;
}
