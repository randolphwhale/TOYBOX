// What a maker says about Lad's clothes, and nothing else (no imports: the game, the editor and the displays list read it).
//   settings.wardrobe, in a level and for a whole game (game.options.wardrobe); the level's keys win, and outfits and clothes join
//     when      when Lad can change: 'auto' (once he owns something to change into) | 'any' | 'rooms' (only in changing rooms)
//               | 'events' (only when a rule opens the wardrobe) | 'never'
//     from      what he can choose from: 'found' (what he owns) | 'outfits' (the maker's outfits, whole) | 'all' (every piece of clothing)
//     effects   true: clothes change how he plays. Off unless the maker turns it on
//     clothes   { 'hat:cap': [{ id: 'jump', value: 20 }] }   what each one does (play/effects.js), whoever wears it
//     owns      ['hat:cap', ...]                             what he owns from the start
//     outfits   { <id>: { name, wear, effects, gear: [weapon ids], spells: [spell ids], once, lock } }
//               once: its weapons are given one time and stay his. lock: he can't put them away while he wears it
//   A Lad piece may carry props.wear, or props.outfit (one of the outfits): what he has on when this level begins. Without it he keeps
//   what he was wearing.
export const WHEN = { auto: 'Auto', any: 'Any time', rooms: 'Only in changing rooms', events: 'Only at events', never: 'Never' };
export const FROM = { found: 'What he has found', outfits: 'Your outfits', all: 'Everything' };
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const effects = (l) => (Array.isArray(l) ? l : []).filter((e) => isObj(e) && typeof e.id === 'string' && /^[\w:]{1,40}$/.test(e.id)).slice(0, 12).map((e) => ({ id: e.id, value: typeof e.value === 'boolean' ? e.value : Number.isFinite(+e.value) ? +e.value : 1 }));
const ids = (l, n) => [...new Set((Array.isArray(l) ? l : []).filter((x) => typeof x === 'string' && /^[\w:.-]{1,60}$/.test(x)))].slice(0, n);
export function mergeWardrobe(...layers) {
  const out = {};
  for (const l of layers) if (isObj(l)) for (const [k, v] of Object.entries(l)) {
    if (v === undefined || v === null) continue;
    if (k === 'clothes' || k === 'outfits') { out[k] = { ...out[k], ...v }; for (const x in out[k]) if (out[k][x] === null) delete out[k][x]; }
    else if (k === 'owns') out[k] = [...new Set([...(out[k] || []), ...v])];
    else out[k] = v;
  }
  return out;
}
// a record as it may be stored or played: only what is understood. null when nothing is left
export function cleanWardrobe(w) {
  if (!isObj(w)) return null; const out = {};
  if (WHEN[w.when]) out.when = w.when; if (FROM[w.from]) out.from = w.from; if (typeof w.effects === 'boolean') out.effects = w.effects;
  const owns = ids(w.owns, 200); if (owns.length) out.owns = owns;
  for (const [k, l] of Object.entries(isObj(w.clothes) ? w.clothes : {})) { if (l === null) (out.clothes ??= {})[k] = null; const e = effects(l); if (e.length && /^\w+:\w+$/.test(k)) (out.clothes ??= {})[k] = e; }
  for (const [k, o] of Object.entries(isObj(w.outfits) ? w.outfits : {})) {
    if (!/^[\w-]{1,40}$/.test(k)) continue; if (o === null) { (out.outfits ??= {})[k] = null; continue; } if (!isObj(o)) continue;
    const c = { name: String(o.name || 'Outfit').slice(0, 40), wear: isObj(o.wear) ? o.wear : {} }, e = effects(o.effects), g = ids(o.gear, 4), s = ids(o.spells, 5);
    if (e.length) c.effects = e; if (g.length) c.gear = g; if (s.length) c.spells = s; if (o.once) c.once = true; if (o.lock) c.lock = true; (out.outfits ??= {})[k] = c;
  }
  return Object.keys(out).length ? out : null;
}
export const clothesKey = (slot, v) => slot + ':' + (Array.isArray(v) ? v[0] : v);
// pieces that bring clothes into the level (the clothes item; anything carrying props.gives with a slot:garment)
export const GIVES_CLOTHES = /^clothes_item$/;
export const CHANGING_ROOM = /^changing_room$/;
// what becomes of the clothes a piece holds: 'own' (into his wardrobe), 'wear' (on), 'both'. A box holds a Clothes piece, a shop puts them on him
const gift = (x) => (GIVES_CLOTHES.test(x?.type || '') ? x.props?.then || 'both' : GIVES_CLOTHES.test(x?.props?.contents || '') || /\bclothes:/.test(x?.props?.stock || '') ? 'both' : null);
// is there something here to wear that needs a way to wear it? -> the first such piece or rule, or null
export function clothesHere(level) {
  const p = (level?.parts || []).find((x) => gift(x) === 'own'); if (p) return { part: p };
  const r = ruleThat(level, (a) => a.do === 'ownClothes' && !a.wear); return r ? { rule: r } : null;
}
const ruleThat = (level, f) => (level?.ext?.rules || []).find((x) => x?.enabled !== false && (x.then || []).concat(x.else || []).some((a) => a && f(a)));
// the ways a level gives him to change: { rooms, events }. For a game: those of all its levels together (ext.gameWays, forPlay.js)
const lootsClothes = (level) => Object.values({ ...level?.ext?.rpg?.loot, ...level?.ext?.tables }).flatMap((t) => [t, ...(t?.cases || [])]).some((t) => [...(t?.guaranteed || []), ...(t?.entries || [])].some((e) => /^clothes:/.test(e?.give || '')));
export const clothesFor = (level) => lootsClothes(level) || (level?.parts || []).some((x) => ['own', 'both'].includes(gift(x))) || !!ruleThat(level, (a) => a.do === 'ownClothes'); // anything that goes into his wardrobe
export const waysIn = (...levels) => ({ rooms: levels.some((l) => (l?.parts || []).some((x) => CHANGING_ROOM.test(x?.type || ''))), events: levels.some((l) => !!ruleThat(l, (a) => a.do === 'openWardrobe')) });
// When he can change, as it works out here. Clothes to find always come with a way to wear them: a choice that would leave none gives way
export function whenHere(w, level, all = level?.ext?.gameWays) {
  const when = w?.when || 'auto'; if (!['never', 'rooms', 'events'].includes(when) || !clothesHere(level)) return when;
  const here = waysIn(level), has = { rooms: here.rooms || !!all?.rooms, events: here.events || !!all?.events };
  return has[when] ? when : when === 'never' && here.rooms ? 'rooms' : when === 'never' && here.events ? 'events' : 'auto';
}
