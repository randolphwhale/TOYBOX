// "Kart-only" on a gravity field (w, 30 Dec 2026): "while in the kart, you can drive on these crazy Mario Kart 8-like tracks, but if
// you hop off the kart it's like a world without any special gravity."
//  1. Every piece that has a gravity field offers it, and uncoupling a field takes it along.
//  2. On each kind of field: a driven kart is held on the side and drives there. Whoever is on foot or on a mount falls. Lad hops
//     out and falls straight down, and so does the kart. Switched off, the field holds him on foot as ever.
//  3. He falls to the floor, gets back in, and goes on driving there on level ground.
//   node dev/qa/successor/kartOnly.test.mjs [kind,kind]
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { uncouple } = await import('../../../src/play/uncouple.js');
const V = THREE.Vector3, Q = THREE.Quaternion, only = (process.argv[2] || '').split(',').filter(Boolean);
let bad = 0; const ok = (name, good, note = '') => { if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', name, note); };
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });

if (!only.length) {
  const all = registry.allDefs({ legacy: true }), has = (d, k) => !!d.props?.[k];
  const fields = all.filter((d) => has(d, 'strength') && has(d, 'priority') && has(d, 'enemies')), without = fields.filter((d) => !has(d, 'kartOnly')), shells = all.filter((d) => has(d, 'wrapGravity') && !has(d, 'wrapKartOnly'));
  ok('every gravity field has the switch', fields.length > 8 && !without.length && !shells.length, `${fields.length} pieces, without: ${[...without, ...shells].map((d) => d.id).join(', ') || 'none'}`);
  const on = fields.filter((d) => d.props.kartOnly.default !== false).map((d) => d.id); ok('and it is off to begin with', !on.length, on.join());
  const cut = uncouple(part('t', 'terrain_block', [0, 0, 0], { planet: true, kartOnly: true }), registry.getDef('terrain_block')); ok('an uncoupled field keeps it', cut.field.props.kartOnly === true);
}

// at: a place on its side, n: the way out of the surface there
const FLOOR = [0, -40, 0], tall = [1.5, 14, 1.5], side = [6, 7, 0], X = new V(1, 0, 0);
const block = (props, id = 't') => part(id, 'terrain_block', [0, 0, 0], props, tall);
const KINDS = {
  planetoid: { parts: (k) => [part('t', 'gravity_planetoid', [0, 0, 0], k)], at: [8, 8, 0], n: X },
  'under a planetoid': { parts: (k) => [part('t', 'gravity_planetoid', [0, 0, 0], k)], at: [0, 0, 0], n: new V(0, -1, 0) },
  'legacy planet': { parts: (k) => [part('t', 'gravity_planet', [0, 0, 0], k)], at: [8, 8, 0], n: X },
  'block planet': { parts: (k) => [block({ planet: true, ...k })], at: side, n: X },
  'gravity shape': { parts: (k) => [block({}), part('f', 'gravity_shape', [0, -.2, 0], k, [1.6, 1.85, 1.6])], at: side, n: X },
  'gravity field': { parts: (k) => [block({}), part('f', 'gravity_field', [12, 0, 0], { direction: 'left', ...k }, [1.1, 1.5, 1.1])], at: side, n: X },
  'gravity follows terrain': { parts: (k) => [block({ wrapGravity: true, wrapKartOnly: k.kartOnly })], at: side, n: X },
  'ribbon moon': { parts: (k) => [part('t', 'gravity_ribbon', [0, 0, 0], k, [2, 2, 2])], at: [22, 4, 0], n: X },
  loop: { parts: (k) => [part('t', 'land_loop', [0, 0, 0], k)], loop: true },
};
const { planetShape } = await import('../../../src/play/planetShapes.js');
{ const S = planetShape('loop', registry.getDef('land_loop').size, { planet: 'ride' }), g = S.strip.segs.at(-1), e = S.strip.at((g.s0 + g.len) * .4); KINDS.loop.n = e.n.clone(); KINDS.loop.at = e.p.addScaledVector(e.n, S.thick / 2).toArray(); }
const upOf = (e) => new V(0, 1, 0).applyQuaternion(e.gravityFrame?.q || new Q());

