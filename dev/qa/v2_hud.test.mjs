// V2-10 HUD shell, headless checks (node): boss bar model (subtitle, phases, hit / heal / defeated, auto-tracking), HudLayout
// region registry (register / unregister / order, unique slots), knack how-to table covers every move with known glyph
// tokens, and the prompt lint over the HUD files (no literal key names in player-facing strings: controls.md 7).
// Usage: node dev/qa/v2_hud.test.mjs [--json]      The browser half is dev/qa/v2_hud.browser.mjs.
import fs from 'fs';
import path from 'path';
import { ROOT, finish, log } from './lib.mjs';

let pass = 0, fail = 0; const offenders = [];
const ok = (c, m) => { if (c) { pass++; log('  PASS ' + m); } else { fail++; offenders.push(m); log('  FAIL ' + m); } };

// ---------------------------------------------------------------- boss bar model
{
  const { createBossBar } = await import(path.join(ROOT, 'src/play/bossBar.js'));
  const subs = new Map(); const evs = [];
  const events = { on(n, f) { (subs.get(n) || subs.set(n, new Set()).get(n)).add(f); return () => subs.get(n).delete(f); }, emit(n, p) { if (n === 'bossbar') evs.push(p); for (const f of subs.get(n) || []) f(p); } };
  const pos = (x, y, z) => ({ x, y, z, distanceToSquared(o) { return (x - o.x) ** 2 + (y - o.y) ** 2 + (z - o.z) ** 2; } });
  const ctx = { events, player: { pos: pos(0, 0, 0) }, entities: [], registry: { getDef: () => ({ label: 'Thunder Toad' }) } };
  const bb = createBossBar(ctx);
  bb.show('Grumblejaw', 10, 10, { subtitle: 'Warden of the Summit', phases: [0.33, 0.66, 2] });
  let e = evs.at(-1);
  ok(e.visible && e.subtitle === 'Warden of the Summit' && JSON.stringify(e.phases) === '[0.66,0.33]', 'show: subtitle + phases (sorted, out-of-range dropped)');
  bb.update(6); e = evs.at(-1); ok(e.hit && !e.heal && e.frac === 0.6, 'update down: hit');
  bb.update(8); e = evs.at(-1); ok(e.heal && !e.hit, 'update up: heal');
  const n0 = evs.length; bb.update(8); ok(evs.length === n0, 'no event when nothing changed');
  bb.update(0); e = evs.at(-1); ok(e.defeated && e.hp === 0, 'hp 0: defeated');
  bb.hide(); e = evs.at(-1); ok(!e.visible && !e.defeated, 'hide');
  // auto-tracking picks the nearest boss and carries its subtitle / phases
  const boss = { isActor: true, isBoss: true, hp: 12, maxHp: 12, pos: pos(5, 0, 5), part: { type: 'fern_toad' }, bossSubtitle: 'King of the Bog', bossPhases: [0.5] };
  ctx.entities.push(boss);
  bb._system.frameUpdate(0.3); e = evs.at(-1);
  ok(e.visible && e.auto && e.name === 'Thunder Toad' && e.subtitle === 'King of the Bog' && e.phases?.[0] === 0.5, 'auto-track: label, subtitle, phases');
  boss.hp = 0; bb._system.frameUpdate(0.016); e = evs.at(-1); ok(e.defeated, 'auto-track: boss down -> defeated');
  bb._system.frameUpdate(1.3); e = evs.at(-1); ok(!e.visible, 'auto-track: hides 1.2 s after the boss falls');
  bb._system.dispose();
}

