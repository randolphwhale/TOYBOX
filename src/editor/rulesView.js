// V2-05 Rules and wires (owns). Shared model for the Rules tab, the Wire tool and the coloured wires drawn in the editor view.
// Design: docs/design/rules_vocab.md (sections 2, 6, 7) and docs/design/editor_ux.md (sections 2, 9.1, 14.2).
//
// What lives here
//  - Reading / writing level.ext.rules (+ ext.vars) as ONE undoable step, optionally together with part prop patches
//    ($group names, $hidden, private signals): commitRules(ed, {rules, vars, parts}, label) -> command.
//  - Groups as the editor sees them: levelGroups(), partsOfRef(), groupNoun() ("6 coins"), newGroupName() ("Coins 1"), group colours.
//  - Part families (partInfo) and the Wire tool defaults of rules_vocab 6.2 / 6.3 / 6.5: proposeWire() -> {rule, pair, parts, notes, alts}.
//    Pure (store parts + registry in, plain objects out), so it is tested headless in dev/qa/v2_rules.test.mjs.
//  - WireView: curved arrows cause -> effect in each rule's colour, travelling dots, a sentence tag at the midpoint, member spokes,
//    count badges on selected groups, dashed outlines on "Starts hidden" targets, hover both ways, click a wire to open its card.
//  - A tiny bus (rulesBus) so the panel, the tool and the view talk without importing each other.
//
// Wiring (native since the Wave 2 integration): Editor.js imports wireTool.js and rulesPanel.js (they register through the tool / panel
// registries) and its constructor calls attachEditor(ed, {native: true}); Editor.update() calls view.frame(dt), onSelectionChanged()
// calls view.selectionChanged(), deactivate() calls view.hideDom(). Draws nothing in node.
import * as THREE from 'three';
import { PatchParts, xform } from './History.js';
import { settingsOf, gameSettings } from '../game/forPlay.js';
import { joinAchievements, levelAchievements } from '../game/achievements.js';
import { partGroups } from '../core/LevelStore.js';
import { describeRule, autoTitle, defaultOnce } from '../logic/vocab.js';

// ------------------------------------------------------------------ bus + shared state
const subs = new Map();
export const rulesBus = {
  on(n, fn) { if (!subs.has(n)) subs.set(n, new Set()); subs.get(n).add(fn); return () => subs.get(n)?.delete(fn); },
  emit(n, ...a) { for (const fn of [...(subs.get(n) || [])]) { try { fn(...a); } catch (e) { console.warn('[rules] bus ' + n, e); } } },
};
const PREF_KEY = 'toybox.rules.view.v1';
function loadPref() { try { return JSON.parse(globalThis.localStorage?.getItem(PREF_KEY) || '{}') || {}; } catch (e) { return {}; } }
export const viewState = { showAll: !!loadPref().showAll, hoverRule: null, flashRule: null, ed: null, view: null };
export function setShowAll(on) { viewState.showAll = !!on; try { globalThis.localStorage?.setItem(PREF_KEY, JSON.stringify({ showAll: viewState.showAll })); } catch (e) {} viewState.view?.dirty(); rulesBus.emit('showAll', viewState.showAll); }
export function setHoverRule(id) { if (viewState.hoverRule === id) return; viewState.hoverRule = id; viewState.view?.dirty(); rulesBus.emit('hoverRule', id); }

