// Mutator dice: one enormous glossy die hovering over a felt cushion. Each face is a sculpted twist: moon (low gravity), heart
// (one hit), bolt (turbo), star (coinsplosion), horned foe (giants), two arrows (mirror). Nodes: die, cushion, stars.
import { Model, THREE, M, C, V3, TAU, clamp, mix, sstep, rbox, pillow, loft, lathe, tube, ball, extrude, starPts, heartPts, warp } from '../worldkit.js';
import { front, rig, settle } from './_waves.js';

const D = 1.12, FELT = 0x4468f2, TOP = 0.56;                      // die size, cushion colour, cushion top
const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), H = Math.PI / 2;
// which turn brings each face to +Z of the die
const FACES = { star: Q(-H, 0, 0), heart: Q(0, 0, 0), bolt: Q(0, H, 0), foe: Q(0, -H, 0), moon: Q(0, Math.PI, 0), mirror: Q(H, 0, 0) };
const upTo = (f) => Q(-H, 0, 0).multiply(FACES[f].clone().invert());
const AX = V3(1, 0, 0), AY = V3(0, 1, 0), AZ = V3(0, 0, 1), q1 = new THREE.Quaternion(), about = (a, r) => new THREE.Quaternion().setFromAxisAngle(a, r);

function pose(g, t, opts = {}) {
  const st = opts.state || 'idle', die = g.getObjectByName('die'), cu = g.getObjectByName('cushion'), stars = g.getObjectByName('stars'), rest = TOP + D / 2 - 0.05; if (!die) return; let dent = 0;
  if (st === 'idle') { // hangs in the air, turning lazily, never showing the same face for long
    die.position.y = 1.45 + 0.05 * Math.sin(t * TAU / 2.5); die.quaternion.copy(about(AY, 0.5 + t * TAU / 10)).multiply(Q(0.42 + 0.1 * Math.sin(t * TAU / 5), 0, 0.36 + 0.1 * Math.cos(t * TAU / 5))); die.scale.setScalar(1);
  } else if (st === 'rolling') { // 1.8 s: leap, tumble, thump, settle, leap again
    const c = (t / 1.8) % 1, u = clamp((c - 0.08) / 0.62), squash = Math.exp(-Math.max(0, c - 0.7) * 30) * (c > 0.7 ? 1 : 0) + sstep(0, 0.05, c) * (1 - sstep(0.05, 0.12, c)) * 0.8;
    die.position.y = rest + 0.62 * 4 * u * (1 - u) - 0.05 * squash; const e = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
    die.quaternion.copy(about(AY, 0.45)).multiply(about(AX, e * TAU * 2)).multiply(about(AZ, e * TAU)).multiply(upTo('star')); die.scale.set(1 + 0.05 * squash, 1 - 0.09 * squash, 1 + 0.05 * squash); dent = u <= 0 || u >= 1 ? 0.7 + squash * 0.5 : 0;
  } else { die.position.y = rest; die.quaternion.copy(about(AX, 0.13)).multiply(about(AY, 0.45)).multiply(upTo(opts.face || 'star')); const b = 0.012 * Math.sin(t * TAU / 1.25); die.scale.set(1 - b, 1 + b, 1 - b); dent = 0.7; }
  cu.scale.set(1 + 0.03 * dent, 1 - 0.2 * dent, 1 + 0.03 * dent);
  if (stars) for (let i = 0; i < 5; i++) { const s = g.getObjectByName('star' + i), a = i / 5 * TAU + 0.3 + t * TAU / 10; s.position.set(Math.sin(a) * 0.86, 1.72 + 0.16 * Math.sin(i * 2.4 + t * TAU / 2.5), Math.cos(a) * 0.86); s.rotation.set(0, a, 0.3 * Math.sin(t * TAU / 2.5 + i)); s.scale.setScalar(0.85 + 0.25 * Math.sin(t * TAU / 1.25 + i * 2)); }
}

