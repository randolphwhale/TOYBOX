// V2-02 (Editor shell). Headless checks of the shell registries and the pure helpers the shell is built on.
//   node dev/qa/v2_shell.test.mjs [--json]
// - tools/registry.js: tools, commands, key conflicts, fuzzy matchScore ranking, shortcutRows generation (every tool / command key listed)
// - panels/registry.js: docks (incl. 'mode'), when() / badge(), reserved ids
// - icons.js: every icon the shell, the built-in tools and the built-in commands use exists; original 24x24 stroke set
// - TitleScreen / EditorUI copy: the franchise browser is called "Toy Sets", no phone / touch copy, no alert/confirm/prompt
import fs from 'fs';
import path from 'path';
import { ROOT, finish, flag } from './lib.mjs';

let pass = 0, fail = 0; const offenders = []; const warn0 = console.warn;
const ok = (c, msg) => { if (c) pass++; else { fail++; offenders.push(msg); console.log('  FAIL ' + msg); } };

const R = await import(path.join(ROOT, 'src/editor/tools/registry.js'));
const P = await import(path.join(ROOT, 'src/editor/panels/registry.js'));
const I = await import(path.join(ROOT, 'src/editor/icons.js'));

// ---------------- tools
const before = R.listTools().length;
const offs = [];
offs.push(R.registerTool({ id: 'qa_motion', label: 'Motion', icon: 'motion', key: 'M', activate() {}, deactivate() {}, modes: [{ id: 'path', label: 'Path', key: '1' }, { id: 'orbit', label: 'Orbit', key: '3' }], help: [['Insert a node', 'Click a segment']] }));
offs.push(R.registerTool({ id: 'qa_wire', label: 'Wire', icon: 'wire', key: 'c', activate() {}, deactivate() {}, order: 50 }));
ok(R.listTools().length === before + 2, 'two tools registered');
ok(R.listTools()[0].id === 'qa_wire', 'order sorts the rail (order 50 before 100)');
ok(R.getTool('qa_wire').keyCode === 'KeyC' && R.getTool('qa_wire').keyLabel === 'C', 'key letter normalised to KeyC / C');
ok(R.toolForKey('KeyM')?.id === 'qa_motion', 'toolForKey finds the registered tool');
console.warn = () => {}; ok(R.registerTool({ id: 'select', label: 'x' }) && !R.getTool('select'), 'built-in tool ids are refused'); console.warn = warn0;
const warn = console.warn; console.warn = () => {};
const offClash = R.registerTool({ id: 'qa_clash', label: 'Clash', key: 'V', activate() {}, deactivate() {} });
const offDup = R.registerTool({ id: 'qa_dup', label: 'Dup', key: 'M', activate() {}, deactivate() {} });
console.warn = warn;
const cf = R.keyConflicts();
ok(cf.some((c) => c.ids.includes('qa_clash') && /editor key/.test(c.reason)), 'keyConflicts: a tool on V (Select) is reported');
ok(cf.some((c) => c.ids.includes('qa_motion') && c.ids.includes('qa_dup')), 'keyConflicts: two tools on M are reported');
ok(R.toolForKey('KeyV') === null, 'a reserved editor key never routes to a registered tool');
offClash(); offDup();
ok(R.keyConflicts().length === 0, 'no conflicts left after unregistering the clashing tools');
let changes = 0; const offL = R.onToolsChange(() => changes++); const offT = R.registerTool({ id: 'qa_tmp', label: 'Tmp', activate() {}, deactivate() {} }); offT(); offL();
ok(changes === 2, 'onToolsChange fires on register and unregister (' + changes + ')');

