// Trainer: a keen kid on the shared people body (../people.js) with a yellow cap, puffy hair and a plain toy ball that calls their pets.
import * as K from '../kit.js';
import { makePerson, HEADS, OUTFITS } from '../people.js';
import { INK } from '../wardrobe/parts.js';
const { V3, TAU, clamp, mix, sstep, jelly } = K, R = 0.15, PALM = V3(-0.03, -0.13, 0.2); // ball radius; where it sits in the hand socket
const arc = (x) => 4 * x * (1 - x), up = (a, b, c, d, u) => sstep(a, b, u) * (1 - sstep(c, d, u)); // rises from a to b, falls from c to d
const LOOP = { throw: 3.2, challenge: 2.8, lose: 4.4, toss: 2.6, jump: 0.8 }, LET_GO = 0.62, LAND = V3(0.12, R, 1.55);

// a glum picture for losing, drawn like the shared faces: same dot eyes a little lower, mouth turned down
const glum = (h) => K.facePaint(256, (g) => { g.fillStyle = h.skin; g.fillRect(-1.2, -1.2, 2.4, 2.4); for (const s of [-1, 1]) { K.oval(g, s * 0.62, -0.25, 0.15, 0.11, h.cheek); K.oval(g, s * 0.33, 0.02, 0.095, 0.15, INK); K.oval(g, s * 0.33 + 0.03, 0.08, 0.034, 0.045, '#ffffff'); } K.line(g, [[-0.12, -0.54], [0, -0.45, 0.12, -0.54]], INK, 0.045); });

function build(who) {
  const p = makePerson({ head: HEADS[who], wear: OUTFITS.trainer, build: who === 'trainer' ? 0.92 : 1 }), g = new K.THREE.Group(), ball = new K.THREE.Mesh(K.ball(R, R, R, 9), K.mat('#ff8a2b', { finish: 'satin' }));
  ball.name = 'ball'; ball.castShadow = true; g.add(p.root, ball); if (who === 'trainer') p.rig.faces.push(glum(HEADS.trainer)); g.userData = { who: p, ball }; return g;
}

