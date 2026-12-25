// Second round, plain: a tall ladder with one big blue seat and a flag in the colour of the sport.
import { Model, TAU, rbox, lathe, extrude, tube, mix } from '../worldkit.js';
import { shine, woodMat, BLUE, WHITE, YELLOW, RED, GRAPE } from './_plain.js';
const SEAT = 2.16, FLAG = { auto: YELLOW, tennis: 0xb6ea35, volleyball: 0xff8a1f, badminton: GRAPE, tabletennis: 0x1fc0b0, dodgeball: RED };
const at = (y) => mix(0.56, 0.42, y / SEAT);
export default {
  id: 'volley_controller', label: 'Umpire Chair', family: 'Sports and party', size: [1.4, 3.7, 1.45],
  build(opts = {}) {
    const m = new Model(), wood = woodMat(), leg = (sx, sz, y) => [sx * at(y), y, sz * at(y)];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.add(tube([leg(sx, sz, -0.02), leg(sx, sz, SEAT - 0.1)], (v) => 0.13 - 0.02 * v, undefined, { seg: 8, rings: 1 }), wood);
    for (let i = 0; i < 4; i++) { const y = 0.36 + i * 0.4; m.add(tube([leg(-1, 1, y), leg(1, 1, y)], 0.075, 0.075, { seg: 6, rings: 1, caps: false }), wood); }
    const blue = shine(BLUE); m.add(rbox(1.24, 0.2, 1.24, 0.07, { seg: 1 }), blue, { p: [0, SEAT - 0.2, 0] });
    m.add(extrude([[-0.52, -0.1, 0.02], [0.52, -0.1, 0.02], [0.66, 0.76, 0.16], [0.33, 0.93, 0.2], [-0.33, 0.93, 0.2], [-0.66, 0.76, 0.16]], 0.2, { bevel: 0.07, steps: 2, bseg: 1 }), blue, { p: [0, SEAT, -0.52], r: [-0.13, 0, 0] });
    m.add(lathe([[0.05, 0], [0.05, 0.84], [0, 0.89]], { seg: 6, fillet: 0.02, steps: 1 }), shine(WHITE), { p: [0.42, SEAT + 0.62, -0.624] });
    const f = m.node('flag', [0.42, SEAT + 1.24, -0.624]);
    m.add(extrude([[0, -0.25, 0.02], [0.68, 0, 0.08], [0, 0.25, 0.02]], 0.09, { bevel: 0.03, steps: 1, bseg: 1 }), shine(FLAG[opts.sport] || FLAG.auto), { in: f, ao: false });
    return m.done({ ao: 0.35 });
  },
  animate(group, t) { const f = group.getObjectByName('flag'); f.rotation.y = Math.sin(t * TAU / 2) * 0.28; f.scale.x = 1 - 0.05 * Math.sin(t * TAU) ** 2; },
  variants: ['tennis', 'volleyball', 'badminton', 'tabletennis', 'dodgeball'].map((sport, i) => ({ label: ['Tennis', 'Volleyball', 'Badminton', 'Table tennis', 'Dodgeball'][i], opts: { sport } })),
  hitbox: [
    { type: 'box', size: [1.25, SEAT - 0.18, 1.25], pos: [0, 0, 0], note: 'legs and ladder' }, { type: 'box', size: [1.24, 0.18, 1.24], pos: [0, SEAT - 0.18, 0], note: 'seat, stand or sit on it' },
    { type: 'box', size: [1.26, 0.9, 0.28], pos: [0, SEAT, -0.54], note: 'back' },
  ],
  notes: 'A tall wooden ladder with one big blue seat and a flag. The flag waves, and its colour shows the sport. The seat is at the old height, so Lad can stand or sit there.',
};
