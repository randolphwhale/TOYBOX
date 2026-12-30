// W5a-SCHOOL Maker's Trail, track B4 Land and Water (editor_ux 5 and 6: the Terrain tool T with its four modes, the Water tool U).
import { scratch, place, ofType, first, sel, select, patch, toolMode, setToolMode, inPlay } from '../util.js';
import { LIB } from '../lib.js';
import { playStep, backStep } from './b1_basics.js';

const isShape = (p) => /^shape_/.test(p.type);
const ledge = (p) => p.type === 'block' && Math.abs(p.pos[2] - 6) < 0.5 && Math.abs(p.pos[0] - 6) < 3.5;
const patchOf = (ed) => first(ed, 'terrain_patch');
export default [
  {
    id: 'b4-shapes-styles', track: 'B4', title: 'Shapes and Styles', minutes: 3, blurb: 'The Shapes shelf, styles, swap shape', keywords: 'terrain shape style restyle swap land',
    start: () => scratch('Shape Garden', [['goal_star', [0, 1, 12]]]),
    finish: { say: 'About sixty shapes in twenty-five styles, all from the Terrain tab. A style never changes the shape: you can restyle a whole level in one click.' },
    steps: [
      { say: 'Press [T] for the **Terrain** tool. Its tab on the right holds the **Shapes** shelf.', target: { tool: 'terrain' }, done: (ed) => ed.tool === 'terrain', demo: async (ed) => ed.setTool('terrain') },
      { say: 'Pick the **Hill** shape on the shelf and click in the view to place it.', sub: 'Shapes are in the palette too: search *hill*.',
        done: (ed) => ofType(ed, isShape).length > 0, demo: async (ed) => { place(ed, 'shape_hill', [-6, 1, 4], { props: { style: 'grass' } }); } },
      { say: 'Select your shape and click a **style** chip (try *Snow* or *Candy*).', target: { panel: 'terrain' },
        done: (ed) => ofType(ed, isShape).some((p) => p.props.style && p.props.style !== 'grass'),
        demo: async (ed) => { const p = first(ed, isShape); select(ed, p); patch(ed, p, () => ({ props: { style: 'snow' } }), 'Restyle'); } },
      { say: 'Now **Swap shape**: with it selected, pick a different shape (a Mesa, a Dome…). It keeps its size, place and style.', enter: (ed, s) => { s.types = ofType(ed, isShape).map((p) => p.type).join(','); },
        done: (ed, s) => ofType(ed, isShape).map((p) => p.type).join(',') !== s.types && ofType(ed, isShape).length > 0,
        demo: async (ed) => { select(ed, first(ed, isShape)); LIB.terrain.swapShape(ed, 'mesa'); } },
      { say: 'Build a little climb to the star with two or three more shapes (slopes, stairs, ledges).', done: (ed) => ofType(ed, isShape).length >= 3,
        demo: async (ed) => { place(ed, 'shape_stairs', [0, 1, 6], { props: { style: 'stone' } }); place(ed, 'shape_slope30', [4, 1, 6], { props: { style: 'stone' } }); } },
      playStep('Play and run across your shapes.'),
      backStep(),
    ],
  },
  {
    id: 'b4-draw-pull', track: 'B4', title: 'Draw and Pull Land', minutes: 3, blurb: 'Any outline into land, push / pull faces', keywords: 'draw land outline island push pull extrude face',
    start: () => scratch('Coast', [['block', [6, 1, 6], { scale: [1, 1, 1] }], ['goal_star', [16, 3, 6]]]),
    finish: { say: 'Draw land makes any outline; push and pull reshapes a part one side at a time. No more stacking blocks for an island.' },
    steps: [
      { say: 'Press [T], then [1] for **Draw land**.', target: { tool: 'terrain' }, done: (ed) => toolMode(ed, 'terrain') === 'land', demo: async (ed) => setToolMode(ed, 'terrain', 'land') },
      { say: 'Click 4 or more points for an island outline next to the star, press [Enter], then drag the arrow up to about 2 m and click.', sub: 'Drag instead of clicking for a quick rectangle; Shift+drag for a circle.',
        done: (ed) => ofType(ed, 'land_drawn').length + ofType(ed, 'terrain_poly').length > 0,
        demo: async (ed) => { place(ed, 'land_drawn', [16, 1, 6], { scale: [1, 0.75, 1], props: { poly: [[-4, -3], [4, -4], [5, 3], [-3, 4]] } }); } },
      { say: 'Now [4] **Push / pull**: select the little block and drag one face arrow out to make it a long ledge.', target: { part: ledge },
        done: (ed) => ofType(ed, ledge).some((p) => Math.max(p.scale[0], p.scale[2]) >= 2),
        demo: async (ed) => { setToolMode(ed, 'terrain', 'push'); const b = first(ed, ledge); select(ed, b); patch(ed, b, (p) => ({ scale: [3, 1, 1], pos: [p.pos[0] + 2, p.pos[1], p.pos[2]] }), 'Pull face'); } },
      { say: 'Hold [Ctrl] and drag the top face: a new block grows out of it (extrude).', sub: 'Double-click a face arrow to stretch it until it touches the next part.',
        done: (ed) => ofType(ed, 'block').length >= 2, demo: async (ed) => { const b = first(ed, ledge); place(ed, 'block', [b.pos[0], b.pos[1] + 1, b.pos[2]], { scale: [1, 1, 1] }); } },
      playStep('Play: hop from your ledge to your island and the star.'),
      backStep(),
    ],
  },
  {
    id: 'b4-sculpt-ribbon', track: 'B4', title: 'Sculpt a Hill, Lay a Road', minutes: 4, blurb: 'Sculpt brushes, roads and ribbons', keywords: 'sculpt hill raise lower smooth ribbon road wall bridge',
    start: () => scratch('Valley', [['terrain_patch', [0, 0.5, 10], { props: { w: 16, d: 16, n: 33, base: 0.5, hills: 0, seed: 3 } }], ['goal_star', [0, 1, 26]]], { groundScale: [2, 1, 1], startZ: -4 }),
    finish: { say: 'Sculpt for hills and valleys, Road for roads over the land or through the air, and Ribbon for walls, bridges and slides.' },
    steps: [
      { say: 'Press [T] then [2] for **Sculpt**.', target: { tool: 'terrain' }, done: (ed) => toolMode(ed, 'terrain') === 'sculpt', demo: async (ed) => setToolMode(ed, 'terrain', 'sculpt') },
      { say: 'With **Raise** ([1]), hold the mouse down on the flat patch to grow a hill.', sub: '[ and ] change the brush size; Smooth ([3]) rounds it off.', target: { part: 'terrain_patch' },
        enter: (ed, s) => { s.h0 = patchOf(ed)?.props?.h || ''; }, done: (ed, s) => (patchOf(ed)?.props?.h || '') !== s.h0,
        demo: async (ed) => { const p = patchOf(ed); const sc = LIB.heightfield.createSculpt({ ...p.props, size: [p.props.w ?? 16, p.props.d ?? 16] }); for (let i = 0; i < 8; i++) sc.apply({ mode: 'raise', x: 0, z: 0, radius: 4, strength: 0.5 }); patch(ed, p, () => ({ props: { ...sc.toProps() } }), 'Sculpt'); } },
      { say: 'Now [5] **Road**: click points over the hill to the star, then [Enter]. The road follows your line and lies on the land.', sub: 'Tarmac, path or rainbow. Change the hill later, and the road fits itself again.',
        done: (ed) => ofType(ed, 'land_road').length > 0,
        demo: async (ed) => { setToolMode(ed, 'terrain', 'road'); place(ed, 'land_road', [0, 1, 4], { props: { look: 'path', lay: 'carpet', pts: [[0, 0, 0], [2, 0, 8], [-1, 0, 14], [0, 0, 20]], width: 4 } }); } },
      playStep('Play: climb your hill and follow the road to the star.'),
      backStep(),
    ],
  },
  {
    id: 'b4-water', track: 'B4', title: 'Water Anywhere', minutes: 4, blurb: 'Pool, floating blob, current, tide', keywords: 'water pool lake blob tube current sea tide swim',
    start: () => scratch('Water Park', [['goal_star', [0, 1, 11]]]),
    finish: { say: 'Water is a shape like any other: any outline, any height, floating, moving, rising and falling.' },
    steps: [
      { say: 'Press [U] for the **Water** tool; **Pool** ([1]) is on.', target: { tool: 'water' }, done: (ed) => ed.tool === 'water', demo: async (ed) => ed.setTool('water') },
      { say: 'Click an outline on the ground, press [Enter], drag the depth down and click: a lake.', done: (ed) => ofType(ed, (p) => p.type === 'water_poly' || p.type === 'water').length > 0,
        demo: async (ed) => { place(ed, 'water_poly', [-6, 1, 2], { props: { preset: 'custom', poly: [[-3, -3], [3, -3], [4, 2], [-3, 3]], depth: 3 } }); } },
      { say: 'Pick **Blob** ([4]) and click above the ground: a ball of water floating in the air.', sub: 'Inside a blob the hero swims in every direction.',
        done: (ed) => ofType(ed, 'water_blob').length > 0, demo: async (ed) => { setToolMode(ed, 'water', 'blob'); place(ed, 'water_blob', [5, 4, 4]); } },
      { say: 'Select the blob and give it a motion: **Bob** in the Motion tab (or the blob chips).', done: (ed) => ofType(ed, 'water_blob').some((p) => p.props?.$motion),
        demo: async (ed) => { const b = first(ed, 'water_blob'); select(ed, b); ed.motion.applyPreset('bob', [b.id]); } },
      { say: 'Pick **Current** ([7]) and drag an arrow inside the lake: it pushes swimmers along.', done: (ed) => ofType(ed, 'current').length > 0,
        demo: async (ed) => { setToolMode(ed, 'water', 'current'); place(ed, 'current', [-6, 0, 2]); } },
      { say: 'Last, a tide: pick **Sea** ([6]) and click low on the ground, then set **Tide height** in its settings.', sub: 'The sea rises and falls over time; low ground floods.',
        done: (ed) => ofType(ed, 'water_sea').some((p) => +p.props.tideAmp > 0),
        demo: async (ed) => { setToolMode(ed, 'water', 'sea'); place(ed, 'water_sea', [0, 0.4, 0], { props: { tideAmp: 1, tidePeriod: 20 } }); } },
      playStep('Play: swim the lake, jump into the blob, and watch the tide.'),
      backStep(),
    ],
  },
];