// ---------------------------------------------------------------- layout registry
{
  const { HudLayout, REGION_INFO } = await import(path.join(ROOT, 'src/ui/hud/layout.js'));
  const R = HudLayout.regions();
  ok(['tl', 'tc', 'tr', 'bc', 'bl', 'br'].every((k) => Array.isArray(R[k]) && REGION_INFO[k]), 'six regions, each documented');
  const all = Object.values(R).flat(); ok(new Set(all).size === all.length, `slot names unique (${all.length})`);
  ok(!all.includes('pausebtn'), 'no touch-era pause button slot');
  for (const s of ['top', 'timer', 'rtimers', 'boss', 'knack', 'toasts', 'pu', 'right', 'spells', 'meters', 'air', 'controls', 'hints', 'tab', 'weapon']) ok(all.includes(s), `core slot '${s}' is a region member`);
  const off = HudLayout.register('tc', 'qa_widget', '.qa-w');
  let tc = HudLayout.regions().tc; ok(tc.indexOf('qa_widget') >= 0 && tc.indexOf('qa_widget') < tc.indexOf('toasts'), 'register: new member stacks ahead of the toasts');
  HudLayout.register('tc', 'qa_widget2', '.qa-w2', { before: 'boss' }); tc = HudLayout.regions().tc; ok(tc.indexOf('qa_widget2') === tc.indexOf('boss') - 1, 'register {before}');
  off(); HudLayout.unregister('qa_widget2'); tc = HudLayout.regions().tc; ok(!tc.includes('qa_widget') && !tc.includes('qa_widget2'), 'unregister');
  ok(HudLayout.register('nope', 'x', '.x')() === undefined && !Object.values(HudLayout.regions()).flat().includes('x'), 'unknown region is ignored');
}

// ---------------------------------------------------------------- knack how-to + glyph tokens
{
  const src = fs.readFileSync(path.join(ROOT, 'src/play/player/moveset.js'), 'utf8');
  const block = src.slice(src.indexOf('export const MOVE_HOWTO'), src.indexOf('};', src.indexOf('export const MOVE_HOWTO')));
  const howto = Object.fromEntries([...block.matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]));
  const { MOVE_NAMES } = await import(path.join(ROOT, 'src/play/player/states.js'));
  const miss = MOVE_NAMES.filter((m) => !howto[m]); ok(!miss.length, `knack how-to covers every move (${MOVE_NAMES.length})${miss.length ? ' missing ' + miss : ''}`);
  const { glyphText } = await import(path.join(ROOT, 'src/input/glyphs.js'));
  const bad = Object.entries(howto).filter(([, t]) => /\{/.test(glyphText(t, { html: false }))); ok(!bad.length, `how-to tokens are all known actions${bad.length ? ': ' + bad.map((b) => b[0]) : ''}`);
  for (const t of ['{menu:menuUp}{menu:menuDown} Choose', '{menu:confirm} OK', '{global:backToEditor} Editor', '{global:pause} Pause and all keys']) ok(!/\{/.test(glyphText(t, { html: false })), `HUD token template expands: ${t}`);
}

// ---------------------------------------------------------------- prompt lint over the HUD files (controls.md 7)
{
  const files = ['src/ui/Hud.js', 'src/ui/hud/extras.js', 'src/ui/hud/rules.js', 'src/ui/hud/bossbar.js', 'src/ui/hud/layout.js', 'src/ui/hud/dogfight.js', 'src/ui/hud/volley.js', 'src/ui/hud/pals.js', 'src/play/bossBar.js'];
  const KEY = /\b(press|hold|tap|click)\s+(E|F|G|Q|R|C|Z|P|X|Space|Shift|LMB|RMB|MMB|Enter|Tab|Esc|Jump|Attack|Interact)\b/i;
  for (const f of files) {
    const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
    const hits = lines.map((l, i) => [i + 1, l]).filter(([, l]) => !/^\s*\/\//.test(l) && [...l.matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)].some((m) => KEY.test(m[2]) || /kbdHtml\(\s*['"`]/.test(l)));
    ok(!hits.length, `${f}: no literal key prompts${hits.length ? ' (line ' + hits.map((x) => x[0]).join(', ') + ')' : ''}`);
  }
}

finish({ name: 'v2_hud.test', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed`, metrics: { pass, fail }, offenders });
