import { go, checkpoint, defeat, wait, press } from '../../gamebot/dsl.mjs';

const goal = go({ type: 'goal_star' });
const clear = (...steps) => ({ steps: [...steps, goal], expect: { cleared: true } });
const p = (x, z, y = 1) => go([x, y, z]);
const steps = [[6, 7], [9, 11], [9, 16], [5, 18], [0, 18], [-5, 16], [-5, 11], [-1, 11]];
const routes = {
  prologue: clear(),
  attic: { steps: [p(-15.5, -5), p(-15.5, -3), p(-15.5, -6), p(0, -6), ...Array.from({ length: 12 }, (_,i) => p(5 * Math.sin(i * Math.PI / 6), -5 * Math.cos(i * Math.PI / 6), 1.5)), p(0, 0), p(7,-7), ...Array.from({length:5}, (_,i)=>p(11+(i%2)*2,-7+i*3,2.2+i*1.2)), p(8,6), p(0, 7)], expect: {} },
  'w1-hub': { steps: [p(-21, -16), p(-21, 17), p(8,17), p(5,15), p(5,4),p(-4,4)], expect: { stars: ['w1-hub-sprint','w1-hub-petals'] } },
  'w1-c1': clear(...[[-8,1],[-17,9],[-10,21],[-9,37],[-16,38],[-9,42],[9,42],[10,37],[14,26],[19,13],[8,1],[0,4]].map(([x,z])=>p(x,z)),...[10, 15, 20, 25, 30].map((z, i) => p(0, z, 2.5 + i * 1.5))),
  'w1-c2': clear(p(3.5, 9), p(3.5, 42), checkpoint(), p(3.5, 67), p(3.5, 85)),
  'w1-c3': clear(p(0, 14), checkpoint(), p(6,15), ...[20,25,30].map(z=>p(6,z,0.5)),p(3.5,35,0.5),p(0,35,0.5),p(3.5,35,0.5),...[40,45,50].map(z=>p(6,z,0.5)),p(6,56), p(0, 56), p(-6, 65)),
  'w1-c4': { steps: [p(0, 9), p(-10, 17), p(-10, 54), p(0, 61), p(0, 101)], expect: { cleared: true } },
  'w1-c5': clear(...steps.map(([x,z],i) => p(i===2?10.5:x,i===2?17:z,2.5 + i * 1.5)), p(0, 17, 14), checkpoint(), go([2.5,14,18],{until:G=>G.save.isGot('w1-c5','w1-c5-dive')}), p(0,17,14), p(0, 22, 14.3), p(0, 26, 15), checkpoint(), defeat({ type: 'meadow_boss_bumblemum' })),
  'w1-boss': clear(p(0, -8), checkpoint(), p(0, -3), ...Array.from({ length: 7 }, () => [press('attack'), wait(0.4)]).flat(), defeat({ type: 'champ_unbeaten_mascot' })),
  'w1-secret': clear(p(0, 23), ...Array.from({ length: 7 }, (_, i) => p(2 * Math.sin(i * Math.PI / 2), 28 + i * 5)), p(0, 65), p(4, 72), p(4, 80), p(0, 84), ...Array.from({ length: 6 }, (_, i) => p(0, 89 + i * 6, 1 + i)), p(0, 126, 7)),
};
routes['attic'].expect.stars = ['attic-counter', 'attic-rug', 'attic-shelf'];
routes['w1-c1'].expect.stars = ['w1-c1-bloom'];
routes['w1-c2'].expect.stars = ['w1-c2-clean'];
routes['w1-c3'].expect.stars = ['w1-c3-low'];
routes['w1-c4'].expect.stars = ['w1-c4-fast'];
routes['w1-c5'].expect.stars = ['w1-c5-pitch', 'w1-c5-dive'];
export default routes;
