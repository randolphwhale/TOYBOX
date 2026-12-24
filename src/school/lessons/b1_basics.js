// W5a-SCHOOL Maker's Trail, track B1 Basics. Every step is done by the maker and detected from editor state (see ../engine.js).
import { scratch, place, placeMany, count, ofType, first, sel, select, patch, inPlay, moved, isLand, isCoin, partGroups, waitFor, playAndBack } from '../util.js';

const enterPlay = async (ed, g, here = false) => { await g.point({ cmd: here ? 'play.here' : 'play.play' }); await g.click(); if (here) ed.playFromHere(); else ed.play(); if (!g.show) await waitFor(() => inPlay(), 15000); else await g.wait(1200); };
const leave = async () => { if (inPlay()) globalThis.app?.leavePlay?.(); await waitFor(() => !inPlay(), 6000); };
// shared steps
export const playStep = (say = 'Press **Play** (top right, or [P]) and try it.', sub = 'Run with the move keys, jump with the jump key.') =>
  ({ say, sub, target: { cmd: 'play.play' }, done: () => inPlay(), demo: (ed, s, g) => enterPlay(ed, g) });
export const backStep = (say = 'Press [Backspace] to come back to the editor.') =>
  ({ say, sub: 'Everything you built is still here.', done: (ed, s) => !inPlay() && s.seen('edit'), demo: () => leave() });

