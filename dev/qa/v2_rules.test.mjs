// V2-05 Rules and wires: headless checks for the Rules panel vocabulary, the Wire tool's default proposals, the 30 recipes,
// one-step undo of rule edits, and the "collect all 6 coins -> platform poofs in" two-action flow running in the real World.
// Run: node dev/qa/v2_rules.test.mjs
import { level, world, step, R, members, collectAll, visible, standOn, runner, log } from './v1_rules_lib.mjs';
import { E } from './v1_rules_lib.mjs';
import { ALL_TRIGGERS, ALL_ACTIONS } from '../../src/logic/vocab.js';
import { syncKitVocab, TRIGGER_UI, ACTION_UI, COND_UI, RECIPES, buildRecipe } from '../../src/editor/panels/rulesPanel.js';
import { proposeWire, commitRules, popIfTop, levelGroups, ruleRefs, brokenRefs, rulesTouching } from '../../src/editor/rulesView.js';
import { createRulesDebug } from '../../src/ui/hud/rulesDebug.js';
import { LevelStore } from '../../src/core/LevelStore.js';
import { History } from '../../src/editor/History.js';
import '../../src/editor/tools/wireTool.js'; // the editor (Editor.js) loads the Wire tool; the play overlay no longer side-loads it
import { listTools } from '../../src/editor/tools/registry.js';
import { listPanels } from '../../src/editor/panels/registry.js';

const T = runner('V2-05 rules and wires');
const registry = E.registry;
const P = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props });

// ---------------------------------------------------------------- 1. every trigger / action has a sentence card
{
  syncKitVocab(); // lazy kit registrations can arrive after the panel module
  const missT = ALL_TRIGGERS.filter((t) => !TRIGGER_UI[t]);
  const missA = ALL_ACTIONS.filter((a) => !ACTION_UI[a]);
  T.ok(missT.length === 0, `every trigger has a card sentence (${ALL_TRIGGERS.length})`, missT.join(','));
  T.ok(missA.length === 0, `every action has a card sentence (${ALL_ACTIONS.length})`, missA.join(','));
  T.ok(Object.keys(COND_UI).length >= 10, 'condition sentences', String(Object.keys(COND_UI).length));
  const tools = (listTools?.() || []).map((t) => t.id), panels = (listPanels?.() || []).map((p) => p.id);
  T.ok(tools.includes('wire'), 'Wire tool registered', tools.join(','));
  T.ok(panels.includes('rules'), 'Rules panel registered', panels.join(','));
}

// ---------------------------------------------------------------- 2. Wire defaults (rules_vocab 6.2 / 6.3)
const base = [];
for (let i = 0; i < 6; i++) base.push(P('c' + i, 'coin', [i * 2, 1, 0]));
base.push(P('pl', 'block', [0, 1, 10], {}, [3, 1, 3]));
base.push(P('sw', 'switch', [5, 0, 5], { channel: 'A' }));
base.push(P('dr', 'door', [9, 0, 5], { channel: 'A' }));
base.push(P('z', 'trigger_zone', [0, 0, -10], { name: 'Zone' }));
base.push(P('en', 'enemy_walker', [3, 0, -10]));
base.push(P('pp', 'logic_pressure_plate', [3, 0, -15], { out: 'B' }));
const wire = (causeIds, effectIds, o = {}) => proposeWire({ parts: base, registry, rules: [], causeIds, effectIds, ...o });
{
  const p = wire(['c0', 'c1', 'c2', 'c3', 'c4', 'c5'], ['pl']);
  T.ok(p.rule?.when.on === 'collectedAll' && p.rule.then[0].do === 'appear' && p.rule.then[0].fx === 'poof', 'coins -> block = collects all, appear with poof');
  T.ok(p.parts.get('pl')?.$hidden === true && p.notes.some((n) => n.kind === 'hidden'), 'target starts hidden, with an undo note');
  T.ok(p.alts.length >= 3, 'alternative chips offered', p.alts.map((a) => a.label).join(' | '));
  T.ok([...p.parts.values()].filter((x) => x.$group === p.rule.when.group).length === 6, 'six coins grouped under one name', p.rule.when.group);
  const s = wire(['sw'], ['dr']);
  T.ok(s.rule.when.on === 'channelOn' && s.rule.then[0].do === 'open' && s.pair?.when.on === 'channelOff' && s.pair.then[0].do === 'close', 'switch -> door = on opens, off closes');
  T.ok(s.parts.get('sw')?.channel?.startsWith('~'), 'switch gets a private signal (no colour-matching)');
  const z = wire(['z'], ['en']);
  T.ok(z.rule.when.on === 'enter' && z.rule.then[0].do === 'appear' && z.parts.get('en')?.$hidden, 'zone -> enemy = ambush (enemy starts hidden)');
  const k = wire(['en'], ['dr']);
  T.ok(k.rule.when.on === 'defeatedAll' && k.rule.then[0].do === 'open' && k.rule.once === true, 'enemy -> door = defeated, open, once');
  const self = wire(['pl'], ['pl']);
  T.ok(self.rule.when.on === 'stoodOn' && self.rule.then[0].do === 'vanish' && self.rule.then[0].for > 0, 'self-wire on a block = crumble and return');
  const far = proposeWire({ parts: [...base, P('far', 'block', [80, 1, 80])], registry, rules: [], causeIds: ['sw'], effectIds: ['far'] });
  T.ok(far.rule.then[0].show === true, 'far-away target gets "show it" automatically');
  const occ = wire(['c0'], ['pl'], { occluded: true });
  T.ok(occ.rule.then[0].show === true, 'hidden-from-view target gets "show it"');
  const drop = wire(['c0'], [], { drop: [1, 2, 3] });
  T.ok(drop.rule && drop.alts.length >= 3, 'drop on empty space offers world actions', drop.alts.map((a) => a.label).join(' | '));
}

