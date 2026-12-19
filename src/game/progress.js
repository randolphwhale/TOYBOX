// W5a-INFRA I14: game results for the front end (pure; was a private helper in src/editor/TitleScreen.js).
// gameProgress(id, game?) -> { pct 0..1 | null, slots, levels, stars, starsGot, cleared, playtime (s), lastPlayed (ms), finished, game|null }
//   best progress over the game's save slots. `game` may be given (built-in games are not in toybox.games.v1); without it the maker
//   game is read from storage; when no game is known at all (a built-in game whose chunk has not loaded yet) pct is null and only the
//   save-derived numbers are filled. Never throws (returns null on a broken store).
import { loadGame, completion, gameTotals } from './GameProject.js';
import { listSaves } from './GameSave.js';

export function gameProgress(id, game = null) {
  try {
    const g = game || loadGame(id); const saves = listSaves(id, g ? g.saveSlots || 3 : 3).filter(Boolean);
    let pct = g ? 0 : null, starsGot = 0, cleared = 0, playtime = 0, lastPlayed = 0, finished = false;
    for (const sv of saves) {
      if (g) pct = Math.max(pct, completion(g, sv));
      starsGot = Math.max(starsGot, Object.values(sv.stars || {}).reduce((a, n) => a + (+n || 0), 0));
      cleared = Math.max(cleared, Object.keys(sv.cleared || {}).length);
      playtime = Math.max(playtime, +sv.playtime || 0); lastPlayed = Math.max(lastPlayed, +sv.savedAt || 0); finished = finished || !!sv.finished;
    }
    const t = g ? gameTotals(g) : { levels: 0, starsMax: 0 };
    return { pct, slots: saves.length, levels: t.levels, stars: t.starsMax, starsGot, cleared, playtime, lastPlayed, finished, game: g };
  } catch (e) { return null; }
}
