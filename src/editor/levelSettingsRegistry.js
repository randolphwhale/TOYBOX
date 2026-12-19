// Wave 4K hook (CONTRACTS3.md 21): extra Level Settings groups (the property panel when nothing is selected). A leaf module (app
// chunk), so pack heads (src/packs/heads/*.js) can register at module load; src/editor/LevelSettings.js draws the groups after
// "Kits", sorted by order. Kits register here instead of editing LevelSettings.js.
//
//   const off = registerLevelSettingsGroup({
//     id: 'view',                 // unique (first wins; a second register with the same id is ignored with a warning)
//     title: 'View',              // section title
//     order: 100,                 // sort order among the registered groups (default 100)
//     when(level, ed) { return true },   // optional: shown only while true
//     build(c) { return [nodes] },       // c = { ui, ed, level, settings, set(patch, label), setExt(key, value, label), h, row, sec }
//   });                                  //   returns a Node or an array of Nodes (rows); wrapped in a section titled `title`
//   off();                               // unregister
//   levelSettingsGroups() -> [def] (sorted)   onLevelSettingsGroups(fn) -> unsubscribe (fired on register / unregister)
// Settings conventions: a kit keeps its data in level.ext.<kit> (setExt) or in level.settings.<key> (set); an absent key = feature off.
const groups = new Map(); const listeners = new Set();
const emit = () => { for (const fn of [...listeners]) { try { fn(); } catch (e) { console.warn('[levelSettings] listener', e); } } };
export function registerLevelSettingsGroup(def) {
  if (!def || typeof def.id !== 'string' || !def.id || typeof def.build !== 'function') { console.warn('[levelSettings] a group needs id and build(c)', def); return () => {}; }
  if (groups.has(def.id)) { console.warn('[levelSettings] group "' + def.id + '" already registered'); return () => {}; }
  groups.set(def.id, { order: 100, title: def.id, ...def }); emit();
  return () => { if (groups.get(def.id)?.build === def.build) { groups.delete(def.id); emit(); } };
}
export const levelSettingsGroups = () => [...groups.values()].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
export function onLevelSettingsGroups(fn) { if (typeof fn !== 'function') return () => {}; listeners.add(fn); return () => listeners.delete(fn); }