// ---------- movement
// both feet stay where they are put while the body moves: [forward, height, heel lift]
function stand(p, y, z, L = [0.02, 0, 0], Rt = [-0.02, 0, 0]) {
  const J = p.joints, D = p.D, a = D.t1, b = D.hip - D.t1 - D.ankle; J.hips.position.set(0, D.hip + y, z); J.hips.rotation.set(0, 0, 0);
  for (const [k, s, [fz, fy, heel]] of [['L', -1, L], ['R', 1, Rt]]) {
    const dy = D.hip + y - D.ankle - fy, dz = fz - z, d = clamp(Math.hypot(dy, dz), 0.03, a + b - 0.0005), knee = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)), q = -Math.atan2(dz, dy) - Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    J['leg' + k].rotation.set(q, 0, 0); J['shin' + k].rotation.set(knee, 0, 0); J['foot' + k].rotation.set(-q - knee + heel, s * 0.22, 0);
  }
}
const arm = (p, k, x, out, el, tw = 0) => { p.joints['arm' + k].rotation.set(x, tw, (k === 'L' ? -1 : 1) * out); p.joints['fore' + k].rotation.set(el, 0, 0); };
const v = V3(0, 0, 0), HAND = V3(0, 0, 0);
function animate(g, t, { anim = 'idle', dt } = {}) {
  const { who: p, ball } = g.userData, J = p.joints, faces = p.rig.faces, S = Math.sin, face = (i) => { if (faces[i]) p.rig.headMat.map = faces[i]; }, body = (sx, sy, hx, hy = 0, hz = 0) => { J.spine.rotation.set(sx, sy, 0); J.head.rotation.set(hx, hy, hz); };
  p.move(t, anim === 'talk' || anim === 'bounced' ? anim : 'idle', { hold: anim === 'idle', dt }); p.root.position.y = 0; p.root.rotation.y = 0; ball.scale.set(1, 1, 1);
  const from = () => { g.updateMatrixWorld(true); return g.worldToLocal(p.J.handR.localToWorld(HAND.copy(PALM))); }; let free = null, lift = 0;
  if (anim === 'idle') { // light on their feet, tossing the ball and watching it
    const u = t % LOOP.toss, x = clamp((u - 0.5) / 0.75, 0, 1), dip = up(0.2, 0.45, 0.45, 0.6, u) + 0.6 * up(1.2, 1.3, 1.3, 1.6, u), b = Math.abs(S(t * TAU / LOOP.toss)) * 0.006;
    stand(p, -0.012 - dip * 0.025 + b, 0); arm(p, 'R', -1.05 + dip * 0.22 - up(0.45, 0.55, 0.6, 0.9, u) * 0.25, 0.3, -0.45); lift = arc(x) * 0.5; J.head.rotation.x -= 0.22 * arc(x); J.head.rotation.y = 0.18 * up(0.3, 0.6, 1.4, 1.9, u) - 0.1 * up(1.9, 2.1, 2.3, 2.6, u);
  } else if (anim === 'talk') { arm(p, 'R', -0.85, 0.3, -0.7); arm(p, 'L', -0.7 - 0.3 * S(t * 4), 0.55, -0.7); }
  else if (anim === 'challenge') { // hugs the ball in, then stamps forward and holds it out at you
    const u = t % LOOP.challenge, back = up(0.05, 0.35, 0.42, 0.56, u), out = up(0.42, 0.58, 2.2, 2.6, u), j = u > 0.56 ? jelly(u - 0.56, 2.6, 4) * out : 0, bob = out * S(t * 9) * 0.006;
    stand(p, -0.02 - back * 0.035 - out * 0.032 - j * 0.03 + bob, back * -0.03 + out * 0.05, [0.02 + out * 0.13, 0.05 * up(0.3, 0.42, 0.44, 0.56, u), 0], [-0.02 - out * 0.07, 0, out * 0.35]);
    body(0.05 + back * 0.12 + out * 0.1 + j * 0.08, -back * 0.45 + out * 0.32, -back * 0.05 - out * 0.12, back * 0.35 - out * 0.28, out * 0.08);
    arm(p, 'R', mix(-0.7, -1.5, out) - back * 0.2 - j * 0.12, 0.25 + back * 0.2 - out * 0.1, mix(-0.7, -0.05, out) - back * 0.4); arm(p, 'L', 0.1 + out * 0.55, 0.6 + out * 0.15, -0.4 - out * 0.9); if (out > 0.5 && u < 2.1) face(2);
  } else if (anim === 'throw') { // rears back, overarm throw; the ball bounces, wobbles where the pet comes out, then hops home
    const u = t % LOOP.throw, w = up(0.08, 0.42, 0.5, 0.64, u), f = up(0.52, 0.72, 1.1, 1.6, u), c = up(2.3, 2.6, 2.95, 3.2, u), go = sstep(0.5, 0.62, u);
    stand(p, -0.015 - f * 0.04 - c * 0.012 - 0.03 * up(2.76, 2.84, 2.84, 3.05, u), -w * 0.045 + f * 0.06, [0.02 + w * 0.05 + f * 0.14, w * 0.075, -w * 0.3], [-0.02 - f * 0.08, 0, f * 0.6]);
    body(0.03 - w * 0.2 + f * 0.36, -w * 0.6 + f * 0.6, w * 0.08 - f * 0.3, w * 0.5 - f * 0.5);
    const cock = up(0.1, 0.42, 0.5, 0.6, u), wide = up(0.1, 0.42, 0.6, 0.8, u), rx = u < 0.5 ? mix(-0.95, -3.3, sstep(0.08, 0.42, u)) : u < 1.0 ? mix(-3.3, -0.35, sstep(0.5, 0.78, u)) : mix(-0.35, -0.95, sstep(1.2, 1.7, u)); arm(p, 'R', rx - c * 0.15, 0.3 + wide * 0.55, mix(-0.45, -0.15, go * (1 - sstep(1.2, 1.7, u))) - cock * 0.7); arm(p, 'L', -w * 1.3 + f * 0.7, 0.6, -0.35);
    if (u > 0.5 && u < 1.9) face(2);
    if (u >= LET_GO && u < 2.82) {
      free = V3(0, 0, 0); const A = V3(0.61, 1.16, 0.18), B = LAND, x1 = (u - LET_GO) / 0.42, x2 = (u - 1.04) / 0.34, x3 = clamp((u - 2.24) / 0.58, 0, 1);
      if (x1 < 1) { free.copy(A).lerp(B, x1); free.y = mix(A.y, B.y, x1 * x1) + arc(x1) * 0.1; } else { free.copy(B); if (x2 < 1) free.y += arc(x2) * 0.28; else if (x3 > 0) { free.lerp(from(), x3); free.y += arc(x3) * 0.55; } }
      const sq = u > 1.04 && u < 1.2 ? 1 - (u - 1.04) / 0.16 : u > 1.38 && u < 2.2 ? jelly(u - 1.38, 3, 4) : 0, k = clamp(sq, -0.6, 1) * 0.28; ball.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5); free.y -= R * k * (x3 > 0 ? 0 : 1);
    }
  } else if (anim === 'win') { // jumps for joy, every fourth one with a spin
    const n = Math.floor(t / LOOP.jump) % 4, u = t / LOOP.jump % 1, x = clamp((u - 0.28) / 0.6, 0, 1), air = Math.sqrt(arc(x)), cr = up(0, 0.14, 0.18, 0.3, u) + 0.7 * up(0.86, 0.94, 0.94, 1, u); p.root.position.y = arc(x) * (n === 3 ? 0.5 : 0.32); p.root.rotation.y = n === 3 ? K.ease(x) * TAU : 0;
    stand(p, -cr * 0.06, 0, [0.02 - air * 0.02, air * 0.05, air * 0.4], [-0.02 - air * 0.05, air * 0.03, air * 0.5]); body(0.02 + cr * 0.25 - air * 0.08, 0, -0.08 - air * 0.14 + cr * 0.05, 0, 0.08 * S(t * TAU / LOOP.jump / 2)); arm(p, 'R', -0.25 + cr * 0.5, 1.75 + air * 0.6 - cr * 0.6, -0.15); arm(p, 'L', -0.25 + cr * 0.5, 1.75 + air * 0.6 - cr * 0.6, -0.15); face(2);
  } else if (anim === 'lose') { // everything droops, a sigh, then a small nod: next time
    const u = t % LOOP.lose, d = up(0, 0.6, 3.3, 3.8, u), sigh = up(0.9, 1.4, 1.5, 2.3, u), scuff = up(2.0, 2.2, 3.0, 3.2, u) * S((u - 2.2) * 9);
    stand(p, -0.012 - d * 0.028 + sigh * 0.018, 0, undefined, [-0.02 + scuff * 0.045, 0, up(2.0, 2.2, 3.0, 3.2, u) * 0.3]); body(0.04 + d * 0.2 - sigh * 0.14, 0, d * 0.17 - sigh * 0.13 + 0.18 * up(3.7, 3.85, 3.9, 4.1, u), scuff * 0.04, d * 0.05); for (const k of 'LR') arm(p, k, (k === 'R' ? mix(-0.95, -0.12, d) : 0.05) - d * 0.05, mix(k === 'R' ? 0.3 : 0.6, 0.42, d) + sigh * 0.06, mix(-0.45, -0.1, d)); if (d > 0.4) face(sigh > 0.6 ? 1 : 3);
  } else if (anim === 'bounced') { arm(p, 'R', -0.95, 0.35, -0.45); const u = t % 1.6; lift = arc(clamp(u / 0.6, 0, 1)) * 0.3; }
  if (anim === 'throw' && !free) free = from().clone(); ball.position.copy(free || from()); ball.position.y += lift; ball.rotation.x = 0;
}
const view = (label, who, more) => ({ label, build: () => build(who), animate, ...more });
export default {
  id: 'bt_trainer', label: 'Trainer', family: 'Townsfolk',
  blurb: 'A keen kid on Lad\'s body in a green top and a plain yellow cap, with puffy dark hair. The two red and white balls are now one plain orange toy ball that calls their pets.',
  build: () => build('trainer'), animate, anims: ['idle', 'talk', 'challenge', 'throw', 'win', 'lose', 'bounced'],
  views: [view('Trainer', 'trainer'), view('Lad in these clothes', 'lad', { old: false })],
  hitbox: [{ type: 'cylinder', size: [0.36, 0.95], note: 'body' }, { type: 'cylinder', size: [0.52, 0.65], pos: [0, 0.95, -0.03], note: 'head and hair' }, { type: 'cylinder', size: [0.46, 0.36], pos: [0, 1.6, -0.03], bouncy: true, note: 'cap: landing here bounces Lad' }],
  bounce: 'The Trainer ducks, the cap squashes flat and springs back, and the ball jumps out of their hand and is caught again.',
  notes: `Uses models/people.js; who.move(t, 'walk') also works, for walking up to Lad. Start each animation from t = 0. Lengths: idle ${LOOP.toss} s, challenge ${LOOP.challenge}, throw ${LOOP.throw}, win ${LOOP.jump * 4}, lose ${LOOP.lose}, bounced 1.6. In throw the ball leaves the hand at ${LET_GO} s and settles at 1.38 s, ${LAND.z} m in front: put the pet there, and stop before 2.2 s, when the ball hops home, if the battle takes over. The ball is the mesh named ball, moved in the model's own space. The Leader (bt_leader) is not part of this piece.`,
};
