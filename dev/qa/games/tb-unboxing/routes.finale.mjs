import { go, checkpoint, defeat } from '../../gamebot/dsl.mjs';
const goal = go({ type: 'goal_star' });
const clear = (...steps) => ({ steps: [...steps, goal], expect: { cleared: true } });
const p = (x, z, y = 1) => go([x, y, z]);
const rafters = [p(0, 4), p(0, 10, 2)], sorting = [];
for (let i = 0; i < 7; i++) {
  const z = 14 + 18 * i, y = i + 2;
  rafters.push(p(0, z + 4, y), ...(i === 2 || i === 5 ? [checkpoint()] : []), p(i % 2 ? -1.8 : 1.8, z + 9, y + 0.5), p(0, z + 14, y + 1));
}
for (let i = 0; i < 3; i++) {
  const z = 13 + i * 23;
  sorting.push(p(0, z - 5), ...(i ? [checkpoint()] : []), p(-8, z, 1.9), p(8, z, 1.9), p(0, z), p(0, z + 10));
}
export default { rafters: clear(...rafters), sorting: clear(...sorting), sorter: clear(p(0,-11), checkpoint(), defeat({type:'boss_core'})) };
