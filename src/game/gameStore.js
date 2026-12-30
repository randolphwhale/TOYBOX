// What a player earns, tames, hatches or finds belongs to the game being played (w, 30 Dec 2026: "this is the case for absolutely everything").
//   const store = gameStore(ctx, 'stable', clean, read, write);   store.data (live),  store.save()
//   clean(obj | null) -> tidy data;  read() -> what the browser keeps;  write(data): only for a level played on its own, in no game.
// In a game it lives in that game's save as save.data[name] and is written there at once, by itself: the rest of the save waits for its own
// moment. A game without save files keeps it while it runs. Names used here belong in SAVE_KEEP (play/rewind.js): a death does not undo them.
import { readSave, writeSave } from './GameSave.js';
import { rewindKeep } from '../play/rewindOrder.js';

export function gameStore(ctx, name, clean, read, write) {
  const save = ctx?.save, all = save?.data;
  if (!all || !(save.active || ctx.gameInfo)) { const data = rewindKeep(clean(read())); return { data, save: () => write(data) }; }
  // a save from when all games shared one store keeps what the player had (GameSave.js: shares)
  const data = rewindKeep(clean(all[name] ?? (all.shares === false ? null : read())));
  all[name] = data;
  return { data, save() {
    all[name] = data;
    const kept = save.active && readSave(save.gameId, save.slot); if (kept) { kept[name] = data; writeSave(save.gameId, save.slot, kept); }
  } };
}
