import { LevelBuilder } from '../../_shared/build.js';

function deck(b, x, z, y, w, d, color = '#bc7553', o = {}) {
  b.add('block', [x, y - 1, z], { scale: [w / 2, 1, d / 2], props: { color }, ...o });
}

export function rafters() {
  const b = new LevelBuilder('Up the Rafters', { sky: 'sunset', killY: -9 });
  deck(b, 0, 0, 1, 12, 10);
  b.start([0, 1, -2]);
  b.sign('Dot: Eight worlds in one attic! Follow the coins and watch your step.', [3, 1, 1], { yaw: 180 });
  const shelves = [
    ['meadow_giant_daisy', 'champ_hurdle', '#6ebf6a'],
    ['gulch_water_tower', 'tide_urchin_roller', '#18b6b2'],
    ['crumb_mug_tower', 'frost_snow_drift', '#a2bef2'],
    ['fold_origami_pine', 'dune_tomb_stairs', '#eeb040'],
    ['gloom_gravestone', 'carni_striped_ramp', '#aa6499'],
    ['fern_giant_fern', 'realm_rune_stone', '#629467'],
    ['cloud_cloud_puff', 'volt_neon_barrier', '#7b72ee'],
    ['stomp_toy_house', 'star_asteroid_chunk', '#4772ae'],
  ];
  shelves.forEach(([landmark, obstacle, color], i) => {
    const z = 14 + 18 * i, y = i + 2, s = i % 2 ? -1 : 1;
    deck(b, 0, z, y, 18, 12, color);
    b.add(landmark, [s * 6, y, z]);
    b.add(obstacle, [-s * 4, y, z], i === 1 ? { yaw: -90, props: { shape: 'line', length: 8, speed: 3 } } : {});
    if (i === 2 || i === 5) b.checkpoint([0, y, z + 3]);
    if (i < 7) {
      deck(b, s * 1.8, z + 9, y + 0.5, 4, 3, '#ffca56');
      b.coinArc(0, z + 5, y, s * 1.8, z + 9, y + 0.5, 2);
      b.coinArc(s * 1.8, z + 9, y + 0.5, 0, z + 13, y + 1, 2);
    }
  });
  b.add('spring', [6, 6, 90]);
  b.star('rafters-ghost', 'The forgotten parcel', [6, 10.5, 90]);
  b.goal([0, 9, 144]);
  b.note('The shelves rise by one metre per box. A half-height connection splits each climb into two angled jumps.', [0, 3, 14]);
  b.note('A spring sits beyond the gravestone. Moving the bonus toward the centre makes the detour easier to spot.', [6, 7, 90]);
  return b.level();
}

export function sorting() {
  const b = new LevelBuilder('The Sorting Floor', { sky: 'night', killY: -9 });
  deck(b, 0, 0, 1, 18, 10);
  b.start([0, 1, -2]);
  b.sign('Dot: Mix the colours. Step on both switches on each belt to build a bridge.', [3, 1, 1], { yaw: 180 });
  for (let i = 0; i < 3; i++) {
    const z = 13 + 23 * i;
    deck(b, 0, z, 1, 22, 16, '#637398');
    for (const j of [0, 1]) {
      const s = j ? 1 : -1, ch = 'ABCDEF'[i * 2 + j];
      const side = j ? 'blue' : 'red';
      deck(b, 8 * s, z, 1.4, 4, 4, j ? '#4287cc' : '#e45c4f');
      b.add('switch', [8 * s, 1.4, z], { props: { channel: ch } });
      b.add('conveyor', [4 * s, 1, z], { yaw: (i % 2 ? -90 : 90) * s, props: { speed: 2 + 1.5 * i } });
      deck(b, 0, z + 9.75 + j * 3.5, 1, 5, 3.5, j ? '#4287cc' : '#e45c4f', { hidden: true, group: ch });
      b.rule({ on: 'channelOn', channel: ch }, { do: 'appear', group: ch }, { once: true, name: 'Add the ' + side + ' half of bridge ' + (i + 1) });
    }
    if (i > 0) b.checkpoint([0, 1, z - 5]);
    if (i === 1) b.add('champ_foosball_rod', [0, 1, z + 4]);
    if (i === 2) b.add('tide_anchor_drop', [0, 7, z + 4]);
  }
  deck(b, 0, 72 + 6, 1, 14, 8);
  b.goal([0, 1, 79]);
  b.note('Each switch owns half the crossing. Once a half appears it stays put, regardless of the switch state.', [8, 2, 13]);
  b.note('Reverse the facing of the conveyors to pull the player back toward the middle. Increase the speed in small increments.', [-4, 2, 36]);
  return b.level();
}

export function sorter() {
  const b = new LevelBuilder('The Grand Sorter', { sky: 'sunset', killY: -8, startGear: ['champ_tennis_racket'] });
  deck(b, 0, 0, 1, 38, 40, '#e6aa62');
  b.start([0, 1, -16]);
  b.checkpoint([0, 1, -11]);
  b.sign('Dot: Dodge the stamps and jump the rings. Knock loose the labels between attacks!', [3, 1, -13], { yaw: 180 });
  b.add('boss_core', [0, 1, 3], { yaw: 180, props: { name: 'The Grand Sorter', pattern: 'conductor', phases: 3, modules: 'slam_ring,bullet_fan,floor_wave', hp: 15, size: 2.4, color: '#cb4542', arena: 12, channel: 'A', dropStar: false } });
  for (const s of [-1, 1]) {
    b.add('heart', [s * 9, 1, -5]);
    b.add('heart', [s * 10, 1, 9]);
    for (let i = 0; i < 4; i++) {
      deck(b, s * 16, i * 8 - 12, 4 + i, 5, 6, ['#568acf', '#d66d6d', '#49b096', '#9970bb'][i]);
      deck(b, s * 16, i * 8 - 12, 4.6 + i, 5.4, 6.4, '#ffdc87');
    }
  }
  b.add('goal_star', [0, 1, 13], { hidden: true, group: 'last-lid' });
  b.rule({ on: 'channelOn', channel: 'A' }, [{ do: 'appear', group: 'last-lid' }, { do: 'toast', text: 'Dot: The last lid is off!' }], { name: 'Open the last box' });
  b.note('The three-phase conductor plays a stamp, a fan and a wave. Its health determines when the next phase begins.', [0, 3, 3]);
  b.note('Disable the default drop and let the defeat channel uncover a fixed star beyond the boss.', [0, 2, 13]);
  return b.level();
}
