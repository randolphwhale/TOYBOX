// Wave 4K hook (CONTRACTS3.md 21): game starters and level templates added by kits / streams. A leaf module (app chunk), so pack
// heads (src/packs/heads/*.js) can register at module load without pulling the editor chunk; src/editor/game/templates.js merges
// these after its built-ins (gameStarters() / levelStarters(), starterById, buildStarter) and the Game Board lists them.
//
//   registerGameTemplate({ id, label, blurb, icon, color, kits: ['mode', ...], build({ title?, author?, seed? }, helpers) -> GameProject })
//     helpers (W4K) = { makeGame, validateGame, WORLD_COLORS, levelStats, putLevel } from src/game/GameProject.js (passed by buildStarter)
//   registerLevelTemplate({ id, label, blurb, icon, build({ name, seed, sky, difficulty, themeIndex }) -> level JSON })
//   Both return an unregister function; ids are unique (a built-in id or a second register with the same id is ignored, warned).
//   A build() must use only parts that load without the editor (meadow, _base, kit stubs are fine) and stay deterministic in seed.
//   registeredGameTemplates() / registeredLevelTemplates() -> [def] in registration order
const game = new Map(), level = new Map();
function reg(map, kind, def) {
  if (!def || typeof def.id !== 'string' || !def.id || typeof def.build !== 'function') { console.warn('[templates] a ' + kind + ' template needs id and build()', def); return () => {}; }
  if (map.has(def.id)) { console.warn('[templates] ' + kind + ' template "' + def.id + '" already registered'); return () => {}; }
  const d = { icon: 'star', color: '#8f97b8', kits: [], blurb: '', label: def.id, ...def }; map.set(def.id, d);
  return () => { if (map.get(def.id) === d) map.delete(def.id); };
}
export const registerGameTemplate = (def) => reg(game, 'game', def);
export const registerLevelTemplate = (def) => reg(level, 'level', def);
export const registeredGameTemplates = () => [...game.values()];
export const registeredLevelTemplates = () => [...level.values()];
