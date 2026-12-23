import { Model, mats, M, C, lathe, ring, extrude, rbox } from '../worldkit.js';
import { poolWater, endlessWater, boxOutline, tickWater } from './_water.js';
// The surface is y = 0, as in the game. The gallery shows a cut-out patch; the game asks for { endless: true } and lets `sea` follow the camera.
const SIZE = [40, 3, 40], SWELL = 0.09;
function buoy(m, at) { // bobs in the waves and gives the maker something to click on
  const red = mats.paint(0xff5a3c), white = mats.paint(C.white), I = { in: at };
  m.add(ring(0.1, 0.62, 0.62, 0.3, 0.27, { seg: 10, rings: 24, square: 2.4 }), red, I);
  for (let i = 0; i < 4; i++) m.add(rbox(0.3, 0.6, 0.66, 0.1), white, { ...I, p: [Math.sin(i * Math.PI / 2 + 0.785) * 0.62, -0.2, Math.cos(i * Math.PI / 2 + 0.785) * 0.62], r: [0, i * Math.PI / 2 + 0.785, 0] });
  m.add(lathe([[0, -0.1], [0.42, -0.1], [0.42, 0.24], [0.16, 0.62], [0.1, 1.5], [0, 1.5]], { seg: 14, fillet: 0.06 }), white, I);
  m.add(lathe([[0, 1.46], [0.17, 1.46], [0.2, 1.62], [0.1, 1.76], [0, 1.78]], { seg: 12, fillet: 0.05 }), M(C.gold, { kind: 'gloss', glow: 0.25 }), I);
  m.add(extrude([[0, 0], [0.72, 0.2], [0, 0.42]], 0.07, { round: 0.06, bevel: 0.025 }), red, { ...I, p: [0.08, 1.0, 0] });
}
export default {
  id: 'water_sea', label: 'Sea', family: 'Water', size: SIZE,
  build({ size = SIZE, endless = false, marker = true } = {}) {
    const m = new Model(), at = m.node('seaBuoy'); if (marker) buoy(m, at); const g = m.done({ ground: false }); at.userData.editorOnly = true;
    const sea = endless ? endlessWater({ swell: SWELL }) : poolWater({ outline: boxOutline(size[0], size[2]), h: size[1], swell: SWELL, y: -size[1], scale: 1.9 }); sea.name = 'sea'; g.add(sea); return g;
  },
  animate(group, t) { tickWater(t); const b = group.getObjectByName('seaBuoy'); if (b) { b.position.y = Math.sin(t * 1.25) * 0.06; b.rotation.set(Math.sin(t * 1.1) * 0.07, 0, Math.sin(t * 0.9 + 1) * 0.09); } },
  variants: [{ label: '40 m patch', opts: {} }, { label: 'Close up, 14 m', opts: { size: [14, 3, 14] } }],
  hitbox: ({ size = SIZE } = {}) => [{ type: 'box', size, pos: [0, -size[1], 0], sensor: true, note: 'water: in the game it goes on for ever, and all the way down' }],
  notes: 'The endless sea, shown here as a 40 m cut-out so you can see its depth. It rolls a little more than a pool, and the drifting light never repeats in a way you can spot. The little lifebuoy bobs on it to mark where the sea was placed; players do not see it.',
};
