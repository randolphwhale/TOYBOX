import { LevelBuilder } from '../_shared/build.js';

import { rafters, sorting, sorter } from './finale/index.js';

export const meta = { id: 'tb-unboxing', title: 'Lad and the Great Unboxing' };
export const chunks = [() => import('./w1/index.js'), () => import('./w2/index.js'), () => import('./w3/index.js'), () => import('./w4/index.js'),
  () => import('./w5/index.js'), () => import('./w6/index.js'), () => import('./w7/index.js'), () => import('./w8/index.js')];

function brick(b, x, z, w, d, top, h, color, opts = {}) {
  return b.add('block', [x, top - h, z], { scale: [w / 2, h, d / 2], props: { color }, ...opts });
}

function prologue() {
  const b = new LevelBuilder('The Shut Box', { sky: 'sunset', killY: -8 });
  brick(b, 0, 0, 14, 16, 1, 1, '#ffcc77');
  brick(b, 0, 17, 14, 16, 2, 2, '#ffcc77');
  b.start([0, 1, -4]);
  for (const s of [-1, 1]) {
    for (const z of [0, 17]) {
      brick(b, s * 7.5, z, 1, 16, 6, 6, '#cd8054');
      brick(b, s * 7.5, z, 1.1, 16, 6.4, 0.4, '#ff8d74');
    }
    b.add('meadow_giant_daisy', [s * 5, 1, 4]);
    b.add('meadow_hay_bale', [s * 4, 2, 15]);
    b.add('meadow_topiary', [s * 3, 2, 21], { props: { shape: 'bunny' } });
  }
  b.row('coin', [0, 1.5, 0], [0, 1.5, 4], 3);
  b.coinArc(0, 6, 1, 0, 11, 2);
  b.add('enemy_walker', [-3, 2, 13]);
  brick(b, 0, 19, 14, 1, 7, 5, '#ad6344', { group: 'lid' });
  brick(b, 0, 18.25, 5, 0.5, 5.3, 1.7, '#ffe8bd', { group: 'lid' });
  b.zone('lip', [0, 2, 17], [14, 5, 3]);
  b.rule({ on: 'enter', zone: 'lip' }, [{ do: 'vanish', group: 'lid' }, { do: 'toast', text: 'Dot: You peeled me off! I can come with you!' }], { once: true, name: 'Peel off the label' });
  b.goal([0, 2, 22]);
  b.note('The coins mark takeoff and landing. Move them when adjusting the gap.', [0, 3, 8]);
  b.note('A wide trigger removes the cardboard and its label together from either approach.', [0, 3, 17]);
  return b.level();
}

function landing(boxes) {
  const b = new LevelBuilder('Attic Landing', { sky: 'sunset', killY: -9 });
  for (let i = -6; i <= 6; i++) brick(b, 4 * i, 0, 4, 48, 1, 1, i % 2 ? '#d78e58' : '#ebad72');
  brick(b, 0, 0, 15, 16, 1.25, 0.25, '#ba484d');
  brick(b, 0, 0, 14, 15, 1.5, 0.25, '#ffcc68');
  b.start([0, 1.5, -6]);
  const places = [[0, 17, 180], [-9, 17, 180], [9, 17, 180], [-21, 10, 90], [21, 10, 270], [-21, -4, 90], [21, -4, 270], [-9, -20, 0]];
  boxes.forEach(({ hub, name, color, n }) => {
    const [x, z, yaw] = places[n - 1];
    const dx = Math.round(Math.sin(yaw * Math.PI / 180)), dz = Math.round(Math.cos(yaw * Math.PI / 180));
    const paint = '#' + color.toString(16).padStart(6, '0');
    brick(b, x, z, dx ? 4 : 6, dx ? 6 : 4, 5, 4, paint);
    brick(b, x, z, dx ? 4.5 : 6.4, dx ? 6.4 : 4.5, 5.5, 0.5, '#f5c856');
    b.door(hub, [x + 3 * dx, 1, z + 3 * dz], { label: name, color, yaw });
    b.entrance('from-' + hub, [x + 6 * dx, 1, z + 6 * dz], { yaw });
  });
  b.door('rafters', [0, 1, -20], { label: 'The Rafters', color: 0xd95660 });
  b.sign('Dot: One Lid Key for every boss you beat. All eight unlock the Rafters.', [3.5, 1, -18]);
  b.row('coin', [0, 1.9, -2], [0, 1.9, 7], 6);
  b.sign('Dot: Open Sunny Side Up! The Mascot keeps a Lid Key in its enormous foam head.', [3, 1.5, 5], { yaw: 180 });
  b.sign('Workbench • Every trick here was built with Make. Edit a copy to see the notes!', [-9, 1, -5], { yaw: 180 });
  b.add('meadow_stump_table', [-13, 1, -3]);
  b.add('meadow_watering_can', [-13, 2.2, -3]);
  b.add('meadow_garden_bench', [-13, 1, 2]);
  b.star('attic-counter', 'Under the counter', [-15.5, 1, -3]);
  for (let i = 0; i < 5; i++) brick(b, 11 + (i % 2) * 2, -7 + i * 3, 4, 3, 2.2 + i * 1.2, 1.2 + i * 1.2, i % 2 ? '#2d9e9a' : '#4287b8');
  b.star('attic-shelf', 'Top shelf', [11, 7, 5]);
  b.path('Shuttle', [[-14, 1, -10], [-14, 1, -14], [14, 1, -14], [14, 1, -10]], { curve: 'round', radius: 2 });
  brick(b, -14, -10, 3, 3, 2.4, 1.4, '#cf4558', { motion: { kind: 'path', track: 'Shuttle', mode: 'pingpong', speed: 4, carry: true } });
  b.star('attic-express', 'Shuttle stop', [0, 4.1, -14]);
  b.ring('coin', [0, 1.9, 0], 5, 12, { group: 'rug' });
  b.star('attic-rug', 'Round the rug', [0, 1.5, 0], { hidden: true, group: 'thread' });
  b.rule({ on: 'collectedAll', group: 'rug' }, { do: 'appear', group: 'thread' }, { name: 'Stitch the circle' });
  b.star('attic-lid', 'On the lid', [0, 5.5, 17]);
  b.add('spring', [4.5, 1, 17]);
  b.note('Only the twelve coins in the rug group reveal this star. The straight line to the door is independent.', [0, 2, 0]);
  b.note('The red carriage follows the Shuttle path. Turn Carry on so the rider travels with it.', [0, 3, -14]);
  return b.level();
}

