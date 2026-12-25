// Furniture as an ordinary piece, and furniture as part of the home system. It is one set of furniture (src/parts/kit_home.js).
//
// - A piece placed from the pieces pane is plain: it stands there, Lad can sit on chairs, switch lamps and so on, and it brings no
//   other system into the level.
// - It belongs to the home system when a plot or room has adopted it or a player placed it while decorating (props.placed), or
//   when the maker turned on "Works as home furniture" (props.homeUse). Then a bed skips the day, a chest opens storage, and so on.
//
// Levels made before this split relied on any furniture bringing the home system with it. New levels carry settings.furniture = 2;
// a level without that stamp keeps the old meaning, both when it is played as it is and when it is opened in the editor
// (upgradeFurniture turns homeUse on for the furniture it already has). Pure data: no imports, usable from any chunk.
export const FURNITURE_VERSION = 2;
export const isFurniture = (type) => typeof type === 'string' && type.startsWith('home_f_');
// the home system's pieces: by their id's first word, and the remade ones whose new id has another
const REMADE = new Set(['village_noticeboard']);
export const isHomePiece = (type) => typeof type === 'string' && (type.startsWith('home_') || REMADE.has(type));
export const oldFurniture = (level) => !((level?.settings?.furniture | 0) >= FURNITURE_VERSION);

// does this piece of furniture take part in the home system?
export const isHomeFurniture = (part, level) => part?.props?.homeUse === true || !!part?.props?.placed || (part?.props?.homeUse !== false && oldFurniture(level));
// does this piece type, with these props, need the Home service (day clock, bag, shops, villagers)?
export function needsHome(type, props, level) {
  if (!isHomePiece(type)) return false;
  if (isFurniture(type)) return isHomeFurniture({ props }, level);
  // building modules (walls, roofs, steps) are only terrain
  return !type.startsWith('home_build_') || oldFurniture(level);
}
// Opening an old level in the editor: write its old meaning down, then stamp it. Mutates and returns the level.
export function upgradeFurniture(level) {
  if (!level || !oldFurniture(level)) return level;
  let build = false, home = false;
  for (const p of level.parts || []) {
    if (!isHomePiece(p?.type)) continue;
    if (isFurniture(p.type)) { p.props = p.props && typeof p.props === 'object' ? p.props : {}; if (p.props.homeUse === undefined) p.props.homeUse = true; home ||= p.props.homeUse; }
    else if (p.type.startsWith('home_build_')) build = true; else home = true;
  }
  // pieces that only appear in play: spawned by a rule, or sold at a stall
  let later = (level.parts || []).some((p) => typeof p?.props?.stock === 'string' && p.props.stock.includes('home_'));
  const seen = new Set(), scan = (x) => {
    if (!x || typeof x !== 'object' || seen.has(x)) return; seen.add(x);
    if (x.do === 'spawn') { const type = x.part ?? x.type ?? x.value; if (isHomePiece(type)) { later = true; if (isFurniture(type)) x.props = { homeUse: true, ...(x.props || {}) }; } }
    for (const v of Object.values(x)) scan(v);
  };
  scan(level.ext?.rules); scan(level.ext?.dialogues); if (later) build = true;
  // a level whose only home pieces were walls and roofs had the Home service too
  if (build && !home) { level.ext = level.ext && typeof level.ext === 'object' ? level.ext : {}; level.ext.home = { v: 1, ...(level.ext.home || {}) }; }
  level.settings = level.settings || {}; level.settings.furniture = FURNITURE_VERSION;
  return level;
}

// ------------------------------------------------------------------ what a piece of furniture does as an ordinary piece
const isBookcase = (f) => ['shelf', 'secretcase'].includes(f.builder) || (f.builder === 'collection' && f.model === 'book' && f.form === 'shelf');
const plainUse = { // verb -> [label, tip, on from the start]
  light: ['Lad can switch it', 'Interact turns the lamp on and off.', true],
  bounce: ['Lad can bounce on it', 'Interact springs Lad into the air.', true],
  music: ['Lad can play music', 'Interact starts and stops a tune.', false],
  ride: ['Lad can play with it', 'Interact sets it moving.', false],
  toy: ['Lad can play with it', 'Interact sets it moving.', false],
};
const bool = (label, d, tip, showIf) => ({ type: 'bool', label, default: d, tip, ...(showIf ? { showIf } : {}) });
const isPlain = (p) => p?.props?.homeUse !== true;
// f: a furniture record. -> { traits: {seat, bed, books} for the part def (src/systems/fixtures.js reads them), props: maker settings }
export function furnitureTraits(f) {
  const traits = {}, props = {};
  if (f.verb === 'sit') { traits.seat = true; props.canSit = bool('Lad can sit on it', true, 'Interact makes Lad sit down. Move or jump to get up.'); }
  if (['sleep', 'nap', 'weather'].includes(f.verb)) {
    traits.bed = f.verb === 'nap' ? { hours: 3 } : true;
    props.sleepable = bool('Lad can sleep in it', false, 'Interact makes Lad lie down and sleep. Time passes if the level has a day and night. Off: it is only furniture.', isPlain);
    props.restHeals = bool('Sleeping restores hearts', true, 'Lad wakes with full hearts, or one more heart after a nap.', (p) => isPlain(p) && p.props?.sleepable === true);
  }
  if (isBookcase(f)) { traits.books = 'shelf'; props.readable = bool('Readable books', false, 'Lad can look along the shelf and read the books you write.'); }
  if (f.verb === 'read') { traits.books = 'single'; props.readable = bool('Readable', false, 'Lad can read the book lying on it.'); }
  const use = !traits.books && plainUse[f.verb];
  if (use) props.canUse = bool(use[0], use[2], use[1], isPlain);
  return { traits, props };
}
// no default: 'not set' means no in a new level and yes in an old one
export const HOME_USE_PROP = bool('Part of the home system', undefined, 'Brings the home system into this level: its day counter, storage, shops and so on. Off: plain furniture. Pieces inside a Home Plot or Room join it by themselves.');
