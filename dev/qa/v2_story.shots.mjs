// V2-09 Story: real-build visual check at 1280x720. Editor: Talk panel with a townsfolk selected, the Dialogue window (Script,
// Tree, Try it), the Cutscene timeline (+ a scrubbed preview with captions). Play: the dialogue box with portrait and choices,
// a cutscene with captions, the quest log (multi-step quest).
// Run: node dev/qa/v2_story.shots.mjs [--dist /tmp/v2-09/dist] [--out /tmp/v2-09/shots]
import fs from 'fs';
import { openApp, sleep, log, opt } from './lib.mjs';
const OUT = opt('out', '/tmp/v2-09/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = opt('dist', '/tmp/v2-09/dist');
const P = (id, type, pos, props = {}, scale = [1, 1, 1], yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale, props });
const parts = [P('g', 'block', [0, -0.5, 0], {}, [14, 1, 14]), P('s', 'start', [0, 0, 6]), P('npc', 'npc_meadow_baker', [0, 0, 1], { name: 'Baker Bun', dialogue: 'Bakery' }), P('kid', 'npc_meadow_kid', [4, 0, -2], { name: 'Pip', lines: 'Have you seen my kite?|It flew over the hill!' })];
for (let i = 0; i < 4; i++) parts.push(P('c' + i, 'coin', [-5 + i * 1.5, 0.8, -4]));
parts.push(P('dr', 'door', [-5, 0, -6], { channel: 'door', name: 'Garden door' }));
const Bakery = { start: 'start', nodes: [
  { id: 'start', say: 'Oh, hello! Fresh buns, straight from the oven.', emote: 'happy' },
  { id: 'start.2', say: 'Could you fetch me {b}four golden coins{/b}? My till is empty.', choices: [
    { label: 'Sure, I can help!', goto: 'yes', do: [{ do: 'quest', value: 'Baker' }] },
    { label: 'What do I get?', goto: 'reward' },
    { label: 'I already have them', goto: 'thanks', if: { item: 'coin', count: 4 } },
    { label: 'Maybe later', goto: '$end' }] },
  { id: 'yes', who: 'Baker Bun', say: 'Wonderful! They are by the garden door.', emote: 'love', goto: '$end' },
  { id: 'reward', say: 'A warm cinnamon bun, of course! ~Best in the valley~', emote: 'surprised', goto: 'start.2' },
  { id: 'thanks', say: 'You are a star! Here, take this.', do: [{ do: 'setGameFlag', flag: 'baker_paid' }], goto: '$end' }] };
const Intro = { title: '', opts: { start: 'rule', skippable: true }, tracks: [
  { kind: 'camera', shots: [
    { trans: 'cut', pos: [9, 6, 10], look: [0, 1, 0], hold: 2, move: 'orbit', orbit: { deg: true, from: 0, to: 40 } },
    { trans: 'arc', dur: 1.6, hold: 1.8, pos: [2.5, 2.2, 5], look: [0, 1.2, 1], target: 'Baker Bun', move: 'push', amount: 0.2 },
    { trans: 'glide', dur: 1.2, hold: 1.5, pos: [-2, 3, -1], look: [-5, 1, -6], move: 'pan', lookTo: [-3, 1, -4] }] },
  { kind: 'actor', target: '@hero', keys: [{ at: 0.4, do: 'walk', pts: [[0, 0, 6], [1.5, 0, 4], [0.8, 0, 2.4]] }, { at: 3.4, do: 'face', face: [0, 0, 1] }] },
  { kind: 'words', items: [{ at: 2.2, who: 'Baker Bun', text: 'There you are! I have a favour to ask.', dur: 2.4 }, { at: 5.2, text: 'The garden door creaks open...', dur: 1.8 }] },
  { kind: 'signal', items: [{ at: 4.9, channel: 'door', pulse: false }] },
  { kind: 'sound', items: [{ at: 0, kind: 'music', value: 'calm' }] },
  { kind: 'screen', items: [{ at: 0, fx: 'fadeIn', dur: 0.7 }, { at: 0.3, fx: 'title', text: 'Bun Valley', sub: 'Chapter one', dur: 1.8 }] }] };
