// W5a-SCHOOL. Small helpers lessons use for done() checks and demo() actions. Demos go through the editor's own undoable commands
// (ed.addParts, PatchParts, SetExt, commitRules, the tools' exported actions) so "Show me" can take them back with Undo.
import { partGroups } from '../core/LevelStore.js';
import { LIB } from './lib.js';
import { newestId } from '../systems/pieceEra.js';

export { partGroups };
export const parts = (ed) => ed.store.parts;
export const level = (ed) => ed.store.getLevel();
export const ext = (ed) => ed.store.getLevel().ext || {};
export const rules = (ed) => (Array.isArray(ext(ed).rules) ? ext(ed).rules : []);
export const defOf = (ed, p) => ed.def(typeof p === 'string' ? p : p?.type);
export const catOf = (ed, p) => defOf(ed, p)?.category || '';
export const ofType = (ed, t) => parts(ed).filter((p) => (typeof t === 'function' ? t(p) : Array.isArray(t) ? t.includes(p.type) : p.type === t || p.type === newestId(t)));
export const count = (ed, t) => ofType(ed, t).length;
export const sel = (ed) => ed.selectedParts();
export const first = (ed, t) => ofType(ed, t)[0] || null;
export const isLand = (ed, p) => catOf(ed, p) === 'land' && !/sign/.test(p.type);
export const isEnemy = (ed, p) => catOf(ed, p) === 'enemies' && !['territory', 'formation', 'md_spawner'].includes(p.type);
export const isCoin = (p) => /(^|_)coin($|_)/.test(p.type) && !/line|ring|purse/.test(p.type);
export const panelOpen = (ed, id) => !!ed.ui?.openPanels?.has?.(id) || ed.ui?.mode === id;
export const inPlay = () => globalThis.app?.mode === 'play';
export const world = () => (inPlay() ? globalThis.app?.world || null : null);
export const near = (a, b, d = 0.05) => Math.abs(a - b) <= d;
export const moved = (a, b) => !!a && !!b && (Math.abs(a.pos[0] - b.pos[0]) + Math.abs(a.pos[1] - b.pos[1]) + Math.abs(a.pos[2] - b.pos[2]) > 0.2);