// ---------------------------------------------------------------- 3. the two-action flow plays: collect 6 coins -> platform poofs in
{
  const parts = [];
  for (let i = 0; i < 6; i++) parts.push(P('c' + i, 'coin', [3 + i * 2, 1, 0]));
  parts.push(P('pl', 'block', [0, 0, 12], {}, [4, 0.5, 3]));
  const p = proposeWire({ parts, registry, rules: [], causeIds: parts.slice(0, 6).map((q) => q.id), effectIds: ['pl'] });
  for (const q of parts) if (p.parts.has(q.id)) q.props = p.parts.get(q.id);
  const w = world(level(parts, [p.rule]));
  step(w, 0.3);
  const g = p.rule.then[0].group, cg = p.rule.when.group;
  const plat = members(w, g)?.[0];
  T.ok(members(w, cg)?.length === 6, 'six coins in the group in play');
  T.ok(plat && !visible(plat), 'platform hidden at start');
  collectAll(w, cg);
  T.ok(visible(members(w, g)?.[0]), 'platform appears after the 6th coin');
  T.ok(R(w).debugLog.some((r) => r.kind === 'fired'), 'debug log recorded the rule firing');
  T.ok(w._errs.length === 0, 'no errors in play', w._errs.slice(0, 2).join(' / '));
  w.dispose?.();
}

// ---------------------------------------------------------------- 4. switch wire plays: door opens then closes
{
  const parts = [P('sw', 'switch', [3, 0, 0], { channel: 'A' }), P('dr', 'door', [9, 0, 0], { channel: 'A' })];
  const p = proposeWire({ parts, registry, rules: [], causeIds: ['sw'], effectIds: ['dr'] });
  for (const q of parts) if (p.parts.has(q.id)) q.props = p.parts.get(q.id);
  const w = world(level(parts, [p.rule, p.pair]));
  step(w, 0.2);
  const res = R(w).compile([p.rule, p.pair]);
  T.ok(res.ok !== false && res.errors.length === 0 && res.warnings.length === 0, 'switch -> door rules compile clean', [...res.errors, ...res.warnings].join(' / '));
  w.dispose?.();
}

