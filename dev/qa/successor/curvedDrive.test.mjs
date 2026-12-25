// Driving and walking on every kind of curved piece that stands on ordinary ground: from the ground up its side, over it and down onto
// the ground again; along the top and over its lip; in at the mouth. Once made into a planet, and once with a plain Gravity Shape put
// round it that nobody chose a shape for or fitted. Whoever keeps going must keep going: no floating, no claw, nobody stuck.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, Q = THREE.Quaternion, Y = new V(0, 1, 0), dt = 1 / 60, DEG = Math.PI / 180;
const only = process.argv.slice(2).filter((a) => !a.startsWith('--')), talk = process.argv.includes('--log'); let bad = 0, n = 0;
const ok = (yes, text) => { n++; if (!yes) { bad++; console.log('  FAIL', text); } };
const part = (id, type, pos, props = {}, scale = [1, 1, 1], yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale, props });
// [piece, scale]; a hollow one also has a mouth to go in at, along z
const PIECES = [['land_tunnel', 1.4, true], ['land_half_pipe', 1.3, true], ['land_arch', 1.4, true], ['terrain_block', [1.6, 8, 1.6]], ['land_cone', 1.6], ['land_log', 2], ['land_donut', 1.6], ['land_acorn', 1.6]];
const sizeOf = (def, k) => { const s = typeof def.sizeFor === 'function' ? def.sizeFor({ props: {}, scale: k }) : def.size; return s.map((v, i) => v * k[i]); };