export function mkPart(ed, type, pos, o = {}) {
  type = newestId(type);
  const def = ed.def(type);
  return { type, pos: [...pos], rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale ? [...o.scale] : [1, 1, 1], props: { ...(def ? ed.defaultProps(def) : {}), ...(o.props || {}) } };
}
// place parts as one undo step; returns the added parts
export function place(ed, type, pos, o = {}) { const list = Array.isArray(pos[0]) ? pos.map((q) => mkPart(ed, type, q, o)) : [mkPart(ed, type, pos, o)]; return ed.addParts(list, o.label || 'Place'); }
export function placeMany(ed, list, label = 'Place') { return ed.addParts(list.map(([t, pos, o]) => mkPart(ed, t, pos, o || {})), label); }
// patch parts (props merge) as one undo step: fn(part) -> {pos?, rot?, yaw?, scale?, props?}
export function patch(ed, ps, fn, label = 'Edit') {
  const list = (Array.isArray(ps) ? ps : [ps]).filter(Boolean);
  if (!list.length) return;
  const snap = (p) => structuredClone({ pos: p.pos, rot: p.rot, yaw: p.yaw, scale: p.scale, props: p.props });
  const before = list.map((p) => ({ id: p.id, patch: snap(p) }));
  const after = list.map((p) => { const c = fn(p) || {}; const s = snap(p); return { id: p.id, patch: { ...s, ...c, props: { ...s.props, ...(c.props || {}) } } }; });
  ed.history.push(new LIB.History.PatchParts(before, after, label));
}
export function setExtKey(ed, key, value, label = 'Edit') { const before = ext(ed)[key]; ed.history.push(new LIB.History.SetExt(key, before, value, label)); }
export function batch(ed, cmds, label) { ed.history.push(new LIB.History.Batch(cmds, label)); }
export function select(ed, ps) { if (ed.tool !== 'select') ed.setTool('select'); ed.setSelection((Array.isArray(ps) ? ps : [ps]).filter(Boolean).map((p) => p.id || p)); }
export async function waitFor(fn, ms = 4000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (fn()) return true; } catch (e) {} await new Promise((r) => setTimeout(r, 60)); } return false; }
// enter play and come back (demo of "Press Play" + "Backspace back"); safe when play is not available (node)
export async function playAndBack(ed, g, { here = false, ms = 900 } = {}) {
  if (here) ed.playFromHere(); else ed.play();
  await waitFor(() => inPlay() && world(), 15000); await g.wait(ms);
  if (inPlay()) globalThis.app.leavePlay?.();
  await waitFor(() => !inPlay(), 6000);
}
// a basic scratch level: a ground slab (top at y = 1) and a Start
export function scratch(name, extra = [], o = {}) {
  const P = []; let n = 0;
  const add = (type, pos, x = {}) => { const p = { id: 's' + ++n, type, pos, rot: x.rot || 0, yaw: x.yaw || 0, scale: x.scale || [1, 1, 1], props: x.props || {} }; P.push(p); return p; };
  if (o.ground !== false) add('ground_slab', [0, 0, 0], { scale: o.groundScale || [3, 1, 3] });
  if (o.start !== false) add('start', [0, 1, o.startZ ?? -8]);
  for (const [t, pos, x] of extra) add(t, pos, x || {});
  const lvl = { version: 1, name, settings: { sky: o.sky || 'day', killY: -30, timeLimit: 0, pieces: { from: 'successor' }, ...(o.settings || {}) }, parts: P };
  if (o.ext) lvl.ext = structuredClone(o.ext);
  return lvl;
}
// the lesson's own "made it" check: a level with a Start and a way to win
export const hasWin = (ed) => parts(ed).some((p) => /goal|finish/.test(p.type)) || rules(ed).some((r) => (r.then || []).some((a) => a?.do === 'win'));
// the Wire tool's own proposal (rulesView.proposeWire) committed exactly as the tool does (one undo step: rule + pair + part patches)
export function wire(ed, causes, effects = [], o = {}) {
  const R = LIB.rules; const ids = (a) => (Array.isArray(a) ? a : [a]).filter(Boolean).map((p) => p.id || p);
  const prop = R.proposeWire({ parts: ed.store.parts, registry: ed.registry, rules: R.levelRules(ed.store), causeIds: ids(causes), effectIds: ids(effects), drop: o.drop || null, any: !!o.any });
  if (prop.error) throw new Error(prop.error);
  const rs = R.clone(R.levelRules(ed.store)).filter((r) => r.id !== prop.rule.id && r.pairOf !== prop.rule.id);
  const rule = R.clone(prop.rule); if (o.name) rule.name = o.name; rs.push(rule); if (prop.pair) rs.push(R.clone(prop.pair));
  R.commitRules(ed, { rules: rs, parts: [...prop.parts].map(([id, props]) => ({ id, props })) }, 'Wire: ' + (rule.name || rule.then?.[0]?.do || 'rule'));
  return rule;
}
// add (or change) rules the way the Rules tab does: one undo step through commitRules
export function addRule(ed, rule, o = {}) {
  const R = LIB.rules; const rs = R.clone(R.levelRules(ed.store)); const r = { id: R.nextRuleId(rs), name: '', color: R.pickColour(rs), once: false, enabled: true, ...rule };
  rs.push(r); const vars = o.vars ? { ...(ext(ed).vars || {}), ...o.vars } : undefined;
  R.commitRules(ed, { rules: rs, ...(vars ? { vars } : {}) }, o.label || 'Add rule'); return r;
}
export function editRules(ed, fn, label = 'Edit rule') { const R = LIB.rules; const rs = R.clone(R.levelRules(ed.store)); fn(rs); R.commitRules(ed, { rules: rs }, label); }
export const ruleThen = (r) => (Array.isArray(r?.then) ? r.then : []);
export const hasRule = (ed, when, then) => rules(ed).some((r) => r.enabled !== false && (!when || safeT(() => when(r.when || {}, r))) && (!then || ruleThen(r).some((a) => safeT(() => then(a, r)))));
function safeT(f) { try { return !!f(); } catch (e) { return false; } }
// registered tools with sub-modes (Terrain: land / sculpt / ribbon / push; Water: pool / fill / box / blob / tube / sea / current ...)
export const toolMode = (ed, id) => { try { const t = LIB.registry.getTool(id); return ed.tool === id ? t?.mode?.(ed) ?? null : null; } catch (e) { return null; } };
export function setToolMode(ed, id, mode) { const t = LIB.registry.getTool(id); if (!t) return; if (ed.tool !== id) ed.setTool(id); try { t.setMode?.(mode, ed); } catch (e) {} }
