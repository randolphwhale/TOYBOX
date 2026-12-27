// Lad held against the creases where land meets land: grown hills and slopes with grown arches, cones, boulders, half-pipes, loops and
// blocks standing in them, at several turns. He runs along, or stands and pushes. He never shakes: his place, the way he faces, his
// state and the pushing pose do not go to and fro. And he is not slowed down by it: along a plain wall he keeps his pace.
// A kart held against round land rests too.
//   node dev/qa/successor/creases.test.mjs [--all] [ground:wall]     (--all: every pair, about 4 minutes; else the ones that shook most)
import assert from 'node:assert/strict';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, args = process.argv.slice(2), only = args.find((a) => a.includes(':')), all = args.includes('--all');
const part = (id, type, pos, size, yaw = 0) => ({ id, type, pos, props: {}, scale: size.map((v, i) => v / registry.getDef(type).size[i]), yaw, rot: 0 });
const GROUNDS = { flat: null, slope30: ['shape_slope30', [40, 23, 40]], slope40: ['shape_slope30', [40, 33, 40]], hill: ['shape_hill', [60, 12, 60]], cone: ['land_cone', [50, 18, 50]] };
const WALLS = { block: ['terrain_block', [30, 40, 6]], arch: ['land_arch', [40, 40, 14]], cone: ['land_cone', [24, 40, 24]], slope60: ['shape_slope60', [24, 40, 20]], halfpipe: ['land_half_pipe', [40, 30, 30]], sphere: ['shape_sphere', [24, 40, 24]],
  cliff: ['shape_cliff', [30, 40, 10]], tunnel: ['land_tunnel', [30, 40, 30]], donut: ['land_donut', [30, 30, 30]], loop: ['land_loop', [44, 40, 28]], boulder: ['shape_boulder', [24, 40, 24]] };
const WORST = ['cone:cliff', 'slope30:boulder', 'hill:sphere', 'slope40:loop', 'slope30:donut', 'flat:donut', 'slope40:halfpipe', 'slope30:slope60', 'slope30:tunnel', 'cone:cone', 'flat:loop', 'slope40:arch', 'hill:block'];
const TURNS = [0, 23, 63], wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

async function world(parts) {
  const w = await makeWorld({ name: 'creases', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [0, 0.05, -90], registry.getDef('start').size), part('floor', 'terrain_block', [0, -1, 0], [220, 1, 220]), ...parts] }, { noBatch: true });
  const p = w.player, go = { dir: null }; setInput(w, stubInput()); p.invincible = true; p._wish = () => (go.dir ? { x: go.dir.x, z: go.dir.z, mag: 1 } : { x: 0, z: 0, mag: 0 });
  const put = (x, y, z) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.airBase.set(0, 0, 0); p.setState('idle'); p.grounded = false; p.body.groundCollider = null; };
  return { w, p, go, put, run: (n) => { for (let i = 0; i < n; i++) w.update(1 / 60); } };
}
// how often each thing turns back on itself in a second
function watch({ w, p }) {
  const n = { place: 0, facing: 0, state: 0, pose: 0 }, d = new V(), was = new V(), last = p.pos.clone(); let yaw = p.yaw, turn = 0, state = p.state, pose = p._brace > 0.5 && p.wallT < 0.025;
  for (let i = 0; i < 60; i++) {
    w.update(1 / 60); d.copy(p.pos).sub(last); last.copy(p.pos); if (d.dot(was) < 0 && Math.min(d.length(), was.length()) > 0.001) n.place++; was.copy(d);
    const y = wrap(p.yaw - yaw); yaw = p.yaw; if (y * turn < 0 && Math.min(Math.abs(y), Math.abs(turn)) > 0.02) n.facing++; turn = y;
    if (p.state !== state) n.state++; state = p.state; const b = p._brace > 0.5 && p.wallT < 0.025; if (b !== pose) n.pose++; pose = b;
  }
  return n;
}
let bad = 0, runs = 0;
for (const [gi, g] of Object.keys(GROUNDS).entries()) for (const [wi, k] of Object.keys(WALLS).entries()) {
  const name = `${g}:${k}`; if (only ? only !== name : !all && !WORST.includes(name)) continue;
  const S = await world([...(GROUNDS[g] ? [part('g', GROUNDS[g][0], [0, 0, 0], GROUNDS[g][1])] : []), part('w', WALLS[k][0], [14, -2, 0], WALLS[k][1], TURNS[(gi + wi) % 3])]);
  for (const [x, z] of [[-6, -10], [-6, 0], [14, -26]]) for (let a = 0; a < 8; a++) {
    S.put(x, 20, z); S.go.dir = new V(14 - x, 0, -z).normalize(); S.run(80); const q = a * Math.PI / 4 + 0.07; S.go.dir = new V(Math.cos(q), 0, Math.sin(q)); S.run(30);
    const n = watch(S); runs++; if (n.place > 5 || n.facing > 5 || n.state > 5 || n.pose > 5) { bad++; console.log(`FAIL ${name} from ${x},${z} heading ${a}: he shakes, a second: ${JSON.stringify(n)}`); }
  }
  S.w.dispose();
}
console.log(`${bad ? 'FAIL' : 'ok'} ${runs} runs into creases, he shakes in ${bad}`);

