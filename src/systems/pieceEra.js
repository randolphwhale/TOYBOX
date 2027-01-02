// Some legacy pieces were remade for the successor under their old id, and later split in two: the old id is the legacy piece again
// (hidden unless the legacy library is on), and the remade one has an id of its own. A level says where it was made and which splits
// it has been through: settings.pieces = { v, from: 'successor' | 'legacy' }. A level without that stamp is sorted once, when it is opened:
// - made in the successor: its old ids become the new pieces, because that is what its maker placed;
// - made in legacy: they stay, and look as they always did.
// Successor levels from before the stamp are told by what only the successor writes (see madeHere).
// To split another piece: add a row with the next `v`, and raise PIECES_VERSION.
//   look: palette keys only the remake has, so a part with one of them is the remake. sure(part): any other such sign
//   keep(part): the legacy piece anyway      drop: props the remake does not have
//   turn(part): moves an old setting to its new name, before `drop`
//   species: where the remade creature keeps its main colour, and which one it has as made
//   word: the id is an ordinary word too, so only rules that bring in a piece are changed, not every text that says it
//   gear: the weapon's own id, as starting gear, chests and rules name it: { from, to }
export const PIECES_VERSION = 15;
const oldKind = (p) => ['pine', 'palm'].includes(p.props?.variant);
const sized = (p) => !oldKind(p) && ('shape' in (p.props || {}) || 'height' in (p.props || {}));
// colours a maker gave a legacy creature, kept by the colour they replaced, as colours of the remake: { new key: [old colours] }
const recolour = (keys) => (p) => {
  const L = p.props?.$look, old = { ...L?.colors, ...L?.palette }, now = {}; for (const [k, from] of Object.entries(keys)) { const c = from.map((h) => old[h] || old['#' + h]).find(Boolean); if (c) now[k] = c; }
  if (!Object.keys(now).length) return; const { colors, ...look } = L; p.props.$look = { ...look, palette: now };
};
// the colour of water was a setting, and is in Appearance now
const tinted = (p) => { const c = p.props?.tint; if (/^#[0-9a-f]{6}$/i.test(c || '') && c.toLowerCase() !== '#3fb8ff') p.props.$look = { ...p.props.$look, palette: { ...p.props.$look?.palette, water: c } }; };
export const SPLITS = [
  { v: 1, from: 'tree', to: 'land_tree', keep: oldKind, sure: sized, look: ['leaves', 'trunk'], drop: ['variant'], word: true },
  { v: 1, from: 'bush', to: 'land_bush', look: ['leaves'], word: true },
  { v: 2, from: 'spring', to: 'spring_pad', look: ['cushion', 'star', 'coil', 'foot'], word: true },
  { v: 2, from: 'locked_door', to: 'padlock_door', look: ['frame', 'boards'] },
  { v: 2, from: 'base_crate', to: 'wooden_crate', look: ['wood'] },
  { v: 2, from: 'gear_base_wooden_sword', to: 'gear_wooden_sword', look: ['blade', 'handle'], gear: { from: 'base_wooden_sword', to: 'wooden_sword' } },
  { v: 3, from: 'gravity_planet', to: 'gravity_planetoid', look: ['grass'], drop: ['spots', 'spotSize', 'style'] },
  { v: 4, from: 'ground_slab', to: 'terrain_block', look: ['grass', 'earth'], sure: (p) => ['sides', 'grass', 'join'].some((k) => own(p, k)) },
  { v: 5, from: 'sneak_bush_hideout', to: 'bush_hideout', look: ['leaves'] },
  { v: 6, from: 'brick', to: 'brick_block', word: true },
  { v: 7, from: 'home_noticeboard', to: 'village_noticeboard', look: ['roof', 'timber', 'board'] },
  { v: 8, from: 'pu_boots', to: 'pu_zoom_boots', look: ['boot', 'trim', 'sole'] },
  { v: 8, from: 'pu_cape', to: 'pu_gilded_cape', look: ['cloth', 'gold', 'clasp'] },
  { v: 9, from: 'gear_base_bow', to: 'gear_bow', look: ['wood', 'grip', 'tip'], gear: { from: 'base_bow', to: 'bow' } },
  { v: 9, from: 'gear_base_slingshot', to: 'gear_slingshot', look: ['wood', 'rubber', 'leather', 'stone'], gear: { from: 'base_slingshot', to: 'slingshot' } },
  { v: 9, from: 'gear_base_toy_mallet', to: 'gear_squeaky_mallet', look: ['head', 'caps', 'handle'], gear: { from: 'base_toy_mallet', to: 'squeaky_mallet' } },
  { v: 9, from: 'gear_base_toy_blaster', to: 'gear_toy_blaster', look: ['shell', 'navy', 'glow'], gear: { from: 'base_toy_blaster', to: 'toy_blaster' } },
  { v: 9, from: 'gear_base_grappling_hook', to: 'gear_grappling_hook', look: ['body', 'band', 'grip', 'steel'], gear: { from: 'base_grappling_hook', to: 'grappling_hook' } },
  { v: 9, from: 'gear_gallery_pump', to: 'gear_boardwalk_shotgun', look: ['body', 'trim', 'cream', 'sight'], gear: { from: 'gallery_pump', to: 'boardwalk_shotgun' } },
  { v: 10, from: 'spikes', to: 'spike_trap', look: ['body', 'warning', 'spikes'], word: true },
  { v: 10, from: 'finish_line', to: 'race_finish', look: ['dark', 'light', 'ball', 'foot'], word: true }, // also the name of a sound
  { v: 10, from: 'ch_goal_flag', to: 'ch_goal_pole', look: ['dark', 'light', 'ball', 'foot'] },
  { v: 10, from: 'md_goal_zone', to: 'md_finish_zone', look: ['dark', 'light', 'ball', 'foot'], drop: ['label', 'color'] },
  { v: 10, from: 'spell_fireball', to: 'spell_scroll_fireball', look: ['ink', 'light', 'paper'] },
  { v: 10, from: 'spell_shield_bubble', to: 'spell_scroll_shield_bubble', look: ['ink', 'light', 'paper'] },
  { v: 11, from: 'signpost', to: 'wooden_signpost', turn: (p) => { if (p.props?.arrow) p.props.shape = 'arrow'; }, drop: ['arrow', 'display', 'read'], word: true },
  { v: 11, from: 'fan', to: 'updraft_fan', word: true },
  { v: 11, from: 'crumble_platform', to: 'crumble_block' },
  ...['bookcase', 'dining_table', 'floor_lamp', 'pine_bed', 'stool', 'stove'].map((k) => ({ v: 11, from: 'home_f_base_' + k, to: 'home_f_' + k })),
  // the Racing Kart as it comes; one with another body, wheels or kite is a legacy kart by choice
  { v: 12, from: 'kart_racer', to: 'ladmobile', keep: (p) => [['body', 'sprocket'], ['wheels', 'standard'], ['kite', 'standard']].some(([k, d]) => (p.props?.[k] ?? d) !== d),
    turn: (p) => { const c = { blue: '#2468e6', green: '#27a544', yellow: '#ffbe12', purple: '#9b6bff', orange: '#ff8a1f', pink: '#ff6fb5', teal: '#2fc6c0', white: '#f2f2f2', black: '#2b2d33' }[p.props?.paint]; if (c) p.props.$look = { ...p.props.$look, palette: { ...p.props.$look?.palette, shell: c } }; }, drop: ['body', 'wheels', 'kite', 'paint', 'number'] },
  // a stretch of 2 m, made longer or higher by its size; now a line with a height
  { v: 13, from: 'fence', to: 'garden_fence', word: true, turn: (p) => { if (p.props?.pts) return; const [x, y] = [0, 1].map((k) => Math.abs(p.scale?.[k]) || 1); p.props = { ...p.props, pts: [[-x, 0, 0], [x, 0, 0]], lay: 'free', height: Math.min(60, Math.max(0.5, y)) }; p.scale = [1, 1, 1]; const c = p.props.$look?.palette?.fff3dc; if (c) p.props.$look = { ...p.props.$look, palette: { paint: c } }; } },
  { v: 14, from: 'npc_meadow_baker', to: 'npc_baker', turn: recolour({ smock: ['fff4e0', 'ffffff'], trousers: ['8a5a2e'], skin: ['ffd9b3'] }) },
  { v: 14, from: 'enemy_walker', to: 'wobbler', turn: recolour({ body: ['b05cff'], shoes: ['ff9a2e'], sprout: ['3fbf4f', '52d06a'] }), species: { keys: ['body'], orig: '#b566f0' } },
  { v: 15, from: 'water', to: 'water_block', look: ['water'], turn: tinted, drop: ['tint'], word: true },
  ...[['water_round', 'water_pond'], ['water_poly', 'water_lake'], ['water_sea', 'water_ocean'], ['water_blob', 'water_ball'], ['water_tube', 'water_pipe']].map(([from, to]) => ({ v: 15, from, to, look: ['water'], turn: tinted, drop: ['tint'] })),
];
const BY_OLD = new Map(SPLITS.map((s) => [s.from, s]));
const NEW_ONLY = /^land_(acorn|log|donut|cone|tree|bush)$/;
const remade = (p, s) => !!s && (!!s.sure?.(p) || !!s.look?.some((k) => p.props?.$look?.palette?.[k]));
const own = (p, k) => !!p.props && Object.hasOwn(p.props, k);

function change(p, s) { p.type = s.to; s.turn?.(p); for (const k of s.drop || []) if (p.props) delete p.props[k]; }
// a part that carries what only the remade piece had
export function sortPart(p) { const s = BY_OLD.get(p?.type); if (remade(p, s)) change(p, s); return p; }

// for ready-made scenes the successor's palette and lessons offer (templates, blueprint stamps): their old ids are the remade pieces
export function newestPart(p) { const s = BY_OLD.get(p?.type); if (s && !s.keep?.(p)) change(p, s); return p; }
// a species (parts/speciesRules.js) of a legacy creature, as one of its remake; the main colour of the remake has a place of its own
export function nowKind(rec, when = () => true) { const s = BY_OLD.get(rec?.kind); return s?.species && when(s) ? { ...rec, ...s.species, kind: s.to } : rec; }
export const newestId = (id) => BY_OLD.get(id)?.to || id;
const BY_NEW = new Map(SPLITS.map((s) => [s.to, s.from]));
export const oldestId = (id) => BY_NEW.get(id) || id; // for what works the same on both
// pieces a part of the game brings in by itself (a box's own prizes, a recipe): a level made in legacy gets the legacy ones
export const madeInLegacy = (level) => level?.settings?.pieces?.from === 'legacy';
export const idFor = (id, level) => (madeInLegacy(level) ? id : newestId(id));
// the same, for what also turns up in levels nobody has sorted yet: only a level made here gets the remade piece
export const hereFor = (id, level) => (level?.settings?.pieces?.from === 'successor' ? newestId(id) : id);
// a table of pieces a system brings in by itself, such as "enemy_walker*3 | enemy_spiky*2"
export const textHere = (text, level) => String(text).replace(/[\w-]+/g, (id) => hereFor(id, level));
// a weapon that a system hands out by itself (the crafting bench): in a level made here, the remade one
const GEAR = new Map(SPLITS.filter((s) => s.gear).map((s) => [s.gear.from, s.gear.to]));
export const gearHere = (level, id) => (level?.settings?.pieces?.from === 'successor' && GEAR.get(id)) || id;

// Was this level, from before the stamp, made in the successor? A level begun there has its skybox. Without one, it has a sign of the
// successor's editor, and no piece from the legacy library. isLegacy(id): is this piece only in the legacy library?
export function madeHere(level, isLegacy = () => true) {
  const S = level.settings || {}, parts = level.parts || [];
  if (S.skybox || S.inherit === 'level' || !parts.length) return true; // only areas begun here follow their level
  if (parts.some((p) => !BY_OLD.has(p.type) && isLegacy(p.type))) return false;
  return (S.furniture | 0) >= 2 || parts.some((p) => NEW_ONLY.test(p.type) || remade(p, BY_OLD.get(p.type)));
}
// Mutates and returns the level. Call it before anything else stamps the level.
export function sortPieces(level, isLegacy) {
  if (!level) return level;
  const S = (level.settings ||= {}), was = S.pieces, v = was?.v | 0; if (v >= PIECES_VERSION) return level;
  const from = was?.from || (madeHere(level, isLegacy) ? 'successor' : 'legacy');
  for (const p of level.parts || []) { const s = BY_OLD.get(p.type); if (s && s.v > v && (remade(p, s) || (from === 'successor' && !s.keep?.(p)))) change(p, s); }
  if (from === 'successor') { // what only appears in play: brought in by a rule, sold at a stall, given at the start
    const names = SPLITS.filter((s) => s.v > v && !s.word).flatMap((s) => [s, ...(s.gear ? [s.gear] : [])]), seen = new Set();
    const said = (t) => names.reduce((x, s) => x.replace(new RegExp(`(?<![\\w-])${s.from}(?![\\w-])`, 'g'), s.to), t);
    const scan = (x) => {
      if (!x || typeof x !== 'object' || seen.has(x)) return; seen.add(x);
      if (x.do === 'spawn') for (const k of ['part', 'type', 'value']) { const s = BY_OLD.get(x[k]); if (s && s.v > v && !s.keep?.(x)) x[k] = s.to; }
      for (const [k, y] of Object.entries(x)) if (typeof y === 'string') { const t = said(y); if (t !== y) x[k] = t; } else scan(y);
    };
    for (const [id, r] of Object.entries(S.species || {})) if (r) S.species[id] = nowKind(r, (s) => s.v > v);
    scan(level.ext?.rules); scan(level.ext?.dialogues); scan(S.startGear); scan(S.wardrobe); for (const p of level.parts || []) scan(p.props);
  }
  S.pieces = { v: PIECES_VERSION, from }; return level;
}
