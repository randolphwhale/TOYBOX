// W5a-SCHOOL Maker's Trail, track B6 Make a Game (editor_ux 12 / 13: Game Board, hubs and doors, unlocks, title / saves / credits,
// talk and cutscenes, share). Game lessons drive the real Game Board (window.__tbGameBoard). A lesson's game is recognised by its title
// (the scratch level's name, which makeLevelAGame copies), so done() stays state-based and a reload resumes. cleanup() closes and deletes
// the lesson's game(s) and reopens the game the maker had open before (the maker's own level comes back through ed.restoreLevel).
import { scratch, place, ofType, first, select, patch, setExtKey, ext, panelOpen, inPlay, waitFor } from '../util.js';
import { LIB } from '../lib.js';
import { playStep, backStep } from './b1_basics.js';

const GB = () => globalThis.__tbGameBoard || null;
const app = () => globalThis.app || null;
const game = () => GB()?.currentGame?.() || null;
const ours = (name) => game()?.title === name;
const lids = () => { const g = game(); return g ? (g.worlds || []).flatMap((w) => w.levels) : []; };
const second = () => lids().find((id) => id !== 'l1') || null;
const gamePlaying = () => !!app()?.runner && !app().runner.disposed && app()?.mode === 'play';
const tgt = (v) => String(v || '').replace(/^game:/, '').split('#')[0];
// the board's own commit (label, undo snapshot, save, repaint): GameBoard keeps it private, the QA API exposes its state
function boardCommit(label) {
  const b = GB(); const S = b?.state; if (!S?.game) return;
  if (S.snap) { S.undo.push({ label, json: S.snap }); S.redo.length = 0; }
  S.snap = JSON.stringify(S.game); b.flush?.(); if (S.open) b.render?.();
}
const boardMark = () => GB()?.state?.undo?.length ?? 0;
const boardBack = (mark) => () => { const b = GB(); while (b && (b.state?.undo?.length ?? 0) > mark) b.undo(); };
function dropGames(name) {
  const b = GB(); if (!b) return;
  try { b.closeGameBoard?.(); } catch (e) {}
  if (game()?.title === name) { try { b.closeGame(); } catch (e) {} }
  try { for (const g of LIB.gameProject.listGames()) if (g.title === name) LIB.gameProject.deleteGame(g.id); } catch (e) {}
}
// step 0 of each game lesson: a game the maker had open is closed (and reopened at the end); the scratch level stays in the editor
function guard(name) {
  return (ed, s) => {
    const g = game(); if (!g || g.title === name) return;
    s.L.prev = g.id; const keep = ed.store.toJSON();
    try { GB().closeGameBoard?.(); GB().closeGame(); } catch (e) {}
    if (ed.store.getLevel().name !== keep.name) ed.loadScratch ? ed.loadScratch(keep) : ed.store.load(keep);
  };
}
const cleanupFor = (name) => (ed, L) => { dropGames(name); if (L?.prev) { try { GB()?.openGame?.(L.prev); GB()?.closeGameBoard?.(); } catch (e) {} } };
function makeGameStep(name, say) {
  return { say: say || 'Click **Make this a game** beside the level name at the top (or *File ▸ Make this level a game*).', sub: 'Your level becomes level 1-1 of World 1, with a title screen and credits already made.',
    target: { el: '.tb-crumb-game' }, enter: guard(name), done: () => ours(name),
    demo: async (ed, s, g) => { GB().makeLevelAGame(ed); if (g.show) s.afterShow = () => dropGames(name); } };
}
function openBoard(ed) { const b = GB(); if (b && !b.boardOpen()) b.openGameBoard(ed); }
function addLevelStep(say) {
  return { say: say || 'On the Game Board, press **+ Level** under World 1 and pick **Short course**.', sub: 'Any starter works. You can also add a saved level or one from a code.',
    target: { el: '.gb-addlevel' }, done: () => lids().length >= 2,
    demo: async (ed, s, g) => { openBoard(ed); const m = boardMark(); const st = LIB.templates.LEVEL_STARTERS.find((t) => t.id === 'course') || LIB.templates.LEVEL_STARTERS[0];
      GB().addLevelTo(null, st.build({ name: 'Second Course', seed: 7, themeIndex: 0 })); if (g.show) s.afterShow = boardBack(m); } };
}
const backToLevelStep = { say: 'Press [Esc] (or the board’s close button) to go back to level 1-1 in the editor.', sub: 'The chip at the top shows which level of the game you are editing.',
  done: () => !GB()?.boardOpen?.() && GB()?.editingLevel?.() === 'l1', demo: async () => { GB().closeGameBoard(); } };
