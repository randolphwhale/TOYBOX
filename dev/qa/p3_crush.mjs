// Real movement and hurt/respawn paths. A static slope touching the capsule's rim used
// to trigger repeated crushes after 120 ms, even though moveBody reported no pin.
import { makeWorld, setInput, stubInput, silence, heavySlot, finish } from './lib.mjs';
import { SHAPES } from '../../src/terrain/shapes.js';
heavySlot('p3_crush');
const offenders = [];
let cases = 0;
function part(id, type, pos, scale = [1, 1, 1], props = {}) {
  return { id, type, pos, scale, props, yaw: 0, rot: 0 };
}
async function setup(...parts) {
  const s = silence();
  let w;
  try {
    w = await makeWorld({ version: 1, settings: { killY: -30 }, parts: [
      part('s', 'start', [0, 0.05, 0]), part('floor', 'block', [0, -1, 0], [35, 1, 35]), ...parts
    ] });
  } finally { s.restore(); }
  if (s.errs.length) offenders.push(...s.errs);
  cases++;
  setInput(w, stubInput());
  const p = w.player;
  const events = { crush: 0, respawn: 0, hurt: 0, eject: 0 };
  w.ctx.events.on('playerCrushed', () => events.crush++);
  for (const key of ['respawn', 'hurt', '_eject']) {
    const orig = p[key].bind(p);
    p[key] = (...args) => { events[key.replace('_', '')]++; return orig(...args); };
  }
  return { p, w, events };
}

for (const shape of SHAPES.filter(s => s.field || s.fields)) {
  const heights = shape.id === 'cone' ? [0.5, 1, 1.5, 2, 3, 4, 6, 8, 12] : [2];
  for (const sy of heights) {
    const type = 'shape_' + shape.id;
    const { p, w, events } = await setup(part('test', type, [0, 0, 3 + shape.size[2]], [2, sy, 2]));
    if (!w.byId.get('test')?.colliders?.length) offenders.push(type + ' missing collider');
    let nearest = 0;
    for (let f = 0; f < 120; f++) {
      w.camera.yaw = 0;
      if (f > 20) w.input.move.z = 1;
      w.update(1 / 60);
      nearest = Math.max(nearest, p.pos.z);
    }
    if (events.crush || events.hurt || events.respawn || nearest < 2.4) offenders.push(type + ' x' + sy + ' ' + JSON.stringify({ events, nearest }));
    if (shape.id === 'cone') {
      if (events.eject || (sy <= 1 ? nearest < 9 : nearest > 3.1) || (sy >= 4 && nearest > 2.9)) offenders.push('cone clearance x' + sy + ': ' + nearest);
    }
    w.dispose();
  }
}

for (const pin of [false, true]) {
  const wall = part('wall', 'castle_wall', [0, 0, 8], undefined, { $motion: { kind: 'pivot', angle: 90, axis: 'x', pivot: [0, 0, -0.5], time: 1.2, pause: 1 } });
  const { p, w, events } = await setup(wall, ...(pin ? [part('pin', 'pillar', [0, 0, 10.4], [3, 1, 1])] : []));
  p.pos.set(0, 0.05, 9.2); p.iframes = 0;
  let protectedOnReturn = false;
  for (let f = 0; f < 100; f++) {
    w.update(1 / 60);
    if (events.respawn && p.pos.z < 1 && p.iframes > 0) protectedOnReturn = true;
  }
  if (pin ? events.crush !== 1 || events.hurt !== 1 || events.respawn !== 1 || !protectedOnReturn
          : events.hurt || events.crush || events.respawn || p.pos.z < 10) offenders.push('hinge pin=' + pin + ' ' + JSON.stringify(events));
  w.dispose();
}
finish({ name: 'p3_crush', status: offenders.length ? 'FAIL' : 'PASS', metrics: { cases }, offenders, summary: cases + ' terrain and hinge approaches' });
