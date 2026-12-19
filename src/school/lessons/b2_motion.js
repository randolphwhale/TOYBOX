// W5a-SCHOOL Maker's Trail, track B2 Motion (editor_ux 4: the Motion tool M, the Motion tab, the Preview clock, shared tracks).
import { scratch, place, ofType, first, sel, select, isCoin } from '../util.js';
import { playStep, backStep } from './b1_basics.js';

const spec = (p) => (p?.props?.$motion && typeof p.props.$motion === 'object' ? p.props.$motion : null);
const ctl = (ed) => ed.motion;
const commit = (ed, ps, fn, label = 'Motion') => ctl(ed).commitSpec((Array.isArray(ps) ? ps : [ps]).filter(Boolean).map((p) => p.id), fn, label);
const isles = (extra, o = {}) => scratch(o.name || 'Two Islands', [['ground_slab', [26, 0, 0], { scale: [1.5, 1, 1.5] }], ...extra], { groundScale: [1.5, 1, 1.5], startZ: -3, ...o });
const byPos = (x) => (p) => p.type === 'cloud_platform' && Math.abs(p.pos[0] - x) < 0.3;

export default [
  {
    id: 'b2-make-it-move', track: 'B2', title: 'Make It Move', minutes: 3, blurb: 'M, drag, a drawn loop, loop or ping-pong', keywords: 'motion moving platform path loop pingpong',
    start: () => isles([['cloud_platform', [8.5, 0.7, 0]], ['cloud_platform', [8, 0.7, 9], { props: {} }], ['goal_star', [26, 1, 0]], ['coin', [8, 1.6, 13]]]),
    finish: { say: 'Anything can move: platforms, coins, enemies, water, even camera rooms. Select it, [M], drag.' },
    steps: [
      { say: 'Click the cloud at the edge of the gap to select it.', target: { part: byPos(8.5) }, done: (ed) => sel(ed).some(byPos(8.5)),
        demo: async (ed, s, g) => { await g.point({ part: byPos(8.5) }); await g.click(); select(ed, first(ed, byPos(8.5))); } },
      { say: 'Press [M] for the **Motion** tool.', target: { tool: 'motion' }, done: (ed) => ed.tool === 'motion', demo: async (ed, s, g) => { await g.point({ tool: 'motion' }); select(ed, first(ed, byPos(8.5))); ed.setTool('motion'); } },
      { say: 'Drag from the cloud to the far island and let go: it now goes there and back.', sub: 'A short drag makes a short trip. The time beads show where it is every half second.',
        target: { screen: [20, 1, 0] }, done: (ed) => ['line', 'path'].includes(spec(first(ed, byPos(8.5)))?.kind),
        demo: async (ed, s, g) => { await g.point({ screen: [20, 1, 0] }); commit(ed, first(ed, byPos(8.5)), () => ({ kind: 'line', pts: [[0, 0, 0], [12, 0, 0]], speed: 3, pause: 0.8 }), 'Back & forth'); } },
      { say: 'Tap [Space] to run the **Preview clock** and watch it go.', done: (ed) => !!ed.preview?.on, demo: async (ed) => { if (!ed.preview?.on) ed.togglePreview(); } },
      { say: 'Now a loop: select the second cloud (over the coin), press [M], click four points around the coin, then click the first point again.', sub: 'Clicking the first point closes the loop. [Enter] finishes an open path.',
        target: { part: byPos(8) }, done: (ed) => { const m = spec(first(ed, (p) => byPos(8)(p) && p.pos[2] > 5)); return m?.kind === 'path' && !!m.closed; },
        demo: async (ed) => { const c = first(ed, (p) => byPos(8)(p) && p.pos[2] > 5); select(ed, c); commit(ed, c, () => ({ kind: 'path', pts: [[0, 0, 0], [3, 0, 2], [0, 0, 4], [-3, 0, 2]], closed: true, curve: 'smooth', speed: 2.5 }), 'Draw path'); } },
      { say: 'In the **Motion** tab, set **At the end** to **Go back**: round once, then back the way it came (ping-pong).', sub: '**Loop** starts again; **Stop** halts at the end; **Signal** waits for a switch.',
        target: { panel: 'motion' }, done: (ed) => spec(first(ed, (p) => byPos(8)(p) && p.pos[2] > 5))?.mode === 'pingpong',
        demo: async (ed) => { const c = first(ed, (p) => byPos(8)(p) && p.pos[2] > 5); select(ed, c); commit(ed, c, (m) => ({ ...m, mode: 'pingpong' }), 'At the end'); } },
      playStep('Play: ride the first cloud across the gap to the star.'),
      backStep(),
    ],
  },
  {
    id: 'b2-coins-dance', track: 'B2', title: 'Coins That Dance', minutes: 3, blurb: 'Bob, orbit, stagger, a shared track', keywords: 'bob orbit stagger track riders coins',
    start: () => scratch('Coin Dance', [...[-5, -3, -1, 1, 3, 5].map((x) => ['coin', [x, 1.6, 2]]), ['big_coin', [0, 2, 8]], ['goal_star', [0, 1, 11]]]),
    finish: { say: 'Bob and orbit make anything feel alive; stagger turns a row into a wave; a track lets many parts share one route.' },
    steps: [
      { say: 'Select the **big coin** and pick **Orbit** in the Motion tab (or press [M] first).', sub: 'Orbit circles a point; drag the centre handle to change it.',
        target: { part: 'big_coin' }, done: (ed) => spec(first(ed, 'big_coin'))?.kind === 'orbit', demo: async (ed) => { const c = first(ed, 'big_coin'); select(ed, c); ctl(ed).applyPreset('orbit', [c.id]); } },
      { say: 'Drag a box around the six small coins and pick **Bob** for all of them.', done: (ed) => ofType(ed, 'coin').filter((p) => spec(p)?.kind === 'bob').length >= 5,
        demo: async (ed) => { const cs = ofType(ed, 'coin'); select(ed, cs); ctl(ed).applyPreset('bob', cs.map((p) => p.id)); } },
      { say: 'With the six still selected, drag **Stagger** in the Motion tab so they bob one after another, like a wave.', target: { panel: 'motion' },
        done: (ed) => new Set(ofType(ed, 'coin').filter((p) => spec(p)?.kind === 'bob').map((p) => Math.round((spec(p).phase || 0) * 20))).size >= 3,
        demo: async (ed) => { const cs = ofType(ed, 'coin'); select(ed, cs); ctl(ed).stagger(cs.map((p) => p.id), 0.6); } },
      { say: 'Make a free-standing **track**: click empty ground to clear the selection, press [M], click 4 points in a ring, click the first again.', sub: 'A track is a named route many parts can ride.',
        done: (ed) => ofType(ed, 'path_track').length > 0,
        demo: async (ed) => { ed.clearSelection(); place(ed, 'path_track', [-6, 1.6, 8], { props: { name: 'Coin Track', shape: 'custom', closed: true, riders: 0, $path: { pts: [[0, 0, 0], [3, 0, -3], [6, 0, 0], [3, 0, 3]], closed: true, curve: 'smooth' } } }); } },
      { say: 'Select the track and use **Add riders** in the Motion tab: 6 coins, spread evenly.', target: { panel: 'motion' },
        done: (ed) => { const t = first(ed, 'path_track'); const nm = t?.props?.name; return !!nm && ofType(ed, (p) => spec(p)?.track === nm).length >= 3; },
        demo: async (ed) => { const t = first(ed, 'path_track'); select(ed, t); if (!t.props?.name) return; ctl(ed).addRiders(t.id, 'coin', 6); } },
      playStep('Play and collect the dancing coins.'),
      backStep(),
    ],
  },
  {
    id: 'b2-rides', track: 'B2', title: 'Rides', minutes: 4, blurb: 'Timing with the Preview clock, lifts', keywords: 'ride carry lift elevator timing phase preview clock',
    start: () => scratch('Sky Ferry', [
      ['cloud_platform', [6, 0.7, 0], { props: { $motion: { kind: 'line', pts: [[0, 0, 0], [8, 0, 0]], speed: 3, pause: 0.6 } } }],
      ['cloud_platform', [17, 0.7, 0], { props: { $motion: { kind: 'line', pts: [[0, 0, 0], [8, 0, 0]], speed: 3, pause: 0.6 } } }],
      ['ground_slab', [31, 0, 0], { scale: [0.6, 1, 0.6] }], ['cloud_platform', [31, 1, 3.5]], ['block', [31, 1, 8], { scale: [3, 7, 1] }], ['goal_star', [31, 8, 8]]],
      { groundScale: [0.6, 1, 0.6], startZ: 0, name: 'Sky Ferry' }),
    finish: { say: 'Timing is level design: the Preview clock lets you line things up before you ever press Play.' },
    steps: [
      { say: 'Tap [Space] to start the **Preview clock**: see how the two clouds miss each other in the middle?', done: (ed) => !!ed.preview?.on, demo: async (ed) => { if (!ed.preview?.on) ed.togglePreview(); } },
      { say: 'Select the second cloud and drag its **Start point** (Motion tab) to about half way, so it waits in the middle when the first one arrives.', sub: 'Scrub the time bar to check: the clouds should touch at the middle.',
        target: { part: byPos(17) }, done: (ed) => { const m = spec(first(ed, byPos(17))); return !!m && Math.abs((m.phase || 0) - 0.5) <= 0.12; },
        demo: async (ed) => { const c = first(ed, byPos(17)); select(ed, c); commit(ed, c, (m) => ({ ...m, phase: 0.5 }), 'Start point'); } },
      { say: 'Now a lift: select the small cloud by the tall wall and pick **Lift** in the Motion tab.', target: { part: byPos(31) },
        done: (ed) => { const m = spec(first(ed, (p) => byPos(31)(p))); return m?.kind === 'line' && (m.pts?.[1]?.[1] || 0) > 2; },
        demo: async (ed) => { const c = first(ed, byPos(31)); select(ed, c); ctl(ed).applyPreset('lift', [c.id]); } },
      { say: 'Make it wait for you: set **Starts** to *when touched*, so it only rises once you stand on it.',
        done: (ed) => spec(first(ed, byPos(31)))?.startOn === 'touch', demo: async (ed) => { const c = first(ed, byPos(31)); select(ed, c); commit(ed, c, (m) => ({ ...m, startOn: 'touch', pts: [[0, 0, 0], [0, 7, 0]] }), 'Starts'); } },
      playStep('Play: ride both clouds, then the lift up to the star.'),
      backStep(),
    ],
  },
];
