// Achievements: what a maker sets up for the players of a game. Rules give them (logic/actions.js: giveAchievement, addAchievement); the
// player sees a sticker pop up and finds them all on the pause menu's Achievements page (ui/hud/stickers.js).
//
// One achievement: { id, name, text, icon, shape, color, accent, goal?, secret? }   icon and shape: ui/stickerArt.js; colours are 0xrrggbb
//   goal    2 or more: it is earned when rules have added that many to it. Without one, a rule gives it at once
//   secret  its name and words stay hidden until it is earned
// Where the list is kept: game.options.achievements for a whole game. A level outside a game has a list of its own, in level.ext (or in
// level.ext.atlas when it has areas, so that every area shares it). A level that joins a game brings its list along (GameProject.putLevel).
//
// What a player has: save.data.achieved { id: when } and save.data.achieving { id: how many so far }.
//   Earned stays earned: a death does not take it back (play/rewind.js SAVE_KEEP), and in a game with save files it is written down at once.
//   The count goes back to the checkpoint together with the coins and enemies it counted.
import { rooms } from './Areas.js';
import { readSave, writeSave } from './GameSave.js';

export const MOST_ACHIEVEMENTS = 200, MOST_GOAL = 1e6;
export const NEW_LOOK = { icon: 'star', shape: 'burst', color: 0x4fb4ff, accent: 0xffd23f };
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const words = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const word = (v, d) => (typeof v === 'string' && /^[a-z0-9_]{1,24}$/i.test(v) ? v : d);
const colour = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(0xffffff, Math.max(0, Math.round(+v))) : d);
export const newAchievementId = () => 'ach_' + crypto.randomUUID().slice(0, 12);

export function cleanAchievements(list) {
  const out = [], ids = new Set();
  for (const a of Array.isArray(list) ? list : []) {
    if (!isObj(a) || typeof a.id !== 'string' || !/^[\w-]{1,40}$/.test(a.id) || ids.has(a.id) || out.length >= MOST_ACHIEVEMENTS) continue; ids.add(a.id);
    const goal = Math.min(MOST_GOAL, Math.round(+a.goal));
    out.push({ id: a.id, name: words(a.name, 40) || 'Achievement', text: words(a.text, 70), icon: word(a.icon, NEW_LOOK.icon), shape: word(a.shape, NEW_LOOK.shape), color: colour(a.color, NEW_LOOK.color), accent: colour(a.accent, NEW_LOOK.accent),
      ...(goal >= 2 ? { goal } : {}), ...(a.secret === true ? { secret: true } : {}) });
  }
  return out;
}
export function joinAchievements(...lists) { return cleanAchievements(lists.flatMap((l) => (Array.isArray(l) ? l : []))); } // the first with an id wins

// ---- a level's own list
const places = (level) => [level?.ext?.atlas?.achievements, level?.ext?.achievements, ...rooms(level).map((r) => r.level?.ext?.achievements)];
export const levelAchievements = (level) => joinAchievements(...places(level));
// the level without a list of its own (a copy where it had one; nothing in `level` changes)
export function withoutAchievements(level) {
  if (!places(level).some((l) => l !== undefined)) return level;
  const strip = (l) => { if (!l?.ext) return l; const { achievements, ...ext } = l.ext; return { ...l, ext }; }, out = strip(level), a = out.ext?.atlas;
  if (a) { const { achievements, ...atlas } = a; if (atlas.rooms) atlas.rooms = atlas.rooms.map((r) => (r.level ? { ...r, level: strip(r.level) } : r)); out.ext.atlas = atlas; }
  return out;
}
export function setLevelAchievements(level, list) {
  const out = withoutAchievements(level), l = cleanAchievements(list); if (!l.length) return out;
  const ext = { ...out.ext }; if (rooms(level).length) ext.atlas = { ...ext.atlas, achievements: l }; else ext.achievements = l;
  return { ...out, ext };
}
// one step of the editor's undo: the open level's own list
export class SetLevelAchievements {
  constructor(before, after, label = 'Achievements') { this.before = cleanAchievements(before); this.after = cleanAchievements(after); this.label = label; }
  put(store, list) { const next = setLevelAchievements(store.level, list).ext || {}; store.setExt({ achievements: next.achievements, ...(store.level.ext?.atlas ? { atlas: next.atlas } : {}) }); }
  do(store) { this.put(store, this.after); }
  undo(store) { this.put(store, this.before); }
}

// ---- which ones rules name
const NAMING = new Set(['giveAchievement', 'addAchievement']);
export function achievementsNamed(x, found = new Set()) {
  if (Array.isArray(x)) for (const v of x) achievementsNamed(v, found);
  else if (isObj(x)) { if (NAMING.has(x.do) && typeof x.achievement === 'string') found.add(x.achievement); for (const v of Object.values(x)) if (v && typeof v === 'object') achievementsNamed(v, found); }
  return found;
}
// a level that leaves its game takes along the achievements its rules give
export function takeAchievements(level, game) {
  const list = game?.options?.achievements; if (!list?.length || !level) return level;
  const named = achievementsNamed(level), mine = list.filter((a) => named.has(a.id)); if (!mine.length) return level;
  return setLevelAchievements(level, joinAchievements(levelAchievements(level), mine));
}

// ---- in play: ctx.achievements
export function createAchievements(ctx) {
  const list = joinAchievements(ctx.level?.ext?.gameAchievements, levelAchievements(ctx.level)), byId = new Map(list.map((a) => [a.id, a]));
  const file = () => ctx.journey?.source || ctx.save, data = () => file()?.data || null; // areas look at the save through a view of it (Journey.js); achievements belong to the save itself
  // what was earned goes into the save file there is, without the rest of what he did since: that is the game's own choice (options.savesWhen)
  function keep(id, at) {
    const s = file(); if (!s?.gameId) return;
    try { const d = readSave(s.gameId, s.slot); if (d) { d.achieved = { ...d.achieved, [id]: at }; writeSave(s.gameId, s.slot, d); } } catch (e) { console.error('[achievements]', e); }
  }
  const A = {
    list, fresh: new Set(), // fresh: earned since the player last looked at them
    get: (id) => byId.get(id) || null,
    has: (id) => !!data()?.achieved?.[id],
    count(id) { const a = byId.get(id); return !a ? 0 : A.has(id) ? a.goal || 1 : Math.min(a.goal || 1, Math.max(0, +data()?.achieving?.[id] || 0)); },
    earned: () => list.filter((a) => A.has(a.id)).length,
    // true when it is new
    give(id) {
      const a = byId.get(id), d = data(); if (!a || !d || A.has(id)) return false;
      const at = Date.now(); (d.achieved ??= {})[id] = at; A.fresh.add(id); keep(id, at); // determinism-ok: save metadata
      ctx.events?.emit?.('achievement', { achievement: a }); return true;
    },
    add(id, n = 1, info) {
      const a = byId.get(id), d = data(); if (!a || !d || A.has(id)) return false;
      const before = +d.achieving?.[id] || 0;
      const now = Math.max(0, before + (Number.isFinite(+n) ? +n : 1)); (d.achieving ??= {})[id] = now;
      // A delayed action still belongs to the piece that fired its rule.
      const source = info?.payload?.entity;
      ctx.rewind?.stays?.note('achievement', now - before, null, { id, cr: info?.cr, ...(source?.part ? { e: source } : {}) });
      return now >= (a.goal || 1) ? A.give(id) : false;
    },
  };
  return A;
}
