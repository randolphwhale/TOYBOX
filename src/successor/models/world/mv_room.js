// Second round, plain: cream box, a folded treasure map with a red cross. This box is one room on the map.
import { THREE, TAU, smooth } from '../worldkit.js';
import { zone, icon, ZONE } from './_p_zone.js';
import { shine, plain, RED } from './_plain.js';
const HX = 0.66, HY = 0.44, FOLD = 0.1, SLIP = 0.05;
function sheet() { // three panels folded in a zigzag, 9 cm thick
  const T = 0.05, pos = [], q = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d), at = (i, y, s) => [-HX + i * HX * 2 / 3, y * HY + (i % 2 ? SLIP : -SLIP), (i % 2 ? FOLD : -FOLD) + s * T];
  for (let i = 0; i < 3; i++) { q(at(i, -1, 1), at(i + 1, -1, 1), at(i + 1, 1, 1), at(i, 1, 1)); q(at(i + 1, -1, -1), at(i, -1, -1), at(i, 1, -1), at(i + 1, 1, -1)); q(at(i, 1, 1), at(i + 1, 1, 1), at(i + 1, 1, -1), at(i, 1, -1)); q(at(i, -1, -1), at(i + 1, -1, -1), at(i + 1, -1, 1), at(i, -1, 1)); }
  q(at(0, -1, -1), at(0, -1, 1), at(0, 1, 1), at(0, 1, -1)); q(at(3, -1, 1), at(3, -1, -1), at(3, 1, -1), at(3, 1, 1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return smooth(g, 0.95);
}
export default zone({
  id: 'mv_room', label: 'Map Room', size: [16, 8, 16], color: ZONE.room, touch: 'touch only: the room appears on the map once visited',
  emblem(add) {
    add(sheet(), plain(0xffd98a));
    const bar = icon([[-0.27, -0.07], [0.27, -0.07], [0.27, 0.07], [-0.27, 0.07]], 0.24, { bevel: 0.03 }); for (const s of [1, -1]) add(bar, shine(RED), { r: [0, 0, s * TAU / 8] });
  },
  variants: [{ label: 'Normal, 16 x 8 x 16 m', opts: {} }, { label: 'Small, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }, { label: 'Long, 12 x 3 x 3 m', opts: { size: [12, 3, 3] } }],
  notes: 'Lay this clear cream box over a room and it becomes one room on the map, shown once the hero has been inside. A folded treasure map with a red cross floats in it.',
});
