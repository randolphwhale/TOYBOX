// Stream 0A (v3), extended by V2-02 (Editor shell). Editor tool + command registry: later streams add editor tools and commands
// WITHOUT editing EditorUI.js / Editor.js.
//
// ---------------------------------------------------------------- tools (drawn in the left tool rail)
//   import { registerTool } from '../editor/tools/registry.js';   // or: import tools from '.../tools/registry.js'; tools.register({...})
//   const off = registerTool({
//     id: 'motion',            // unique, [a-z0-9_-]; must not be a built-in tool (select place paint path scatter erase)
//     label: 'Motion',         // tool rail label / tooltip title
//     icon: 'motion',          // icon name from src/editor/icons.js (unknown names fall back to 'place')
//     key: 'M',                // optional hotkey: one letter/digit ('M') or a KeyboardEvent.code ('KeyM'). Built-in editor keys win
//                              // (keyConflicts() lists clashes; the help sheet flags them).
//     activate(ed) {},         // called when the tool becomes the current tool (ed = the Editor)
//     deactivate(ed) {},       // called when another tool is picked, on Esc (back to Select) and when leaving the editor
//     // optional extras:
//     tip: 'Make parts follow paths',  color: '#16a99c',  order: 100,   // tooltip, status-chip colour, sort order in the rail
//     group: 'shape',          // rail section: 'build' (built-ins) | 'shape' (motion, wire, terrain, water, volume) | 'measure' | any word
//     keywords: 'move path route animate',     // extra words the command palette (Ctrl+K) matches
//     rail: false,             // no button in the rail: a mode opened from a panel (the command palette still lists it)
//     panel({ ui, ed, kids, acts, row, sec, control }) {},   // fills the right-hand panel while active: push into kids / acts
//     hint: 'Click a part to give it a path' | (ed) => html,             // status-bar hint while active
//     modes: [{ id: 'path', label: 'Path', icon: 'pathBrush', key: '1', tip }],  // sub-modes: chips beside the rail while active
//     mode(ed) { return 'path' },  setMode(id, ed) {},                   // current sub-mode / pick one (chip click, palette)
//     help: [['Insert a node', 'Click a segment'], ['Height only', 'Shift drag']],   // extra rows for the shortcut sheet
//     onPointerDown(e, ed) {}, onPointerMove(e, ed) {}, onPointerUp(e, ed) {},  // left-button gestures on the 3D view
//                                                       // (orbit / pan with right / middle / Space-drag still work)
//     onHover(ed) {},          // replaces the default hover highlight while active
//     onKey(e, ed) { return true },     // keydown while active; return true when handled (stops the editor's own shortcut)
//     update(dt, ed) {},       // every editor frame while active
//     onPick(typeId, ed) {},   // a palette part was clicked while active (without it, picking a part switches to Place)
//   });
//   off();  // unregister
//
// Keys already used by the editor (avoid): V B N L K X R Q E G F I P W A S D 1 2 3 [ ] / F1 Esc Del End PgUp PgDn arrows Space Tab.
// Reserved by editor_ux.md 3.2 for Wave 2 tools: M (Motion) C (Wire) T (Terrain) U (Water) O (Volume) J (Jump ruler).
// EditorUI renders a rail button for every registered tool after the built-in ones and re-renders on change (late registration is fine).
//
// ---------------------------------------------------------------- commands (Menu, top bar, command palette, shortcut sheet)
//   import { registerCommand } from '../editor/tools/registry.js';
//   const off = registerCommand({
//     id: 'group.make',        // unique
//     label: 'Group selection',   // verb first, plain words (editor_ux.md 16.3)
//     run(ed, ui) {},          // do it (ed = the Editor, ui = ed.ui)
//     // optional:
//     group: 'Edit',           // section in the Menu and the shortcut sheet: File Edit Select Build View Panels Browse Play Help (or new)
//     icon: 'group', keys: 'Ctrl G',      // keys are DISPLAY text ('Ctrl G', 'Shift H', 'M'); the owner handles the key itself
//     tip: 'One sentence shown under the label',  keywords: 'tag collect',
//     enabled(ed) { return ed.selection.size > 0 },   // greyed out (still listed) when false
//     checked(ed) { return false },                   // shows a tick (toggles)
//     menu: true,              // listed in the top-bar Menu (default true for commands with a group)
//     topbar: { priority: 50, label: 'Preview' },     // also a top-bar button (right zone); low priority overflows first into "More"
//     palette: true,           // listed in the command palette (default true)
//     order: 100,
//   });
//
// Shared helpers (pure, node-testable): matchScore(query, text) fuzzy scoring used by the palette; keyConflicts(); shortcutRows().

