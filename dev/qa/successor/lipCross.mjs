// Every crossing of a tunnel's lip, from outside to inside and back: does the pull turn to the wall he drives onto, and is he held there
// in the half second after? A Tunnel standing on the ground with one ordinary Gravity Shape on it, as w places it. He starts on top, on
// the sides and inside, heading both ways, straight and a little askew, at full speed, creeping and stopping.
//   node lipCross.mjs [kart|foot] [pictures a second] [part/parts]     (kart at 60: about 4 minutes on one core; try 1/4 to 4/4)
// A pass is every crossing held, in and out. A tool, not in the gate: once in a great while the old kart is still let go low down near
// the ground (testing/BUGS.md, 107): 1 of 278 crossings at 20 pictures a second, 0 of 260 at 60. It is the first test for the new kart.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, Q = THREE.Quaternion, Y = new V(0, 1, 0);
const [who = 'kart', rate = '60', share = '1/1'] = process.argv.slice(2), fps = +rate, dt = 1 / fps, [part, parts] = share.split('/').map(Number), kartRun = who === 'kart';
const at = [-60, 1, -11], mid = new V(at[0], at[1] + 7, at[2]), usual = {}; for (const [k, s] of Object.entries(registry.getDef('gravity_shape').props)) usual[k] = s.default;
const piece = (id, type, pos, props = {}, scale = [1, 1, 1], yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale, props });
const w = await makeWorld({ version: 1, settings: { killY: -90 }, parts: [piece('st', 'start', [-22, 1, -3.65], {}, undefined, 90), piece('A', 'terrain_block', [-41, -1, 0], {}, [7.5, 2, 5.5]), piece('kt', 'kart_racer', [-30, 1, -3.65], {}, undefined, 90), piece('pt', 'land_tunnel', at), piece('gf', 'gravity_shape', at, usual)] }, { noBatch: true });
const p = w.player, input = stubInput(); setInput(w, input); p.invincible = true; for (let i = 0; i < 4; i++) w.update(1 / 60);
const kart = w.entities.find((e) => e.part?.id === 'kt'); if (kartRun) p.mount(kart);
const from = () => (kartRun ? kart.pos : p.pos).clone().sub(mid), airborne = () => (kartRun ? kart.kb.airborne : !p.grounded);
// -1 on the inner wall, 1 on the outer one, 0 on neither (off the ends, or down on the ground beside it, where the ground's own pull is right)
const side = () => { const l = from(), r = Math.hypot(l.x, l.y); return Math.abs(l.z) > 7.2 || r > 6.35 && l.y < -6.3 ? 0 : r < 6.35 ? -1 : r < 8.6 ? 1 : 0; };
const count = { in: { n: 0, held: 0 }, out: { n: 0, held: 0 } }, bad = []; let turn = 0;
for (const inside of [false, true]) for (const a of inside ? [0, -.7, .9, 1.6, 2.4, Math.PI] : [0, -.7, .9, 1.6]) for (const way of [0, Math.PI]) for (const yaw of [0, .4]) for (const plan of kartRun ? ['full', 'creep', 'stop'] : ['full', 'creep']) {
  if (turn++ % parts !== part - 1) continue;
  const r = inside ? 5.1 : 7.2, start = mid.clone().add(new V(r * Math.sin(a), r * Math.cos(a), 0)); input.move.x = input.move.z = 0;
  if (kartRun) kart.respawnAt(start, way + yaw); else { p.pos.copy(start); p.vel.set(0, 0, 0); p.gravityFrame = null; }
  for (let i = 0; i < fps; i++) w.update(dt);
  if (!kartRun && w.camera?.rig) { const d = new V(Math.sin(yaw), 0, way ? -1 : 1).applyQuaternion((p.gravityFrame?.q || new Q()).clone().invert()); w.camera.rig.yaw = Math.atan2(d.x, d.z); }
  let was = side(), test = null;
  for (let i = 0; i < 6 * fps; i++) {
    const t = i * dt; input.move.z = plan === 'creep' ? +(t % .6 < .3) : plan === 'stop' ? +(t < .55 || t > 2) : 1; w.update(dt);
    const now = side(); if (now && was && now !== was) test = { to: now < 0 ? 'in' : 'out', left: Math.ceil(fps / 2), n: 0, air: 0, wrong: 0 }; if (now) was = now;
    if (!test) continue; const l = from(), out = new V(l.x, l.y, 0).normalize().multiplyScalar(test.to === 'in' ? -1 : 1); test.n++; if (airborne()) test.air++;
    if (test.n > .3 * fps && side() && Y.clone().applyQuaternion(p.gravityFrame?.q || new Q()).dot(out) < .7) test.wrong++;
    if (--test.left) continue; const c = count[test.to], fell = test.air > test.n / 2; c.n++; if (!fell && !test.wrong) c.held++; else bad.push(`${test.to}, set off at ${a.toFixed(1)} heading ${way ? 'back' : 'ahead'} askew ${yaw}, ${plan}, after ${t.toFixed(1)} s at ${l.toArray().map((v) => v.toFixed(1))}: ${test.wrong ? 'the pull is not the new wall\'s' : 'in the air'}`); test = null;
  }
}
console.log(`lipCross ${who} at ${fps}: in ${count.in.held} of ${count.in.n} held, out ${count.out.held} of ${count.out.n}`); for (const b of bad) console.log('  FAIL', b); process.exit(bad.length ? 1 : 0);