// ---------------- commands
let ran = 0;
const offC1 = R.registerCommand({ id: 'qa.group', label: 'Group selection', group: 'Edit', keys: 'Ctrl G', icon: 'group', run: () => ran++, enabled: (ed) => ed.sel > 0 });
const offC2 = R.registerCommand({ id: 'qa.preview', label: 'Preview', group: 'View', keys: 'Space', topbar: { priority: 60 }, run: () => ran++, checked: () => true });
console.warn = () => {}; ok(R.registerCommand({ id: 'qa.bad' }) && !R.getCommand('qa.bad'), 'a command without run() is refused'); console.warn = warn0;
ok(R.getCommand('qa.group').menu === true && R.getCommand('qa.group').palette === true, 'a grouped command defaults to the Menu and the palette');
ok(!R.runCommand('qa.group', { sel: 0 }) && ran === 0, 'a disabled command does not run');
ok(R.runCommand('qa.group', { sel: 2 }) && ran === 1, 'an enabled command runs');
ok(R.cmdChecked(R.getCommand('qa.preview'), {}) === true, 'checked() is read for toggles');
ok(R.listCommands((c) => c.topbar).some((c) => c.id === 'qa.preview'), 'topbar commands can be listed');
ok(R.listCommands('Edit').some((c) => c.id === 'qa.group'), 'listCommands(group)');