const BUILTIN = new Set(['select', 'place', 'paint', 'path', 'scatter', 'erase']);
// KeyboardEvent.codes the Editor handles itself before registered tools see them (Editor.js onKey)
export const RESERVED_CODES = new Set(['KeyV', 'KeyB', 'KeyN', 'KeyL', 'KeyK', 'KeyX', 'KeyR', 'KeyQ', 'KeyE', 'KeyG', 'KeyF', 'KeyI', 'KeyP', 'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'Digit1', 'Digit2', 'Digit3', 'BracketLeft', 'BracketRight', 'Slash', 'F1', 'Escape', 'Delete', 'Backspace', 'End', 'PageUp', 'PageDown', 'Space', 'Tab',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
export const PLANNED_KEYS = { KeyM: 'Motion', KeyC: 'Wire', KeyT: 'Terrain', KeyU: 'Water', KeyO: 'Volume', KeyJ: 'Jump ruler' };
const tools = new Map();
const commands = new Map();
const listeners = new Set();
const cmdListeners = new Set();
let seq = 0;

export function keyCode(k) {
  if (!k || typeof k !== 'string') return null;
  if (/^[a-z]$/i.test(k)) return 'Key' + k.toUpperCase();
  if (/^[0-9]$/.test(k)) return 'Digit' + k;
  return k;
}
export function keyLabel(code) {
  if (!code) return '';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}
function emit(set, tag) { for (const fn of [...set]) { try { fn(); } catch (e) { console.warn('[' + tag + '] listener failed', e); } } }

export function registerTool(def) {
  if (!def || typeof def.id !== 'string' || !def.id) { console.warn('[tools/registry] tool needs an id', def); return () => {}; }
  if (BUILTIN.has(def.id)) { console.warn('[tools/registry] "' + def.id + '" is a built-in tool'); return () => {}; }
  const code = keyCode(def.key);
  const t = { order: 100, color: '#4d8dff', icon: 'place', group: 'shape', ...def, label: def.label || def.id, keyCode: code, keyLabel: keyLabel(code), _seq: seq++ };
  if (code && RESERVED_CODES.has(code)) console.warn('[tools/registry] key ' + keyLabel(code) + ' of tool "' + def.id + '" is already an editor key: it will never reach the tool');
  tools.set(def.id, t);
  emit(listeners, 'tools/registry');
  return () => { if (tools.get(def.id) === t) unregisterTool(def.id); };
}
export function unregisterTool(id) { if (tools.delete(id)) emit(listeners, 'tools/registry'); }
export function getTool(id) { return tools.get(id) || null; }
export function isBuiltinTool(id) { return BUILTIN.has(id); }
export function listTools() { return [...tools.values()].sort((a, b) => (a.order - b.order) || (a._seq - b._seq)); }
export function toolForKey(code) { for (const t of tools.values()) if (t.keyCode && t.keyCode === code && !RESERVED_CODES.has(code)) return t; return null; }
export function onToolsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// ---------------------------------------------------------------- commands
export function registerCommand(def) {
  if (!def || typeof def.id !== 'string' || !def.id) { console.warn('[tools/registry] command needs an id', def); return () => {}; }
  if (typeof def.run !== 'function') { console.warn('[tools/registry] command "' + def.id + '" needs run(ed, ui)'); return () => {}; }
  const c = { order: 100, group: 'More', palette: true, ...def, label: def.label || def.id, _seq: seq++ };
  if (c.menu === undefined) c.menu = !!def.group;
  commands.set(def.id, c);
  emit(cmdListeners, 'commands');
  return () => { if (commands.get(def.id) === c) unregisterCommand(def.id); };
}
export function unregisterCommand(id) { if (commands.delete(id)) emit(cmdListeners, 'commands'); }
// successor: commands marked legacy (the legacy-library browsers) are left out while the legacy library is hidden; the editor sets the test
let legacyHidden = () => false;
export function setLegacyFilter(fn) { if (typeof fn === 'function') legacyHidden = fn; }
export function getCommand(id) { return commands.get(id) || null; }
export function listCommands(filter) {
  const all = [...commands.values()].filter((c) => !c.legacy || !legacyHidden()).sort((a, b) => (a.order - b.order) || (a._seq - b._seq));
  return typeof filter === 'function' ? all.filter(filter) : filter ? all.filter((c) => c.group === filter) : all;
}
export function onCommandsChange(fn) { cmdListeners.add(fn); return () => cmdListeners.delete(fn); }
// run a command by id (or object); returns true when it ran. Disabled commands do not run.
export function runCommand(idOrCmd, ed, ui) {
  const c = typeof idOrCmd === 'string' ? commands.get(idOrCmd) : idOrCmd; if (!c) return false;
  try { if (c.enabled && !c.enabled(ed)) return false; } catch (e) { return false; }
  try { c.run(ed, ui ?? ed?.ui); } catch (e) { console.warn('[commands] "' + c.id + '" failed', e); return false; }
  return true;
}
export const cmdEnabled = (c, ed) => { try { return !c.enabled || !!c.enabled(ed); } catch (e) { return false; } };
export const cmdChecked = (c, ed) => { try { return !!c.checked?.(ed); } catch (e) { return false; } };

// ---------------------------------------------------------------- selection actions (the floating bar above a selection)
//   registerSelectionAction({ id, icon, tip, run(ed, parts, buttonEl),
//     sub?: 'second tooltip line', key?: 'C' (display text), color?: '#ef4b4b', order?: 100,
//     when?(ed, parts) -> bool })        // shown only when true (parts = ed.selectedParts()); evaluated when the selection changes
// EditorUI draws them between the built-in buttons and Delete, re-evaluating `when` on selection / registry changes.
const selActions = new Map();
const selListeners = new Set();
export function registerSelectionAction(def) {
  if (!def || typeof def.id !== 'string' || !def.id || typeof def.run !== 'function') { console.warn('[tools/registry] selection action needs an id and run(ed, parts)', def); return () => {}; }
  const a = { order: 100, icon: 'place', ...def, tip: def.tip || def.label || def.id, _seq: seq++ };
  selActions.set(def.id, a); emit(selListeners, 'selection actions');
  return () => { if (selActions.get(def.id) === a) { selActions.delete(def.id); emit(selListeners, 'selection actions'); } };
}
export function listSelectionActions(ed, parts) {
  const all = [...selActions.values()].sort((a, b) => (a.order - b.order) || (a._seq - b._seq));
  if (!ed) return all;
  const ps = parts || ed.selectedParts?.() || [];
  return all.filter((a) => { try { return !a.when || !!a.when(ed, ps); } catch (e) { return false; } });
}
export function onSelectionActionsChange(fn) { selListeners.add(fn); return () => selListeners.delete(fn); }

// ---------------------------------------------------------------- key conflicts (help sheet + tests)
// -> [{key, ids:[...], reason}] : a registered tool on an editor key, or two tools on one key
export function keyConflicts() {
  const out = []; const by = new Map();
  for (const t of tools.values()) {
    if (!t.keyCode) continue;
    if (RESERVED_CODES.has(t.keyCode)) out.push({ key: t.keyLabel, ids: [t.id], reason: 'already an editor key' });
    if (!by.has(t.keyCode)) by.set(t.keyCode, []); by.get(t.keyCode).push(t.id);
  }
  for (const [code, ids] of by) if (ids.length > 1) out.push({ key: keyLabel(code), ids, reason: 'two tools share it (the first registered wins)' });
  return out;
}

// ---------------------------------------------------------------- fuzzy matching (command palette)
// matchScore('mot', 'Motion tool') -> number (higher = better) or 0 when it does not match. Every query word must match: whole word >
// word prefix > substring > in-order letters (subsequence, e.g. 'lvst' -> 'Level settings'). `hits` (optional array) receives the
// matched character indexes for highlighting.
export function matchScore(query, text, hits) {
  const q = String(query || '').toLowerCase().trim(); const t = String(text || '').toLowerCase();
  if (!q) return 1; if (!t) return 0;
  let total = 0;
  for (const w of q.split(/\s+/)) {
    let best = 0, at = -1, len = w.length;
    const re = new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'); let m;
    while ((m = re.exec(t))) {
      const i = m.index + m[1].length; const end = i + w.length; const whole = end >= t.length || !/[a-z0-9]/.test(t[end]);
      const s = (whole ? 120 : 90) - Math.min(30, i * 0.5);
      if (s > best) { best = s; at = i; }
      if (re.lastIndex === m.index) re.lastIndex++;
    }
    if (!best) { const i = t.indexOf(w); if (i >= 0) { best = 55 - Math.min(20, i * 0.3); at = i; } }
    if (!best && w.length >= 2) {
      // subsequence: letters in order; favour runs and word starts
      let i = 0, run = 0, s = 0; const idx = [];
      for (const ch of w) {
        const j = t.indexOf(ch, i); if (j < 0) { s = 0; idx.length = 0; break; }
        const ws = j === 0 || !/[a-z0-9]/.test(t[j - 1]);
        run = j === i && idx.length ? run + 1 : 0; s += 2 + run * 3 + (ws ? 5 : 0); idx.push(j); i = j + 1;
      }
      if (s && idx.length) { const spread = idx[idx.length - 1] - idx[0]; best = Math.max(1, Math.min(45, s - spread * 0.4)); if (hits) hits.push(...idx); }
      len = 0;
    }
    if (!best) return 0;
    if (hits && at >= 0 && len) for (let k = 0; k < len; k++) hits.push(at + k);
    total += best;
  }
  return total + (t.startsWith(q) ? 25 : 0) - Math.min(15, t.length * 0.05);
}

// ---------------------------------------------------------------- shortcut sheet rows
// shortcutRows({tools:[{label,key}], extra:[{group, rows:[[label, keys]]}]}) -> [{group, rows:[{label, keys}]}] built from the
// built-in tools passed in, every registered tool (with its sub-modes and help rows), every command with keys, then `extra`
// (gestures that are not commands: drags, clicks). Groups keep first-seen order; duplicate label+keys rows are dropped.
export function shortcutRows({ tools: builtins = [], extra = [] } = {}) {
  const groups = new Map(); const seen = new Set();
  const add = (group, label, keys) => {
    if (!label || !keys) return; const k = group + '|' + label + '|' + keys; if (seen.has(k)) return; seen.add(k);
    if (!groups.has(group)) groups.set(group, []); groups.get(group).push({ label, keys });
  };
  for (const t of builtins) add('Tools', t.label, t.key);
  for (const t of listTools()) {
    if (t.rail !== false) add('Tools', t.label, t.keyLabel || 'Tool rail');
    for (const m of t.modes || []) if (m.key) add(t.label + ' tool', m.label, m.key);
    for (const r of t.help || []) if (Array.isArray(r)) add(t.label + ' tool', r[0], r[1]);
  }
  for (const c of listCommands()) if (c.keys) add(c.group || 'More', c.label, c.keys);
  for (const g of extra) for (const r of g.rows || []) add(g.group, r[0], r[1]);
  return [...groups].map(([group, rows]) => ({ group, rows }));
}

const api = { register: registerTool, unregister: unregisterTool, get: getTool, list: listTools, forKey: toolForKey, onChange: onToolsChange, isBuiltin: isBuiltinTool,
  registerCommand, unregisterCommand, getCommand, listCommands, onCommandsChange, runCommand, keyConflicts, matchScore, shortcutRows,
  registerSelectionAction, listSelectionActions, onSelectionActionsChange };
export default api;
