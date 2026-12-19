// W5a-INFRA (V3_WAVE5 1.3): the builder library writes exactly what the editor writes. For every LevelBuilder / story / kitblocks helper
// the output is compared with what the matching editor tool produces (the editor's own functions where they are importable in Node:
// rulesView nextRuleId / pickColour, DialogueEditor treeFromScript, packs/heads/mode packMode, LevelStore ensureExt, Editor.defaultProps;
// otherwise the literal the tool's code builds, cited by file). Then a level using every helper must survive LevelStore.validate,
// minify / unminify, build in a World without errors, and its rules must compile.
// Usage: node dev/qa/g_builder.mjs [--json]
import path from 'path';
import { engine, finish, log, ROOT, flag, silence } from './lib.mjs';

const E = await engine();
const imp = (p) => import(path.join(ROOT, p));
const B = await imp('src/games/_shared/build.js');
const S = await imp('src/games/_shared/story.js');
const K = await imp('src/games/_shared/kitblocks.js');
const LS = await imp('src/core/LevelStore.js');
const RV = await imp('src/editor/rulesView.js');
const DE = await imp('src/editor/game/DialogueEditor.js');
const MD = await imp('src/packs/heads/mode.js');
const { propSpec } = await imp('src/editor/dom.js');
const { defaultOnce } = await imp('src/logic/vocab.js');
const { normalizeRule } = await imp('src/logic/Rules.js');

