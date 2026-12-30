import finish, { FOOT, WHITE, billow } from '../successor/models/pieces/race_finish.js';
import goalPole, { FH } from '../successor/models/pieces/ch_goal_pole.js';
import zone, { POLE_OUT, RISE_SECONDS } from '../successor/models/pieces/md_finish_zone.js';
import { cyl, box } from '../collision/shapes.js';
import { template } from './modelTemplate.js';
import { pickedColour, shadeOf } from './paletteShades.js';
// The approved endings in black and white checks, in the game and the editor: Finish Line, Goal Pole and Finish Zone.
// Each look and size is built once and shared; only the cloth is a piece's own, from the first time it moves (_checks.js).
export const ENDS_PALETTE = [{ key: 'dark', label: 'Dark checks', design: '#23232d' }, { key: 'light', label: 'Light checks and poles', design: '#fffdf6' }, { key: 'ball', label: 'Ball', design: '#ffc430' }, { key: 'foot', label: 'Foot', design: FOOT }];
function coloursOf(part) {
  const p = part?.props?.$look?.palette || {}, c = {};
  for (const { key } of ENDS_PALETTE) if (p[key]) c[key] = pickedColour(p[key]);
  if (p.light) c.pole = shadeOf(WHITE, ENDS_PALETTE[1].design, p.light);
  return c;
}
const copy = (id, model, opts, part) => { const colors = coloursOf(part); return template(id + JSON.stringify([opts, colors]), () => model.build({ ...opts, colors })).clone(); };
const num = (part, k) => +(part?.props?.[k] ?? NaN) || undefined;
const zoneSize = (part) => ({ width: num(part, 'width'), depth: num(part, 'depth') });

export const finishMesh = (part) => copy('finish', finish, {}, part);
export const goalPoleMesh = (part) => copy('pole', goalPole, { height: num(part, 'height') }, part);
export const finishZoneMesh = (part) => copy('zone', zone, zoneSize(part), part);

const post = (x, foot, high, r, top) => [cyl(foot, high, [x, 0, 0]), cyl(r, top, [x, 0, 0])];
export const finishCols = () => [...post(-3, 0.5, 0.26, 0.13, 4.5), ...post(3, 0.5, 0.26, 0.13, 4.5)];
export const GOAL_FOOT_R = 0.78;
export const goalPoleCols = (h) => post(0, GOAL_FOOT_R, FH, 0.12, h + FH);
export const finishZoneCols = (w, d) => { const x = w / 2 + POLE_OUT; return [...post(-x, 0.4, 0.24, 0.1, 3.4), ...post(x, 0.4, 0.24, 0.1, 3.4), box(w + 0.24, 0.05, d + 0.24, [0, 0, 0])]; };

// ---- movement. All of it follows from the piece's own clock, so a rewind puts it back. Far from the hero the cloth rests.
const FAR = 80 * 80, near = (e) => { const p = e.ctx.player?.pos; return !p || p.distanceToSquared(e.pos) < FAR; };
export function moveFinish(e, since) { if (near(e)) finish.pose(e.object3D, e.t, billow(since)); }
export function moveGoalPole(e, down) { if (near(e)) goalPole.pose(e.object3D, { t: e.t, down }); }
export function moveFinishZone(e, won, held) { if (near(e)) zone.pose(e.object3D, { t: e.t, won, held }); }
export { FH as GOAL_FOOT, RISE_SECONDS };