// ------------------------------------------------------------------ small helpers
export const clone = (o) => (o == null ? o : typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));
export const RULE_COLOURS = ['#ff5d73', '#3f9dff', '#2fbf71', '#a46bff', '#ff8a2a', '#16b8c4', '#ff6fcf', '#8a9a1c', '#e0a300', '#5b6cff'];
export function hashColour(name) { let h = 7; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return RULE_COLOURS[h % RULE_COLOURS.length]; }
export function ruleColour(rule, i = 0) { return typeof rule?.color === 'string' && /^#[0-9a-f]{6}$/i.test(rule.color) ? rule.color : RULE_COLOURS[i % RULE_COLOURS.length]; }
export function pickColour(rules) {
  const used = new Map(RULE_COLOURS.map((c) => [c, 0]));
  for (const r of rules || []) if (used.has(r?.color)) used.set(r.color, used.get(r.color) + 1);
  let best = RULE_COLOURS[0], n = Infinity; for (const [c, k] of used) if (k < n) { n = k; best = c; }
  return best;
}
export function nextRuleId(rules) { let m = 0; for (const r of rules || []) { const k = /^r(\d+)/.exec(str(r?.id)); if (k) m = Math.max(m, +k[1]); } return 'r' + (m + 1); }
const levelOpen = () => viewState.ed?.store?.getLevel?.(); // not written out as a default value: the build breaks an optional call there
// the outfits rules can name: the open level's, on top of its area's and game's
export const outfitsHere = (level = levelOpen()) => (level ? settingsOf(level, gameSettings(viewState.game?.() || null)).wardrobe?.outfits : null) || {};
// the achievements rules can give: the game's, or those of a level outside a game
export const achievementsHere = (level = levelOpen()) => joinAchievements(viewState.game?.()?.options?.achievements, levelAchievements(level));
const outfitName = (id) => outfitsHere()[id]?.name || id;
// Private signals ("~Switch 1") read as "Switch 1" in sentences and titles.
export function forDisplay(x) {
  if (typeof x === 'string') return x.startsWith('~') ? x.slice(1) : x.startsWith('outfit:') ? 'outfit:' + outfitName(x.slice(7)) : x;
  if (Array.isArray(x)) return x.map(forDisplay);
  if (x && typeof x === 'object') { const o = {}; for (const k in x) o[k] = k === 'achievement' && x[k] ? achievementsHere().find((a) => a.id === x[k])?.name || '?' : k === 'outfits' && Array.isArray(x[k]) ? x[k].map(outfitName) : forDisplay(x[k]); return o; }
  return x;
}
export const ruleTitle = (r) => (r?.name && String(r.name).trim()) || autoTitle(forDisplay(r || {}));
export const ruleSentence = (r) => describeRule(forDisplay(r || {}));
export const isPrivateSignal = (ch) => typeof ch === 'string' && ch.startsWith('~');
export const signalLabel = (ch) => (ch == null || ch === '' ? '?' : /^[A-H]$/.test(ch) ? 'Signal ' + ch : isPrivateSignal(ch) ? String(ch).slice(1) + ' signal' : String(ch));

// ------------------------------------------------------------------ reading the level
export function levelRules(store) { const r = store?.getLevel?.()?.ext?.rules; return Array.isArray(r) ? r : []; }
export function levelVars(store) { const v = store?.getLevel?.()?.ext?.vars; return v && typeof v === 'object' ? v : {}; }
export const SELF_REFS = new Set(['@self', '@it', '@trigger', 'self', 'it']);
const isSpecialRef = (s) => !s || SELF_REFS.has(s) || s === '@hero' || s === 'hero' || s === '@owner' || s === 'enemy' || s === 'enemies' || s === 'any' || s === 'anything' || s === 'start' || s.startsWith('@');

// parts a group name refers to, in the editor (mirrors logic/Groups.js names: $group, '#type', 'tag:', 'cat:', named parts)
export function partsOfRef(parts, registry, ref) {
  const s = str(ref); if (isSpecialRef(s)) return [];
  if (s.startsWith('#')) { const t = s.slice(1); return parts.filter((p) => p.type === t); }
  if (s.startsWith('tag:')) { const t = s.slice(4); return parts.filter((p) => Array.isArray(p.props?.$tags) && p.props.$tags.includes(t)); }
  if (s.startsWith('cat:')) { const c = s.slice(4); return parts.filter((p) => registry?.getDef?.(p.type)?.category === c); }
  const out = parts.filter((p) => partGroups(p).includes(s));
  const named = parts.filter((p) => !out.includes(p) && str(p.props?.name) === s && (registry?.getDef?.(p.type)?.nameIsGroup || !out.length));
  return out.concat(named);
}
// Every explicit group (plus named zones / timers) with its member parts.
export function levelGroups(parts, registry) {
  const m = new Map();
  const add = (name, p, kind) => { let g = m.get(name); if (!g) m.set(name, (g = { name, parts: [], kind })); if (!g.parts.includes(p)) g.parts.push(p); };
  for (const p of parts) {
    for (const g of partGroups(p)) add(g, p, 'group');
    const nm = str(p.props?.name); if (nm && registry?.getDef?.(p.type)?.nameIsGroup) add(nm, p, 'named');
  }
  return m;
}
const plural = (w, n) => { if (n === 1) return w; if (/(s|x|ch|sh)$/i.test(w)) return w + 'es'; if (/[^aeiou]y$/i.test(w)) return w.slice(0, -1) + 'ies'; return w + 's'; };
export function defLabel(registry, type) { return registry?.getDef?.(type)?.label || String(type || 'part').replace(/_/g, ' '); }
// "6 coins", "2 blocks + 1 gate"
export function groupNoun(parts, registry) {
  if (!parts?.length) return 'no parts';
  const by = new Map(); for (const p of parts) by.set(p.type, (by.get(p.type) || 0) + 1);
  const ent = [...by.entries()].sort((a, b) => b[1] - a[1]);
  const w = (t, n) => `${n} ${plural(defLabel(registry, t).toLowerCase(), n)}`;
  if (ent.length === 1) return w(ent[0][0], ent[0][1]);
  if (ent.length === 2) return w(...ent[0]) + ' + ' + w(...ent[1]);
  return `${parts.length} parts`;
}
const titleCase = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// "Coins 1", "Block 2", "Mixed 3"; unique against every existing group / named part
export function newGroupName(parts, registry, allParts) {
  const taken = new Set(); for (const p of allParts || []) { for (const g of partGroups(p)) taken.add(g.toLowerCase()); const nm = str(p.props?.name); if (nm) taken.add(nm.toLowerCase()); }
  const types = [...new Set(parts.map((p) => p.type))];
  let base = types.length === 1 ? titleCase(parts.length > 1 ? plural(defLabel(registry, types[0]), 2) : defLabel(registry, types[0])) : 'Mixed';
  base = base.replace(/\s+/g, ' ').slice(0, 24);
  for (let i = 1; i < 999; i++) { const n = `${base} ${i}`; if (!taken.has(n.toLowerCase())) return n; }
  return base + ' ' + Date.now() % 1000;
}
export function uniqueName(base, allParts, registry) {
  const taken = new Set(); for (const p of allParts || []) { for (const g of partGroups(p)) taken.add(g.toLowerCase()); const nm = str(p.props?.name); if (nm && registry?.getDef?.(p.type)?.nameIsGroup) taken.add(nm.toLowerCase()); }
  if (!taken.has(base.toLowerCase())) return base;
  const stem = base.replace(/\s+\d+$/, '');
  for (let i = 2; i < 999; i++) { const n = `${stem} ${i}`; if (!taken.has(n.toLowerCase())) return n; }
  return base;
}

// References a rule makes, by role. path = where to write a replacement.
export function ruleRefs(rule) {
  const out = []; if (!rule || typeof rule !== 'object') return out;
  const w = rule.when || {};
  const push = (role, kind, ref, path) => { const s = str(ref); if (s) out.push({ role, kind, ref: s, path }); };
  push('cause', 'group', w.group, ['when', 'group']); push('cause', 'zone', w.zone, ['when', 'zone']);
  if (w.who && w.who !== 'hero') push('cause', 'group', w.who, ['when', 'who']);
  if (w.channel != null && w.channel !== '') push('cause', 'signal', w.channel, ['when', 'channel']);
  (Array.isArray(rule.if) ? rule.if : []).forEach((c, i) => { if (c && typeof c === 'object') { push('cond', 'group', c.group, ['if', i, 'group']); push('cond', 'zone', c.zone, ['if', i, 'zone']); if (c.channel != null) push('cond', 'signal', c.channel, ['if', i, 'channel']); } });
  for (const key of ['then', 'else']) (Array.isArray(rule[key]) ? rule[key] : []).forEach((a, i) => {
    if (!a || typeof a !== 'object') return;
    if (a.group != null) push('effect', a.do === 'waterLevel' || a.do === 'drain' ? 'water' : 'group', a.group, [key, i, 'group']);
    else if (a.target != null) push('effect', 'group', a.target, [key, i, 'target']);
    if (a.to != null && typeof a.to === 'string') push('effect', 'place', a.to, [key, i, 'to']);
    if (a.at != null && typeof a.at === 'string') push('effect', 'place', a.at, [key, i, 'at']);
    if (a.who != null && a.who !== 'hero' && typeof a.who === 'string') push('effect', 'group', a.who, [key, i, 'who']);
    if ((a.do === 'setChannel' || a.do === 'pulse') && a.channel != null) push('effect', 'signal', a.channel, [key, i, 'channel']);
  });
  return out;
}
export function setPath(obj, path, v) { let o = obj; for (let i = 0; i < path.length - 1; i++) { if (o[path[i]] == null) o[path[i]] = typeof path[i + 1] === 'number' ? [] : {}; o = o[path[i]]; } if (v === undefined) delete o[path[path.length - 1]]; else o[path[path.length - 1]] = v; return obj; }
export function getPath(obj, path) { let o = obj; for (const k of path) { if (o == null) return undefined; o = o[k]; } return o; }

// Channel props of a part: which signal it sends and which it listens to.
const OUT_KEYS = ['out', 'outA', 'outB', 'outC', 'outD', 'outChannel', 'winChannel'];
const IN_KEYS = ['channel', 'in', 'inA', 'inB', 'inC', 'set', 'reset', 'startChannel', 'stopChannel'];
const SENDS_ON_CHANNEL = new Set(['switch', 'bonk_switch', 'circuit_start_gate']);
export function partSignals(part, def) {
  const props = def?.props || {}, pp = part?.props || {}; const send = [], listen = [];
  for (const [k, s] of Object.entries(props)) {
    if (!s || s.type !== 'channel') continue;
    const v = pp[k] ?? s.default; if (v == null || v === '') continue;
    if (OUT_KEYS.includes(k) || (k === 'channel' && SENDS_ON_CHANNEL.has(part.type))) send.push({ key: k, ch: String(v) }); else if (IN_KEYS.includes(k) || k === 'channel') listen.push({ key: k, ch: String(v) });
  }
  return { send, listen };
}
export function signalUsers(parts, registry, ch) {
  const send = [], listen = [];
  for (const p of parts) { const s = partSignals(p, registry?.getDef?.(p.type)); if (s.send.some((x) => x.ch === ch)) send.push(p); if (s.listen.some((x) => x.ch === ch)) listen.push(p); }
  return { send, listen };
}

// Rules whose references include any of these parts (cause, effect or condition).
export function rulesTouching(rules, parts, allParts, registry) {
  const ids = new Set(parts.map((p) => p.id)); if (!ids.size) return [];
  const hits = (x, r) => {
    let list;
    if (x.kind === 'signal') { const u = signalUsers(allParts, registry, x.ref); list = u.send.concat(u.listen); }
    else if (SELF_REFS.has(x.ref)) list = partsOfRef(allParts, registry, r.when?.group);
    else list = partsOfRef(allParts, registry, x.ref);
    return list.some((p) => ids.has(p.id));
  };
  return rules.filter((r) => ruleRefs(r).some((x) => hits(x, r)));
}
// A rule is broken when a group / zone it names has no parts (signals, counters and flags are created on use).
export function brokenRefs(rule, parts, registry) {
  return ruleRefs(rule).filter((x) => (x.kind === 'group' || x.kind === 'zone' || x.kind === 'water' || x.kind === 'place') && !isSpecialRef(x.ref) && !x.ref.startsWith('#') && !x.ref.startsWith('tag:') && !x.ref.startsWith('cat:') && partsOfRef(parts, registry, x.ref).length === 0 && !(x.kind === 'place' && (x.ref === 'start' || x.ref === '@checkpoint')));
}

// ------------------------------------------------------------------ undo
// One undo step for rule / counter edits plus any part prop patches. parts: [{id, props}] (full new props).
class RulesEdit {
  constructor(label, extBefore, extAfter, partsBefore, partsAfter) {
    this.label = label; this.extBefore = clone(extBefore); this.extAfter = clone(extAfter);
    this.patch = partsAfter.length ? new PatchParts(partsBefore, partsAfter, label) : null;
  }
  do(store) { if (this.patch) this.patch.do(store); store.setExt(clone(this.extAfter)); }
  undo(store) { store.setExt(clone(this.extBefore)); if (this.patch) this.patch.undo(store); }
}
export function commitRules(ed, { rules, vars, parts = [] } = {}, label = 'Edit rule') {
  const store = ed.store; const lvl = store.getLevel();
  const extBefore = {}, extAfter = {};
  if (rules) { extBefore.rules = clone(lvl.ext?.rules || []); extAfter.rules = clone(rules); }
  if (vars) { extBefore.vars = clone(lvl.ext?.vars || {}); extAfter.vars = clone(vars); }
  const before = [], after = [];
  for (const { id, props } of parts) { const p = store.get(id); if (!p) continue; const b = xform(p); before.push({ id, patch: b }); after.push({ id, patch: { ...b, props: clone(props) } }); }
  const cmd = new RulesEdit(label, extBefore, extAfter, before, after);
  ed.history.push(cmd);
  rulesBus.emit('rulesChanged', { label });
  return cmd;
}
// Undo the given command when it is still the last thing done (Wire tool chip swaps replace their own step).
export function popIfTop(ed, cmd) {
  const h = ed?.history; if (!cmd || !h || h.undoStack[h.undoStack.length - 1] !== cmd) return false;
  h.undo(); h.redoStack.pop(); h.onChange?.(); return true;
}

// ------------------------------------------------------------------ part families (rules_vocab 6.2 / 6.3 / 9)
const LEGACY_MOVERS = new Set(['moving_platform', 'elevator', 'rotating_platform', 'ferris_wheel', 'signal_platform', 'spin_log', 'drum_platform', 'mech_carriage', 'swing_hammer', 'pendulum_axe', 'fire_bar', 'sweeper', 'wrecking_ball', 'piston', 'thwomper', 'saw']);
const BREAKABLE = /crate|barrel|clay_pot|vase|crumble_meadow|tinder_crate|cracked/;
const DOORISH = /(^|_)(door|gate|cage|chest|hatch|portcullis|drawbridge)(_|$)/;
const HAZARD_TAG = ['hazard', 'spike', 'spikes', 'laser', 'flame', 'saw', 'lava'];
export function partInfo(registry, part) {
  const def = registry?.getDef?.(part?.type) || null; const id = part?.type || ''; const cat = def?.category || ''; const tags = def?.tags || []; const pp = part?.props || {};
  const has = (t) => tags.includes(t);
  const sig = partSignals(part, def);
  const motion = pp.$motion && typeof pp.$motion === 'object' ? pp.$motion : null;
  const moves = !!motion || LEGACY_MOVERS.has(id);
  const moveRunning = motion ? !(motion.startOn === 'rule' || motion.startOn === 'touch' || motion.mode === 'onSignal') : LEGACY_MOVERS.has(id) && !(id === 'moving_platform' && pp.startOnStep);
  let kind = 'other', hold = 'once';
  if (id === 'trigger_zone' || (cat === 'logic' && def?.emits?.includes?.('enter'))) kind = 'zone';
  else if (id === 'cam_volume' || id === 'camera_mark') kind = 'camera';
  else if (id === 'checkpoint' || has('checkpoint')) kind = 'checkpoint';
  else if (id === 'goal_star' || id === 'bonus_star' || id === 'shard_goal') kind = 'goal';
  else if (id === 'logic_spawner' || id === 'wave_spawn_point') kind = 'spawner';
  else if (id === 'link_door' || id === 'progress_door' || id === 'hub_portal' || id === 'star_gate') kind = 'leveldoor';
  else if (id === 'entry_point' || id === 'teleporter' || id === 'warp_tube') kind = 'entrance';
  else if (cat === 'water' && (def?.accepts?.includes?.('waterLevel') || /^water/.test(id))) kind = 'water';
  else if (cat === 'enemies' && !id.startsWith('proj_') && id !== 'territory' && id !== 'formation') kind = 'enemy';
  else if (cat === 'characters') kind = 'npc';
  else if (SENDS_ON_CHANNEL.has(id) || sig.send.some((s) => s.key === 'out') || has('switch') || has('lever') || has('plate')) kind = 'switch';
  else if (BREAKABLE.test(id) || has('breakable') || has('destructible')) kind = 'breakable';
  else if (id === 'mystery_box' || id === 'item_box' || has('target')) kind = 'hittable';
  else if ((cat === 'items' || cat === 'powerups') && id !== 'start') kind = 'collectible';
  else if (DOORISH.test(id) || id === 'bridge' || id === 'locked_door' || id === 'padlock_door' || has('door') || has('gate')) kind = 'door';
  else if (id === 'logic_bulb' || id === 'logic_buzzer' || id === 'logic_display' || /lamp|light|bulb|beacon/.test(id) && sig.listen.length) kind = 'power';
  else if (cat === 'obstacles' || HAZARD_TAG.some(has)) kind = 'hazard';
  else if (cat === 'vehicles' || cat === 'mounts') kind = 'vehicle';
  else if (def?.colliders || def?.solid || cat === 'land' || cat === 'contraptions') kind = 'platform';
  if (kind === 'switch') {
    if (id === 'logic_pressure_plate') hold = pp.latch ? 'once' : 'hold';
    else if (id === 'logic_tripwire') hold = (pp.mode ?? 'pulse') === 'hold' ? 'hold' : 'once';
    else if (id === 'logic_player_zone') hold = (pp.mode ?? 'hold') === 'hold' ? 'hold' : (pp.mode === 'toggle' ? 'toggle' : 'once');
    else { const m = pp.mode ?? def?.props?.mode?.default ?? 'toggle'; hold = m === 'once' ? 'once' : m === 'timed' ? 'timed' : 'toggle'; }
  }
  return { def, kind, moves, moveRunning, hidden: !!pp.$hidden, label: def?.label || id, sig, hold };
}
const REWARD_TRIGGERS = new Set(['collectedAll', 'collectedN', 'collectedAny', 'defeatedAll', 'defeatedN', 'broken', 'objectiveDone', 'talkedTo', 'moverArrived', 'checkpoint', 'enter', 'timer', 'levelStart', 'gameFlag']);
export const isRewardTrigger = (on) => REWARD_TRIGGERS.has(on);

// ------------------------------------------------------------------ Wire tool defaults
const centreOf = (p) => ({ x: p.pos?.[0] || 0, y: p.pos?.[1] || 0, z: p.pos?.[2] || 0 });
function centroid(list) { const c = { x: 0, y: 0, z: 0 }; for (const p of list) { const q = centreOf(p); c.x += q.x; c.y += q.y; c.z += q.z; } const n = Math.max(1, list.length); c.x /= n; c.y /= n; c.z /= n; return c; }
const majority = (infos) => { const m = new Map(); for (const i of infos) m.set(i.kind, (m.get(i.kind) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'other'; };

// Name the set: reuse an explicit group that is exactly these parts, else make one ("Coins 1"). Zones use their name.
function nameFor(list, ctx, patches) {
  const { registry, parts } = ctx;
  if (list.length === 1) {
    const p = list[0], def = registry?.getDef?.(p.type);
    if (def?.nameIsGroup) {
      let nm = str(p.props?.name) || defLabel(registry, p.type);
      const clash = parts.some((q) => q !== p && (str(q.props?.name) === nm || partGroups(q).includes(nm)));
      if (clash || !str(p.props?.name)) { nm = uniqueName(nm === 'Zone' ? 'Zone 1' : nm, parts.filter((q) => q !== p), registry); patchProps(patches, p, { name: nm }); }
      return nm;
    }
  }
  const ids = new Set(list.map((p) => p.id));
  const groups = levelGroups(parts, registry);
  for (const g of groups.values()) if (g.kind === 'group' && g.parts.length === list.length && g.parts.every((p) => ids.has(p.id))) return g.name;
  const name = ctx.newNames?.shift?.() || newGroupName(list, registry, parts.concat(ctx.reserved || []));
  ctx.reserved = (ctx.reserved || []).concat([{ props: { $group: name } }]);
  for (const p of list) { const cur = partGroups(currentPart(patches, p)); patchProps(patches, p, { $group: cur.length ? [...cur, name] : name }); }
  return name;
}
const currentPart = (patches, p) => (patches.has(p.id) ? { ...p, props: patches.get(p.id) } : p);
function patchProps(patches, p, extra) { const cur = patches.get(p.id) || clone(p.props || {}); for (const [k, v] of Object.entries(extra)) { if (v === undefined) delete cur[k]; else cur[k] = v; } patches.set(p.id, cur); }

// The trigger for a cause set (rules_vocab 6.2). Returns {when, alts:[{label, when}], causeKind, private?}
function causeTrigger(list, infos, name, ctx, patches, any) {
  const kind = majority(infos), n = list.length, alts = [];
  const A = (label, when) => alts.push({ label, when });
  let when;
  switch (kind) {
    case 'collectible':
      if (n === 1) { when = { on: 'collectedAny', group: name }; }
      else if (any) { when = { on: 'collectedAny', group: name }; A('collects all of', { on: 'collectedAll', group: name }); A(`collects ${Math.ceil(n / 2)} of`, { on: 'collectedN', group: name, n: Math.ceil(n / 2) }); }
      else { when = { on: 'collectedAll', group: name }; A(`collects ${Math.ceil(n / 2)} of`, { on: 'collectedN', group: name, n: Math.ceil(n / 2) }); A('collects any of', { on: 'collectedAny', group: name }); }
      break;
    case 'goal': when = { on: n === 1 ? 'collectedAny' : 'collectedAll', group: name }; A('the goal is completed', { on: 'objectiveDone' }); break;
    case 'enemy':
      if (any) { when = { on: 'defeatedN', group: name, n: 1 }; A('all are defeated', { on: 'defeatedAll', group: name }); }
      else { when = { on: 'defeatedAll', group: name }; if (n > 1) A('1 of them is defeated', { on: 'defeatedN', group: name, n: 1 }); A(n > 1 ? 'any is hit' : 'is hit', { on: 'hit', group: name }); }
      break;
    case 'switch': {
      const p = list[0], info = infos[0];
      let ch = info.sig.send[0]?.ch || null; const key = info.sig.send[0]?.key || (SENDS_ON_CHANNEL.has(p.type) ? 'channel' : 'out');
      // a private signal when nobody else (outside this wire) sends or listens on the switch's letter
      const others = ch ? signalUsers(ctx.parts.filter((q) => !ctx.wireIds.has(q.id)), ctx.registry, ch) : { send: [], listen: [] };
      if (n === 1 && (!ch || !others.send.length && !others.listen.length)) { ch = '~' + name; patchProps(patches, p, { [key]: ch }); }
      when = { on: 'channelOn', channel: ch || 'A' };
      A('turns off', { on: 'channelOff', channel: ch || 'A' }); A('is stood on', { on: 'stoodOn', group: name });
      break;
    }
    case 'breakable': when = n > 1 && !any ? { on: 'broken', group: name, all: true } : { on: 'broken', group: name }; A('is hit', { on: 'hit', group: name }); if (n > 1) A(any ? 'all are broken' : 'any is broken', any ? { on: 'broken', group: name, all: true } : { on: 'broken', group: name }); break;
    case 'hittable': when = { on: 'hit', group: name }; A('is hit by a ground pound', { on: 'hit', group: name, by: 'pound' }); break;
    case 'zone': case 'water': case 'vehicle': when = { on: 'enter', zone: name }; A('leaves', { on: 'leave', zone: name }); if (kind === 'zone') A('an enemy enters', { on: 'enter', who: 'enemy', zone: name }); break;
    case 'npc': when = { on: 'talkedTo', group: name }; break;
    case 'checkpoint': when = { on: 'checkpoint', group: name }; A('reaches any checkpoint', { on: 'checkpoint' }); break;
    case 'door': { const ch = infos[0].sig.listen[0]?.ch; when = ch ? { on: 'channelOn', channel: ch } : { on: 'stoodOn', group: name }; A('is stood on', { on: 'stoodOn', group: name }); break; }
    default:
      if (infos.some((i) => i.moves)) { when = { on: 'moverArrived', group: name, at: 'end' }; A('arrives at the start', { on: 'moverArrived', group: name, at: 'start' }); A('is stood on', { on: 'stoodOn', group: name }); }
      else if (kind === 'platform' || kind === 'hazard') { when = { on: 'stoodOn', group: name }; A('is hit by a ground pound', { on: 'hit', group: name, by: 'pound' }); if (infos.some((i) => i.moves)) A('arrives at the end', { on: 'moverArrived', group: name, at: 'end' }); }
      else { when = { on: 'hit', group: name }; A('is stood on', { on: 'stoodOn', group: name }); }
  }
  if (kind !== 'switch' && infos.some((i) => i.moves) && when.on !== 'moverArrived') A('arrives at the end', { on: 'moverArrived', group: name, at: 'end' });
  return { when, alts, causeKind: kind, hold: kind === 'switch' ? infos[0].hold : 'once' };
}

// The action for an effect set given the trigger (rules_vocab 6.3, first match wins). Returns {act, alts, hide, note, pairDo}
function effectAction(list, infos, name, trig, ctx) {
  const kind = majority(infos), reward = isRewardTrigger(trig.on), sw = !reward, zone = trig.on === 'enter' || trig.on === 'leave';
  const alts = []; const A = (label, act, hide = false) => alts.push({ label, act, hide });
  const G = (d, extra = {}) => ({ do: d, group: name, ...extra });
  const p0 = list[0], i0 = infos[0];
  if (infos.every((i) => i.hidden)) { return { act: G('appear', { fx: 'poof' }), alts: [{ label: 'switch between there and gone', act: G('toggle') }], hide: false }; }
  if (infos.some((i) => i.moves)) {
    if (infos.some((i) => i.moves && !i.moveRunning)) { A('send it the other way', G('motionReverse')); A('stop it', G('motionStop')); return { act: G('motionStart'), alts, pairDo: 'motionReverse' }; }
    if (kind !== 'water') { A('send it the other way', G('motionReverse')); A('make it vanish', G('vanish')); return { act: G('motionStop'), alts, pairDo: 'motionStart' }; }
  }
  switch (kind) {
    case 'door': case 'leveldoor':
      if (zone && kind === 'door') { A('open it', G('open')); A('make it vanish', G('vanish')); return { act: G('close'), alts, pairDo: 'open' }; }
      A('close it', G('close')); A('make it vanish', G('vanish')); return { act: G('open'), alts, pairDo: 'close' };
    case 'water': {
      const marks = str(p0.props?.marks ?? '');
      if (marks) { A('drain it', G('waterLevel', { value: 'drain', seconds: 3 })); A('make it vanish', G('vanish')); return { act: G('waterLevel', { value: 'next', seconds: 3 }), alts }; }
      if (reward && trig.on !== 'defeatedAll' && trig.on !== 'broken' && trig.on !== 'talkedTo') { A('drain it', G('waterLevel', { value: 'drain', seconds: 3 })); A('make it vanish', G('vanish')); return { act: G('waterLevel', { value: '+2', seconds: 3 }), alts }; }
      A('raise it 2 m', G('waterLevel', { value: '+2', seconds: 3 })); A('make it vanish', G('vanish')); return { act: G('waterLevel', { value: 'drain', seconds: 3 }), alts };
    }
    case 'enemy':
      if (zone || trig.on === 'defeatedAll' || trig.on === 'defeatedN' || trig.on === 'broken' || trig.on === 'talkedTo') { A('make them vanish', G('vanish')); A('make them chase', G('setBehaviour', { value: 'chase' })); return { act: G('appear', { fx: 'poof' }), alts, hide: true, note: 'ambush' }; }
      A('make them chase', G('setBehaviour', { value: 'chase' })); A('hurt them', G('hurt', { value: 1 })); A('make them appear', G('appear', { fx: 'poof' }), true);
      return { act: G('vanish'), alts, pairDo: 'appear' };
    case 'spawner': { const t = p0.props?.spawnType ?? i0.def?.props?.spawnType?.default ?? 'coin'; return { act: { do: 'spawn', part: t, n: Math.max(1, +(p0.props?.count ?? 1) || 1), at: name }, alts: [{ label: 'flash its signal', act: { do: 'pulse', channel: i0.sig.listen[0]?.ch || 'A', value: 0.5 } }] }; }
    case 'npc': A('make them appear', G('appear', { fx: 'poof' }), true); A('start a battle', { do: 'startBattle', group: name, value: str(p0.props?.name) || name }); return { act: { do: 'say', who: name, text: 'Well done!' }, alts, focusText: true };
    case 'power': { const ch = i0.sig.listen[0]?.ch || 'A'; A('flash it', { do: 'pulse', channel: ch, value: 0.5 }); return { act: { do: 'setChannel', channel: ch, value: 'on' }, alts, pairDo: 'off' }; }
    case 'hazard': A('switch it between there and gone', G('toggle')); if (infos.some((i) => i.moves)) A('stop it moving', G('motionStop')); return { act: G('vanish'), alts, pairDo: 'appear' };
    case 'camera': return { act: G('cameraHint', { value: 2 }), alts: [{ label: 'play a cutscene', act: { do: 'playCutscene', value: '' } }] };
    case 'checkpoint': return { act: { do: 'checkpoint', at: name }, alts: [{ label: 'send the hero here', act: { do: 'teleport', who: 'hero', to: name } }] };
    case 'entrance': return { act: { do: 'teleport', who: 'hero', to: name }, alts: [{ label: 'make it appear', act: G('appear', { fx: 'poof' }), hide: true }] };
    case 'goal': case 'collectible': return { act: G('appear', { fx: 'poof' }), alts: [{ label: 'spawn a copy', act: { do: 'spawn', part: p0.type, n: 1, at: name } }, { label: 'make it vanish', act: G('vanish') }], hide: true, wantShow: kind === 'goal' };
    case 'zone': return { act: G('appear', { fx: 'instant' }), alts: [{ label: 'turn it off', act: G('vanish', { fx: 'instant' }) }], hide: true };
    case 'platform': default:
      if (reward || zone) { A('make it vanish', G('vanish')); A('switch between there and gone', G('toggle')); if (infos.some((i) => i.moves)) A('start it moving', G('motionStart')); return { act: G('appear', { fx: 'poof' }), alts, hide: true }; }
      A('make it appear', G('appear', { fx: 'poof' }), true); A('make it vanish', G('vanish')); return { act: G('toggle'), alts, pairDo: 'toggle' };
  }
}
const PAIR = { open: 'close', close: 'open', appear: 'vanish', vanish: 'appear', motionStart: 'motionReverse', motionStop: 'motionStart', toggle: 'toggle' };
// Hold / toggle switches: "...and when it turns off, close Gate" (rules_vocab 6.5). Returns the paired action or null.
function pairFor(act, hold, pairDo) {
  if (hold === 'once' || !act) return null;
  if (act.do === 'setChannel') return pairDo === 'off' ? { ...act, value: 'off' } : null;
  const d = PAIR[act.do]; if (!d) return null;
  const out = { ...act, do: d }; delete out.fx; if (d === 'appear') out.fx = 'poof'; delete out.show; return out;
}

// proposeWire({parts, registry, rules, causeIds, effectIds, any, drop, occluded}) -> proposal | {error}
//   proposal = { rule, pair (second rule for the off edge, or null), parts: Map(id -> props), notes:[{text, undo:Map}],
//                alts: [{label, kind:'trigger'|'action', rule, pair, parts}], causeName, effectName, causeKind, effectKind, self }
// effectIds empty -> a "world" action at drop ([x,y,z]): a caption, music, weather, win, give, spawn here.
export function proposeWire(o) {
  const { parts = [], registry, rules = [], any = false, drop = null, occluded = false } = o;
  const byId = new Map(parts.map((p) => [p.id, p]));
  const cause = (o.causeIds || []).map((id) => byId.get(id)).filter(Boolean);
  const effect = (o.effectIds || []).map((id) => byId.get(id)).filter(Boolean);
  if (!cause.length) return { error: 'Start the wire on a part (or a group of parts).' };
  const self = effect.length > 0 && effect.every((p) => cause.includes(p));
  const ctx = { registry, parts, wireIds: new Set([...cause, ...effect].map((p) => p.id)), newNames: o.newNames ? [...o.newNames] : null };
  const patches = new Map();
  const cInfos = cause.map((p) => partInfo(registry, p));
  const causeName = nameFor(cause, ctx, patches);
  const trig = causeTrigger(cause, cInfos, causeName, ctx, patches, any);
  const id = o.ruleId || nextRuleId(rules), color = o.color || pickColour(rules);
  const mk = (when, then, extra = {}) => ({ id, name: '', color, when: clone(when), then: [clone(then)], once: defaultOnce(when.on), ...extra });
  const dist = (() => { if (!effect.length) return 0; const a = centroid(cause), b = centroid(effect); return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); })();
  const autoShow = dist > 25 || occluded;
  let eff;
  let effectName = null, eInfos = [];
  if (!effect.length) {
    const at = Array.isArray(drop) ? drop.map((v) => Math.round(v * 100) / 100) : null;
    eff = { act: { do: 'say', text: 'Well done!' }, alts: [
      { label: 'win the level', act: { do: 'win' } }, { label: 'give a star', act: { do: 'give', value: 'star', n: 1 } },
      { label: 'change the music', act: { do: 'music', value: 'disco' } }, { label: 'make it rain', act: { do: 'weather', value: 'rain' } },
      ...(at ? [{ label: 'spawn a coin here', act: { do: 'spawn', part: 'coin', n: 3, at } }] : []), { label: 'shake the screen', act: { do: 'shake', value: 'lot' } },
    ], focusText: true };
  } else if (self) {
    effectName = causeName; eInfos = cInfos;
    const moving = cInfos.some((i) => i.moves);
    if (moving && trig.when.on === 'moverArrived') eff = { act: { do: 'motionReverse', group: causeName, delay: 2 }, alts: [{ label: 'stop it', act: { do: 'motionStop', group: causeName } }] };
    else if (moving) eff = { act: { do: 'motionStart', group: causeName }, alts: [{ label: 'send it the other way', act: { do: 'motionReverse', group: causeName } }] };
    else if (cause.length > 1) eff = { act: { do: 'vanish', group: '@self', delay: 0.6, for: 4 }, alts: [{ label: 'make all of them vanish', act: { do: 'vanish', group: causeName, for: 4 } }] };
    else eff = { act: { do: 'vanish', group: causeName, delay: 0.6, for: 4 }, alts: [{ label: 'switch between there and gone', act: { do: 'toggle', group: causeName } }] };
  } else {
    eInfos = effect.map((p) => partInfo(registry, p));
    effectName = nameFor(effect, ctx, patches);
    eff = effectAction(effect, eInfos, effectName, trig.when, ctx);
  }
  const baseParts = new Map([...patches].map(([k, v]) => [k, clone(v)]));
  const build = (when, act, hide) => {
    const pp = new Map([...baseParts].map(([k, v]) => [k, clone(v)]));
    const a = clone(act);
    if ((autoShow || eff.wantShow) && effect.length && !self && ['appear', 'open', 'motionStart', 'waterLevel', 'drain', 'vanish', 'toggle'].includes(a.do)) a.show = true;
    if (hide) for (const p of effect) patchProps(pp, currentPart(pp, p), { $hidden: true });
    const rule = mk(when, a);
    if (eff.wantShow && a.do === 'appear') rule.then[0].show = true;
    let pair = null;
    const pa = trig.when.on === 'channelOn' ? pairFor(a, trig.hold, eff.pairDo) : null;
    if (pa && !hide) pair = { id: id + 'b', name: '', color, pairOf: id, when: { ...clone(when), on: 'channelOff' }, then: [pa], once: false };
    return { rule, pair, parts: pp };
  };
  const main = build(trig.when, eff.act, !!eff.hide);
  const notes = [];
  const hidden = effect.filter((p) => main.parts.get(p.id)?.$hidden && !p.props?.$hidden);
  if (hidden.length) notes.push({ kind: 'hidden', text: `${effectName} now starts hidden`, ids: hidden.map((p) => p.id) });
  const priv = cause.find((p) => { const a = main.parts.get(p.id); return a && Object.entries(a).some(([k, v]) => isPrivateSignal(v) && p.props?.[k] !== v); });
  if (priv) notes.push({ kind: 'signal', text: `${causeName} got its own signal`, ids: [priv.id] });
  if (eff.note === 'ambush') notes.push({ kind: 'tip', text: 'Ambush: they pop in when the hero arrives' });
  if (trig.when.on === 'enter' && eff.act.do === 'close') notes.push({ kind: 'tip', text: 'Arena lock-in: wire the enemies to the door to open it again' });
  const alts = [];
  for (const t of trig.alts) { const b = build(t.when, eff.act, !!eff.hide && isRewardTrigger(t.when.on)); alts.push({ kind: 'trigger', label: t.label, ...b }); }
  for (const a of eff.alts || []) { const b = build(trig.when, a.act, !!a.hide); alts.push({ kind: 'action', label: a.label, ...b }); }
  return { ...main, notes, alts, causeName, effectName, causeKind: trig.causeKind, effectKind: effect.length ? majority(eInfos) : 'world', self, focusText: !!eff.focusText, dist };
}

// ------------------------------------------------------------------ editor attach (browser)
export function editorOf() { return viewState.ed || globalThis.app?.editor || null; }
export function openRuleCard(id, opts = {}) {
  const ed = editorOf(); if (!ed) return;
  try { ed.ui?.openPanel?.('rules'); } catch (e) {}
  rulesBus.emit('openRule', id, opts);
}
// The editor attaches natively (Editor constructor: attachEditor(ed, {native: true}); update() calls view.frame(dt),
// onSelectionChanged() calls view.selectionChanged(), deactivate() calls view.hideDom()). ensureAttached() covers editors built
// without that (tests, older hosts): it wraps the instance once.
export function ensureAttached() {
  if (viewState.view || typeof window === 'undefined' || !globalThis.document?.createElement || globalThis.document.__qaStub) return;
  const ed = globalThis.app?.editor; if (ed) attachEditor(ed);
}
export function attachEditor(ed, { native = false } = {}) {
  if (!ed || ed.__rulesView) return ed?.__rulesView;
  viewState.ed = ed;
  const view = (ed.__rulesView = viewState.view = new WireView(ed));
  if (!native) {
    const up = ed.update; ed.update = function (dt) { up.call(this, dt); try { view.frame(dt); } catch (e) { console.warn('[rules] wire view', e); } };
    const sel = ed.onSelectionChanged; ed.onSelectionChanged = function (...a) { const r = sel.apply(this, a); view.selectionChanged(); return r; };
    const de = ed.deactivate; ed.deactivate = function (...a) { const r = de.apply(this, a); view.hideDom(); return r; };
  }
  for (const ev of ['changed', 'added', 'removed', 'reset', 'ext']) ed.store.on(ev, () => { view.dirty(); rulesBus.emit('store', ev); });
  rulesBus.on('rulesChanged', () => view.dirty());
  return view;
}

// ------------------------------------------------------------------ WireView
const CSS = `
.tbw-layer{position:absolute;inset:0;pointer-events:none;z-index:14;overflow:hidden}
.tbw-tag{position:absolute;left:0;top:0;pointer-events:auto;cursor:pointer;max-width:190px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  background:#fff;color:#2a3252;font:800 11.5px/1 var(--font,system-ui);padding:5px 9px 5px 8px;border-radius:999px;border-left:4px solid var(--c);
  box-shadow:0 2px 0 rgba(42,50,82,.16),0 4px 14px rgba(20,30,60,.16);transition:transform .12s,box-shadow .12s;transform-origin:50% 50%}
.tbw-tag:hover,.tbw-tag.hot{box-shadow:0 0 0 2.5px var(--c),0 6px 18px rgba(20,30,60,.25);z-index:2}
.tbw-tag.off{opacity:.55;text-decoration:line-through}
.tbw-tag.bad{border-left-color:#ff5a5a;color:#c12f3a}
.tbw-badge{position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;font:900 12px/1 var(--font,system-ui);color:#fff;background:var(--c);
  padding:5px 10px;border-radius:10px;box-shadow:0 2px 0 rgba(0,0,0,.18),0 0 0 2px #fff;text-shadow:0 1px 0 rgba(0,0,0,.25)}
.tbw-badge small{font:800 11px/1 var(--font,system-ui);opacity:.9;margin-left:5px}
.tbw-badge::after{content:'';position:absolute;left:50%;bottom:-5px;margin-left:-5px;border:5px solid transparent;border-bottom:0;border-top-color:var(--c)}
`;
function injectCss() { const d = globalThis.document; if (!d || d.getElementById('tbw-css')) return; const s = d.createElement('style'); s.id = 'tbw-css'; s.textContent = CSS; d.head.appendChild(s); }
const MAX_DOTS = 600;
export class WireView {
  constructor(ed) {
    this.ed = ed; this._dirty = true; this.t = 0; this.wires = []; this.tags = []; this.badges = []; this.pulses = new Map(); this.hotWire = null;
    this.group = new THREE.Group(); this.group.name = 'rules-wires'; this.group.renderOrder = 990;
    (ed.scene3d?.overlay || ed.root).add(this.group);
    const sph = new THREE.SphereGeometry(0.11, 10, 8);
    this.dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
    this.dots = new THREE.InstancedMesh(sph, this.dotMat, MAX_DOTS); this.dots.count = 0; this.dots.renderOrder = 993; this.dots.frustumCulled = false;
    this.dots.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DOTS * 3), 3);
    this.group.add(this.dots);
    this.statics = new THREE.Group(); this.group.add(this.statics);
    this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._c = new THREE.Color();
    injectCss();
    this.layer = globalThis.document.createElement('div'); this.layer.className = 'tbw-layer';
    (ed.ui?.root || globalThis.document.body).appendChild(this.layer);
    this.ray = new THREE.Raycaster(); this.ray.params.Line = { threshold: 0.2 };
    // hover / click on a wire in the 3D view (capture phase, before the editor's own picking)
    const canvas = ed.canvas;
    this._onMove = (e) => { if (!this.ed.active || e.target !== canvas || e.buttons) { if (this.hotWire && !e.buttons) this.setHot(null); return; } this.setHot(this.pickWire(e)); };
    this._onDown = (e) => {
      if (!this.ed.active || e.target !== canvas || e.button !== 0 || !this.hotWire || this.ed.tool === 'wire' && this.ed.ptr) return;
      const w = this.hotWire; e.stopImmediatePropagation(); e.preventDefault(); openRuleCard(w.rule.id, { flash: true });
    };
    globalThis.addEventListener('pointermove', this._onMove, { passive: true });
    globalThis.addEventListener('pointerdown', this._onDown, true);
  }
  dirty() { this._dirty = true; }
  selectionChanged() { this._dirty = true; rulesBus.emit('selection'); }
  hideDom() { this.layer.style.display = 'none'; }
  pulse(ruleId, sec = 1.4) { this.pulses.set(ruleId, sec); this._dirty = true; }
  setHot(w) { if (this.hotWire === w) return; this.hotWire = w; this.ed.canvas.style.cursor = w ? 'pointer' : ''; setHoverRule(w ? w.rule.id : null); }
  pickWire(e) {
    if (!this.wires.length) return null;
    const r = this.ed.canvas.getBoundingClientRect(); const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.ed.camera);
    const hits = this.ray.intersectObjects(this.wires.map((w) => w.tube).filter(Boolean), false);
    if (!hits.length) return null; return this.wires.find((w) => w.tube === hits[0].object) || null;
  }
  // which rules to draw: everything (Wire tool / show-all), else rules touching the selection, plus a hovered card's rule
  _wanted(rules, parts, reg) {
    const ed = this.ed; const all = viewState.showAll || ed.tool === 'wire';
    if (all) return rules.slice();
    const sel = ed.selectedParts ? ed.selectedParts() : [];
    const list = sel.length ? rulesTouching(rules, sel, parts, reg) : [];
    const hov = viewState.hoverRule && rules.find((r) => r.id === viewState.hoverRule);
    if (hov && !list.includes(hov)) list.push(hov);
    for (const id of this.pulses.keys()) { const r = rules.find((x) => x.id === id); if (r && !list.includes(r)) list.push(r); }
    return list;
  }
  _clear() {
    for (const c of [...this.statics.children]) { this.statics.remove(c); c.traverse?.((o) => { o.geometry?.dispose?.(); if (o.material && !o.material.__shared) o.material.dispose?.(); }); }
    this.wires = []; for (const t of this.tags) t.el.remove(); this.tags = []; for (const b of this.badges) b.el.remove(); this.badges = [];
  }
  _hub(list) { const sc = this.ed.scene3d; const b = new THREE.Box3(); for (const p of list) { const e = sc.entries.get(p.id); if (e) b.union(sc.boxFor(e)); else b.expandByPoint(new THREE.Vector3(...p.pos)); } if (b.isEmpty()) return null; const c = new THREE.Vector3(); b.getCenter(c); c.y = b.max.y + 0.6; return { c, box: b }; }
  _top(p) { const e = this.ed.scene3d.entries.get(p.id); if (!e) return new THREE.Vector3(...p.pos); const b = this.ed.scene3d.boxFor(e); return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y + 0.15, (b.min.z + b.max.z) / 2); }
  rebuild() {
    this._dirty = false; this._clear();
    const ed = this.ed; if (!ed.active) return;
    const store = ed.store, reg = ed.registry, parts = store.parts;
    const rules = levelRules(store);
    const want = this._wanted(rules, parts, reg);
    const hotId = viewState.hoverRule;
    const seenGhost = new Set();
    rules.forEach((r, i) => {
      if (!want.includes(r) || r.pairOf) return;
      const col = new THREE.Color(ruleColour(r, i)), off = r.enabled === false;
      const refs = ruleRefs(r).concat(rules.filter((q) => q.pairOf === r.id).flatMap((q) => ruleRefs(q).filter((x) => x.role === 'effect')));
      const ends = (role) => {
        const out = [];
        for (const x of refs.filter((y) => y.role === role)) {
          let list;
          if (x.kind === 'signal') { const u = signalUsers(parts, reg, x.ref); list = role === 'cause' ? u.send : u.listen; }
          else if (SELF_REFS.has(x.ref)) list = partsOfRef(parts, reg, r.when?.group);
          else list = partsOfRef(parts, reg, x.ref);
          if (list.length) out.push({ ref: x.ref, list: list.slice(0, 200) });
        }
        return out;
      };
      const causes = ends('cause'), effects = ends('effect'), conds = ends('cond');
      const hot = hotId === r.id || this.pulses.has(r.id);
      const bad = brokenRefs(r, parts, reg).length > 0;
      let tagPos = null;
      const drawSpokes = (hub, list) => {
        if (list.length < 2) return;
        const pts = []; for (const p of list) { const t = this._top(p); pts.push(t, hub); }
        const g = new THREE.BufferGeometry().setFromPoints(pts);
        const m = new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: off ? 0.25 : hot ? 0.9 : 0.55, depthTest: false, depthWrite: false });
        const l = new THREE.LineSegments(g, m); l.renderOrder = 991; this.statics.add(l);
      };
      const ghost = (list) => { for (const p of list) if (p.props?.$hidden && !seenGhost.has(p.id)) { seenGhost.add(p.id); this._ghost(p, col); } };
      const hubs = (arr) => arr.map((e) => { const h = this._hub(e.list); if (h) { if (e.list.length > 1) { h.c.y += 0.6; drawSpokes(h.c, e.list); } else h.c.copy(this._top(e.list[0])); } return h && { ...h, e }; }).filter(Boolean);
      const cH = hubs(causes), eH = hubs(effects), kH = hubs(conds);
      for (const e of effects) ghost(e.list);
      if (!cH.length && eH.length) { // time / level-start triggers: a short stub arrow dropping onto the effect
        for (const h of eH) { const a = h.c.clone().add(new THREE.Vector3(0, 3.2, 0)); this._wire(r, col, a, h.c, { off, hot, stub: true }); tagPos ||= a.clone().lerp(h.c, 0.4); }
      }
      for (const a of cH) for (const b of eH) { const w = this._wire(r, col, a.c, b.c, { off, hot, self: a.c.distanceTo(b.c) < 0.4 }); tagPos ||= w.mid; }
      if (cH.length && !eH.length) { const a = cH[0].c; const w = this._wire(r, col, a, a.clone().add(new THREE.Vector3(0, 2.6, 0)), { off, hot, stub: true, up: true }); tagPos ||= w.mid; }
      for (const k of kH) for (const b of (eH.length ? eH : cH)) this._dashed(k.c, b.c, col, off);
      if (tagPos && (want.length <= 40 || hot)) this._tag(r, i, tagPos, { off, bad, hot });
    });
    // legacy channel links for the selection (thin grey lines between senders and listeners of the same letter)
    const sel = ed.selectedParts ? ed.selectedParts() : [];
    if (sel.length && sel.length <= 40) {
      const chans = new Set(); for (const p of sel) { const s = partSignals(p, reg.getDef(p.type)); for (const x of [...s.send, ...s.listen]) if (!isPrivateSignal(x.ch)) chans.add(x.ch); }
      for (const ch of chans) { const u = signalUsers(parts, reg, ch); for (const s of u.send.slice(0, 20)) for (const l of u.listen.slice(0, 20)) if (s !== l) this._dashed(this._top(s), this._top(l), new THREE.Color(0x8f97b8), false, 0.55); }
    }
    // (count badges for the selected group: the Shell already labels it in the view; the pickers carry the counts)
  }
  _wire(rule, col, a, b, o = {}) {
    let curve;
    if (o.self) { const r = 1.6; curve = new THREE.CubicBezierCurve3(a.clone(), a.clone().add(new THREE.Vector3(-r * 1.6, r * 2.2, 0)), a.clone().add(new THREE.Vector3(r * 1.6, r * 2.2, 0)), b.clone().add(new THREE.Vector3(0.05, 0, 0))); }
    else { const d = a.distanceTo(b); const mid = a.clone().lerp(b, 0.5); mid.y += o.stub ? 0.3 : Math.min(14, 0.22 * d + 1.2); curve = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone()); }
    const len = Math.max(0.5, curve.getLength());
    const rad = o.hot ? 0.1 : 0.065;
    const geo = new THREE.TubeGeometry(curve, Math.max(8, Math.min(64, Math.round(len * 2))), rad, 6, false);
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o.off ? 0.3 : 0.95, depthTest: false, depthWrite: false });
    const tube = new THREE.Mesh(geo, mat); tube.renderOrder = 992; this.statics.add(tube);
    const og = new THREE.TubeGeometry(curve, Math.max(8, Math.min(64, Math.round(len * 2))), rad + 0.045, 6, false);
    const om = new THREE.MeshBasicMaterial({ color: 0x1d2340, transparent: true, opacity: o.off ? 0.08 : 0.28, depthTest: false, depthWrite: false });
    const outline = new THREE.Mesh(og, om); outline.renderOrder = 991; outline.raycast = () => {}; this.statics.add(outline);
    if (!o.up) { // arrow head at the effect end
      const tip = curve.getPoint(1), tan = curve.getTangent(0.97).normalize();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(o.hot ? 0.3 : 0.24, 0.62, 12), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o.off ? 0.35 : 1, depthTest: false, depthWrite: false }));
      cone.position.copy(tip).addScaledVector(tan, -0.3); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan); cone.renderOrder = 993; cone.raycast = () => {}; this.statics.add(cone);
    }
    const w = { rule, curve, len, col, tube, off: !!o.off, mid: curve.getPoint(0.5) };
    this.wires.push(w); return w;
  }
  _dashed(a, b, col, off, op = 0.7) {
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    const m = new THREE.LineDashedMaterial({ color: col, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: off ? 0.2 : op, depthTest: false, depthWrite: false });
    const l = new THREE.Line(g, m); l.computeLineDistances(); l.renderOrder = 991; this.statics.add(l);
  }
  _ghost(p, col) {
    const e = this.ed.scene3d.entries.get(p.id); if (!e) return;
    const b = this.ed.scene3d.boxFor(e).clone().expandByScalar(0.08);
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z));
    const m = new THREE.LineDashedMaterial({ color: col, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
    const l = new THREE.LineSegments(geo, m); l.computeLineDistances(); b.getCenter(l.position); l.renderOrder = 992; this.statics.add(l);
  }
  _tag(rule, i, pos, o) {
    const el = globalThis.document.createElement('div'); el.className = 'tbw-tag' + (o.off ? ' off' : '') + (o.bad ? ' bad' : '') + (o.hot ? ' hot' : '');
    el.style.setProperty('--c', ruleColour(rule, i)); el.textContent = ruleTitle(rule); el.title = ruleSentence(rule);
    el.addEventListener('pointerenter', () => setHoverRule(rule.id)); el.addEventListener('pointerleave', () => { if (viewState.hoverRule === rule.id) setHoverRule(null); });
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); openRuleCard(rule.id, { flash: true }); });
    this.layer.appendChild(el); this.tags.push({ el, pos: pos.clone(), id: rule.id });
  }
  frame(dt) {
    const ed = this.ed;
    if (!ed.active) { this.group.visible = false; this.layer.style.display = 'none'; return; }
    this.layer.style.display = '';
    this.group.visible = true;
    for (const [k, s] of this.pulses) { const n = s - dt; if (n <= 0) { this.pulses.delete(k); this._dirty = true; } else this.pulses.set(k, n); }
    if (this._dirty) this.rebuild();
    this.t += dt;
    // travelling dots (direction of cause)
    let n = 0;
    for (const w of this.wires) {
      if (w.off) continue;
      const fast = this.pulses.has(w.rule.id), k = Math.max(2, Math.min(9, Math.round(w.len / 3.2)));
      const sp = (fast ? 7 : 2.4) / w.len;
      for (let j = 0; j < k && n < MAX_DOTS; j++) {
        const t = (this.t * sp + j / k) % 1; w.curve.getPoint(t, this._v);
        const s = fast ? 1.5 : 1; this._m.makeScale(s, s, s).setPosition(this._v); this.dots.setMatrixAt(n, this._m);
        this._c.copy(w.col).lerp(new THREE.Color(0xffffff), 0.45); this.dots.setColorAt(n, this._c); n++;
      }
    }
    this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true; if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
    // DOM tags / badges follow the camera
    const cam = ed.camera, r = ed.canvas.getBoundingClientRect(), lr = this.layer.getBoundingClientRect();
    const boxes = [];
    const place = (el, pos, dy = 0) => {
      this._v.copy(pos).project(cam);
      if (this._v.z > 1 || Math.abs(this._v.x) > 1.2 || Math.abs(this._v.y) > 1.2) { el.style.display = 'none'; return; }
      el.style.display = '';
      const w = el.offsetWidth, hh = el.offsetHeight;
      let x = r.left - lr.left + ((this._v.x + 1) / 2) * r.width - w / 2, y = r.top - lr.top + ((1 - this._v.y) / 2) * r.height + dy - hh / 2;
      // tags never sit on top of each other: step down (then up) until clear of the ones already placed
      const hit = (yy) => boxes.some((b) => x < b.x + b.w + 4 && x + w + 4 > b.x && yy < b.y + b.h + 3 && yy + hh + 3 > b.y);
      if (hit(y)) { for (let k = 1; k < 12; k++) { const d = k * (hh + 4) * (k % 2 ? 1 : -1) * Math.ceil(k / 2) / k; if (!hit(y + d)) { y += d; break; } } }
      boxes.push({ x, y, w, h: hh });
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    };
    for (const t of this.tags) place(t.el, t.pos);
    for (const b of this.badges) place(b.el, b.pos, -14);
  }
  // test-fire preview in the editor: the targets of the rule's THEN pop / shrink / wobble in place
  preview(rule) {
    const ed = this.ed, sc = ed.scene3d, parts = ed.store.parts, reg = ed.registry; this.pulse(rule.id, 1.8);
    const acts = (rule.then || []).slice(0, 8); const said = [];
    for (const a of acts) {
      const ref = a.group ?? a.target ?? (a.do === 'teleport' ? a.to : null) ?? (a.do === 'say' ? a.who : null);
      const list = ref == null ? [] : SELF_REFS.has(ref) ? partsOfRef(parts, reg, rule.when?.group) : partsOfRef(parts, reg, ref);
      const delay = Math.max(0, +a.delay || 0) * 1000;
      const run = () => {
        for (const p of list.slice(0, 80)) {
          const e = sc.entries.get(p.id); if (!e) continue;
          if (a.do === 'appear') sc.popIn(p.id, 0);
          else if (a.do === 'vanish' || a.do === 'toggle' || a.do === 'open' || a.do === 'close') wobble(e, a.do === 'open' ? 'open' : 'shrink');
          else wobble(e, 'bob');
        }
        if (a.do === 'say' || a.do === 'toast' || a.do === 'objective') said.push(String(a.text || '…'));
      };
      if (delay) setTimeout(run, Math.min(delay, 4000)); else run();
    }
    return said;
  }
}
// tiny editor-side animations for test-fire (restored exactly afterwards)
function wobble(e, kind) {
  const H = e.holder; if (!H || H.__tbw) return; H.__tbw = true;
  const base = H.scale.clone(), y = H.position.y; const t0 = performance.now(); const dur = kind === 'shrink' ? 1300 : 700;
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / dur);
    if (kind === 'shrink') { const f = k < 0.25 ? 1 - k / 0.25 * 0.92 : k < 0.75 ? 0.08 : 0.08 + (k - 0.75) / 0.25 * 0.92; H.scale.set(base.x * f, base.y * f, base.z * f); }
    else if (kind === 'open') { H.position.y = y + Math.sin(k * Math.PI) * 1.2; }
    else { const f = 1 + Math.sin(k * Math.PI * 3) * 0.12 * (1 - k); H.scale.set(base.x * f, base.y / f, base.z * f); }
    H.updateMatrix(); H.updateMatrixWorld(true);
    if (k < 1) requestAnimationFrame(step); else { H.scale.copy(base); H.position.y = y; H.updateMatrix(); H.updateMatrixWorld(true); H.__tbw = false; }
  };
  requestAnimationFrame(step);
}
