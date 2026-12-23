// Furniture as an ordinary piece, and furniture as part of the home system. It is one set of furniture (src/parts/kit_home.js).
//
// - A piece placed from the pieces pane is plain: it stands there, Pip can sit on chairs, switch lamps and so on, and it brings no
//   other system into the level.
// - It belongs to the home system when a plot or room has adopted it or a player placed it while decorating (props.placed), or
//   when the maker turned on "Works as home furniture" (props.homeUse). Then a bed skips the day, a chest opens storage, and so on.
//
// Levels made before this split relied on any furniture bringing the home system with it. New levels carry settings.furniture = 2;
// a level without that stamp keeps the old meaning, both when it is played as it is and when it is opened in the editor
// (upgradeFurniture turns homeUse on for the furniture it already has). Pure data: no imports, usable from any chunk.
export const FURNITURE_VERSION = 2;
export const isFurniture = (type) => typeof type === 'string' && type.startsWith('home_f_');
export const oldFurniture = (level) => !((level?.settings?.furniture | 0) >= FURNITURE_VERSION);

// does this piece of furniture take part in the home system?
export const isHomeFurniture = (part, level) => part?.props?.homeUse === true || !!part?.props?.placed || (part?.props?.homeUse !== false && oldFurniture(level));
// does this piece type, with these props, need the Home service (day clock, bag, shops, villagers)?
export function needsHome(type, props, level) {
  if (typeof type !== 'string' || !type.startsWith('home_')) return false;
  if (isFurniture(type)) return isHomeFurniture({ props }, level);
  // building modules (walls, roofs, steps) are only terrain
  return !type.startsWith('home_build_') || oldFurniture(level);
}
// Opening an old level in the editor: write its old meaning down, then stamp it. Mutates and returns the level.
export function upgradeFurniture(level) {
  if (!level || !oldFurniture(level)) return level;
  let build = false, home = false;
  for (const p of level.parts || []) {
    if (typeof p?.type !== 'string' || !p.type.startsWith('home_')) continue;
    if (isFurniture(p.type)) { p.props = p.props && typeof p.props === 'object' ? p.props : {}; if (p.props.homeUse === undefined) p.props.homeUse = true; home ||= p.props.homeUse; }
    else if (p.type.startsWith('home_build_')) build = true; else home = true;
  }
  // a level whose only home pieces were walls and roofs had the Home service too
  if (build && !home) { level.ext = level.ext && typeof level.ext === 'object' ? level.ext : {}; level.ext.home = { v: 1, ...(level.ext.home || {}) }; }
  level.settings = level.settings || {}; level.settings.furniture = FURNITURE_VERSION;
  return level;
}