for (const [name, K] of Object.entries(KINDS)) {
  if (only.length && !only.includes(name)) continue;
  const at = new V(...K.at), n = K.n, world = async (kartOnly, ride) => {
    const start = at.clone().addScaledVector(n, .3).toArray(), w = await makeWorld({ name: 'k', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [0, 300, 0]), part('floor', 'terrain_block', FLOOR, {}, [20, 1, 20]), ...K.parts({ kartOnly }), ...(ride ? [part('x', ride, [3, 300, 0])] : [])] }, { noBatch: true });
    const p = w.player, k = w.entities.find((a) => a.part?.id === 'x'); p.invincible = true; const input = stubInput(); setInput(w, input); w.update(1 / 60);
    if (k) { p.mount(k); if (k.kb) k.kb.respawnAt(new V(...start), 0); else { k.pos.set(...start); k.body?.vel.set(0, 0, 0); } p.pos.set(...start); } else p.teleport(new V(...start));
    p.vel.set(0, 0, 0); return { w, p, k, input };
  };
  const go = (w, s) => { for (let i = 0; i < s * 60; i++) w.update(1 / 60); };
  const fell = (y) => (K.loop ? y < at.y - 2 : y < -30); // (out of the loop's side he drops onto its own lane)
  const held = (p) => !!p._gravityField && upOf(p).angleTo(n) < .6 && p.pos.distanceTo(at) < 5;
  { const { w, p } = await world(false); go(w, 1.5); ok(`${name}: switched off, it holds him on foot`, held(p), `${p.pos.distanceTo(at).toFixed(1)} m away`); w.dispose?.(); }
  { const { w, p } = await world(true); go(w, 3); ok(`${name}, kart-only: on foot he falls to the floor`, !p._gravityField && !p.gravityFrame && fell(p.pos.y) && p.grounded, `y ${p.pos.y.toFixed(1)}`); w.dispose?.(); }
  if (K.loop) for (const ride of ['ladmobile', 'lassmobile']) {
    const { w, p, k, input } = await world(true, ride); go(w, 1);
    const from = p.pos.clone(), started = held(p); input.move.z = 1;
    for (let i = 0; i < 40; i++) w.update(1 / 60);
    ok(`${ride} loses the Loop's pull when driven across and off the lane`, started && p.mounted === k && p.pos.distanceTo(from) > 3 && !p._gravityField && !p.gravityFrame);
    w.dispose?.();
  }
  { const { w, p } = await world(true, 'fern_raptor_mount'); go(w, 3); ok(`${name}, kart-only: on a mount he falls too`, !!p.mounted && !p._gravityField && fell(p.pos.y), `y ${p.pos.y.toFixed(1)}`); w.dispose?.(); }
  for (const ride of ['kart_racer', 'kart', 'ladmobile', 'lassmobile']) {
    const { w, p, k, input } = await world(true, ride); go(w, 1);
    const on = held(p) && p.mounted === k, body = k.kb?.body || k.body, stood = body.grounded, from = p.pos.clone();
    const newOnLoop = K.loop && (ride === 'ladmobile' || ride === 'lassmobile');
    input.move.z = 1;
    if (newOnLoop) {
      // This heading crosses the lane. Compare the two cars at the same distance, before the faster one drives off the edge.
      let heldAll = true;
      for (let i = 0; i < 30 && p.pos.distanceTo(from) < 2.4; i++) { w.update(1 / 60); heldAll &&= !!p._gravityField && p.mounted === k; }
      ok(`${ride} stays on the Loop for the whole crossing to the dismount point`, heldAll && p.pos.distanceTo(from) >= 2.4);
    } else go(w, .5);
    input.move.z = 0; const drove = p.pos.distanceTo(from), still = !!p._gravityField;
    ok(`${name}, kart-only: it holds the ${ride} he drives`, on && stood && still && drove > .5, `drove ${drove.toFixed(1)} m`);
    const up0 = upOf(p), y0 = p.pos.y; input.action.pressed = input.action.held = true; w.update(1 / 60); input.action.pressed = input.action.held = false; const out = !p.mounted; w.update(1 / 60); w.update(1 / 60);
    const free = !p.gravityFrame && !k.gravityFrame; let sank = 0, back = false; for (let i = 0; i < 400; i++) { w.update(1 / 60); if (p.gravityFrame || k.gravityFrame) back = true; }
    ok(`${name}, kart-only: he hops out of the ${ride}, and both fall`, out && free && !back && p.grounded && fell(p.pos.y) && fell(k.pos.y) && up0.y < .9, `Lad y ${p.pos.y.toFixed(1)}, kart y ${k.pos.y.toFixed(1)}`);
    p.pos.copy(k.pos).add(new V(1.5, .2, 0)); go(w, .3); p.mountCooldown = 0; const again = p.mount(k), a = p.pos.clone(); input.move.z = 1; go(w, 1); ok(`${name}, kart-only: he gets back into the ${ride} and drives on`, again && !p.gravityFrame && p.pos.distanceTo(a) > 2, `${p.pos.distanceTo(a).toFixed(1)} m`); w.dispose?.();
  }
}
// A moving one is a moving platform to whoever is on foot, and takes him along like any other; and a jump on it is an ordinary jump
if (!only.length || only.includes('moving')) for (const planet of [false, true]) {
  const w = await makeWorld({ name: 'k', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [0, 3.2, 0]), part('t', 'terrain_block', [0, 0, 0], { ...(planet ? { planet, kartOnly: true } : {}), $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 24]], speed: 4 } }, [1.5, 3, 1.5])] }, { noBatch: true }), p = w.player, e = w.entities.find((a) => a.part?.id === 't'), input = stubInput(); setInput(w, input); p.invincible = true;
  for (let i = 0; i < 60; i++) w.update(1 / 60); const was = p.pos.clone().sub(e.pos); let high = 0; for (let i = 0; i < 90; i++) { input.jump.pressed = i === 30; input.jump.held = i >= 30 && i < 45; w.update(1 / 60); high = Math.max(high, p.pos.y); }
  const off = p.pos.clone().sub(e.pos).sub(was); ok(`a moving block${planet ? ' planet, kart-only,' : ''} carries him standing and jumping`, p.grounded && !p._gravityField && high > 4 && off.length() < .3 && e.pos.length() > 5, `${off.length().toFixed(2)} m off, jumped to ${high.toFixed(1)}`); w.dispose?.();
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
