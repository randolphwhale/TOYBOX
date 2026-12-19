// V2-09 Story: dialogue trees (pure runner + NPC hub in a real World), legacy '|' scripts, conditions / effects / memory,
// multi-step quests (startQuest, seq gating, polled steps), the director (named cutscenes, camera sampling, actor moves,
// signals, waits, skip fast-forward, once, level-start autoplay, rules playCutscene) and the cutscene -> 'watch' quest step.
// Usage: node dev/qa/v2_story.test.mjs [--v]
import { engine, makeWorld, silence, log, ROOT, flag } from './lib.mjs';
import path from 'path';

const V = flag('v');
let pass = 0, fail = 0; const fails = [];
const ok = (cond, name, extra = '') => { if (cond) { pass++; if (V) log('  ok  ' + name); } else { fail++; fails.push(name + (extra ? ' — ' + extra : '')); log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };

const E = await engine();
const NPC = await import(path.join(ROOT, 'src/systems/npc.js'));
const DIR = await import(path.join(ROOT, 'src/systems/director.js'));
const step = (w, s, fps = 60) => { const n = Math.round(s * fps); for (let i = 0; i < n; i++) w.update(1 / fps); };
const base = (extra = [], ext = null, settings = {}) => ({ version: 1, name: 'qa-story', settings: { killY: -30, timeLimit: 0, ...settings }, ...(ext ? { ext: { v: 3, rules: [], vars: {}, dialogues: {}, cutscenes: {}, camera: {}, kart: {}, battle: {}, home: {}, ...ext } } : {}), parts: [
  { id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [10, 1, 10], props: {} }, { id: 's', type: 'start', pos: [0, 1, 0], yaw: 0, props: {} }, ...extra] });

// ------------------------------------------------------------------ 1. pure runner
log('[1] dialogue runner');
{
  const t = NPC.createTalk('Hi there!|Want a coin? {Yes please>A>Here you go!}{No thanks}|Bye!'); t.start();
  const seen = []; let g = 0; while (!t.done && g++ < 10) { seen.push(t.cur.text); if (t.cur.choices.length) t.choose(0); else t.next(); }
  ok(seen.join('/') === 'Hi there!/Want a coin?/Here you go!/Bye!', 'legacy script plays line, choice reply, continues', seen.join('/'));
  const t2 = NPC.createTalk('Want a coin? {Yes>A}{No}|Bye!'); t2.start(); ok(t2.cur.choices.length === 2 && t2.cur.choices[0].ch === 'A', 'legacy channel choice kept');
  const flags = new Set(); const ran = [];
  const tree = { nodes: [
    { id: 'hi', say: 'Hello {hero}! {wave}Lovely{/} day.', emote: 'happy', if: { first: true }, else: 'again' },
    { id: 'ask', say: 'Seen my six acorns?', choices: [
      { label: 'Yes, here!', if: { item: 'acorn', n: 6 }, goto: 'thanks', do: [{ do: 'take', value: 'acorn', n: 6 }] },
      { label: 'Not yet.', goto: 'hint' },
      { label: 'Bye.', goto: '$end' }] },
    { id: 'thanks', say: 'You found them all!', do: [{ do: 'give', value: 'star' }, { do: 'setGameFlag', flag: 'helped' }], goto: '$end' },
    { id: 'hint', say: 'Try the treetops.', goto: '$end' },
    { id: 'again', say: 'Back again?', goto: 'ask' }] };
  let acorns = 0, first = true;
  const env = { heroName: 'Pip', cond: (c) => (c.first ? first : c.item ? acorns >= c.n : c.flag ? flags.has(c.flag) : true), run: (a) => { ran.push(a.do); if (a.do === 'setGameFlag') flags.add(a.flag); } };
  env.fmt = (s) => NPC.formatLine(s, env);
  let r = NPC.createTalk(tree, env).start();
  ok(r.cur.text === 'Hello Pip! Lovely day.' && r.cur.segs.some((s) => s.fx === 'wave' && s.t === 'Lovely'), 'tokens + text effects', JSON.stringify(r.cur.segs));
  ok(r.cur.emote === 'happy', 'line emote');
  r.next(); ok(r.cur.choices.length === 2 && r.cur.choices[0].label === 'Not yet.', 'choice hidden by false condition');
  r.choose(0); ok(r.cur.text === 'Try the treetops.', 'choice goto');
  r.next(); ok(r.done, 'goto $end ends the talk');
  first = false; acorns = 6; r = NPC.createTalk(tree, env).start();
  ok(r.cur.text === 'Back again?', 'node condition false jumps to else');
  r.next(); ok(r.cur.choices.length === 3, 'condition met shows the choice');
  r.choose(0); ok(r.cur.text === 'You found them all!' && ran.includes('take') && ran.includes('give') && flags.has('helped'), 'choice + node effects run', ran.join(','));
  const fx = NPC.formatLine('A {slow}slow{/} {big}BIG{/} {red}red{/} {var lanterns}', { getVar: () => 4 });
  ok(fx.plain === 'A slow BIG red 4' && fx.slow.has(2) && !fx.slow.has(8), 'formatLine plain + slow mask', fx.plain);
  ok(NPC.talkConditions(tree).length === 2, 'talkConditions lists distinct leaves');
  ok(NPC.normalizeDialogue({ nodes: [{ id: 'a', say: 'x' }, { id: 'a', say: 'y' }] }).nodes[1].id !== 'a', 'duplicate ids made unique');
  const loop = NPC.createTalk({ nodes: [{ id: 'a', goto: 'b' }, { id: 'b', goto: 'a' }] }).start(); ok(loop.done, 'empty goto loop terminates');
}

// ------------------------------------------------------------------ 2. NPC hub in a World
log('[2] NPC trees in play');
{
  const s = silence(); let w;
  try {
    const level = base([{ id: 'n', type: 'npc_meadow_baker', pos: [0, 1, 1.8], yaw: 180, props: { name: 'Mossby', dialogue: 'mossby' } },
      { id: 'n2', type: 'npc_meadow_baker', pos: [6, 1, 6], yaw: 180, props: { name: 'Bramble', lines: 'Old style!|Still works.' } }],
    { dialogues: { mossby: { nodes: [
      { id: 'a', say: 'First time? Have a coin.', if: { first: true }, else: 'b', do: [{ do: 'give', value: 'coin', n: 3 }] },
      { id: 'q', say: 'Will you help?', choices: [{ label: 'Sure', set: { quest: 'Acorns' }, goto: 'ok' }, { label: 'No', goto: '$end' }] },
      { id: 'ok', say: 'Thanks!', who: '@hero', goto: '$end' },
      { id: 'b', say: 'Hello again.', goto: '$end' }] } } },
    { objectives: [{ type: 'collect', tag: 'coin', count: 2, group: 'Acorns', activate: 'story', seq: 'yes' }, { type: 'talk', tag: 'npc_meadow_baker', group: 'Acorns', seq: 'yes' }] });
    w = await makeWorld(level, { scene: false });
    step(w, 0.3);
    const ctx = w.ctx, H = NPC.npcHub(ctx);
    const npc = w.entities.find((e) => e.displayName === 'Mossby');
    ok(!!npc && npc.dialogueName === 'mossby', 'NPC reads its dialogue prop');
    ok(ctx.objectives.questState('Acorns') === 'none', 'story quest starts closed');
    const coins0 = ctx.game?.coins ?? 0;
    npc.interact(); step(w, 0.05);
    const d = H.dlg;
    ok(!!d && d.text === 'First time? Have a coin.', 'tree plays from the NPC', d?.text);
    ok((ctx.game?.coins ?? 0) === coins0 + 3, 'node give effect through ctx.rules', `${coins0} -> ${ctx.game?.coins}`);
    d.shown = 999; H._next(d); ok(d.text === 'Will you help?' && d.line.choices.length === 2 && d.choices.length === 0, 'next line: choices wait for the typewriter');
    d.shown = 999; ok(d.choices.length === 2, 'choices once the line is shown');
    H._choose(d, 0);
    ok(ctx.objectives.questState('Acorns') === 'active', 'choice set {quest} starts the quest');
    const qs = ctx.objectives.quests()[0];
    ok(qs && qs.seq && qs.steps[0].active && !qs.steps[1].active, 'seq quest: only the first step is active', JSON.stringify(qs?.steps.map((s) => s.active)));
    ok(d.text === 'Thanks!' && d.speaker?.hero, 'hero speaker line');
    d.shown = 999; H._next(d); ok(!H.panel, 'talk closes at $end');
    step(w, 0.5);
    npc.interact(); step(w, 0.05);
    ok(H.dlg?.text === 'Hello again.', 'first-time memory: second talk takes the else branch', H.dlg?.text);
    H.closePanel(); step(w, 0.5);
    ctx.objectives.report('collect', { tag: 'coin', n: 2 });
    const q2 = ctx.objectives.quests()[0];
    ok(q2.steps[0].done && q2.steps[1].active, 'finishing step 1 opens step 2');
    const legacy = w.entities.find((e) => e.displayName === 'Bramble');
    legacy.interact(); step(w, 0.05);
    ok(H.dlg?.text === 'Old style!', 'legacy lines still play');
    H.dlg.shown = 999; H._next(H.dlg); ok(H.dlg?.text === 'Still works.', 'legacy next line');
    H.closePanel();
    // rules say with a dialogue (hub playDialogue)
    const pd = H.playDialogue('mossby', npc); ok(!!pd && pd.text === 'Hello again.', 'hub.playDialogue by name');
    H.closePanel();
  } catch (e) { s.restore(); ok(false, 'world dialogue block threw', e.stack); } finally { s.restore(); try { w?.dispose(); } catch (e) {} }
}

// ------------------------------------------------------------------ 3. quests: polled steps
log('[3] quest steps');
{
  const s = silence(); let w;
  try {
    const level = base([{ id: 'm', type: 'ground_slab', pos: [8, 0.5, 0], scale: [1, 1, 1], props: { name: 'Old Mill' } }], { vars: { lanterns: 0 } },
      { objectives: [{ type: 'counter', tag: 'lanterns', count: 3, group: 'Lights', seq: 'yes' }, { type: 'flag', tag: 'rang bell', group: 'Lights', seq: 'yes' }, { type: 'reach', tag: 'Old Mill', group: 'Lights', seq: 'yes' }] });
    w = await makeWorld(level, { scene: false }); step(w, 0.2);
    const ctx = w.ctx, O = ctx.objectives;
    ok(O.questState('Lights') === 'active', 'quest without activation is open at start');
    ctx.rules.vars.set('lanterns', 2); step(w, 0.3); ok(O.list[0].n === 2 && O.list[0].n < O.list[0].count, 'counter step shows progress');
    ctx.rules.vars.set('lanterns', 3); step(w, 0.3); ok(O.list[0].n >= 3 && O.list[1].active, 'counter step completes, flag step opens');
    ctx.rules.flags.set('rang bell', true); step(w, 0.3); ok(O.list[1].n >= 1 && O.list[2].active, 'flag step completes');
    ctx.player.pos.set(8, 1, 0.5); step(w, 0.3); ok(O.list[2].n >= 1, 'reach step by part name');
    ok(O.questState('Lights') === 'done', 'quest done');
  } catch (e) { s.restore(); ok(false, 'quest block threw', e.stack); } finally { s.restore(); try { w?.dispose(); } catch (e) {} }
}

// ------------------------------------------------------------------ 4. director
log('[4] director');
{
  const C = DIR.normalizeCutscene({ tracks: [{ kind: 'camera', shots: [{ pos: [0, 5, 10], look: [0, 0, 0], trans: 'cut', hold: 1 }, { pos: [10, 5, 0], look: [0, 0, 0], trans: 'arc', dur: 1, hold: 1 }] }] });
  const start = { pos: new E.THREE.Vector3(0, 10, 20), look: new E.THREE.Vector3(), fov: 60 };
  const a = DIR.sampleCamera(C, 0.5, start, null).pos.clone(), b = DIR.sampleCamera(C, 1.5, start, null).pos.clone(), c = DIR.sampleCamera(C, 3, start, null).pos.clone();
  ok(a.distanceTo(new E.THREE.Vector3(0, 5, 10)) < 1e-6, 'cut shot is exact');
  ok(Math.abs(b.length() - Math.hypot(5, 10)) < 0.05, 'arc transition keeps the distance to the look point', b.length().toFixed(3));
  ok(c.distanceTo(new E.THREE.Vector3(10, 5, 0)) < 1e-6, 'final shot pose');
  const legacy = DIR.normalizeCutscene([{ orbit: { center: [0, 0, 0], radius: 5, height: 2, from: 0, to: 1 }, dur: 0.5, hold: 1 }]);
  ok(legacy.shots[0].move === 'orbit' && legacy.length === 1.5, 'legacy shots array normalises');

  const s = silence(); let w;
  try {
    const level = base([{ id: 'n', type: 'npc_meadow_baker', pos: [3, 1, 3], yaw: 0, props: { name: 'Mossby' } }], {
      cutscenes: {
        intro: { opts: { start: 'levelStart' }, tracks: [{ kind: 'camera', shots: [{ pos: [0, 4, 8], look: [0, 1, 0], trans: 'cut', hold: 0.6 }] }] },
        walk: { opts: { once: true }, tracks: [
          { kind: 'camera', shots: [{ pos: [0, 6, 12], look: [3, 1, 3], trans: 'glide', dur: 0.5, hold: 1.5, target: 'Mossby' }] },
          { kind: 'actor', target: 'Mossby', keys: [{ at: 0.2, do: 'walk', pts: [[6, 1, 3]] }, { at: 1.6, do: 'emote', value: 'happy' }] },
          { kind: 'words', items: [{ at: 0.1, text: 'Follow me!', who: 'Mossby', dur: 0.5, wait: true }] },
          { kind: 'signal', items: [{ at: 1.0, channel: 'B', pulse: false }] }] },
      },
      rules: [{ id: 'r1', when: { on: 'channelOn', channel: 'C' }, then: [{ do: 'playCutscene', value: 'walk' }] }],
    }, { objectives: [{ type: 'watch', tag: 'walk', group: 'See it' }] });
    w = await makeWorld(level, { scene: false });
    const ctx = w.ctx, D = ctx.director;
    step(w, 0.1);
    ok(D.active && D.name === 'intro', 'levelStart cutscene autoplays', D.name);
    ok(!!ctx.cutscene, 'ctx.cutscene set while a camera scene plays');
    step(w, 1.0); ok(!D.active, 'intro ends by itself');
    ok(ctx.cutscenes.has('walk') && ctx.cutscenes.names().length === 2, 'ctx.cutscenes api');
    ctx.signals.set('C', true); step(w, 0.05);
    ok(D.active && D.name === 'walk', 'rules playCutscene plays a named cutscene through ctx.cutscenes', D.name);
    const npc = w.entities.find((e) => e.displayName === 'Mossby');
    step(w, 0.7);
    ok(D._waitKey === true && D.t < 0.61, 'waiting caption holds the clock', `wait ${D._waitKey} t ${D.t.toFixed(2)}`);
    ctx.input.jump.pressed = true; step(w, 1 / 60); ctx.input.jump.pressed = false;
    step(w, 0.6);
    ok(npc.pos.x > 3.5, 'actor track moves the NPC', npc.pos.x.toFixed(2));
    step(w, 0.4);
    ok(!!ctx.signals.get('B'), 'signal item switches a channel');
    // skip: hold jump
    ctx.input.jump.held = true; for (let i = 0; i < 60; i++) { ctx.input.jump.held = true; w.update(1 / 60); }
    ctx.input.jump.held = false;
    ok(!D.active, 'holding jump skips');
    ok(Math.abs(npc.pos.x - 6) < 0.3, 'skip lands actors on their final pose', npc.pos.x.toFixed(2));
    ok(ctx.objectives.questState('See it') === 'done', 'watch step completes from the cutscene event');
    ok(ctx.cutscenes.play('walk') === true && !D.active, 'once: second play refused (but known)');
    ok(ctx.cutscenes.play('nope') === false, 'unknown cutscene -> false');
    ok(D.play([{ pos: [1, 2, 3], look: [0, 0, 0], dur: 0.2, hold: 0.2 }]) === true, 'legacy play(shots) still works');
    step(w, 0.6); ok(!D.active, 'legacy shots finish');
  } catch (e) { s.restore(); ok(false, 'director block threw', e.stack); } finally { s.restore(); try { w?.dispose(); } catch (e) {} }
}

// ------------------------------------------------------------------ 5. editor models (pure parts of the dialogue / cutscene editors)
{
  const s = silence();
  try {
    const DE = await import('../../src/editor/game/DialogueEditor.js');
    const { formatLine, createTalk } = await import('../../src/systems/npc.js');
    const tree = { start: 'a', nodes: [{ id: 'a', say: 'Hi {b}there{/b}!' }, { id: 'a.2', say: 'Pick', choices: [{ label: 'Yes', goto: 'y', do: [{ do: 'quest', value: 'Q' }] }, { label: 'Rich?', goto: 'y', if: { item: 'coin', count: 3 } }, { label: 'No', goto: '$end' }] }, { id: 'y', say: 'Yay', goto: '$end' }] };
    const sc = DE.scriptFromTree(tree);
    s.restore();
    ok(sc.branches.length === 2 && sc.branches[0].name === 'a' && sc.branches[0].rows.filter((r) => r.kind === 'choice').length === 3, 'scriptFromTree: branches and choice rows', JSON.stringify(sc.branches.map((b) => [b.name, b.rows.length])));
    const t2 = DE.treeFromScript(sc);
    const walk = (t, picks) => { const T = createTalk(t, { cond: (c) => c.item ? false : true, run: () => {} }); T.start(); const said = []; let g = 0; while (!T.done && g++ < 20) { said.push(T.line?.text); if (T.line?.choices?.length) T.choose(picks.shift() ?? 0); else T.next(); } return said.join('|'); };
    ok(walk(tree, [0]) === walk(t2, [0]) && walk(tree, [1]) === walk(t2, [1]), 'tree -> script -> tree plays the same', walk(tree, [0]) + ' / ' + walk(t2, [0]));
    const f = formatLine('A {b}bold{/b} and {wave}wavy{/} end');
    ok(f.plain === 'A bold and wavy end' && f.segs.some((x) => x.fx === 'bold' && x.t === 'bold') && f.segs.some((x) => x.fx === 'wave'), 'formatLine: {b}..{/b} and closing tags', JSON.stringify(f.segs));
    const CE = await import('../../src/editor/game/CutsceneEditor.js');
    const raw = CE.rawCutscene([{ pos: [1, 2, 3], look: [0, 0, 0] }]);
    ok(raw.tracks[0].kind === 'camera' && raw.tracks[0].shots.length === 1 && !raw.shots, 'rawCutscene: legacy shot arrays become a camera track');
    ok(CE.CUT_PRESETS.length === 5, 'five cutscene presets');
  } catch (e) { s.restore(); ok(false, 'editor model block threw', e.stack); } finally { s.restore(); }
}

log(`\n[v2_story] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`);
if (fail) { for (const f of fails) log('  - ' + f); process.exitCode = 1; }
