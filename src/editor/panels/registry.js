// Stream 0A (v3), extended by V2-02 (Editor shell). Editor docked-panel registry: later streams add panels WITHOUT editing EditorUI.js.
//
//   import { registerPanel } from '../editor/panels/registry.js';   // or: import panels from '.../panels/registry.js'; panels.register({...})
//   const off = registerPanel({
//     id: 'rules',              // unique
//     title: 'Rules',           // tab / header text
//     build(el, ed) {},         // called once, lazily, the first time the panel is shown; fill `el` (a plain <div>)
//     dock: 'right',            // 'right'  : an Inspector tab next to "Part" at the top of the right-hand column (default)
//                               // 'bottom' : a drawer above the status bar, between palette and inspector (drag its top edge to resize)
//                               // 'float'  : a movable window (Menu > Panels, the command palette, or ed.ui.openPanel(id))
//                               // 'mode'   : a whole workspace (Game board, Story). The top bar shows a Level | <modes> switch; a mode
//                               //            covers the tool rail, palette and inspector until "Level" is picked again
//     // optional extras:
//     icon: 'logic',            // icon name from src/editor/icons.js
//     order: 100,               // sort order within its dock
//     keys: 'Ctrl O',           // display text for the shortcut sheet and the palette (the owner handles the key itself)
//     keywords: 'logic when then',   // extra words the command palette (Ctrl+K) matches
//     tip: 'One sentence for the tooltip and the palette',
//     when(ed) { return true }, // right / bottom tabs: shown only while true (re-checked on selection / tool changes); an open panel
//                               // whose tab disappears closes (the Part tab comes back)
//     badge(ed) { return 3 },   // small count on the tab (null / 0 = none)
//     onShow(el, ed) {}, onHide(el, ed) {},   // visibility changes
//     update(dt, el, ed) {},    // every editor frame while visible
//   });
//   off();  // unregister (removes its DOM)
//
// Open / close from code: ed.ui.openPanel(id), ed.ui.closePanel(id), ed.ui.togglePanel(id), ed.ui.panelOpen(id); ed.ui.setMode(id | 'level').
// EditorUI re-renders on change, so registering after the editor exists is fine. Nothing is drawn for a dock with no panels.

export const DOCKS = ['right', 'bottom', 'float', 'mode'];
const panels = new Map();
const listeners = new Set();
let seq = 0;

function emit() { for (const fn of [...listeners]) { try { fn(); } catch (e) { console.warn('[panels/registry] listener failed', e); } } }

export function registerPanel(def) {
  if (!def || typeof def.id !== 'string' || !def.id) { console.warn('[panels/registry] panel needs an id', def); return () => {}; }
  if (typeof def.build !== 'function') { console.warn('[panels/registry] panel "' + def.id + '" needs build(el, ed)'); return () => {}; }
  if (def.id === 'level' || def.id === 'part') { console.warn('[panels/registry] "' + def.id + '" is reserved by the editor shell'); return () => {}; }
  const p = { order: 100, ...def, title: def.title || def.label || def.id, dock: DOCKS.includes(def.dock) ? def.dock : 'right', _seq: seq++ };
  panels.set(def.id, p);
  emit();
  return () => { if (panels.get(def.id) === p) unregisterPanel(def.id); };
}
export function unregisterPanel(id) { if (panels.delete(id)) emit(); }
export function getPanel(id) { return panels.get(id) || null; }
export function listPanels(dock) { return [...panels.values()].filter((p) => !dock || p.dock === dock).sort((a, b) => (a.order - b.order) || (a._seq - b._seq)); }
export function onPanelsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
// is the panel's tab relevant right now? (when() throwing counts as "no")
export function panelVisible(p, ed) { if (!p) return false; if (typeof p.when !== 'function') return true; try { return !!p.when(ed); } catch (e) { return false; } }
export function panelBadge(p, ed) { if (typeof p?.badge !== 'function') return null; try { const b = p.badge(ed); return b === 0 || b === '' || b == null ? null : b; } catch (e) { return null; } }

const api = { register: registerPanel, unregister: unregisterPanel, get: getPanel, list: listPanels, onChange: onPanelsChange, visible: panelVisible, badge: panelBadge, DOCKS };
export default api;