// ---------------- matchScore (palette ranking)
const ms = R.matchScore;
ok(ms('', 'anything') > 0, 'empty query matches everything');
ok(ms('mot', 'Motion') > ms('mot', 'Remote control'), 'word prefix beats a mid-word hit');
ok(ms('erase', 'Erase') > ms('erase', 'Erase all coins'), 'an exact label beats a longer one');
ok(ms('lvst', 'Level settings') > 0, 'in-order letters (lvst -> Level settings) match');
ok(ms('zzq', 'Level settings') === 0, 'unrelated letters do not match');
ok(ms('coin bridge', 'Bridge coins') > 0 && ms('coin bridge', 'Bridge') === 0, 'every query word must match');
const hits = []; ms('grav', 'Gravity', hits); ok(hits.join(',') === '0,1,2,3', 'hit indexes for highlighting (' + hits.join(',') + ')');
const rank = ['Undo', 'Group selection', 'Rotate 90°', 'Select all', 'Save to a slot…'].map((l) => [l, ms('sel', l)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
ok(rank[0][0] === 'Select all' || rank[0][0] === 'Group selection', '"sel" ranks Select all / Group selection first (got ' + rank[0][0] + ')');

// ---------------- shortcutRows: generated from tools + commands + gestures
const rows = R.shortcutRows({ tools: [{ label: 'Select', key: 'V' }, { label: 'Place', key: 'B' }], extra: [{ group: 'Mouse & camera', rows: [['Orbit', 'Right-drag']] }] });
const flat = rows.flatMap((g) => g.rows.map((r) => g.group + ':' + r.label + '=' + r.keys));
ok(flat.includes('Tools:Select=V') && flat.includes('Tools:Place=B'), 'built-in tools listed with their keys');
ok(flat.includes('Tools:Motion=M') && flat.includes('Tools:Wire=C'), 'registered tools listed with their keys');
ok(flat.includes('Motion tool:Path=1') && flat.includes('Motion tool:Insert a node=Click a segment'), 'tool sub-modes and help rows listed');
ok(flat.includes('Edit:Group selection=Ctrl G') && flat.includes('View:Preview=Space'), 'commands with keys listed under their group');
ok(flat.includes('Mouse & camera:Orbit=Right-drag'), 'gesture rows appended');
ok(new Set(flat).size === flat.length, 'no duplicate rows');
offC1(); offC2(); for (const f of offs) f();
ok(!R.getCommand('qa.group') && !R.getTool('qa_motion'), 'unregister removes commands and tools');

// ---------------- panels
ok(P.DOCKS.includes('mode') && P.DOCKS.includes('right') && P.DOCKS.includes('bottom') && P.DOCKS.includes('float'), 'docks: right, bottom, float, mode');
console.warn = () => {};
ok(P.registerPanel({ id: 'level', build() {} }) && !P.getPanel('level'), 'the "level" id is reserved (it is the 3D workspace)');
ok(P.registerPanel({ id: 'nobuild' }) && !P.getPanel('nobuild'), 'a panel without build() is refused');
console.warn = warn;
const offP1 = P.registerPanel({ id: 'qa_rules', title: 'Rules', build() {}, badge: () => 3 });
const offP2 = P.registerPanel({ id: 'qa_beh', title: 'Behaviour', build() {}, when: (ed) => ed.enemy });
const offP3 = P.registerPanel({ id: 'qa_game', title: 'Game', dock: 'mode', build() {} });
const offP4 = P.registerPanel({ id: 'qa_bad', title: 'Bad', dock: 'nowhere', build() {}, when: () => { throw new Error('x'); } });
ok(P.getPanel('qa_bad').dock === 'right', 'an unknown dock falls back to right');
ok(P.listPanels('mode').some((p) => p.id === 'qa_game'), 'mode panels listed');
ok(P.panelVisible(P.getPanel('qa_beh'), { enemy: true }) && !P.panelVisible(P.getPanel('qa_beh'), { enemy: false }), 'when() decides tab visibility');
ok(P.panelVisible(P.getPanel('qa_bad'), {}) === false, 'a throwing when() hides the tab instead of breaking the shell');
ok(P.panelBadge(P.getPanel('qa_rules'), {}) === 3 && P.panelBadge(P.getPanel('qa_beh'), {}) === null, 'badge() read; none -> null');
offP1(); offP2(); offP3(); offP4();
ok(!P.listPanels().some((p) => p.id.startsWith('qa_')), 'panels unregister');

// ---------------- icons: everything the shell references exists
const src = fs.readFileSync(path.join(ROOT, 'src/editor/EditorUI.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'src/editor/TitleScreen.js'), 'utf8');
const used = new Set();
for (const m of src.matchAll(/icon\('([a-zA-Z]+)'/g)) used.add(m[1]);
for (const m of src.matchAll(/\bicon: '([a-zA-Z]+)'/g)) used.add(m[1]);
for (const m of src.matchAll(/C\('[^']+', '[^']+', '[^']+', '([a-zA-Z]+)'/g)) used.add(m[1]);
for (const m of src.matchAll(/B\('[^']+', '[^']+', '([a-zA-Z]+)'/g)) used.add(m[1]);
const missing = [...used].filter((n) => !I.hasIcon(n));
ok(used.size > 60 && !missing.length, `every icon used by the shell exists (${used.size} used; missing: ${missing.join(', ') || 'none'})`);
const svg = I.icon('motion', 22); ok(/viewBox="0 0 24 24"/.test(svg) && /stroke="currentColor"/.test(svg), 'icons are 24x24 currentColor strokes');
ok(I.iconNames().length >= 130, 'icon set size ' + I.iconNames().length);

// ---------------- copy rules
const title = fs.readFileSync(path.join(ROOT, 'src/editor/TitleScreen.js'), 'utf8');
ok(/Toy Sets/.test(title) && !/'\d+ worlds'|\$\{FRANCHISES\.length\} worlds/.test(title), 'title screen calls the franchise browser "Toy Sets"');
for (const f of ['EditorUI.js', 'TitleScreen.js', 'dom.js', 'tools/registry.js', 'panels/registry.js']) {
  const t = fs.readFileSync(path.join(ROOT, 'src/editor', f), 'utf8');
  ok(!/\b(alert|confirm|prompt)\s*\(/.test(t.replace(/\/\/.*$/gm, '')), f + ': no alert / confirm / prompt');
  ok(!/this\.phone|touchstart|pointerType === 'touch'|Tablet/.test(t), f + ': no phone / touch remnants');
}
ok(/'Line brush'/.test(src), 'the Path brush is called the Line brush (path = motion)');
ok(/Ctrl K/.test(src) && /'\?'/.test(src), 'palette on Ctrl+K and /, help on ? (keys handled by the shell)');

console.log(`v2_shell.test: ${pass} passed, ${fail} failed`);
if (flag('json')) finish({ name: 'v2_shell.test', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed`, metrics: { pass, fail }, offenders, notes: [] });
process.exit(fail ? 1 : 0);
