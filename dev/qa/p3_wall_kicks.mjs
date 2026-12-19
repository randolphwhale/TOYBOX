// Real Hero Camp A6, including the authored shaft, camera and collision world.
// Only position Pip at the foot of the shaft. Every kick uses ordinary jump edges.
import { openGame } from './lib_game.mjs';
import { heavySlot, finish } from './lib.mjs';
heavySlot('p3_wall_kicks');

const G = await openGame('tb-school');
G.travel('a6');
const p = G.hero(), i = G.input;
const kicks = [], offenders = [];
let cases = 0;
const move = p._move_.bind(p);
p._move_ = function (name) {
  if (name === 'wallKick') kicks.push(Math.sign(p.wallN.x));
  move(name);
};

function stick(dx) {
  const camera = G.world().ctx.camera;
  const yaw = camera.inputYaw ?? camera.yaw;
  i.move.x = -dx * Math.cos(yaw);
  i.move.z = dx * Math.sin(yaw);
}

function climb(fps, interval, mode, side) {
  stick(0);
  i.jump.held = false;
  p.teleport([-10.75, 1.1, 8], 0);
  G.frames(20);
  kicks.length = 0;
  const period = Math.round(interval * fps / 60);
  for (let frame = 0; frame < period * 7; frame++) {
    const beat = Math.floor(frame / period);
    stick(side * (!beat || mode === 'hold' ? 1 : mode === 'neutral' ? 0 : beat % 2 ? -1 : 1));
    const phase = frame % period, duration = Math.round(fps / 15);
    i.jump.pressed = phase === 0;
    i.jump.held = phase < duration;
    i.jump.released = phase === duration;
    G.step(1 / fps);
    if (p.pos.y > 9) break;
  }
  cases++;
  if (p.pos.y < 9 || kicks.length < 2 || kicks.some((normal, j) => normal !== (j % 2 ? side : -side))) {
    offenders.push([fps, interval, mode, side, 'y=' + p.pos.y.toFixed(2), 'kicks=' + kicks].join(' '));
  }
}
try {
  for (const fps of [30, 60, 120]) for (const side of [-1, 1]) {
    for (const interval of [16, 24, 28, 32]) {
      for (const mode of ['neutral', 'hold', 'alternate']) climb(fps, interval, mode, side);
    }
  }
} finally {
  offenders.push(...G.close());
}
finish({ name: 'p3_wall_kicks', status: offenders.length ? 'FAIL' : 'PASS', summary: cases + ' A6 ascents, ' + offenders.length + ' failures', offenders });