let pass = 0; const offenders = [];
const ok = (c, m) => { if (c) { pass++; if (flag('v')) log('  PASS ' + m); } else { offenders.push(m); log('  FAIL ' + m); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
const same = (a, b) => eq(sortKeys(a), sortKeys(b));
// Editor.defaultProps (src/editor/Editor.js): every def default, then the tool's own props
const defaultProps = (type, extra = {}) => { const def = E.registry.getDef(type); const o = {}; for (const [k, s] of Object.entries(def?.props || {})) o[k] = structuredClone(propSpec(s).default); return { ...o, ...structuredClone(extra) }; };
const effective = (p) => ({ ...p, props: defaultProps(p.type, p.props) });

// ---- add / block / coinArc: same as the private class templates.js had (and the Place tool's part shape)
{ const L = new B.LevelBuilder('T'); const p = L.add('block', [1.234, 2, 3.456], { yaw: 90, scale: [2, 1, 2], props: { color: 1 } });
  ok(eq(p, { id: 'p1', type: 'block', pos: [1.23, 2, 3.46], rot: 0, yaw: 90, scale: [2, 1, 2], props: { color: 1 } }), 'add(): Place tool part shape {id,type,pos,rot,yaw,scale,props}, 1 cm rounding');
  const b = L.block('grass_block', 0, 0, 3, 4, 2, 1); ok(eq(b.pos, [0, 2, 0]) && eq(b.scale, [4, 1, 2]), 'block(): top at `top`');
  const c = L.coinArc(0, 0, 1, 0, 8, 1, 3, 'k-'); ok(c.length === 3 && c.map((x) => x.props.$pid).join() === 'k-0,k-1,k-2', 'coinArc(): authored $pids');
  const G = await imp('src/editor/game/templates.js'); const pad = G.makePad({ name: 'P' });
  ok(pad.parts.length === 4 && pad.parts[0].id === 'p1' && eq(Object.keys(pad), ['version', 'name', 'settings', 'parts']), 'templates.js builds through the shared LevelBuilder (same level shape)'); }

// ---- group(): = rulesPanel groupForIds / motionTool (one name -> string, several -> array)
{ const L = new B.LevelBuilder('T'); const a = L.add('coin', [0, 0, 0]); L.group('A', [a]); const one = a.props.$group; L.group('B', [a]); L.group('B', [a]);
  ok(one === 'A' && eq(a.props.$group, ['A', 'B']), 'group(): string, then array, no duplicates (rulesPanel.js:554)');
  ok(eq(LS.partGroups(a), ['A', 'B']), 'group(): LevelStore.partGroups reads it'); }

// ---- ext(): = LevelStore.ensureExt
{ const L = new B.LevelBuilder('T'); const lv = {}; ok(same(L.ext(), LS.ensureExt(lv)), 'ext(): same layout as LevelStore.ensureExt / store.getExt()'); }

// ---- rule(): = rulesPanel newRule (id nextRuleId, colour pickColour, once defaultOnce)
{ const L = new B.LevelBuilder('T'); const list = [];
  for (const [on, w] of [['enter', { zone: 'Z' }], ['collectedAll', { group: 'C' }], ['every', { every: 2 }], ['levelStart', {}]]) {
    const expect = { id: RV.nextRuleId(list), name: '', color: RV.pickColour(list), when: { on, ...w }, then: [{ do: 'appear', group: 'G' }], once: defaultOnce(on) }; list.push(expect);
    const r = L.rule({ on, ...w }, { do: 'appear', group: 'G' });
    ok(same(r, expect), `rule(${on}): = Rules panel new rule + one action`);
    ok(same(normalizeRule(r), normalizeRule(expect)) && normalizeRule(r), `rule(${on}): normalizeRule keeps it`);
  }
  ok(eq(B.RULE_COLOURS, RV.RULE_COLOURS), 'RULE_COLOURS copy matches src/editor/rulesView.js'); }

// ---- path(): = motionTool finishDraw free-standing track (src/editor/tools/motionTool.js)
{ const L = new B.LevelBuilder('T'); const pts = [[2, 1, 0], [6, 1, 0], [6, 3.5, 4]];
  const t = L.path('Lift line', pts, { curve: 'smooth' });
  const origin = pts[0]; const r3 = (v) => Math.round(v * 1000) / 1000;
  const props = Object.assign(defaultProps('path_track'), { name: 'Lift line', shape: 'custom', closed: false, curve: 'smooth', radius: 1.5, riders: 0, rider: '', mode: 'pingpong', $path: { pts: pts.map((q) => [r3(q[0] - origin[0]), r3(q[1] - origin[1]), r3(q[2] - origin[2])]), closed: false, curve: 'smooth' } });
  ok(same(effective(t).props, props) && eq(t.pos, origin), 'path(): = Motion tool "Draw track" (props incl. $path, origin = first point)'); }

// ---- motion(): $motion as the Motion panel stores it (verbatim spec)
{ const L = new B.LevelBuilder('T'); const p = L.add('block', [0, 0, 0]); const spec = { kind: 'path', track: 'Lift line', speed: 3, mode: 'loop' };
  L.motion(p, spec); ok(same(p.props.$motion, spec) && p.props.$motion !== spec, 'motion(): $motion copy of the spec'); }

// ---- zone() / cam(): Place tool + Volume tool scale (size / def size)
for (const [fn, type] of [['zone', 'trigger_zone'], ['cam', 'cam_volume']]) {
  const def = E.registry.getDef(type); ok(eq(B.VOLUME_SIZE[type], def?.size), `VOLUME_SIZE.${type} = def.size (${def?.size})`);
  const L = new B.LevelBuilder('T'); const p = fn === 'zone' ? L.zone('Z', [0, 0, 0], [8, 3, 2]) : L.cam([0, 0, 0], [16, 4, 8]);
  ok(fn === 'zone' ? eq(p.scale, [2, 1, 0.5]) && p.props.name === 'Z' : eq(p.scale, [2, 1, 1]), `${fn}(): scale from metres`);
}

// ---- simple parts: sign / door / entrance / star / checkpoint / start / goal / npc: def props only
{ const L = new B.LevelBuilder('T');
  const parts = [L.sign('Press {jump}!', [0, 1, 0]), L.door('l2', [0, 1, 0], { entrance: 'from-hub', color: 0xff0000 }), L.entrance('from-l2', [0, 1, 0]), L.star('w1-c1-star-a', 'High Star', [0, 1, 0]),
    L.checkpoint([0, 1, 0]), L.start([0, 1, 0]), L.goal([0, 1, 0])];
  for (const p of parts) { const def = E.registry.getDef(p.type); const bad = Object.keys(p.props).filter((k) => !k.startsWith('$') && !(k in (def?.props || {}))); ok(def && !bad.length, `${p.type}: every prop is in the def schema ${bad.join(',')}`); }
  ok(parts[3].props.$pid === 'w1-c1-star-a' && parts[3].props.label === 'High Star', 'star(): authored $pid + label (bonus_star persistId)');
  ok(parts[1].props.target === 'l2' && parts[1].props.entrance === 'from-hub', 'door(): progress_door target + entrance props'); }

// ---- note(): ext.editor.notes (I10)
{ const L = new B.LevelBuilder('T'); const n = L.note('How the lift works', [1, 2, 3], { title: 'Lift' });
  ok(eq(L.level().ext.editor.notes, [{ id: 'n1', at: [1, 2, 3], text: 'How the lift works', title: 'Lift' }]) && n.id === 'n1', 'note(): ext.editor.notes [{id, at, text, title}]'); }

// ---- story: treeFromScript copy = DialogueEditor.treeFromScript; text form
{ const scripts = [
    { branches: [{ name: 'start', rows: [{ kind: 'line', who: 'Dot', say: 'Hi {hero}!', emote: 'happy', do: [], if: [] }, { kind: 'choice', label: 'Who are you?', goto: 'who', if: [], do: [] }, { kind: 'choice', label: 'Bye', goto: '', if: [], do: [{ do: 'setGameFlag', flag: 'met' }] }], next: '$end' }, { name: 'who', rows: [{ kind: 'line', who: 'Dot', say: 'A label!', emote: '', do: [], if: [{ flag: 'met' }] }], next: '$end' }], layout: {} },
    { branches: [{ name: 'start', rows: [], next: '$end' }], layout: {} },
  ];
  for (const [i, sc] of scripts.entries()) ok(eq(S.treeFromScript(sc), DE.treeFromScript(sc)), `story.treeFromScript = DialogueEditor.treeFromScript (#${i + 1})`);
  const txt = S.dialogue(`Dot: Hi {hero}!\n~ happy\n- Who are you? -> who\n- Bye\n! {"do": "setGameFlag", "flag": "met"}\n# who\nDot: A label!\n? {"flag": "met"}`);
  ok(eq(txt, DE.treeFromScript(scripts[0])), 'dialogue(text) = the same tree as the editor script');
  ok(eq(S.treeFromScript(DE.scriptFromTree(txt)), txt), 'tree -> editor script -> tree round trip'); }

// ---- kit blocks: modeCard = packMode
for (const p of MD.MODE_PRESETS.filter((x) => x.cfg)) { const L = new B.LevelBuilder('T'); const got = K.modeCard(L, p.cfg); ok(same(got, MD.packMode(p.cfg)), `modeCard(${p.label}) = packMode`); }
{ const L = new B.LevelBuilder('T'); K.kartRace(L, { laps: 2, rivals: 5 }); K.viewPreset(L, 'side'); K.puzzleRoom(L, { hud: true, undo: undefined });
  ok(eq(L.settings.race, { laps: 2, rivals: 5 }) && eq(L.ext().view, { preset: 'side' }) && eq(L.ext().puzzle, { hud: true }), 'kartRace / viewPreset / puzzleRoom drop undefined like setExt'); }

// ---- everything together: a level survives the format and plays
{ const L = new B.LevelBuilder('All helpers', { sky: 'sunset' });
  L.add('ground_slab', [0, 0, 0], { scale: [3, 1, 3] }); L.start([0, 1, -10]); L.goal([0, 1, 10]);
  L.row('coin', [-4, 1.5, 0], [4, 1.5, 0], 5, {}); L.ring('coin', [0, 1.5, 5], 3, 6); L.grid('flowers', [-8, 1, -8], 2, 2, 2);
  const tr = L.path('Loop', [[-6, 2, -4], [6, 2, -4], [6, 2, 4], [-6, 2, 4]], { closed: true, curve: 'round' });
  const plat = L.add('disc_platform', [-6, 2, -4], { group: 'riders' }); L.motion(plat, { kind: 'path', track: 'Loop', speed: 2, mode: 'loop' });
  const hid = L.add('block', [0, 3, 0], { hidden: true, group: 'bridge' });
  L.zone('Gate', [0, 1, 6], [4, 3, 4]); L.rule({ on: 'enter', zone: 'Gate' }, { do: 'appear', group: 'bridge' }, { name: 'Open the bridge' });
  L.cam([0, 0, 0], [8, 4, 8], {}); L.sign('Hop with {jump}', [2, 1, -8]); L.checkpoint([3, 1, 0]); L.star('t-star', 'Test Star', [5, 1, 5]);
  L.entrance('from-hub', [0, 1, -9]); L.note('A test note', [0, 2, 0]);
  L.dialogue('Hello', S.dialogue('Hi!\n- Bye'));
  const lvl = L.level();
  const v = LS.LevelStore.validate(structuredClone(lvl));
  ok(v.ok !== false && v.level.parts.length === lvl.parts.length, `LevelStore.validate keeps every part (${v.errors?.join('; ') || 'no errors'})`);
  const back = LS.unminifyLevel(JSON.parse(JSON.stringify(LS.minifyLevel(v.level))));
  const strip = (l) => l.parts.map((p) => ({ ...p, id: undefined }));
  ok(same(strip(back), strip(v.level)) && same(back.ext, v.level.ext), 'minify / unminify round trip identical (parts and ext)');
  const q = silence(); let w = null, err = null;
  try { w = new E.World(structuredClone(v.level), { scene: new E.THREE.Scene(), camera: new E.THREE.PerspectiveCamera(), dom: null, registry: E.registry, kit: E.kit, sfx: { play() {}, setListener() {} }, particles: { burst() {}, clear() {} }, hud: null, env: null, onExit() {} }); for (let i = 0; i < 60; i++) w.update(1 / 60); }
  catch (e) { err = e; } finally { q.restore(); }
  ok(!err && w, 'a level using every helper builds and runs 1 s in a World' + (err ? ': ' + err.message : ''));
  ok(!!w?.ctx?.motion?.track?.('Loop') && w.ctx.motion.track('Loop').closed === true, 'the path() track is live in play (ctx.motion.track)');
  const comp = w?.ctx?.rules?.compile?.(lvl.ext.rules); ok(!comp || comp.ok !== false, 'rules compile' + (comp?.errors?.length ? ': ' + comp.errors.join('; ') : ''));
  try { w?.dispose(); } catch (e) {}
}

finish({ name: 'g_builder', status: offenders.length ? 'FAIL' : 'PASS', summary: offenders.length ? `${offenders.length} builder helper(s) differ from the editor` : `${pass} checks: every builder helper writes what the editor writes`, metrics: { pass, fail: offenders.length }, offenders });
