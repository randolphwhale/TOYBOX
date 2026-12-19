// W5a-SCHOOL Maker's Trail, track B5 Enemies and Camera (editor_ux 7 / 8: behaviour cards, parades, Fence in, camera rooms).
import { scratch, place, ofType, first, sel, select, patch, isEnemy } from '../util.js';
import { LIB } from '../lib.js';
import { playStep, backStep } from './b1_basics.js';

const ai = (p) => (p?.props?.$ai && typeof p.props.$ai === 'object' ? p.props.$ai : null);
const walkerAt = (x) => (p) => p.type === 'enemy_walker' && Math.abs(p.pos[0] - x) < 0.3;
const setAI = (ed, p, mode, extra = {}) => { select(ed, p); patch(ed, p, (q) => ({ props: { $ai: { ...LIB.behaviour.presetAI(mode, q), ...extra } } }), 'Behaviour: ' + mode); };
export default [
  {
    id: 'b5-patterns', track: 'B5', title: 'Patterns', minutes: 3, blurb: 'Pace, parade, clockwork on the beat', keywords: 'enemy behaviour pace patrol parade timed beat clockwork',
    start: () => scratch('Clockwork Lawn', [['enemy_walker', [-6, 1, 2]], ['enemy_walker', [0, 1, 6]], ['enemy_walker', [6, 1, 2]], ['goal_star', [0, 1, 12]]]),
    finish: { say: 'Patterns make enemies readable: the player learns the rhythm, then beats it. Same every time, every play.' },
    steps: [
      { say: 'Select the left walker and open the **Behaviour** tab. Click the **Pace** card.', sub: 'The little preview shows exactly what it will do.', target: { part: walkerAt(-6) },
        done: (ed) => ai(first(ed, walkerAt(-6)))?.mode === 'pace', demo: async (ed) => setAI(ed, first(ed, walkerAt(-6)), 'pace') },
      { say: 'Select the middle walker and pick **Circle**: it walks round at a steady lap time.', target: { part: walkerAt(0) },
        done: (ed) => ai(first(ed, walkerAt(0)))?.mode === 'circle', demo: async (ed) => setAI(ed, first(ed, walkerAt(0)), 'circle') },
      { say: 'With the circling walker selected, press **Make a parade** (floating bar or Behaviour tab): four of them, evenly spaced on its route.',
        done: (ed) => ofType(ed, 'formation').length > 0, demo: async (ed) => { const w = first(ed, walkerAt(0)); select(ed, w); LIB.volume.makeParade(ed, w, 4); } },
      { say: 'Select the right walker and pick **Timed**: it stays put and hops on a beat.', sub: 'Turn on **Snap to beat** to lock several timed enemies to one rhythm.', target: { part: walkerAt(6) },
        done: (ed) => ai(first(ed, walkerAt(6)))?.mode === 'timed', demo: async (ed) => setAI(ed, first(ed, walkerAt(6)), 'timed') },
      playStep('Play: read each pattern and slip past to the star.'),
      backStep(),
    ],
  },
  {
    id: 'b5-fences', track: 'B5', title: 'Fences and Camps', minutes: 3, blurb: 'Fence in, territories, going home', keywords: 'territory fence camp zone aggro enemies',
    start: () => scratch('Two Camps', [['block', [-6, 1, 6], { scale: [3, 1, 3] }], ['enemy_walker', [-6, 2, 5]], ['enemy_walker', [-5, 2, 7]], ['enemy_charger', [7, 1, 8]], ['goal_star', [0, 1, 13]]]),
    finish: { say: 'Territories keep enemies where you put them, so a level plays the same way every time.' },
    steps: [
      { say: 'Select both walkers on the raised block and click **Fence in** on the floating bar.', sub: 'It measures the ground they stand on and draws a territory to fit.',
        done: (ed) => ofType(ed, 'territory').length > 0 && ofType(ed, 'enemy_walker').every((p) => ai(p)?.zone),
        demo: async (ed) => { const ws = ofType(ed, 'enemy_walker'); select(ed, ws); LIB.volume.fenceIn(ed, ws); } },
      { say: 'Select the territory and set **When the hero leaves** (On exit) to *home*: they walk back to their posts.', target: { part: 'territory' },
        done: (ed) => ofType(ed, 'territory').some((p) => p.props.onExit === 'home'), demo: async (ed) => { const t = first(ed, 'territory'); select(ed, t); patch(ed, t, () => ({ props: { onExit: 'home' } }), 'Change On exit'); } },
      { say: 'Now a camp by hand: press [O], then [2] for **Territory**, and drag a box around the charger on the right.', sub: 'Enemies inside a new territory join it.',
        done: (ed) => ofType(ed, 'territory').length >= 2, demo: async (ed) => { place(ed, 'territory', [7, 1, 8], { props: { name: 'Charger camp' }, scale: [1, 1, 1] }); const c = first(ed, 'enemy_charger'); patch(ed, c, (p) => ({ props: { $ai: { ...(ai(p) || { mode: 'native' }), zone: 'Charger camp' } } }), 'Join camp'); } },
      playStep('Play: walk past both camps. Nobody follows you out.'),
      backStep(),
    ],
  },
  {
    id: 'b5-camera-rooms', track: 'B5', title: 'Camera Rooms', minutes: 4, blurb: 'Camera volumes: side-on, fixed spot', keywords: 'camera volume shot side fixed rail look through',
    start: () => scratch('Camera Walk', [['block', [0, 1, 8], { scale: [6, 1, 1] }], ['block', [-4, 2, 8], { scale: [1, 1, 1] }], ['block', [4, 3, 8], { scale: [1, 1, 1] }], ['goal_star', [0, 1, 16]]], { groundScale: [2, 1, 3] }),
    finish: { say: 'A camera room changes the view only while the hero is inside it. Look through (in the Camera tab) shows exactly what the player will see.' },
    steps: [
      { say: 'Press [O], then [3] for **Camera**, and drag a box over the long block in the middle.', done: (ed) => ofType(ed, 'cam_volume').length > 0,
        demo: async (ed) => { ed.setTool('volume'); place(ed, 'cam_volume', [0, 1, 8], { props: { name: 'Side room' }, scale: [2, 1, 1] }); ed.setTool('select'); } },
      { say: 'Select it and, in the **Camera** tab, click the **Side-on** card: a side-scrolling view while you are on the block.', target: { panel: 'camera' },
        done: (ed) => ofType(ed, 'cam_volume').some((p) => p.props.mode === 'side2d'), demo: async (ed) => { const c = first(ed, 'cam_volume'); select(ed, c); patch(ed, c, () => ({ props: { mode: 'side2d', yaw: 0 } }), 'Shot: Side-on'); } },
      { say: 'Add a second camera room around the star and pick **Fixed spot**: a stage camera that turns to follow you.',
        done: (ed) => ofType(ed, 'cam_volume').some((p) => p.props.mode === 'fixed'),
        demo: async (ed) => { place(ed, 'cam_volume', [0, 1, 16], { props: { name: 'Star stage', mode: 'fixed', camX: 6, camY: 6, camZ: -6 } }); } },
      playStep('Play: walk the block and arrive at the star. Feel the camera change.'),
      backStep(),
    ],
  },
];
