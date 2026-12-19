// S4 owns. Wobble Meadows showcase levels (listed by the editor's "Showcase levels" menu via franchises/index.js).
// Built lazily (function) so nothing runs at import time.
import { sampleLevel } from '../../sampleLevel.js';
import { meadowV4Showcases } from './v4/showcases.js'; // w4_meadow: appended after the originals (keys meadow:0 / meadow:1 unchanged)

function meadowGames() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'mg' + (P.length + 1), type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  // long grassy course (top surface y = 1), 8 slabs scaled 2x along z
  for (let i = 0; i < 6; i++) add('ground_slab', [0, 0, i * 16], { scale: [2, 1, 2] });
  add('start', [0, 1, -4]);
  add('signpost', [3, 1, 1], { scale: [1.3, 1.3, 1.3], props: { text: 'Run through the rings in order!' } }); // R3-A

  // race rings down the course, finish line at the end
  [[0, 1, 8], [-4, 1, 24], [4, 1, 40], [0, 1, 56], [-3, 1, 70]].forEach((p, i) => add('race_ring', p, { props: { index: i + 1 } }));
  add('finish_line', [0, 1, 82]);
  // coins to collect along the way
  add('coin_line', [-6, 1, 4], { props: { count: 6, spacing: 1.5 } });
  add('coin_line', [6, 1, 30], { props: { count: 6, spacing: 1.5 } });
  add('coin_ring', [0, 3, 48]);
  // a few bumps and baddies
  add('ramp', [5, 1, 14], { scale: [2, 1.5, 2] }); add('hill', [-7, 1, 36]);
  add('enemy_walker', [3, 1, 20]); add('enemy_walker', [-3, 1, 44]); add('enemy_walker', [2, 1, 62]);
  add('spring', [-6, 1, 58]); add('item_box', [0, 3.6, 30], { props: { contents: 'coins' } });
  // scenery
  for (const [x, z, v] of [[-13, 6, ''], [13, 18, 'pine'], [-13, 30, 'pine'], [13, 46, ''], [-13, 60, 'palm'], [13, 74, '']]) add('tree', [x, 1, z], v ? { props: { variant: v } } : {});
  for (const [x, z] of [[-10, 12], [10, 28], [-10, 52], [10, 66]]) add('bush', [x, 1, z]);
  add('flowers', [-8, 1, 0]); add('flowers', [8, 1, 78]);
  add('goal_star', [0, 1, 86]); // slabs end at z = 88: keep the star fully on solid ground
  return { version: 1, name: 'Meadow Games', settings: { sky: 'day', killY: -30, timeLimit: 0, gravity: 1, startGear: ['base_wooden_sword'], startSpells: [],
    objectives: [{ type: 'race', time: 0 }, { type: 'collect', tag: 'coin', count: 10 }], objectiveMode: 'all' }, parts: P };
}

export const showcase = () => [sampleLevel, meadowGames(), ...meadowV4Showcases()];
