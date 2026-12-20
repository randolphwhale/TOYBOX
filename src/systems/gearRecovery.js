// An enemy may temporarily hold one actual item. A level restriction can
// keep equipment out of the player's hands without deleting it on the next
// link. Neither kind of stored item is usable ammunition or a hand slot.
import {shotSettings} from './rangedTuning.js';

const count = n => Number.isSafeInteger(n) && n >= 0 ? n : undefined;

export function gearRecovery(ctx, eq) {
  const taken = new Map(), stored = new Map();
  function release(owner, drop) {
    const item = taken.get(owner);
    if (!item) return;
    // Removal, hit and death may all run during the same update.
    taken.delete(owner);
    const { id, rounds, tune, receipt, field } = item;
    owner[field] = null;
    if (ctx.worldRef?._disposed || ctx.worldRef?._rulesTearing || ctx.equipment !== eq) return;
    if (drop?.('gear_' + id, { ...tune, $rounds: rounds })) return 'drop';
    // The player's new selection may be locked or a different weapon may
    // have filled the gap. Don't throw that new one out to return the old.
    if (eq.give(id, { rounds, tune: eq.tune(id) ?? tune, quiet: true, keep: true, receipt })) return 'hand';
    if (eq._dropAsPickup(id, item)) return 'drop';
    store(id, { rounds, tune });
    return 'stored';
  }
  function store(id, payload) {
    const rec = eq.record(id);
    if (!rec || eq.has(id)) return;
    const total = count(payload.rounds?.total), clip = count(payload.rounds?.clip);
    if (Number.isFinite(rec.ammo) && total == null) return;
    stored.set(id, { id, rounds: { total, clip }, tune: shotSettings(payload.tune) });
  }
  return {
    has(id){
      if(stored.has(id))return true;
      for(const item of taken.values())if(item.id===id)return true;
      return false;
    },
    takeBy(owner, id = eq.active, field = 'stolen') {
      if (!owner || taken.has(owner) || !id || !eq.has(id) || eq.isLocked(id)||eq.isLoan(id)) return false;
      taken.set(owner, { id, field, rounds: eq.rounds(id), tune: eq.tune(id), receipt: eq.receipt(id) });
      owner[field] = id;
      eq.remove(id);
      return true;
    },
    release, store,
    retrieve(id) {
      const item = stored.get(id);
      stored.delete(id);
      return item;
    },
    // The origin cannot follow through a portal. Only data is portable.
    pending() {
      return [...stored.values(), ...taken.values()].map(({id, rounds, tune}) =>
        ({ id, rounds: { ...rounds }, tune: tune && { ...tune } }));
    },
    update() {
      if (!taken.size) return;
      for (const owner of taken.keys()) {
        if (owner.inactive || owner.alive === false) release(owner);
      }
    },
    reset() {
      for (const [owner, item] of taken) owner[item.field] = null;
      taken.clear(); stored.clear();
    }
  };
}
