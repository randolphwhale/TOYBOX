// "Inside": the one setting for a piece that holds other pieces and gives them up in play. Shared by the editor
// (editor/insideSection.js) and play (systems/inside.js). Nothing here needs a level or a screen.
//
// On a placed piece:  props.$inside = { items: [{ piece, count?, props?, scale? }], when?, channel?, pick?: 'one', again?: seconds, hint?: true }
//   props  the held piece's own settings, `$` ones included, so it can hold something itself (MAX_DEPTH levels down)
//   when   what makes it give them up (WHEN below). Absent: the first one its definition lists
// On a definition:
//   def.inside = { when: [ids], old?: (props, level) => items, oldPick?: 'one', oneLabel?: text for "one of them" }   it can hold something, and what sets it off
//   def.inside = false                                 it cannot, whatever its category says
//   def.fitsInside = true | false                      it can or cannot be held, whatever fitsInside() would say
// `old` reads the setting a piece had before Inside. It is what the editor shows until the maker changes it; play keeps
// running the piece's own code for it, so an old level plays exactly as before.
export const MAX_DEPTH = 3, MAX_SLOTS = 12, MAX_COUNT = 20;

export const WHEN = {
  leaves: 'Lad gets into the leaves',
  broken: 'It breaks',
  bumped: 'It is bumped or hit',
  defeated: 'It is defeated',
  signal: 'A signal turns on',
};
// Triggers that can come again on the same piece. A broken crate or a beaten enemy is gone.
export const REPEATS = new Set(['leaves', 'bumped', 'signal']);

// What sets a piece off, first choice first, or null when it cannot hold anything
export function whenFor(def) {
  if (!def || def.hidden || def.inside === false) return null;
  const list = def.inside?.when || (def.category === 'enemies' && !NOT_BEATEN.test(def.id) ? ['defeated'] : null);
  return list ? [...list, 'signal'] : null;
}
// In the enemies category, but never defeated: spawners and zones
const NOT_BEATEN = /^(territory|formation|md_|wave_)|spawner/;

const clean = (n, lo, hi, d) => (Number.isFinite(+n) ? Math.min(hi, Math.max(lo, +n)) : d);
export const countOf = (it) => Math.round(clean(it?.count ?? 1, 1, MAX_COUNT, 1));
// The setting as it holds now, with every blank filled in. `own` is false while it is still read from an older setting.
// level: the level it is in, for `old` prizes that differ between legacy levels and new ones (systems/pieceEra.js)
export function insideOf(def, props, level) {
  const list = whenFor(def); if (!list) return null;
  const s = props?.$inside, own = !!s && typeof s === 'object';
  const items = (own ? s.items : def.inside?.old?.(props || {}, level)) || [];
  return {
    own, items: (Array.isArray(items) ? items : []).filter((i) => i && typeof i.piece === 'string').slice(0, MAX_SLOTS),
    when: own && list.includes(s.when) ? s.when : list[0], channel: (own && s.channel) || 'A',
    pick: own ? (s.pick === 'one' ? 'one' : 'all') : def.inside?.oldPick || 'all', again: own ? clean(s.again, 0, 600, 0) : 0, hint: own && s.hint === true,
  };
}
// Every piece held by `props`, at any depth: f(item, depth)
export function eachInside(props, f, depth = 1) {
  const items = props?.$inside?.items; if (!Array.isArray(items) || depth > MAX_DEPTH) return;
  for (const it of items) if (it && typeof it.piece === 'string') { f(it, depth); eachInside(it.props, f, depth + 1); }
}

// ---------------------------------------------------------------- what may be held
const ALWAYS = new Set(['powerups', 'gear', 'spells', 'enemies', 'mounts', 'vehicles']);
const BIG = 5; // metres: anything larger is part of the place, not something that pops out
// Zones, controllers, stations, rooms and anything fixed to its spot
const NEVER = /^(start|checkpoint|territory|formation|entry_point|fusion_tome|vendor_stall|sticker_book|sticker_wall|satchel_bench|village_noticeboard|bt_|card_(table|binder|duelist)|home_|md_|mv_|vw_|kt_|kart_|ch_|pz_|rpg_(stat|quest)|shop_|gravity_|logic_|wave_|garage_bay|stable_stall|match_|volley_net|dogfight_)|_(zone|controller|spawner|arena|shrine|gate|lane|court|bay|stall|station)$/;
const LOOSE = new Set(['carry', 'throw', 'crate', 'barrel', 'ball', 'pickup', 'collect', 'coin', 'treasure', 'food', 'key']);
export function fitsInside(def) {
  if (!def || def.stub && def.hidden || def.hidden || def.max) return false;
  if (typeof def.fitsInside === 'boolean') return def.fitsInside;
  if (NEVER.test(def.id)) return false;
  const size = Array.isArray(def.size) ? Math.max(...def.size.map(Number)) : 1; if (size > BIG && !['enemies', 'vehicles', 'mounts'].includes(def.category)) return false;
  if (ALWAYS.has(def.category)) return true;
  if (def.category === 'characters') return true;
  if (def.category === 'items') return true;
  if (def.category === 'sports') return (def.tags || []).some((t) => LOOSE.has(t)) || /ball|pin$|puck/.test(def.id);
  return false;
}
// Coins go to Lad by themselves. Everything else lands and waits for him.
export const fliesToLad = (type) => type === 'coin' || type === 'big_coin';