// ---------------------------------------------------------------- 5. all 30 recipes build and compile clean
{
  T.ok(RECIPES.length === 30, '30 recipes', String(RECIPES.length));
  let clean = 0; const bad = [];
  for (const rc of RECIPES) {
    const out = buildRecipe(rc, { rules: [], parts: [], registry, at: [0, 0, 0] });
    const parts = out.parts.map((q, i) => ({ id: 'r' + i, ...q }));
    let w;
    try {
      w = world(level(parts, out.rules, { vars: out.vars || {} }));
      step(w, 0.2);
      const res = R(w).compile(out.rules);
      if (res.errors.length || res.warnings.length || w._errs.length || !out.rules.length) bad.push(`${rc.n} ${rc.name}: ${[...res.errors, ...res.warnings, ...w._errs].slice(0, 2).join(' / ') || 'no rules'}`);
      else clean++;
    } catch (e) { bad.push(`${rc.n} ${rc.name}: threw ${e.message}`); }
    try { w?.dispose?.(); } catch (e) {}
  }
  T.ok(clean === RECIPES.length, `recipes build and compile with no warnings (${clean}/${RECIPES.length})`, bad.slice(0, 4).join(' || '));
  // the coin bridge recipe actually plays
  const rc = RECIPES.find((r) => r.name === 'Coin bridge');
  const out = buildRecipe(rc, { rules: [], parts: [], registry, at: [0, 0, 6] });
  const w = world(level(out.parts.map((q, i) => ({ id: 'b' + i, ...q })), out.rules));
  step(w, 0.2);
  const g = out.rules[0].then[0].group;
  const before = visible(members(w, g)?.[0]);
  collectAll(w, out.rules[0].when.group);
  T.ok(!before && visible(members(w, g)?.[0]), 'Coin bridge recipe plays');
  // crumbling path: stand on a tile, it vanishes
  const cp = RECIPES.find((r) => r.name === 'Crumbling path');
  const o2 = buildRecipe(cp, { rules: [], parts: [], registry, at: [0, 0, 4] });
  const w2 = world(level(o2.parts.map((q, i) => ({ id: 't' + i, ...q })), o2.rules));
  step(w2, 0.2);
  const tile = members(w2, o2.rules[0].when.group)?.[0];
  standOn(w2, tile, 1.2);
  T.ok(tile && !visible(tile), 'Crumbling path tile vanishes under the hero');
  w.dispose?.(); w2.dispose?.();
}

// ---------------------------------------------------------------- 6. editing: one undo step for rule + part patches; references
{
  const store = new LevelStore(level(base.map((q) => ({ ...q, props: { ...q.props } })), []));
  const history = new History(store);
  const ed = { store, history };
  const p = proposeWire({ parts: store.parts, registry, rules: [], causeIds: ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'], effectIds: ['pl'] });
  const cmd = commitRules(ed, { rules: [p.rule], parts: [...p.parts].map(([id, props]) => ({ id, props })) }, 'Wire');
  T.ok(store.getLevel().ext.rules.length === 1 && store.get('pl').props.$hidden === true && store.get('c3').props.$group, 'commit writes rule and part props');
  const groups = levelGroups(store.parts, registry);
  T.ok(groups.get(p.rule.when.group)?.parts.length === 6, 'group picker count: 6 coins', String(groups.get(p.rule.when.group)?.parts.length));
  T.ok(ruleRefs(p.rule).some((r) => r.role === 'cause') && ruleRefs(p.rule).some((r) => r.role === 'effect'), 'wire endpoints found from the rule');
  T.ok(rulesTouching(store.getLevel().ext.rules, [store.get('pl')], store.parts, registry).length === 1, 'selection finds the rule that touches it');
  history.undo();
  T.ok((store.getLevel().ext.rules || []).length === 0 && !store.get('pl').props.$hidden && !store.get('c3').props.$group, 'one undo removes rule and part changes together');
  history.redo();
  T.ok(store.getLevel().ext.rules.length === 1 && store.get('pl').props.$hidden === true, 'redo restores it');
  T.ok(popIfTop(ed, cmd) && history.redoStack.length === 0 && !(store.getLevel().ext.rules || []).length, 'chip swap replaces its own step (no redo left behind)');
  history.redo(); commitRules(ed, { rules: [p.rule], parts: [...p.parts].map(([id, props]) => ({ id, props })) }, 'Wire');
  store.removeParts(['pl']);
  T.ok(brokenRefs(store.getLevel().ext.rules[0], store.parts, registry).length > 0, 'deleting the target shows a broken reference');
}

// ---------------------------------------------------------------- 7. the debug HUD is a no-op without a DOM
{
  let ok = true; try { const d = createRulesDebug({ debugLog: [], compiled: [], onLog: () => () => {} }, {}, null); d?.frame?.(0.016); d?.dispose?.(); } catch (e) { ok = false; log(e.stack); }
  T.ok(ok, 'rules debug HUD safe headless');
}

T.done();