const BLOCK = 'block';
export default [
  {
    id: 'b1-first-level', track: 'B1', title: 'First Level', minutes: 2, blurb: 'Ground, Start, Goal, Play', keywords: 'start goal ground play first',
    start: () => scratch('My First Level', [], { ground: false, start: false }),
    finish: { say: 'That is a whole level: somewhere to stand, somewhere to start and a way to win. Everything else is more of the same.' },
    steps: [
      { say: 'Find **Big Ground**: type *ground* in the palette search box, then click its tile.', sub: 'The palette on the left holds every part. Search is the quickest way in.',
        target: { palette: 'terrain_block' }, done: (ed) => ed.placeType === 'terrain_block' || ed.store.parts.some((p) => isLand(ed, p)),
        demo: async (ed, s, g) => { await g.point({ search: true }); ed.ui.search = 'ground'; if (ed.ui.searchInput) ed.ui.searchInput.value = 'ground'; ed.ui.renderGrid?.(); await g.wait(400); await g.point({ palette: 'terrain_block' }); await g.click(); ed.pickType('terrain_block'); } },
      { say: 'Click in the view to put the ground down.', sub: 'Right-drag turns the view, the wheel zooms, WASD slides it.', target: { screen: [0, 0, 0] },
        done: (ed) => ed.store.parts.some((p) => isLand(ed, p)), demo: async (ed, s, g) => { await g.point({ screen: [0, 0, 0] }); await g.click(); place(ed, 'ground_slab', [0, 0, 0]); } },
      { say: 'Now place **Lad**: he begins where you put him.', sub: 'Search *Lad*, pick him, click on the ground near one edge.', target: { palette: 'start' },
        done: (ed) => count(ed, 'start') > 0, demo: async (ed, s, g) => { await g.point({ screen: [0, 1, -3] }); await g.click(); place(ed, 'start', [0, 1, -3]); } },
      { say: 'Place a **Goal Star** on the far side. Touching it wins the level.', sub: 'Search *goal*.', target: { palette: 'goal_star' },
        done: (ed) => ed.store.parts.some((p) => /goal|finish/.test(p.type)), demo: async (ed, s, g) => { await g.point({ screen: [0, 1, 3] }); await g.click(); place(ed, 'goal_star', [0, 1, 3]); } },
      playStep('Press **Play** and run to your star.', 'The big green button top right, or [P].'),
      backStep(),
    ],
  },
  {
    id: 'b1-move-turn-size', track: 'B1', title: 'Move, Turn, Size', minutes: 3, blurb: 'Gizmo, snap, height, duplicate, undo', keywords: 'gizmo move rotate scale size duplicate undo snap',
    start: () => scratch('Block Garden', [[BLOCK, [0, 1, 0]], ['block', [6, 1, 6], { scale: [1, 4, 1] }], ['goal_star', [6, 5, 6]]]),
    finish: { say: 'Move, turn, size, copy, undo: the five things you do most. The arrow keys nudge, [PgUp] / [PgDn] raise and lower.' },
    steps: [
      { say: 'Click the small **Toy Block** in the middle to select it.', target: { part: (p) => p.type === BLOCK && p.scale[1] === 1 },
        done: (ed) => sel(ed).some((p) => p.type === BLOCK), demo: async (ed, s, g) => { await g.point({ part: BLOCK }); await g.click(); select(ed, first(ed, (p) => p.type === BLOCK && p.scale[1] === 1)); } },
      { say: 'Drag one of the coloured arrows to move it.', sub: 'Snap keeps it on the grid; the arrow keys nudge too.',
        done: (ed) => ofType(ed, BLOCK).some((p) => moved(p, { pos: [0, 1, 0] }) && !(p.pos[0] === 6 && p.pos[2] === 6)),
        demo: async (ed) => { const b = first(ed, (p) => p.type === BLOCK && p.scale[1] === 1); select(ed, b); patch(ed, b, (p) => ({ pos: [p.pos[0] + 2, p.pos[1], p.pos[2]] }), 'Move'); } },
      { say: 'Turn it: press [R] for a quarter turn, or [Q] / [E] for small turns.', done: (ed) => ofType(ed, BLOCK).some((p) => (p.rot | 0) !== 0 || Math.abs(p.yaw || 0) > 0.1),
        demo: async (ed) => { select(ed, first(ed, (p) => p.type === BLOCK && p.scale[1] === 1)); ed.rotateSel(1); } },
      { say: 'Make it bigger: press [3] for the Size handles and drag a corner.', sub: '[1] Move, [2] Turn, [3] Size.',
        done: (ed) => ofType(ed, BLOCK).some((p) => !(p.pos[0] === 6 && p.pos[2] === 6) && p.scale.some((v) => Math.abs(v - 1) > 0.05)),
        demo: async (ed) => { const b = first(ed, (p) => p.type === BLOCK && p.scale[1] === 1); select(ed, b); ed.setGizmoMode?.('scale'); ed.scaleSelectionBy(1.5); } },
      { say: 'Copy it with [Ctrl+D].', sub: 'The copy is selected and sits beside the first one.', done: (ed) => count(ed, BLOCK) >= 3,
        demo: async (ed) => { const b = ofType(ed, BLOCK).find((p) => p.scale[1] < 3.9); select(ed, b); ed.duplicate(); } },
      { say: 'Undo the copy with [Ctrl+Z]. Redo is [Ctrl+Y].', done: (ed, s) => s.seen('undo'), demo: async (ed) => ed.undo() },
      { say: 'Your turn to build: stack or copy blocks into steps up to the star on the tall block.', sub: 'Each step can be about 1 m higher than the last.',
        done: (ed) => ofType(ed, BLOCK).filter((p) => !(p.pos[0] === 6 && p.pos[2] === 6)).length >= 3,
        demo: async (ed) => { placeMany(ed, [[BLOCK, [0, 1, 6]], [BLOCK, [2, 1, 6], { scale: [1, 2, 1] }], [BLOCK, [4, 1, 6], { scale: [1, 3, 1] }]], 'Stairs'); } },
      playStep('Play and climb your stairs to the star.'),
      backStep(),
    ],
  },
  {
    id: 'b1-find-anything', track: 'B1', title: 'Find Anything', minutes: 3, blurb: 'Search, Toy Sets, favourites, What is this?', keywords: 'palette search favourites toy sets what is this info',
    start: () => scratch('Spring Yard', [['block', [0, 1, 8], { scale: [4, 4, 4] }], ['goal_star', [0, 5, 8]]]),
    finish: { say: 'Search finds parts by what they do too: try *bounce*, *lift*, *climb* or *door* next time.' },
    steps: [
      { say: 'Type **spring** in the palette search box.', target: { search: true }, done: (ed) => /spring|bounce|jump/i.test(ed.ui?.search || ''),
        demo: async (ed, s, g) => { await g.point({ search: true }); ed.ui.search = 'spring'; if (ed.ui.searchInput) ed.ui.searchInput.value = 'spring'; ed.ui.renderGrid?.(); } },
      { say: 'Place a **Spring Pad** in front of the high ledge.', target: { palette: 'spring_pad' }, done: (ed) => count(ed, (p) => /spring|bouncer|trampoline/.test(p.type)) > 0,
        demo: async (ed, s, g) => { await g.point({ screen: [0, 1, 4] }); await g.click(); place(ed, 'spring', [0, 1, 4.5]); } },
      { say: 'Clear the search (the little x), then click a **Toy Set** chip above the palette to see only that set.', sub: 'Each set is a whole theme: meadow, space, castles, the sea…',
        done: (ed) => (ed.ui?.frFilter?.size || 0) > 0, demo: async (ed, s, g) => { ed.ui.search = ''; if (ed.ui.searchInput) ed.ui.searchInput.value = ''; ed.ui.setFrFilter(['meadow']); s.afterShow = () => ed.ui.setFrFilter([]); } },
      { say: 'Keep a part close at hand: click the little star on its tile (or right-click the tile). It joins **Favourites**.',
        enter: (ed, s) => { s.favs0 = [...ed.favs].join(','); }, done: (ed, s) => [...ed.favs].join(',') !== s.favs0,
        demo: async (ed, s) => { const id = ed.favs.has('spring_pad') ? 'coin' : 'spring_pad'; ed.toggleFav(id); s.afterShow = () => ed.toggleFav(id); } },
      { say: 'Click the **?** on any tile to see what that part does.', sub: 'It says what the part does in play and what you can change.',
        done: (ed, s) => s.seen('info'), demo: async (ed, s, g) => { const d = ed.def('spring_pad'); ed.ui.openPartInfo(d); await g.wait(800); ed.ui.modal.close(); } },
      { say: 'Show every set again (the **All** chip), then Play: bounce up to the star.', done: (ed) => inPlay(),
        demo: async (ed, s, g) => { ed.ui.setFrFilter([]); await enterPlay(ed, g); } },
      backStep(),
    ],
  },
  {
    id: 'b1-select-pro', track: 'B1', title: 'Select Like a Pro', minutes: 3, blurb: 'Box select, groups, lock, hide, outliner', keywords: 'select box group lock hide outliner layers isolate',
    start: () => scratch('Busy Garden', [
      ...[-5, -3, -1, 1, 3, 5].map((x) => ['coin', [x, 1.5, 4]]), ['tree', [-8, 1, -2]], ['tree', [8, 1, -2]], ['tree', [9, 1, 6]], ['rock', [0, 1, 9], { scale: [2, 2, 2] }], ['goal_star', [0, 1, 11]]]),
    finish: { say: 'Groups keep things together (and rules can count them), locks stop accidents, and the Outliner finds anything.' },
    steps: [
      { say: 'Drag a box around all six coins: start the drag on empty ground, not on a part.', sub: 'Shift-click adds or removes one part.',
        done: (ed) => sel(ed).filter(isCoin).length >= 5, demo: async (ed) => select(ed, ofType(ed, 'coin')) },
      { say: 'Make them a group with [Ctrl+G] and give it a name.', sub: 'Clicking any coin now selects all of them.',
        done: (ed) => ofType(ed, 'coin').filter((p) => partGroups(p).length).length >= 5, demo: async (ed) => { select(ed, ofType(ed, 'coin')); ed.groupSelection({ name: 'Coins', forceNew: true }); ed.ui?.modal?.close?.(); } },
      { say: 'Lock the big rock so you cannot move it by accident: select it and press [Ctrl+L].', target: { part: 'rock' },
        done: (ed) => ofType(ed, 'rock').some((p) => p.props?.$lock), demo: async (ed) => { select(ed, first(ed, 'rock')); ed.lockSelection(); } },
      { say: 'Hide the trees for a moment: select one and press [H].', sub: 'Hidden parts still play; they are only out of your way here.',
        done: (ed) => (ed.hiddenIds?.size || 0) > 0, demo: async (ed) => { select(ed, ofType(ed, 'tree')); ed.hideSelection(); } },
      { say: 'Open the **Outliner** with [Ctrl+O]: every part, sorted into layers.', target: { el: '[data-tb="panel:outliner"]' },
        done: (ed) => !!ed.ui?.openPanels?.has?.('outliner'), demo: async (ed) => ed.ui.openPanel('outliner') },
      { say: 'Bring the trees back with Show all ([Alt+H]).', done: (ed) => (ed.hiddenIds?.size || 0) === 0, demo: async (ed) => ed.showAll() },
      playStep('Play and collect your coin group.'),
      backStep(),
    ],
  },
  {
    id: 'b1-test-fast', track: 'B1', title: 'Test Fast', minutes: 3, blurb: 'Test here, Preview clock, play from the Start', keywords: 'test here preview clock play from here',
    start: () => scratch('Far Island', [
      ['ground_slab', [30, 0, 0], { scale: [1.2, 1, 1.2] }], ['moving_platform', [16, 0.5, 0], { props: { $motion: { kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], speed: 3, pause: 0.5 } } }], ['goal_star', [32, 1, 0]]]),
    finish: { say: 'Test here saves a long walk; the Preview clock shows timing without playing at all.' },
    steps: [
      { say: 'Move the view over to the small island on the right (WASD, or right-drag and the wheel).', sub: 'The green pin in the middle of the view is where you will test from.',
        enter: (ed, s) => { s.x0 = ed.cam.goalTarget.x; }, done: (ed) => ed.cam.goalTarget.x > 18,
        demo: async (ed) => { ed.cam.goalTarget.set(30, 1, 0); ed.cam.flyT = 0.6; } },
      { say: 'Press **Test here** ([Shift+P]): you start right where you are looking.', target: { cmd: 'play.here' },
        done: (ed, s) => inPlay() && (s.seen('play', (d) => d.from === 'here') || true) && s.seen('play'), demo: async (ed, s, g) => { ed.cam.goalTarget.set(30, 1, 0); await enterPlay(ed, g, true); } },
      backStep('Grab the star (or not), then [Backspace] back.'),
      { say: 'Tap [Space] to start the **Preview clock**: the platform moves in the editor, no play needed.', sub: 'The bar at the bottom scrubs time; [Home] resets it.',
        done: (ed) => !!ed.preview?.on, demo: async (ed) => ed.togglePreview() },
      { say: 'Stop the preview ([Space] again), then press **Play** to run the whole level from the Start.', done: (ed) => !ed.preview?.on && inPlay(),
        demo: async (ed, s, g) => { if (ed.preview?.on) ed.togglePreview(); await enterPlay(ed, g); } },
      backStep(),
    ],
  },
];
