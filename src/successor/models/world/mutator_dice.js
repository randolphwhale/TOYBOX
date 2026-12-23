import { Model, THREE, V3, TAU, clamp, sstep, rbox, lathe, starPts } from '../worldkit.js';
// Second round, plain: one giant die with a fat symbol on every side, over a golden dish.
import { gold, GRAPE } from './_plain.js';
import { toy, MARK, half } from './_p_waves.js';
const D = 1.12, TOP = 0.42, H = Math.PI / 2, REST = TOP + D / 2; // die size, floor of the dish
const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
// which turn brings each symbol to its side of the die: moon low gravity, heart one hit, bolt turbo, star coinsplosion, foe (fat arrow) giants, mirror
const FACES = { star: Q(-H, 0, 0), heart: Q(0, 0, 0), bolt: Q(0, H, 0), foe: Q(0, -H, 0), moon: Q(0, Math.PI, 0), mirror: Q(H, 0, 0) };
const upTo = (f) => Q(-H, 0, 0).multiply((FACES[f] || FACES.star).clone().invert());
const AX = V3(1, 0, 0), AY = V3(0, 1, 0), AZ = V3(0, 0, 1), about = (a, r) => new THREE.Quaternion().setFromAxisAngle(a, r);
function pose(g, t, opts = {}) {
  const st = opts.state || 'idle', die = g.getObjectByName('die'), dish = g.getObjectByName('cushion'); let dent = 0;
  if (st === 'idle') { die.position.y = 1.43 + 0.05 * Math.sin(t * TAU / 2.5); die.quaternion.copy(about(AY, 0.4 + t * TAU / 10)).multiply(Q(0.45, 0, 0.36)); }
  else if (st === 'rolling') { // leap, tumble, thump, settle
    const c = (t / 1.8) % 1, u = clamp((c - 0.08) / 0.62), e = u * u * (3 - 2 * u) * 0.5 + u * 0.5; dent = (c > 0.7 ? Math.exp(-(c - 0.7) * 20) : 0) + sstep(0, 0.05, c) * (1 - sstep(0.05, 0.12, c)) * 0.8;
    die.position.y = REST + 2.4 * u * (1 - u); die.quaternion.copy(about(AY, 0.45)).multiply(about(AX, e * TAU * 2)).multiply(about(AZ, e * TAU)).multiply(upTo(opts.face || 'star'));
  } else { die.position.y = REST; die.quaternion.copy(about(AY, 0.3)).multiply(upTo(opts.face || 'star')); dent = 0.15 + 0.15 * Math.sin(t * TAU / 1.25); }
  die.scale.set(1 + 0.05 * dent, 1 - 0.09 * dent, 1 + 0.05 * dent); die.position.y -= 0.05 * dent; dish.scale.set(1 + 0.04 * dent, 1 - 0.12 * dent, 1 + 0.04 * dent);
}
export default {
  id: 'mutator_dice', label: 'Mutator Dice', family: 'Waves, stickers and boxes', size: [1.6, 2.2, 1.6],
  build(opts = {}) {
    const m = new Model(), P = toy(), die = m.node('die', [0, 1.4, 0]);
    m.add(lathe([[0, 0], [0.62, 0], [0.6, 0.1], [0.44, 0.22], [0.8, 0.5], [0.7, 0.54], [0.5, TOP], [0, TOP - 0.02]], { seg: 16, fillet: 0.06, steps: 1, cos: 0.2 }), gold(), { in: m.node('cushion'), shade: (x, y) => 0.84 + 0.16 * sstep(0, 0.4, y), ao: false });
    m.add(rbox(D, D, D, 0.18, { seg: 1 }), P, { in: die, p: [0, -D / 2, 0], tone: GRAPE, ao: false });
    const put = (f, mark, k, x = 0) => m.add(half(MARK[mark](), 0.04, k).translate(x, 0, D / 2 - 0.004).applyQuaternion(FACES[f]), P, { in: die, ao: false, shadow: false });
    put('star', 'star', 0.72); put('heart', 'heart', 0.68); put('bolt', 'bolt', 0.72); put('moon', 'moon', 0.7); put('foe', 'up', 0.68); put('mirror', 'left', 0.72, -0.02); put('mirror', 'right', 0.72, 0.02);
    const g = m.done({ ao: 0 }); pose(g, 0.6, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Waiting for a roll', opts: { state: 'idle' } }, { label: 'Rolling', opts: { state: 'rolling' } }, { label: 'Landed on turbo', opts: { state: 'landed', face: 'bolt' } }],
  hitbox: (opts = {}) => [{ type: 'cylinder', size: [0.76, 0.5], pos: [0, 0, 0], note: 'dish' }, { type: 'box', size: [D, D, D], pos: [0, opts.state === 'landed' ? TOP : 0.87, 0], note: 'the die: jump into it or hit it to roll' }, { type: 'cylinder', size: [1.6, 2.2], pos: [0, 0, 0], sensor: true, note: 'close enough to press the action button' }],
  notes: 'One giant purple die floating over a golden dish. Each side has a white symbol for a twist: moon, heart, bolt, star, big arrow and two mirrored arrows. Hit it and it leaps, tumbles and lands in the dish with the new twist on top. The dish and the die are solid.',
};