// a plain wall: half into it he keeps his pace; straight into it he stands and pushes; past its end he runs on; between two walls that close he stops
{
  const S = await world([part('w', 'terrain_block', [0, 0, 10], [40, 6, 4])]), top = S.p._t?.runSpeed ?? 8.5;
  S.put(-12, 0.05, 7); S.go.dir = new V(1, 0, 1).normalize(); S.run(60); const sp = Math.hypot(S.p.vel.x, S.p.vel.z); const ok1 = sp > top * 0.68;
  S.put(0, 0.05, 6); S.go.dir = new V(0, 0, 1); S.run(60); const ok2 = S.p._brace > 0.9 && Math.hypot(S.p.vel.x, S.p.vel.z) < 0.05 && Math.abs(wrap(S.p.yaw)) < 0.05;
  S.put(16, 0.05, 7); S.go.dir = new V(1, 0, 1).normalize(); S.run(90); const ok3 = S.p.pos.z > 9 && S.p._brace === 0;
  S.w.dispose();
  const C = await world([part('a', 'terrain_block', [0, 0, 10], [40, 6, 4], 40), part('b', 'terrain_block', [0, 0, 10], [40, 6, 4], -40)]);
  C.put(0, 0.05, -6); C.go.dir = new V(0.1, 0, 1).normalize(); C.run(150); const at = C.p.pos.clone(); C.run(40); const ok4 = C.p.pos.distanceTo(at) < 0.02; C.go.dir = new V(0, 0, -1); C.run(40); const ok5 = C.p.pos.distanceTo(at) > 3; C.w.dispose();
  for (const [ok, what] of [[ok1, `half into a wall he runs along it at ${sp.toFixed(1)} m/s`], [ok2, 'straight into it he stands, faces it and pushes'], [ok3, 'past its end he runs on, no longer pushing'], [ok4, 'where two walls close he stands still'], [ok5, 'and he can turn round and leave']]) { console.log(`${ok ? 'ok' : 'FAIL'} ${what}`); if (!ok) bad++; }
}

// a kart held against round land, at many places and angles: it comes to rest there too, and never twitches
if (!only) for (const type of ['land_tunnel', 'land_loop', 'land_cone']) {
  const S = await world([part('t', type, [0, 0, -14], registry.getDef(type).size), part('k', 'kart_racer', [20, 0, 10], registry.getDef('kart_racer').size)]), { w, p } = S, D = registry.getDef(type).size[2];
  const si = stubInput(); setInput(w, si); S.run(5); const k = w.entities.find((e) => e.part?.id === 'k'), kb = k.kb; p.mount(k); let n = 0; const found = [];
  for (const x of [0, 1, 1.5, 2, 2.5, 3, 4, 5]) for (const deg of [180, 165, 200]) {
    k.respawnAt(new V(x, 0, D / 2 - 10), deg * Math.PI / 180); let twitch = 0; const d = new V(), was = new V(), b = new V(); n++; si.move.z = 1;
    for (let t = 0; t < 420; t++) { b.copy(kb.pos); w.update(1 / 60); if (kb.mode === 'crane') { was.set(0, 0, 0); continue; } d.copy(kb.pos).sub(b); if (t > 150 && was.dot(d) < -1e-5) twitch++; was.copy(d); }
    if (twitch > 3) found.push(`${twitch} times at ${x}, heading ${deg}`);
  }
  w.dispose(); if (found.length) bad++; console.log(`${found.length ? 'FAIL' : 'ok'} a kart held against ${type} at ${n} places twitches at ${found.length}${found.length ? ': ' + found.join('; ') : ''}`);
}
assert.equal(bad, 0);