const objectives = [
  { type: 'talk', tag: 'npc_meadow_baker', group: 'Baker', seq: 'yes', label: 'Talk to Baker Bun' },
  { type: 'collect', tag: 'coin', count: 4, group: 'Baker', seq: 'yes' },
  { type: 'reach', tag: 'Garden door', group: 'Baker', seq: 'yes', label: 'Go to the garden door' },
  { type: 'talk', tag: 'npc_meadow_kid', group: 'Kite', label: 'Ask Pip about the kite', optional: true }];
const LEVEL = { version: 1, name: 'Bun Valley', settings: { killY: -30, sky: 'day', objectives }, parts, ext: { v: 3, rules: [], dialogues: { Bakery }, cutscenes: { Intro } } };

const app = await openApp(dist, { width: 1280, height: 720 });
const { pg, errors } = app;
const shot = async (n) => { await pg.screenshot({ path: `${OUT}/${n}.png` }); log('shot', n); };
const out = {};
try {
  await pg.evaluate((lvl) => { app.store.load(structuredClone(lvl)); app.editor.frameLevel?.(true); }, LEVEL);
  await sleep(1800);
  out.panels = await pg.evaluate(() => ['talk', 'dialogue', 'cutscene'].map((id) => !!app.editor.ui.panelViews?.get(id)));
  // 1) Talk panel with the baker selected
  await pg.evaluate(() => { const ed = app.editor; ed.cam.focusOn(ed.cam.goalTarget.clone().set(0, 0.5, 1), 4); ed.cam.flyT = 0; ed.setSelection(['npc']); ed.ui.openPanel('talk'); });
  await sleep(2200); await shot('1_talk_panel');
  // 1b) a townsfolk with quick lines
  await pg.evaluate(() => { app.editor.setSelection(['kid']); }); await sleep(900); await shot('1b_talk_quicklines');
  // 2) big dialogue window: script / tree / try
  await pg.evaluate(() => { app.editor.clearSelection?.(); globalThis.__tbDialogueEditor.open(app.editor, 'Bakery', { tab: 'script' }); }); await sleep(900); await shot('2_dialogue_script');
  await pg.evaluate(() => { [...document.querySelectorAll('.dg-seg .dg-btn')].find((b) => /Tree/.test(b.textContent))?.click(); }); await sleep(700); await shot('3_dialogue_tree');
  await pg.evaluate(() => { [...document.querySelectorAll('.dg-seg .dg-btn')].find((b) => /Try/.test(b.textContent))?.click(); }); await sleep(2600); await shot('4_dialogue_try');
  await pg.evaluate(() => app.editor.ui.closePanel('dialogue'));
  // 5) cutscene editor
  await pg.evaluate(() => { app.editor.ui.closePanel('talk'); globalThis.__tbCutsceneEditor.open(app.editor, 'Intro'); }); await sleep(1200); await shot('5_cutscene_timeline');
  // select shot 2 (flies the camera), then scrub to 2.8 s (preview with caption)
  await pg.evaluate(() => { document.querySelectorAll('.cs-blk.cam')[1]?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10, pointerId: 1 })); document.querySelectorAll('.cs-blk.cam')[1]?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, clientX: 10, clientY: 10, pointerId: 1 })); });
  await sleep(1400); await shot('6_cutscene_shot_selected');
  await pg.evaluate(() => { const S = globalThis.__tbCutsceneEditor.state; S.t = 2.9; document.querySelector('.cs-ruler'); S.playing = false; });
  await pg.evaluate(() => { const r = document.querySelector('.cs-ruler').getBoundingClientRect(); const S = globalThis.__tbCutsceneEditor.state; const x = r.left + 2.9 * S.view.z; const ev = (t) => new PointerEvent(t, { bubbles: true, button: 0, clientX: x, clientY: r.top + 5, pointerId: 2 }); const el = document.querySelector('.cs-ruler'); el.dispatchEvent(ev('pointerdown')); el.dispatchEvent(ev('pointerup')); });
  await sleep(700); await shot('7_cutscene_preview');
  // play the preview to the end
  await pg.evaluate(() => { const S = globalThis.__tbCutsceneEditor.state; S.t = 0.5; S.view.play.click(); }); await sleep(1200); await shot('7b_cutscene_playing');
  await sleep(4000);
  out.previewEnded = await pg.evaluate(() => { const S = globalThis.__tbCutsceneEditor.state; return { preview: S.preview, t: S.t }; });
  // actor key selected: path widget shown
  await pg.evaluate(() => { const S = globalThis.__tbCutsceneEditor.state; if (S.preview) S.view.stopBtn.click(); });
  await pg.evaluate(() => { const S = globalThis.__tbCutsceneEditor.state; S.view && (S.sel = { k: 'key', tr: 0, i: 0 }); globalThis.__tbCutsceneEditor.open(app.editor, 'Intro'); });
  await sleep(1400); await shot('8_cutscene_actor_path');
  out.undo = await pg.evaluate(() => app.editor.history.undoStack.length);
  await pg.evaluate(() => app.editor.ui.closePanel('cutscene'));
  // 9) play: dialogue with the baker
  await pg.evaluate(() => app.enterPlay()); await sleep(3000);
  await shot('9_play_questlog');
  out.play = await pg.evaluate(() => { const w = app.world; const npc = w.ctx.entities.find((e) => e.part?.id === 'npc'); w.player.teleport(npc.pos.clone().add(new npc.pos.constructor(0, 0, 1.6))); return { npc: !!npc, quests: w.ctx.objectives?.quests?.().map((q) => q.name + ':' + q.state) }; });
  await sleep(600);
  await pg.evaluate(() => { const w = app.world; const npc = w.ctx.entities.find((e) => e.part?.id === 'npc'); npc.interact(w.ctx, w.player); });
  await sleep(2400); await shot('10_play_dialogue');
  // wait until the line has typed out (headless frames are slow)
  const tap = async (k) => { const n = k === 'Digit1' ? 0 : -1; await pg.evaluate((n) => { const b = n >= 0 ? document.querySelector('.hn-choice[data-i="0"]') : document.querySelector('.hn-dlg.sd'); b?.click(); }, n); };
  const typed = async () => { for (let i = 0; i < 60; i++) { const ok = await pg.evaluate(() => { const d = app.world.ctx._npcHub?.dlg; return !d || d.shown >= String(d.text || '').length; }); if (ok) return; await sleep(200); } };
  await typed(); await tap('KeyE'); await sleep(400); await typed(); await sleep(600); await shot('11_play_dialogue_choices');
  await tap('Digit1'); await sleep(400); await typed(); await sleep(400); await shot('12_play_dialogue_reply');
  for (let i = 0; i < 6; i++) { await typed(); await tap('KeyE'); await sleep(300); }
  await sleep(1500); await shot('13_play_questlog_after');
  out.quests = await pg.evaluate(() => app.world.ctx.objectives?.quests?.().map((q) => ({ n: q.name, s: q.state, cur: q.current, done: q.doneCount, total: q.total })));
  // 14) the cutscene in play
  const dt = () => pg.evaluate(() => +app.world.ctx.cutscenes.director.t.toFixed(2));
  await pg.evaluate(() => app.world.ctx.cutscenes.play('Intro', { force: true }));
  const waitT = async (t) => { for (let i = 0; i < 80 && (await dt()) < t; i++) await sleep(150); };
  await waitT(0.9); out.t14 = await dt(); await shot('14_play_cutscene_title');
  await waitT(2.9); out.t15 = await dt(); await shot('15_play_cutscene_caption');
  await waitT(5.6); out.t16 = await dt(); await shot('16_play_cutscene_late');
  await sleep(3500);
  out.cutDone = await pg.evaluate(() => ({ active: app.world.ctx.cutscenes.active, door: app.world.ctx.channels?.get?.('door') }));
  await shot('17_play_after_cutscene');
} finally {
  log('result', JSON.stringify(out, null, 1));
  log('errors', errors.length ? errors.slice(0, 12).join('\n') : 'none');
  await app.close();
}
