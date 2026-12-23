import { Model, lathe, ring, ball } from '../worldkit.js';
import { shine, gold, RED, WHITE } from './_plain.js';
import { seaPatch, endlessWater, tickWater } from './_p_water.js';
// The surface is y = 0, as in the game. The gallery shows a cut-out patch; the game asks for { endless: true } and lets `sea` follow the camera.
const SIZE = [40, 3, 40];
function buoy(m, at) { // marks where the sea was placed and gives the maker something to click on: red ring, white post, gold ball
  m.add(ring(0.1, 0.72, 0.72, 0.34, 0.32, { n: 12, seg: 8, rings: 16 }), shine(RED), { in: at, ao: false });
  m.add(lathe([[0.5, 0.05], [0.42, 0.45], [0.16, 0.75], [0.13, 1.35], [0, 1.35]], { seg: 10, fillet: 0.08, steps: 1, cos: 0 }), shine(WHITE), { in: at, ao: false });
  m.add(ball(0.3, 10, 7), gold(), { in: at, ao: false, p: [0, 1.5, 0] });
}
export default {
  id: 'water_sea', label: 'Sea', family: 'Water', size: SIZE,
  build({ size = SIZE, endless = false, marker = true } = {}) {
    const m = new Model(), at = m.node('seaBuoy'); if (marker) buoy(m, at); const g = m.done({ ao: 0 }); at.userData.editorOnly = true;
    const sea = endless ? endlessWater() : seaPatch({ size }); sea.name = 'sea'; g.add(sea); return g;
  },
  animate(group, t) { tickWater(t); const b = group.getObjectByName('seaBuoy'); if (b) { b.position.y = Math.sin(t * 1.1) * 0.07; b.rotation.set(Math.sin(t * 1.1 + 0.6) * 0.09, 0, Math.sin(t * 0.8 + 1) * 0.09); } },
  variants: [{ label: '40 m patch', opts: {} }, { label: 'Close up, 14 m', opts: { size: [14, 3, 14] } }],
  hitbox: ({ size = SIZE } = {}) => [{ type: 'box', size, pos: [0, -size[1], 0], sensor: true, note: 'water: in the game it goes on for ever, and all the way down' }],
  notes: 'The endless sea, shown here as a 40 m cut-out. The same clear water, with bigger light shapes and a slow roll. The little red buoy only marks where the sea was placed: players do not see it.',
};
