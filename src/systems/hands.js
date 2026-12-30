// How much Lad can carry. The rule is fixed, whatever a maker sets: at most three weapons, one in each hand and one on his back, and at
// most two as soon as one of them takes both hands. Gear that belongs on the back (a jetpack, a cape) is the one on his back.
//   handsOf(rec)     1 or 2. A weapon says so itself (`hands` in its record), or its kind does
//   fitsHim(recs)    can he carry all of these together?
import { weaponInfo } from './weapons.js';

const TWO = { family: new Set(['greats', 'twins', 'polearms', 'bows']), archetype: new Set(['ballchain', 'scatter', 'repeater', 'coilgun', 'mortar', 'keg', 'cluster', 'drum', 'strings', 'horn', 'tower']) };
export function handsOf(rec) {
  if (!rec || rec.slot === 'back') return 1;
  if (rec.hands === 1 || rec.hands === 2) return rec.hands;
  const i = weaponInfo(rec); return i && (TWO.family.has(i.family) || TWO.archetype.has(i.archetype)) ? 2 : 1;
}
export const MOST = 3;
export function fitsHim(recs) {
  const all = recs.filter(Boolean);
  return all.length <= (all.some((r) => handsOf(r) === 2) ? MOST - 1 : MOST) && all.filter((r) => r.slot === 'back').length <= 1;
}
// What a weapon that wears out is worn by (w): a hit on an enemy, or on something that breaks. Not walls, friends, practice bags, switches or
// shots sent back, nor a block that this kind of hit cannot break. Asked after the hit: what it broke is `broken` or gone.
export function costsUse(e, hit = null) {
  if (!e || e.isProjectile || e.isPal || e.friendly) return false; if (e.isEnemy || e.isBoss) return true; if (e.isActor && !e.isProp) return false;
  if (typeof e.accepts === 'function' && (e.breakable || e.isBreakable)) return !hit?.kind || !!(e.accepts(hit.kind) || (hit.element && e.accepts(hit.element))); // cracked counts, not only broken
  return !!(e.broken || e.opens || (!e.isProp && e.alive === false));
}
