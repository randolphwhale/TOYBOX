// "Inside": the one setting for a piece that holds other pieces and gives them up in play. Shared by the editor
// (editor/insideSection.js) and play (systems/inside.js). Nothing here needs a level or a screen.
//
// On a placed piece:  props.$inside = { items: [{ piece, count?, props?, scale? }], table?, when?, channel?, pick?: 'one', again?: seconds, hint?: true }
//   table  a loot table instead of the items: the table itself, or the name of a shared one (parts/lootRules.js)
//   props  the held piece's own settings, `$` ones included, so it can hold something itself (MAX_DEPTH levels down)
//   when   what makes it give them up (WHEN below). Absent: the first one its definition lists
// On a definition:
//   def.inside = { when: [ids], old?: (props, level) => items or { items, table, when, again }, oldPick?: 'one', oneLabel?: text for "one of them" }   it can hold something, and what sets it off
//   def.inside = false                                 it cannot, whatever its category says
//   def.fitsInside = true | false                      it can or cannot be held, whatever fitsInside() would say
// `old` reads the setting a piece had before Inside. It is what the editor shows until the maker changes it; play keeps
// running the piece's own code for it, so an old level plays exactly as before.
import { eachTablePiece } from './lootRules.js';
export const MAX_DEPTH = 3, MAX_SLOTS = 12, MAX_COUNT = 20;

export const WHEN = {
  leaves: 'Lad gets into the leaves',
  broken: 'It breaks',
  bumped: 'It is bumped or hit',
  hit: 'It is hit or ground pounded',
  opened: 'It is opened',
  used: 'Lad uses it',
  defeated: 'It is defeated',
  talked: 'Lad has talked to them',
  won: 'Lad beats them',
  bought: 'Lad buys something',
  challenge: 'The challenge is finished',
  timer: 'Its timer starts a wave',
  cleared: 'A wave is beaten',
  signal: 'A signal turns on',
};
// Triggers that can come again on the same piece. A broken crate or a beaten enemy is gone.
export const REPEATS = new Set(['leaves', 'bumped', 'hit', 'used', 'talked', 'won', 'bought', 'timer', 'cleared', 'signal']);
// The piece itself has nothing to show for these, so it shakes. That needs one that is drawn on its own, not as still scenery
export const shakes = (def, props) => { const s = props?.$inside && !def?.foliage && insideOf(def, props); return holdsAny(s) && (s.hint || s.when === 'hit' || s.when === 'used'); };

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
  const was = own ? null : def.inside?.old?.(props || {}, level), old = Array.isArray(was) ? { items: was } : was || {}, items = (own ? s.items : old.items) || [];
  const t = own ? s.table : old.table ?? (def.category === 'enemies' ? props?.$loot : null), table = (typeof t === 'string' && t) || (t && typeof t === 'object' && !Array.isArray(t)) ? t : null;
  return {
    own, table, items: (Array.isArray(items) && !table ? items : []).filter((i) => i && typeof i.piece === 'string').slice(0, MAX_SLOTS),
    when: [own ? s.when : old.when].find((x) => list.includes(x)) || list[0], channel: (own && s.channel) || 'A',
    pick: own ? (s.pick === 'one' ? 'one' : 'all') : def.inside?.oldPick || 'all', again: clean((own ? s : old).again ?? 0, 0, 600, 0), hint: own && s.hint === true,
  };
}
export const holdsAny = (s) => !!s && (s.items.length > 0 || !!s.table);
// Every piece held by `props`, at any depth: f(item, depth, sure). `sure` is false for what a loot table only may give
export function eachInside(props, f, depth = 1, sure = true) {
  const s = props?.$inside, items = s?.items; if (!s || depth > MAX_DEPTH) return;
  if (s.table) { eachTablePiece(s.table, (it, always) => { f(it, depth, sure && always); eachInside(it.props, f, depth + 1, sure && always); }); return; }
  for (const it of Array.isArray(items) ? items : []) if (it && typeof it.piece === 'string') { f(it, depth, sure); eachInside(it.props, f, depth + 1, sure); }
}

// Every piece of the toysets either says what sets it off (`inside`, or being an enemy) or is here: looked at, and nothing goes inside.
// dev/qa/successor/inside.test.mjs fails for one that does neither. Whole categories first, then single pieces.
export const NOTHING_IN = new Set(['water', 'powerups', 'gear', 'spells', 'vehicles', 'mounts', 'sports', 'logic', 'contraptions', 'obstacles']);
export const NOTHING = new Set([
  // ground, planets and walls
  'gravity_planetoid', 'terrain_block', 'land_acorn', 'land_log', 'land_donut', 'land_cone', 'land_arch', 'land_tunnel', 'land_half_pipe', 'land_pipe', 'land_slope', 'land_hill', 'land_ring', 'land_drawn', 'land_loop', 'land_road', 'vw_block', 'vw_ledge', 'vw_path_land', 'vw_dungeon_wall', 'vw_backdrop', 'cam_curtain',
  // parts of a puzzle: what they do is the puzzle
  'pz_block', 'pz_crate', 'pz_goal', 'pz_plate', 'pz_emitter', 'pz_mirror', 'pz_receiver',
  // things Lad collects, and the marks of a level
  'start', 'checkpoint', 'goal_star', 'bonus_star', 'coin', 'big_coin', 'key', 'heart', 'gem', 'clothes_item', 'mana_crystal', 'pal_treat_meadow', 'card_pack', 'satchel_wood', 'satchel_stone', 'base_bomb',
  // places and stations that open a screen of their own
  'sticker_book', 'sticker_wall', 'satchel_bench', 'bt_zone', 'bt_healer', 'bt_starter', 'bt_world_pet', 'bt_arena', 'card_table', 'card_binder', 'home_plot', 'home_room', 'home_bug_spot', 'rpg_stat_shrine', 'mv_ability_shrine',
  'md_goal_zone', 'md_finish_zone', 'md_guard_target', 'md_producer', 'md_seller', 'md_upgrade_station', 'territory', 'formation',
]);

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
export const isCoin = (type) => type === 'coin' || type === 'big_coin';
