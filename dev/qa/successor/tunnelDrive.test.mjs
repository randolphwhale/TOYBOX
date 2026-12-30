// A kart on the inner face of a tunnel, as w drives it (25 December): the Gravity Shape is placed the way the editor places it, with
// every setting's usual value written into it and at its normal size, on the tunnel, in it or against it. Then in over the lip, and
// round the inside in every direction, slow and fast, steering, stopping, drifting and hopping, at 60 and at 12 pictures a second.
// The new kart driving has its own: newKart.test.mjs and newKartTunnel.test.mjs. KART=new runs any other kart test with it.
//   node tunnelDrive.test.mjs [part/parts]
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, Q = THREE.Quaternion, Y = new V(0, 1, 0), [part, parts] = (process.argv[2] || '1/1').split('/').map(Number); let bad = 0, n = 0, turn = 0;
const mine = () => turn++ % parts === part - 1, ok = (yes, text) => { n++; if (!yes) { bad++; console.log('  FAIL', text); } };
const placed = (id, type, pos, props = {}, scale = [1, 1, 1]) => { const all = {}; for (const [k, s] of Object.entries(registry.getDef(type).props || {})) if (s.default !== undefined) all[k] = structuredClone(s.default); return { id, type, pos, rot: 0, yaw: 0, scale, props: { ...all, ...props } }; };
const H = registry.getDef('land_tunnel').size[1], mid = new V(0, H / 2, 0);
const world = async (at, size) => {
  const w = await makeWorld({ v: 3, settings: {}, parts: [placed('s', 'start', [0, .1, 40]), placed('g', 'terrain_block', [0, -1, 0], {}, [15, 1, 15]), placed('t', 'land_tunnel', [0, 0, 0]), placed('k', 'kart_racer', [0, .05, 30]), placed('f', 'gravity_shape', at, {}, size)] }, { noBatch: true });
  const p = w.player, input = stubInput(); setInput(w, input); p.invincible = true; for (let i = 0; i < 4; i++) w.update(1 / 60);
  const kart = w.entities.find((e) => e.part?.id === 'k'); p.mount(kart); return { w, p, kart, input, up: () => Y.clone().applyQuaternion(p.gravityFrame?.q || new Q()), from: () => kart.pos.clone().sub(mid) };
};
// ---- wherever the field was put, in over the lip, stopping on the way as he did
for (const [name, at, size] of [['on the ground inside', [0, 0, 0]], ['set down on top', [0, H, 0]], ['in the middle', [0, 3, 0]], ['against the side', [H / 2, 0, 0]], ['round all of it', [0, 0, 0], [1.75, 1.75, 2]]]) for (const fps of [60, 12]) {
  if (!mine()) continue; const { w, p, kart, input, from } = await world(at, size), dt = 1 / fps;
  for (const [stop, a] of [[0, 1], [1, 1], [0, 0]]) {
    input.move.z = 0; kart.respawnAt(new V((H / 2 + .2) * Math.sin(a), H / 2 + (H / 2 + .2) * Math.cos(a), -2), 0); for (let i = 0; i < fps; i++) w.update(dt);
    let inside = 0, air = 0, claw = 0, near = 99; const c = w.camera?.camera, steps = 6 * fps;
    for (let i = 0; i < steps; i++) {
      input.move.z = stop && i % fps > fps * .6 ? 0 : 1; w.update(dt); const l = from(); if (Math.abs(l.z) < 8 && Math.hypot(l.x, l.y) < H / 2 - 1) inside++;
      if (kart.kb.airborne) air++; if (kart.kb.mode === 'crane') claw++; if (c && i > 2) near = Math.min(near, c.position.distanceTo(kart.pos)); if (inside > fps * .5 && l.z < -7.5) break;
    }
    ok(inside > fps * .5 && !claw && !air && near > 2, `field ${name}, ${fps} pictures a second, over the lip${stop ? ' with stops' : ''}: ${inside} steps inside, ${air} in the air, ${claw} in the claw, camera as near as ${near.toFixed(1)} m`);
  }
  w.dispose?.();
}
// ---- round the inside
const WAYS = { ahead: () => [1, 0], slow: (t) => [t % 1 < .25 ? 1 : 0, 0], left: () => [1, -1], right: () => [1, 1], weaving: (t) => [1, Math.sin(t * 2) > 0 ? 1 : -1], stopping: (t) => [t % 2 < 1.2 ? 1 : 0, t % 3 < 1 ? 1 : 0], backing: (t) => [t < 1.5 ? 1 : -1, 0], drifting: (t) => [1, 1, t > 1 && t % 3 < 2.4], hopping: (t) => [1, .4, t % 1 < .1] };
for (const fps of [60, 12]) for (const [way, press] of Object.entries(WAYS)) {
  if (!mine()) continue; const { w, p, kart, input, up, from } = await world([0, 0, 0]), dt = 1 / fps; let round = 0;
  for (let turned = 0; turned < 360; turned += 45) {
    input.move.x = input.move.z = 0; input.jump.held = false; kart.respawnAt(new V(0, H * .165, 0), turned * Math.PI / 180); for (let i = 0; i < fps; i++) w.update(dt);
    let air = 0, run = 0, most = 0, claw = 0, off = 0, steps = 0;
    for (; steps < 6 * fps; steps++) {
      const [z, x, jump] = press(steps * dt); input.move.z = z; input.move.x = x; input.jump.pressed = !!jump && !input.jump.held; input.jump.held = !!jump; w.update(dt); const l = from();
      if (kart.kb.mode === 'crane') claw++; if (Math.abs(l.z) > 7.5 || !p.gravityFrame) break; if (up().y < -.75) round++;
      if (Math.abs(l.z) < 6 && up().dot(new V(-l.x, -l.y, 0).normalize()) < .9) off++; run = kart.kb.airborne ? run + 1 : 0; most = Math.max(most, run); if (run) air++;
    }
    const hop = way === 'hopping' || way === 'drifting'; ok(!claw && !off && most <= (hop ? fps * .9 : 1), `${way}, setting off at ${turned} degrees, ${fps} pictures a second: ${air} of ${steps} steps in the air, ${most} in a row, ${off} not held to the wall, ${claw} in the claw`);
  }
  if (['ahead', 'weaving', 'hopping'].includes(way)) ok(round > 0, `${way}, ${fps} pictures a second: he never came to the ceiling`); w.dispose?.();
}
console.log(bad ? `tunnelDrive: ${bad} of ${n} FAILED` : `tunnelDrive: all ${n} ok`); process.exit(bad ? 1 : 0);
