// What a maker says about weapons, and nothing else (no imports: the game, the editor and the displays list read it).
//   settings.weapons, in a level and for a whole game (game.options.weapons); the level's keys win, weapon by weapon and key by key
//     own     true: Lad can own more weapons than he carries. They wait in his Weapons menu, where he chooses what he takes along
//     kinds   { <weapon id>: { uses, effects, dies } }
//               uses      how many times it can be used before it breaks (1 to 999). 0, or nothing: never
//               effects   [{ id: 'speed', value: -20 }] what carrying it does (play/effects.js), in either hand or on his back
//               dies      'keep' | 'lose' | 'rest': what becomes of it when he dies, whatever game/dying.js says (its `gear`)
//   One placed weapon can say that for itself: props.$dies. How many he can carry at once is no setting: systems/hands.js
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const MOST_USES = 999;
export const DIES = ['rest', 'keep', 'lose'];
const effects = (l) => l.filter((e) => isObj(e) && typeof e.id === 'string' && /^[\w:]{1,40}$/.test(e.id)).slice(0, 12).map((e) => ({ id: e.id, value: typeof e.value === 'boolean' ? e.value : Number.isFinite(+e.value) ? +e.value : 1 }));
export function mergeWeapons(...layers) {
  const out = {};
  for (const l of layers) if (isObj(l)) {
    if (typeof l.own === 'boolean') out.own = l.own;
    for (const [id, k] of Object.entries(isObj(l.kinds) ? l.kinds : {})) if (isObj(k)) (out.kinds ??= {})[id] = { ...out.kinds[id], ...k };
  }
  return out;
}
// a record as it may be stored or played: only what is understood. null when nothing is left. An empty list or a 0 is a choice too: it
// takes back what the whole game says
export function cleanWeapons(w) {
  if (!isObj(w)) return null; const out = {};
  if (typeof w.own === 'boolean') out.own = w.own;
  for (const [id, k] of Object.entries(isObj(w.kinds) ? w.kinds : {})) {
    if (!/^[\w:.-]{1,60}$/.test(id) || !isObj(k)) continue; const c = {};
    if (k.uses != null && Number.isFinite(+k.uses)) c.uses = Math.max(0, Math.min(MOST_USES, Math.round(+k.uses)));
    if (Array.isArray(k.effects)) c.effects = effects(k.effects);
    if (DIES.includes(k.dies)) c.dies = k.dies;
    if (Object.keys(c).length) (out.kinds ??= {})[id] = c;
  }
  return Object.keys(out).length ? out : null;
}
export const usesOf = (w, id) => Math.max(0, Math.round(+w?.kinds?.[id]?.uses || 0)); // 0: never breaks
export const carryEffects = (w, id) => w?.kinds?.[id]?.effects || [];
export const diesOf = (w, id) => w?.kinds?.[id]?.dies || null;