async function go({ type, k, how, who, from, yaw, secs, lift = 0, motion, more = [], idle }) {
  const def = registry.getDef(type), s = Array.isArray(k) ? k : [k, k, k], [w, h, d] = sizeOf(def, s);
  const parts = [part('start', 'start', [0, 0, 60]), part('ground', 'terrain_block', [0, -1, 0], {}, [22, 1, 22]), part('it', type, [0, lift, 0], { ...(how === 'planet' ? { planet: true } : {}), ...(motion ? { $motion: motion } : {}) }, s), ...more];
  if (how === 'field') parts.push(part('g', 'gravity_shape', [0, lift, 0], { shape: 'ball' }, [w / 8, h / 8, d / 8]));
  if (who === 'kart') parts.push(part('k', 'kart_racer', [0, .05, 50]));
  const W = await makeWorld({ v: 3, parts, settings: {} }, { noBatch: true }), p = W.player, si = stubInput(); setInput(W, si); p.invincible = true;
  for (let i = 0; i < 4; i++) W.update(dt);
  const at = from([w, h, d], W.entities.find((e) => e.part?.id === 'it').pos), kart = who === 'kart' && W.entities.find((e) => e.part?.id === 'k');
  if (kart) { p.mount(kart); kart.respawnAt(new V(...at), yaw); } else { p.teleport ? p.teleport(new V(...at), yaw) : p.pos.set(...at); p.yaw = yaw; p.vel.set(0, 0, 0); }
  for (let i = 0; i < 30; i++) W.update(dt); // settle
  if (!kart && !idle) p._wish = () => ({ x: Math.sin(p.yaw), z: Math.cos(p.yaw), mag: 1 });
  si.move.z = idle ? 0 : 1; const me = kart || p, seen = { air: 0, claw: 0, still: 0, top: -9, side: [], steps: 0, ground: 0, low: 99, lean: 0 }, log = [], was = new V(), up = new V();
  for (let i = 0; i < secs * 60; i++) {
    was.copy(me.pos); W.update(dt); const b = kart?.kb; seen.steps++;
    if (kart ? b.airborne : !p.grounded) seen.air++; if (b?.mode === 'crane' || p.dead) seen.claw++;
    if (i > 60 && me.pos.distanceTo(was) < .015) seen.still++;
    up.copy(Y).applyQuaternion(p.gravityFrame?.q || new Q()); const on = p.gravityFrame ? 'piece' : 'ground'; if (seen.side.at(-1) !== on) seen.side.push(on);
    seen.lean = Math.max(seen.lean, 1 - up.y); seen.top = Math.max(seen.top, me.pos.y); seen.low = Math.min(seen.low, me.pos.y);
    if (talk && i % 10 === 0) log.push(`${i}:${me.pos.toArray().map((v) => v.toFixed(1))}|${up.toArray().map((v) => v.toFixed(1))}${(kart ? b.airborne : !p.grounded) ? ' AIR' : ''}`);
    if (Math.hypot(me.pos.x, me.pos.z) > 58) break; // off across the ground
  }
  if (talk) console.log(log.join('  ')); W.dispose?.(); return { ...seen, w, h, d };
}
const ROUTES = {
  side: { from: ([w]) => [w / 2 + 9, .05, .6], yaw: -90 * DEG, secs: 9 },
  slant: { from: ([w, , d]) => [w / 2 + 7, .05, d * .3 + 4], yaw: -120 * DEG, secs: 9 },
  mouth: { from: ([, , d]) => [0, .05, d / 2 + 9], yaw: Math.PI, secs: 9 },
  top: { from: ([, h, d]) => [0, h + .3, 0], yaw: 0, secs: 10 },
};
for (const [type, k, hollow] of PIECES) {
  if (only.length && !only.includes(type) || !registry.getDef(type)) { if (!only.length) console.log('--', type, 'does not exist'); continue; }
  for (const how of ['planet', 'field']) for (const who of ['kart', 'foot'].filter((x) => !process.argv.some((a) => a.startsWith('--who=')) || process.argv.includes('--who=' + x))) for (const [route, r] of Object.entries(ROUTES)) {
    if (process.argv.includes('--only=' + route) === false && process.argv.some((a) => a.startsWith('--only='))) continue;
    const s = await go({ type, k, how, who, ...r }), name = `${type} (${how}), ${who}, ${route}`;
    if (process.argv.includes('--all')) console.log(name, 'air', s.air, '/', s.steps, 'claw', s.claw, 'still', s.still, 'top', s.top.toFixed(1), 'of', s.h.toFixed(1), s.side.join('>').slice(0, 80));
    ok(!s.claw, `${name}: lost for ${s.claw} steps`); ok(s.air < s.steps * .12, `${name}: ${s.air} of ${s.steps} steps in the air`); ok(s.still < 20, `${name}: stood still for ${s.still} steps`);
    ok(s.side.length < 9, `${name}: went back and forth between the piece and the ground ${s.side.length} times`);
  }
}
// Off the ground, on the move, standing still inside, and across the joint of two blocks under one field
if (!only.length || only.includes('more')) for (const who of ['kart', 'foot']) {
  const slide = { mode: 'path', path: { nodes: [[0, 0, 0], [0, 0, 12]], speed: 3, loop: 'pingpong' } }, T = { type: 'land_tunnel', k: 1.2, who, how: 'field' };
  const say = (name, s, extra) => { ok(!s.claw && s.air < s.steps * .1 && (extra === undefined || extra), `${name}, ${who}: ${s.air} of ${s.steps} steps in the air, ${s.claw} lost, leaning ${s.lean.toFixed(2)}, ${s.side.join('>').slice(0, 60)}`); };
  const top = ([, h], at) => [at.x, at.y + h + .3, at.z], inside = ([, h], at) => [at.x, at.y + h * .2, at.z];
  say('a tunnel in the air, over the lip and through', await go({ ...T, lift: 20, from: top, yaw: 0, secs: 10 }));
  say('a tunnel on the move, over the lip and through', await go({ ...T, lift: 20, motion: slide, from: top, yaw: 0, secs: 10 }));
  say('a tunnel on the move, round the outside', await go({ ...T, lift: 20, motion: slide, from: top, yaw: 90 * DEG, secs: 10 }));
  say('nothing pressed inside a tunnel', await go({ ...T, from: inside, yaw: 90 * DEG, secs: 5, idle: true }));
  say('round the inside of a tunnel', await go({ ...T, from: inside, yaw: 90 * DEG, secs: 8 }));
  const two = await go({ type: 'terrain_block', k: [1, 4, 1], who, how: 'none', from: () => [-2, 4.1, 0], yaw: 90 * DEG, secs: who === 'kart' ? 1.1 : 1.4, more: [part('b', 'terrain_block', [8, 0, 0], {}, [1, 4, 1]), part('g', 'gravity_shape', [4, 0, 0], {}, [2.2, .6, 1.2])] });
  say('over the joint of two blocks', two, two.lean < .01);
}
// The loop is a stretch of road: from ground that lies flush with it, once round, and off at the far end
if (!only.length || only.includes('loop')) for (const how of ['planet', 'field']) {
  const parts = [part('start', 'start', [-40, .1, 0]), part('in', 'terrain_block', [-41, -1, 0], {}, [7.5, 1, 5.5]), part('out', 'terrain_block', [21, -1, 3.65], {}, [2.5, 1, 2.5]), part('it', 'land_loop', [0, -1.664, 0], how === 'planet' ? { planet: true } : {}), part('k', 'kart_racer', [-45, .05, 0])];
  if (how === 'field') parts.push(part('g', 'gravity_shape', [0, -1.664, 0], {}, [2.75, 2, 1.75]));
  const W = await makeWorld({ v: 3, parts, settings: {} }, { noBatch: true }), p = W.player, si = stubInput(), up = new V(); setInput(W, si); for (let i = 0; i < 4; i++) W.update(dt);
  const kart = W.entities.find((e) => e.part?.id === 'k'); p.mount(kart); kart.respawnAt(new V(-30, .05, -3.65), 90 * DEG); for (let i = 0; i < 30; i++) W.update(dt); si.move.z = 1; let air = 0, low = 1, i = 0;
  for (; i < 480 && kart.pos.x < 22; i++) { W.update(dt); if (kart.kb.airborne) air++; low = Math.min(low, up.copy(Y).applyQuaternion(p.gravityFrame?.q || new Q()).y); }
  ok(kart.pos.x >= 22 && low < -.95 && air < 10, `through the loop (${how}), kart: ended at ${kart.pos.toArray().map((v) => v.toFixed(1))}, ${air} of ${i} steps in the air, lowest up ${low.toFixed(2)}`); W.dispose?.();
}
console.log(bad ? `curvedDrive: ${bad} of ${n} FAILED` : `curvedDrive: all ${n} ok`); process.exit(bad ? 1 : 0);