function gamePlayStep(say, from = 'l1', sub) {
  return { say, sub, done: () => gamePlaying(),
    demo: async () => { const b = GB(); b.closeGameBoard?.(); if (from === 'title') b.playGame(); else b.playFrom(from, 'fresh'); await waitFor(gamePlaying, 8000); } };
}
const gameBackStep = { say: 'Press [Esc] and choose the exit (or finish the level) to come back to the editor.', done: () => !gamePlaying() && app()?.mode !== 'play',
  demo: async () => { try { app().runner?.exit?.(); } catch (e) {} await waitFor(() => !gamePlaying(), 4000); try { if (app()?.mode === 'play') app().exitPlay(); } catch (e) {} } };

const npc = (ed) => first(ed, (p) => /^npc_|rpg_quest_giver|villager/.test(p.type));
const talkOf = (ed, p) => { const n = p?.props?.dialogue; const d = n ? ext(ed).dialogues?.[n] : null; return Array.isArray(d?.nodes) ? d.nodes.filter((x) => String(x.say || '').trim()) : []; };
const cuts = (ed) => Object.values(ext(ed).cutscenes || {});
const shots = (c) => { const t = (c?.tracks || []).find((x) => x?.kind === 'camera'); return t?.shots?.length || (Array.isArray(c) ? c.length : 0); };
const allShots = (ed) => cuts(ed).reduce((a, c) => a + shots(c), 0);
const shareCur = () => { try { return globalThis.__tbShare?.current?.() || null; } catch (e) { return null; } };
const shareOpen = (kind) => { const c = shareCur(); return !!(c?.open !== false && c?.el?.isConnected && c.el.dataset.share === kind) ? c : null; };

