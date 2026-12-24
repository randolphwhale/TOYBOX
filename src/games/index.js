// W5a-INFRA: built-in game registry (V3_WAVE5 1.1). Stays in app.js (< 6 KB, w3_chunks checks); imports no game chunk statically.
// A built-in game is data a maker could have made: src/games/<id>/index.js exports `meta` and `buildGame(helpers) -> GameProject`
// (plain level JSON through makeGame). Ids are fixed strings so saves 'toybox.save.<gameId>.<slot>' stay stable across releases.
//   BUILTIN_GAMES: [{ id, title, tagline, genre, kits[], hours, color, color2, glyphs[], chunks[], order, load }]
//   listBuiltinGames() -> entries sorted by order (no load)
//   loadBuiltinGame(id) -> Promise<GameProject>  awaits the game chunk and every chunk it lists in its `chunks` export (world chunks),
//                          calls buildGame({ makeGame, validateGame, chunks }) once, validates, marks it builtin, caches (one promise)
//   isBuiltin(gameOrId) -> bool;  builtinEntry(id) -> entry|null;  peekBuiltinGame(id) -> cached GameProject|null
//   gameProgress(id, game?) (src/game/progress.js; a loaded built-in game is used when `game` is not given);  makeEditCopy(game, {scope, id}) (src/game/copy.js)
// Built-in games are read-only: never saveGame() one; "Edit a copy" goes through makeEditCopy.
import { makeGame, validateGame } from '../game/GameProject.js';
import { gameProgress as progressOf } from '../game/progress.js';
export { makeEditCopy } from '../game/copy.js';

const G = (id, title, tagline, genre, kits, hours, color, color2, glyphs, order, load, chunks) => ({ id, title, tagline, genre, kits, hours, color, color2, glyphs, order, load, chunks: chunks || ['game-' + id.slice(3)] });
export const BUILTIN_GAMES = [
  G('tb-school', 'Hero Camp', 'Learn every move, then make your own', 'school', ['mode'], 1, 0x52c76a, 0xffc61a, ['jump', 'action'], 0, () => import('./school/index.js')),
  G('tb-unboxing', 'Lad and the Great Unboxing', 'Find eight Lid Keys and reunite the toy sets', 'platformer', [], 1, 0xffb21a, 0x9b6bff, ['jump', 'attack'], 1, () => import('./unboxing/index.js'), ['game-unboxing', ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => 'game-unboxing-w' + n)]),
  G('tb-grandprix', 'Toybox Grand Prix', 'Six cups, twenty-four tracks, one trophy shelf', 'racing', ['kart'], 5, 0xff5a5a, 0xffc61a, ['jump', 'action'], 2, () => import('./grandprix/index.js')),
  G('tb-palbound', 'Palbound: the Sixteen Rings', 'Befriend pals and earn every ring', 'rpg', ['battle', 'cards', 'rpg'], 12, 0x2ec4b6, 0xff9a2e, ['action'], 3, () => import('./palbound/index.js')),
  G('tb-underclock', 'Underclock', 'Restart the clockwork city under the floor', 'adventure', ['quest', 'view'], 8, 0x7a8cff, 0xffc61a, ['jump', 'action'], 4, () => import('./underclock/index.js')),
  G('tb-gauntlet', 'The Gauntlet Shelf', '48 courses and 12 B-sides to master', 'challenge', ['challenge'], 6, 0xff5a7a, 0x4fb4ff, ['jump'], 5, () => import('./gauntlet/index.js')),
  G('tb-buttonwood', 'Buttonwood', 'A cosy village where nothing is ever lost', 'cosy', ['home'], 10, 0x9bd36a, 0xffd6a0, ['action'], 6, () => import('./buttonwood/index.js')),
  G('tb-arcade', 'The Arcade Shelf', 'Every cabinet is a game you could make', 'arcade', ['mode', 'puzzle'], 4, 0x9b6bff, 0x4fd1ff, ['action'], 7, () => import('./arcade/index.js')),
];
const BY_ID = new Map(BUILTIN_GAMES.map((e) => [e.id, e]));
const cache = new Map(), built = new Map(); // id -> Promise<GameProject>, id -> GameProject

export const listBuiltinGames = () => [...BUILTIN_GAMES].sort((a, b) => a.order - b.order);
export const builtinEntry = (id) => BY_ID.get(id) || null;
export const isBuiltin = (g) => !!g && (BY_ID.has(typeof g === 'string' ? g : g.id) || (typeof g === 'object' && !!g.builtin));
export const peekBuiltinGame = (id) => built.get(id) || null;
export const gameProgress = (id, game = null) => progressOf(id, game || built.get(id) || null);

export function loadBuiltinGame(id) {
  const e = BY_ID.get(id); if (!e) return Promise.reject(new Error('Unknown built-in game: ' + id));
  if (!cache.has(id)) {
    const p = (async () => {
      const mod = await e.load();
      const chunks = await Promise.all((mod.chunks || []).map((f) => (typeof f === 'function' ? f() : f)));
      const raw = await mod.buildGame({ makeGame, validateGame, chunks, meta: mod.meta || {} });
      const v = validateGame(raw); const g = v.game;
      if (!v.ok) console.warn('[games] ' + id + ': ' + v.errors.slice(0, 5).join('; '));
      g.id = id; g.builtin = true; built.set(id, g); return g;
    })();
    p.catch(() => cache.delete(id)); cache.set(id, p);
  }
  return cache.get(id);
}