export function buildGame({ makeGame, chunks }) {
  const boxes = chunks.map(m => m.world).filter(w => w?.hub);
  const levels = { prologue: prologue(), attic: landing(boxes) };
  const worlds = [{ id: 'attic-world', name: 'The Attic', hub: 'attic', levels: ['prologue'], select: 'hub', color: 0xee9949 }];
  const unlocks = [], collectibles = [];
  for (const box of boxes) {
    const { id, name, hub, color, map, need, levels: courses } = box;
    Object.assign(levels, courses);
    worlds.push({ id, name, hub, select: 'hub', color, map, levels: Object.keys(courses).filter(k => k !== hub) });
    unlocks.push({ target: id, needs: { cleared: 'prologue', stars: need } },
      { target: id + '-boss', needs: { worldStars: { world: id, n: 3 } } },
      { target: id + '-secret', needs: { have: { kind: id + 'buttons', n: 15 } } });
    collectibles.push({ id: id + 'buttons', label: name + ' buttons', color, icon: '✿' });
  }
  Object.assign(levels, { rafters: rafters(), sorting: sorting(), sorter: sorter() });
  worlds.push({ id: 'finale', name: 'The Rafters', levels: ['rafters', 'sorting', 'sorter'], select: 'order', chain: true, color: 0xd95660 });
  unlocks.push({ target: 'finale', needs: { stars: 80, cleared: boxes.map(b => b.id + '-boss') } });
  const game = makeGame({ ...meta, author: 'Toybox', rev: 3, start: 'prologue', levels, worlds, unlocks, collectibles,
    titleScreen: { bg: 'attic', style: 'storybook', particles: 'leaves', sub: 'Eight keys to the rafters' },
    options: { savesWhen: 'always', assist: { extraHearts: 2, slowClock: true, skipAfter: 4 } },
    systems: { cards: true }, story: {
      intro: [
        { who: 'Grand Sorter', text: 'Eight lids. Eight keys. Sixteen sets of toys, all exactly where they belong.' },
        { who: 'Grand Sorter', text: 'Footballs out of the flower beds, please! I shall keep the lids in the rafters.' },
        { who: 'Dot', text: 'Psst. Lad! See that little label on the box? That’s me. I’ve been stuck here since Tuesday.' },
      ],
      outro: [
        { who: 'Grand Sorter', text: 'Oh dear. A train in a lagoon. A castle full of vines. And somebody has filed a meadow under Sports.' },
        { who: 'Dot', text: 'Leave it there. It fits.' },
        { who: 'Grand Sorter', text: 'But what shall I do with all these labels?' },
        { who: 'Dot', text: 'We need someone to run the lost-and-found. I’ve been missing since Tuesday.' },
      ],
    }, saveSlots: 3,
    credits: { after: 'sorter', sections: [{ title: 'The Attic', names: ['Lad and Dot', 'The Grand Sorter'] }, { title: 'Together again', names: boxes.map(b => b.name) }] } });
  for (const box of boxes) for (const [id, mission] of Object.entries(box.missions || {})) Object.assign(game.levels[id], mission);
  return game;
}