const N1 = 'Puddle Hop', N2 = 'Mossy Plaza', N3 = 'Berry Trail', N4 = 'Lantern Fair';
export default [
  {
    id: 'b6-level-to-game', track: 'B6', title: 'Level to Game', minutes: 4, blurb: 'Game Board, add levels, play from the title', keywords: 'game board worlds levels make a game',
    start: () => scratch(N1, [['coin', [-2, 1, -2]], ['coin', [0, 1, 0]], ['coin', [2, 1, 2]], ['block', [0, 1, 6], { scale: [2, 1, 2] }], ['goal_star', [0, 2.2, 6]]]),
    cleanup: cleanupFor(N1),
    finish: { say: 'That was a whole game: title screen, two levels in order, credits. Your own game lives in the Library, next to this one.' },
    steps: [
      makeGameStep(N1),
      addLevelStep(),
      gamePlayStep('Press **Play** on the board (top right) and pick *From level 1-1*: clear it and the next level follows.', 'l1', 'Play the game from the title to see it exactly as players will.'),
      gameBackStep,
    ],
  },
  {
    id: 'b6-hubs-doors', track: 'B6', title: 'Hubs and Doors', minutes: 5, blurb: 'Level doors, star gates, entrances', keywords: 'hub door progress door entrance star gate',
    start: () => scratch(N2, [['block', [5, 1, 4], { scale: [1, 1, 1] }], ['goal_star', [-6, 1, 8]]]),
    cleanup: cleanupFor(N2),
    finish: { say: 'A hub is just a level with doors. Doors show the stars won behind them; a star gate keeps the hard part shut until the player is ready.' },
    steps: [
      makeGameStep(N2),
      addLevelStep(),
      backToLevelStep,
      { say: 'Search the palette for *door* and place a **Level Door** in the middle of the plaza.', target: { palette: 'progress_door' },
        done: (ed) => ofType(ed, 'progress_door').length > 0, demo: async (ed) => { place(ed, 'progress_door', [0, 1, 6]); } },
      { say: 'Select the door. Under **Leads to**, choose *Another level*, then *Second Course*.', sub: 'Arrives at can be another door or an Entrance in that level.', target: { prop: 'target' },
        done: (ed) => ofType(ed, 'progress_door').some((p) => tgt(p.props.target) && tgt(p.props.target) !== 'l1'),
        demo: async (ed) => { const d = first(ed, 'progress_door'); select(ed, d); patch(ed, d, () => ({ props: { target: second() } }), 'Change Leads to'); } },
      { say: 'Place a **Star Gate** across the path to the door (search *gate*), then a **Bonus Star** on the little block to open it.', sub: 'Stars needed: 1. The gate counts every star in the game.',
        done: (ed) => ofType(ed, 'star_gate').length > 0 && ofType(ed, 'bonus_star').length > 0,
        demo: async (ed) => { if (!ofType(ed, 'star_gate').length) place(ed, 'star_gate', [0, 1, 3], { props: { stars: 1 } }); if (!ofType(ed, 'bonus_star').length) place(ed, 'bonus_star', [5, 2.2, 4]); } },
      gamePlayStep('Press **Play from here** on the chip at the top: grab the bonus star, pass the gate, walk through the door.'),
      gameBackStep,
    ],
  },
  {
    id: 'b6-unlocks', track: 'B6', title: 'Unlocks and Collectibles', minutes: 4, blurb: 'Bonus stars and what opens what', keywords: 'unlock arrow stars collectible bonus star needs',
    start: () => scratch(N3, [['block', [-5, 1, 4], { scale: [1, 2, 1] }], ['coin', [0, 1, 2]], ['coin', [0, 1, 4]], ['goal_star', [4, 1, 9]]]),
    cleanup: cleanupFor(N3),
    finish: { say: 'Arrows on the board are unlocks: cleared levels, star counts, items or story flags. Bonus stars are what players hunt for.' },
    steps: [
      makeGameStep(N3),
      { say: 'Back in the editor ([Esc] closes the board), place a **Bonus Star** on top of the tall block.', sub: 'Bonus stars count towards unlocks and show on the level’s card.', target: { palette: 'bonus_star' },
        enter: () => { try { GB()?.closeGameBoard?.(); } catch (e) {} },
        done: (ed) => ofType(ed, 'bonus_star').length > 0, demo: async (ed) => { GB().closeGameBoard?.(); place(ed, 'bonus_star', [-5, 3.2, 4]); } },
      { ...addLevelStep('Open the **Game Board** (the chip’s *Board* button or [Esc]) and add a second level with **+ Level**.'), target: { el: '.gb-chip-btn.primary, .gb-addlevel' } },
      { say: 'Click the arrow into the second level and change what it needs to **Stars: 1**.', sub: 'Drag from a card’s arrow handle onto another card to make a new unlock.', target: { el: '.gb-arrow, .gb-link' },
        done: () => { const g = game(); const id = second(); return !!(g && id && LIB.unlocks.needsOf(g, id)?.stars >= 1); },
        demo: async (ed, s, g) => { openBoard(ed); const m = boardMark(); LIB.unlocks.setNeedKind(game(), second(), 'stars', 1); boardCommit('Needs 1 star'); if (g.show) s.afterShow = boardBack(m); } },
      gamePlayStep('Play from level 1-1: take the bonus star, clear the level, and the second level opens.'),
      gameBackStep,
    ],
  },
  {
    id: 'b6-title-credits', track: 'B6', title: 'Title, Saves, Credits', minutes: 4, blurb: 'Logo, lives, your name in lights', keywords: 'title screen logo save files lives credits',
    start: () => scratch(N4, [['coin', [-3, 1, 3]], ['coin', [3, 1, 3]], ['goal_star', [0, 1, 8]]], { sky: 'sunset' }),
    cleanup: cleanupFor(N4),
    finish: { say: 'The title screen, the save files and the credits are what make it feel like a real game. All of it is on the board.' },
    steps: [
      makeGameStep(N4),
      { say: 'Click the **Title screen** card on the board and type a new logo.', target: { el: '.gb-fe-title' },
        done: () => { const g = game(); return !!g && ours(N4) && String(g.titleScreen?.logo || '') !== N4; },
        demo: async (ed, s, g) => { openBoard(ed); const m = boardMark(); game().titleScreen.logo = 'Lantern Fair!'; boardCommit('Title logo'); if (g.show) s.afterShow = boardBack(m); } },
      { say: 'Open the **Saves & options** tab and under **When the hero dies** choose **Limited** lives.', sub: 'Running out of lives sends the player back to the hub or map. You choose what else a death costs.',
        done: () => (game()?.options?.dying?.lives || 0) > 0,
        demo: async (ed, s, g) => { openBoard(ed); const m = boardMark(); game().options.dying = { ...game().options.dying, lives: 3 }; boardCommit('3 lives'); if (g.show) s.afterShow = boardBack(m); } },
      { say: 'Open the **Credits & story** tab and add a name under *Made by*.', target: { el: '.gb-fe-credits' },
        done: () => (game()?.credits?.sections || []).reduce((a, sct) => a + (sct.names || []).length, 0) >= 2,
        demo: async (ed, s, g) => { openBoard(ed); const m = boardMark(); const c = game().credits; if (!c.sections.length) c.sections.push({ title: 'Made by', names: [] }); c.sections[0].names = [...(c.sections[0].names || []), 'Lad the Helper']; if (c.sections[0].names.length < 2) c.sections[0].names.push('Friends'); boardCommit('Credits'); if (g.show) s.afterShow = boardBack(m); } },
      gamePlayStep('Press **Play ▸ From the title**: see your logo, start a save file and play.', 'title'),
      gameBackStep,
    ],
  },
  {
    id: 'b6-talk-cutscenes', track: 'B6', title: 'Talk and Cutscenes', minutes: 5, blurb: 'A conversation and a camera shot', keywords: 'dialogue talk npc conversation cutscene camera shot story',
    start: () => scratch('Windmill Hill', [['npc_meadow_farmer', [3, 1, -3], { yaw: 3.14, props: { name: 'Farmer Tilly', wander: 0 } }], ['door', [0, 1, 8], { props: { channel: 'door' } }], ['goal_star', [0, 1, 12]]]),
    finish: { say: 'Talk lives on the townsfolk; cutscenes live in the level. Both are undoable and both play the same way every time.' },
    steps: [
      { say: 'Select the farmer and click **Talk** on the floating bar.', sub: 'The Talk tab writes conversations like a chat.', target: { part: (p) => /^npc_/.test(p.type) },
        done: (ed) => panelOpen(ed, 'talk') && ed.selectedParts().some((p) => /^npc_/.test(p.type)), demo: async (ed) => { select(ed, npc(ed)); ed.ui.openPanel('talk'); } },
      { say: 'Type what the farmer says, press [Enter], and type a second line.', sub: 'Tab at the start of a line makes it a choice for the player.',
        done: (ed) => talkOf(ed, npc(ed)).length >= 2,
        demo: async (ed) => { const p = npc(ed); setExtKey(ed, 'dialogues', { ...(ext(ed).dialogues || {}), 'Tilly chat': { nodes: [{ id: 'start', say: 'The wind is up today!', goto: 'n2' }, { id: 'n2', say: 'The door past the mill opens for brave walkers.' }], start: 'start' } }, 'New dialogue');
          patch(ed, p, () => ({ props: { dialogue: 'Tilly chat' } }), 'Give a conversation'); } },
      { say: 'Open the **Cutscene** drawer (*Panels ▸ Cutscene*) and choose **New ▸ Door reveal**.', sub: 'A preset: the camera cuts to the door, a signal opens it, and the view swings back.',
        enter: (ed, s) => { s.L.shots0 = allShots(ed); }, done: (ed) => cuts(ed).length > 0,
        demo: async (ed) => { setExtKey(ed, 'cutscenes', { ...(ext(ed).cutscenes || {}), 'Door reveal': LIB.cutscene.makePreset(ed, 'door') }, 'New cutscene'); } },
      { say: 'Fly the view to a nice angle on the windmill hill and press [K]: **Add shot here**.', enter: (ed, s) => { s.L.shots1 = allShots(ed); },
        done: (ed, s) => allShots(ed) > (s.L.shots1 ?? 0),
        demo: async (ed) => { const m = { ...(ext(ed).cutscenes || {}) }; const k = Object.keys(m)[0]; const c = structuredClone(m[k]); let t = (c.tracks || (c.tracks = [])).find((x) => x?.kind === 'camera'); if (!t) c.tracks.push(t = { kind: 'camera', shots: [] });
          const cp = ed.cam?.camera?.position || { x: 8, y: 6, z: -6 }; const tg = ed.cam?.target || { x: 0, y: 1, z: 4 };
          t.shots.push({ trans: 'glide', dur: 1.4, hold: 1, pos: [+cp.x.toFixed(2), +cp.y.toFixed(2), +cp.z.toFixed(2)], look: [+tg.x.toFixed(2), +tg.y.toFixed(2), +tg.z.toFixed(2)] }); m[k] = c; setExtKey(ed, 'cutscenes', m, 'Add shot'); } },
      { say: 'In the cutscene settings set **When it plays** to *When the level starts*.', done: (ed) => cuts(ed).some((c) => c?.opts?.start === 'levelStart'),
        demo: async (ed) => { const m = { ...(ext(ed).cutscenes || {}) }; const k = Object.keys(m)[0]; const c = structuredClone(m[k]); c.opts = { ...(c.opts || {}), start: 'levelStart' }; m[k] = c; setExtKey(ed, 'cutscenes', m, 'When it plays'); } },
      playStep('Play: watch your cutscene, then walk up to Tilly and press {action} to talk.'),
      backStep(),
    ],
  },
  {
    id: 'b6-share', track: 'B6', title: 'Share It', minutes: 3, blurb: 'Codes, files, importing', keywords: 'share code export import file link friend',
    start: () => scratch('Pebble Bridge', [['block', [0, 1, 4], { scale: [1, 1, 3] }], ['coin', [0, 2.2, 2]], ['coin', [0, 2.2, 6]], ['goal_star', [0, 1, 11]]]),
    cleanup: () => { try { shareCur()?.close?.(); } catch (e) {} },
    finish: { say: 'A code is the whole level in text: paste it in a chat or a note. A .toybox file does the same for big games.' },
    steps: [
      { say: 'Open **File ▸ Share / export this level…** and wait for the code.', sub: 'Copy puts it on the clipboard; *Download* saves a .toybox file.',
        done: (ed, s) => { const c = shareOpen('export'); if (c?.code) { s.L.code = c.code; return true; } return false; },
        demo: async (ed, s) => { globalThis.__tbShare.openLevelExport(); await waitFor(() => shareOpen('export')?.code, 6000); s.L.code = shareOpen('export')?.code; } },
      { say: 'Press **Copy**, close the box, then open **File ▸ Import a level or game…** and paste the code.', sub: 'Pasting a link works too.',
        done: () => !!shareOpen('import')?.el.querySelector('[data-act="play"]'),
        demo: async (ed, s) => { try { shareCur()?.close?.(); } catch (e) {} const d = globalThis.__tbShare.openImport(); const ta = d?.el?.querySelector('textarea');
          if (ta) { ta.value = s.L.code || shareCur()?.code || ''; ta.dispatchEvent(new Event('input', { bubbles: true })); } await waitFor(() => shareOpen('import')?.el.querySelector('[data-act="play"]'), 6000); } },
      { say: 'Press **Play now**: this is exactly what a friend sees.', target: { el: '[data-act="play"]' }, done: () => inPlay(),
        demo: async () => { shareOpen('import')?.el.querySelector('[data-act="play"]')?.click(); await waitFor(inPlay, 6000); } },
      backStep(),
    ],
  },
];
