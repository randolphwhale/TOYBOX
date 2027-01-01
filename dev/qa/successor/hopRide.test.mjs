// The Bounder Toad only jumps (w, 30 December 2026: "a bounder toad where you can't walk normally and can only jump").
//   node dev/qa/successor/hopRide.test.mjs [--print]
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
let bad = 0; const ok = (yes, text) => { if (!yes) bad++; if (!yes || process.argv.includes('--print')) console.log(yes ? '  ok  ' : '  FAIL', text); };
const P = (type, pos, scale = [1, 1, 1], props = {}) => ({ id: type + pos.join('_'), type, pos, props, scale, yaw: 0, rot: 0 }), r2 = (v) => Math.round(v * 100) / 100;
async function ride(type, extra = [], pieces = null, at = [0, 0.05, 0], props = {}) {
  const w = await makeWorld({ version: 1, name: 'hop', settings: { killY: -40, ...(pieces && { pieces }) }, parts: [P('ground_slab', [0, -1, 0], [30, 1, 60]), P('start', [at[0] + 2, at[1], at[2]]), P(type, at, [1, 1, 1], props), ...extra] }, { noBatch: true });
  const i = stubInput(); setInput(w, i); const m = w.entities.find((e) => e.part?.type === type); w.update(1 / 60); w.player.mount(m); for (let n = 0; n < 40; n++) w.update(1 / 60);
  // slide: metres covered with its feet down; hops: times it left the ground; high: highest point
  const go = (secs, set = {}) => { const o = { slide: 0, far: 0, hops: 0, high: -1e9, camUp: 0 }, a = m.pos.clone(); let was = m.body.grounded, prev = m.pos.clone(), cy = w.camera?.camera?.position.y;
    for (let n = 0; n < secs * 60; n++) { i.move.x = set.x || 0; i.move.z = set.z || 0; if (i.crouch) i.crouch.held = !!set.crouch; i.jump.pressed = !!set.jump && n === (set.at | 0); i.jump.held = false; w.update(1 / 60);
      const g = m.body.grounded; if (g && was) o.slide += Math.hypot(m.pos.x - prev.x, m.pos.z - prev.z); if (!g && was) o.hops++; o.high = Math.max(o.high, m.pos.y); if (w.camera?.camera) o.camUp = Math.max(o.camUp, Math.abs(w.camera.camera.position.y - cy)); was = g; prev.copy(m.pos); }
    o.far = Math.hypot(m.pos.x - a.x, m.pos.z - a.z); i.move.x = i.move.z = 0; return o; };
  return { w, m, i, go, end: () => w.dispose?.() };
}
const say = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r2(v)])));
{ const T = await ride('travel_bounder'); let o = T.go(4); ok(o.far < 0.01 && o.hops === 0, 'it sits still when nothing is pressed ' + say(o));
  o = T.go(3, { z: 1 }); ok(o.hops >= 4 && o.far > 14 && o.far < 24, 'a direction makes it hop that way ' + say(o)); ok(o.slide < 0.02, 'it never moves with its feet down ' + say(o)); ok(o.high > 0.7 && o.high < 1.1, 'a hop is about 0.9 m high ' + say(o)); o = T.go(3, { z: -1 }); o = T.go(2, { z: -1 }); ok(o.camUp < 0.25, 'the camera does not go up and down with the hops ' + say(o));
  T.go(1); o = T.go(1.4, { jump: true }); ok(o.high > 4 && o.far < 0.05, 'jump alone is a big leap straight up ' + say(o)); T.go(0.5); o = T.go(1.5, { z: 1, jump: true }); ok(o.high > 4 && o.far > 5, 'jump with a direction leaps that way ' + say(o));
  T.go(0.6); o = T.go(2, { z: 1, jump: true, at: 20 }); ok(o.high > 4, 'jump pressed just before it lands still counts ' + say(o)); T.go(1);
  const s0 = T.m.stamina, far = T.go(2, { z: -1, crouch: true }); ok(far.slide < 0.02 && T.m.stamina < s0, 'far hops cost stamina and do not slide ' + say(far)); T.end(); }
{ const T = await ride('travel_bounder', [P('ground_slab', [0, -0.2, 8], [8, 1, 8])]); const o = T.go(2.5, { z: 1 }); ok(T.m.pos.y > 0.7 || o.high > 1.5, 'it hops up onto a 0.8 m step ' + say(o)); T.end(); }
{ const T = await ride('travel_bounder', [P('water', [0, 0, 0], [30, 0.4, 30])]); const o = T.go(2, { z: 1 }); ok(o.hops >= 2 && o.slide < 0.05, 'it hops through a puddle ' + say(o)); T.end(); }
{ const T = await ride('travel_bounder', [P('water', [0, 0, 0], [30, 6, 30])], null, [0, 5, 0]); const o = T.go(2, { z: 1 }); ok(o.far > 6, 'it still swims ' + say(o)); T.end(); }
{ const T = await ride('travel_bounder', [], null, [0, 0.05, 0], { wild: true }); let slide = 0, prev = T.m.pos.clone(), was = false; T.w.player.dismount(true); T.m.tamed = false; T.m.wild = true; for (let n = 0; n < 900; n++) { T.w.update(1 / 60); const g = T.m.body.grounded; if (g && was) slide += Math.hypot(T.m.pos.x - prev.x, T.m.pos.z - prev.z); was = g; prev.copy(T.m.pos); } ok(slide < 0.05, 'a wild one wanders in hops ' + r2(slide)); T.end(); }
{ const T = await ride('travel_bounder', [], { v: 99, from: 'legacy' }); const o = T.go(2, { z: 1 }); ok(o.hops === 0 && o.slide > 8, 'in a level made in legacy it still walks ' + say(o)); T.end(); }
{ const T = await ride('travel_zoomstrut'); const o = T.go(2, { z: 1 }); ok(o.hops === 0 && o.slide > 8, 'other mounts run as before ' + say(o)); T.end(); }
console.log(bad ? `hopRide: ${bad} FAILED` : 'hopRide: the Bounder Toad only jumps'); process.exit(bad ? 1 : 0);