export default {
  id: 'mutator_dice', label: 'Mutator Dice', family: 'Waves, stickers and boxes', size: [1.6, 2.2, 1.6],
  build(opts = {}) {
    const m = new Model(), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05 }), shine = M(0xffffff, { kind: 'gloss', reflect: 0.05 }), felt = M(0xffffff, { tex: 'cloth' });
    // low turned stand with four bun feet
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(lathe([[0.1, 0], [0.17, 0.05, 0.05], [0.12, 0.13, 0.04]], { seg: 10, steps: 1 }), toy, { tone: C.gold, p: [x * 0.52, 0, z * 0.52] });
    const e = 5; m.add(loft([[0.08, 0.66, 0.66, 0, e], [0.1, 0.72, 0.72, 0, e], [0.2, 0.735, 0.735, 0, e], [0.245, 0.64, 0.64, 0, e], [0.29, 0.6, 0.6, 0, e], [0.33, 0.7, 0.7, 0, e]], { seg: 32, rings: 10, capA: true }), toy, { tone: 0xfff6e2, shade: 1.1 });
    m.add(tube(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU, s = Math.sin(a), c = Math.cos(a), k = 0.655 / Math.pow(Math.abs(s) ** e + Math.abs(c) ** e, 1 / e); return [s * k, 0.262, c * k]; }), 0.04, 0.032, { closed: true, seg: 6, rings: 32 }), toy, { tone: C.gold });
    // cushion
    const cu = m.node('cushion', [0, 0.32, 0]), W = 1.3;
    m.add(warp(pillow(W, 0.24, W, 0.11, 0.05, 8), (v) => { const ex = Math.abs(v.x) / (W / 2), ez = Math.abs(v.z) / (W / 2); const pull = 0.07; if (ex > 0.8) v.x *= 1 - pull * (1 - ez * ez); if (ez > 0.8) v.z *= 1 - pull * (1 - ex * ex); }), felt, { in: cu, tone: FELT, shade: 1.2 });
    const cord = []; for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, s = Math.sin(a), c = Math.cos(a), k = 1 / Math.pow(Math.abs(s) ** 7 + Math.abs(c) ** 7, 1 / 7), x = s * k * (W / 2 + 0.03), z = c * k * (W / 2 + 0.03), ex = Math.abs(x) / (W / 2), ez = Math.abs(z) / (W / 2); cord.push([x * (ex > ez ? 1 - 0.07 * (1 - ez * ez) : 1), 0.12, z * (ez > ex ? 1 - 0.07 * (1 - ex * ex) : 1)]); }
    m.add(tube(cord, 0.045, 0.045, { closed: true, seg: 6, rings: 40 }), toy, { in: cu, tone: C.gold });
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = [x * 0.665, 0.11, z * 0.665], y = Math.atan2(x, z);
      m.add(ball(0.06, 10, 8), toy, { in: cu, tone: C.gold, p }); m.add(lathe([[0.03, 0], [0.05, -0.05], [0.085, -0.2], [0, -0.19]].reverse(), { seg: 10, steps: 1, fillet: 0.02 }), toy, { in: cu, tone: C.yellow, p: [p[0] + x * 0.02, p[1] - 0.02, p[2] + z * 0.03], r: [-0.3, y, 0] }); }
    // the die
    const die = m.node('die', [0, 1.4, 0]); m.add(rbox(D, D, D, 0.23, { seg: 3 }), shine, { in: die, p: [0, -D / 2, 0], tone: 0xfff6e2, shade: 1.12, ao: false });
    const put = (f, g, tone, x = 0, y = 0, r = 0, z = 0) => { g = front(g, -0.012); g.rotateZ(r); g.translate(x, y, D / 2 + z); g.applyQuaternion(FACES[f]); m.add(g, shine, { in: die, tone, shade: 1.25, ao: false }); };
    const X = { bevel: 0.035, bseg: 1, steps: 2 };
    put('star', extrude(starPts(0.38, 0.2), 0.13, { ...X, round: 0.06 }), 0xffc21a, 0, -0.02);
    put('heart', extrude(heartPts(0.68), 0.13, X), 0xf2354a);
    put('bolt', extrude([[-0.06, -0.38, 0.02], [0.25, 0.09, 0.03], [0.05, 0.07, 0.02], [0.16, 0.36, 0.03], [-0.13, 0.36, 0.03], [-0.25, -0.07, 0.03], [-0.04, -0.05, 0.02]], 0.13, { ...X, bevel: 0.03 }), 0xff8a1c);
    const moon = []; for (let i = 0; i <= 14; i++) { const a = -2.15 + i / 14 * 4.3; moon.push([-Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.01]); } const tip = moon[14]; for (let i = 1; i < 12; i++) { const a = 1.9 - i / 12 * 3.8; moon.push([0.13 - Math.cos(a) * 0.22, Math.sin(a) * 0.29, 0.01]); }
    put('moon', extrude(moon.reverse(), 0.13, { ...X, bevel: 0.03 }), 0x3f8df5, 0.05, 0, -0.35); put('moon', extrude(starPts(0.11, 0.055), 0.1, { bevel: 0.02, bseg: 1, round: 0.02 }), 0x3f8df5, 0.2, 0.05);
    put('foe', extrude([[-0.2, -0.3, 0.14], [0.2, -0.3, 0.14], [0.33, 0.02, 0.16], [0.33, 0.36, 0.03], [0.15, 0.19, 0.06], [-0.15, 0.19, 0.06], [-0.33, 0.36, 0.03], [-0.33, 0.02, 0.16]], 0.13, X), 0x9a5cf0);
    for (const s of [-1, 1]) { put('foe', extrude([[-0.07, -0.05, 0.04], [0.07, -0.05, 0.04], [0.07, s > 0 ? 0.08 : 0.0, 0.02], [-0.07, s > 0 ? 0.0 : 0.08, 0.02]], 0.05, { bevel: 0.015, bseg: 1, steps: 2 }), 0xfff6e2, s * 0.13, 0.01, 0, 0.063); put('foe', extrude([[-0.045, 0.05, 0.01], [0, -0.06, 0.02], [0.045, 0.05, 0.01]].reverse().map((p) => p).reverse(), 0.05, { bevel: 0.012, bseg: 1, steps: 1 }), 0xfff6e2, s * 0.09, -0.14, 0, 0.063); }
    for (const s of [-1, 1]) put('mirror', extrude(s > 0 ? [[0.07, -0.26, 0.04], [0.38, 0, 0.05], [0.07, 0.26, 0.04]] : [[-0.07, 0.26, 0.04], [-0.38, 0, 0.05], [-0.07, -0.26, 0.04]], 0.13, X), s > 0 ? 0x24b86a : 0x9be04a);
    if (opts.state === 'landed') { const st = m.node('stars'); for (let i = 0; i < 5; i++) m.add(extrude(starPts(0.17, 0.088), 0.09, { bevel: 0.022, bseg: 1, round: 0.02, steps: 1 }), toy, { in: m.node('star' + i, [Math.sin(i * 1.2566 + 0.3), 1.4, Math.cos(i * 1.2566 + 0.3)], st), tone: C.yellow, shade: 1.2, ao: false }); }
    const g = rig(m.done({ ao: 0.45 })); pose(g, 0.6, opts); return settle(g);
  },
  animate: pose,
  variants: [{ label: 'Waiting for a roll', opts: { state: 'idle' } }, { label: 'Rolling', opts: { state: 'rolling' } }, { label: 'Landed on a twist', opts: { state: 'landed' } }],
  hitbox: (opts = {}) => { const y = opts.state === 'landed' ? TOP - 0.05 : 0.89; return [
    { type: 'box', size: [1.5, 0.5, 1.5], pos: [0, 0, 0], note: 'stand and cushion' },
    { type: 'box', size: [1.12, 1.12, 1.12], pos: [0, y, 0], note: 'the die: jump into it or hit it to roll' },
    { type: 'cylinder', size: [1.6, 2.2], pos: [0, 0, 0], sensor: true, note: 'close enough to press the action button' }]; },
  notes: 'One enormous glossy die floating above a blue felt cushion. Its six faces are sculpted twists instead of dots: a moon, a heart, a lightning bolt, a star, a horned foe and two mirrored arrows. Hit it and it leaps, tumbles and thumps down on the cushion with the new twist on top. The stand, the cushion and the die are solid.',
};
