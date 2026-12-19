// W5a-INFRA (V3_WAVE5 1.1): "Edit a copy" of a game (built-in games are read-only; makers edit copies).
// makeEditCopy(game, { scope = 'game' | 'world' | 'level', id, title }) -> a new validated GameProject (NOT saved; the caller saves it)
//   fresh id, title '<title> (my copy)' (or `title`), no `builtin` / `rev` marks.
//   scope 'world': that world (hub + levels) only; 'level': one world holding that one level (default: the first level).
//   Unlock rules and the start that point outside the copy are dropped; story, systems, collectibles, options are kept.
import { validateGame, duplicateGame, worldOf, findWorld, levelIds, getLevel, putLevel } from './GameProject.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
export function makeEditCopy(game, o = {}) {
  const scope = o.scope || 'game';
  const src = clone(game); delete src.builtin; delete src.rev;
  const title = o.title || `${game.title} (my copy)`;
  if (scope === 'world' || scope === 'level') {
    let keep;
    if (scope === 'world') { const w = findWorld(game, o.id) || worldOf(game, o.id) || game.worlds[0]; keep = w ? [w.hub, ...w.levels].filter(Boolean) : []; src.worlds = w ? [clone(w)] : []; }
    else {
      const lid = o.id && game.levels[o.id] ? o.id : levelIds(game)[0] || Object.keys(game.levels)[0]; const w = worldOf(game, lid);
      keep = lid ? [lid] : []; src.worlds = [{ ...(w ? clone(w) : { id: 'w1', name: 'World 1' }), hub: null, levels: keep, select: 'list', chain: false, map: { nodes: {}, style: 'dot', bg: '' } }];
    }
    const ks = new Set(keep);
    src.levels = Object.fromEntries(Object.entries(src.levels).filter(([k]) => ks.has(k)));
    // Keep only exits whose destination was copied. Repack changed levels
    // without dropping their cards, medals or other entry metadata.
    for (const id of ks) {
      const level = getLevel(src,id);
      if (!level) continue;
      const before = level.parts.length;
      level.parts = level.parts.filter(p => {
        if (p.type !== 'progress_door') return true;
        const dest = String(p.props?.target || '').replace(/^game:/,'').split('#')[0];
        return !game.levels[dest] || ks.has(dest);
      });
      if (level.parts.length !== before) {
        const entry = src.levels[id];
        putLevel(src,id,level);
        src.levels[id] = { ...entry, ...src.levels[id] };
      }
    }
    // A standalone level has no prior campaign. A world keeps internal
    // progression, but a gate on the entire imported world would lock its start.
    src.unlocks = scope === 'level' ? [] : (src.unlocks || []).filter(u =>
      ks.has(u.target) && ![].concat(u.needs?.cleared || []).some(c => !ks.has(c)) &&
      !u.needs?.world && (!u.needs?.worldStars || u.needs.worldStars.world === src.worlds[0]?.id));
    if (src.start) { const m = /^(?:game:)?([^#\s]+)/.exec(src.start); if (!m || !ks.has(m[1])) src.start = null; }
    if (src.titleScreen && !ks.has(src.titleScreen.bg)) src.titleScreen.bg = null;
    if (src.credits && !ks.has(src.credits.after)) src.credits.after = null;
  }
  const g = duplicateGame(validateGame(src).game, { title });
  if (g.titleScreen && g.titleScreen.logo === game.title) g.titleScreen.logo = title;
  delete g.builtin; delete g.rev; g.copyOf = { id: game.id, scope, at: o.id || null };
  return g;
}
