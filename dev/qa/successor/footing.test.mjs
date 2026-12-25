// Where Lad comes to rest on a piece. He is dropped all over every curved or many-sided piece, at two sizes, with and without the
// stick held. Wherever he then stands still, the ground under him has to be gentle enough to stand on, felt with rays round his feet
// (not asked of the collider, which can be wrong about itself), and standing there he has to stand: no bobbing, no creeping.
//   node dev/qa/successor/footing.test.mjs [part/parts | id,id ...] [--coarse]     (2/4: the second quarter of the pieces)
// --coarse, in the gate: fewer places per piece, picked differently for each size. Run it whole after changing how things collide.
import assert from 'node:assert/strict';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, arg = process.argv.slice(2).find((a) => !a.startsWith('--')) || '', share = arg.match(/^(\d+)\/(\d+)$/), only = arg && !share ? arg.split(',') : [], COARSE = process.argv.includes('--coarse'), CATS = new Set(['land', 'obstacles', 'decor', 'mechanisms']), BIG = 40;
const SPOTS = { land_arch: [[-0.91, 0, 0.7]] }; // where w saw him hang (shares of its width, depth and height)
const part = (id, type, pos, scale = [1, 1, 1], props = {}) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
const solids = (d) => { try { return d.colliders({ id: 'x', type: d.id, props: {}, scale: [1, 1, 1], pos: [0, 0, 0] }).filter((c) => c.flags?.solid !== false); } catch { return []; } };
const curved = (d) => solids(d).some((c) => c.top || c.shape === 'surface' || c.shape === 'sphere' || c.shape === 'capsule');
const all = only.length ? only : registry.allDefs().filter((d) => d.franchise === 'meadow' && CATS.has(d.category) && !d.isEnemy && d.colliders && d.size && Math.max(...d.size) >= 1 && curved(d)).map((d) => d.id), list = share ? all.filter((_, i) => i % +share[2] === +share[1] - 1) : all;
const STEEP = Math.tan(56 * Math.PI / 180);

async function check(type, k) {
  const size = registry.getDef(type).size.map((v) => v * k), [W, H, D] = size, bad = { steep: [], bobs: [] }; let rests = 0;
  const w = await makeWorld({ name: 'footing', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [0, 0.05, -D / 2 - 8]), part('floor', 'terrain_block', [0, -1, 0], [14, 1, 14]), part('t', type, [0, 0, 0], [k, k, k])] }, { noBatch: true });
  const p = w.player, I = stubInput(), down = new V(0, -1, 0); setInput(w, I); p.invincible = true; let dir = null;
  p._wish = () => (dir ? { x: dir.x, z: dir.z, mag: 1 } : { x: 0, z: 0, mag: 0 });
  const ground = (x, z) => { const y = p.pos.y + 0.6, h = w.col.raycast(new V(x, y, z), down, 1.6); return h ? y - h.dist : -9; };
  // no footing: nowhere under him, out to the edge of his body, is there a patch of 5 cm at his feet that is gentle enough
  const R = p.body.radius, S = 0.05, M = Math.ceil(R / S);
  const onSlope = () => {
    if (p.gravityFrame && new V(0, 1, 0).applyQuaternion(p.gravityFrame.q).y < 0.99) return false; // (a planet's own gravity: the rays go down)
    const y = []; for (let i = -M; i <= M; i++) for (let j = -M; j <= M; j++) y.push(ground(p.pos.x + i * S, p.pos.z + j * S));
    const Y = (i, j) => y[(i + M) * (2 * M + 1) + j + M];
    for (let i = -M; i < M; i++) for (let j = -M; j < M; j++) { const a = Y(i, j), b = Y(i + 1, j), c = Y(i, j + 1), d = Y(i + 1, j + 1);
      if ([a, b, c, d].every((v) => Math.abs(v - p.pos.y) < 0.35) && Math.hypot(b - a, c - a) < STEEP * S && Math.hypot(d - c, d - b) < STEEP * S) return false; }
    return true; };
  const at = () => p.pos.toArray().map((v) => v.toFixed(2)).join(' '), N = COARSE ? 5 : 9;
  for (let i = 0; i < N; i++) for (const fz of COARSE ? [k > 1 ? 0.03 : 0.55] : [0.03, 0.55, 0.93]) for (const y0 of [H * 0.4, H + 0.6]) for (const push of [0, 1]) drop(-1 + 2 * (i + 0.37) / N, fz, y0, push);
  for (const [fx, fz, fy] of SPOTS[type] || []) drop(fx, fz, H * fy, 0);
  function drop(fx, fz, y0, push) {
    const x = fx * W / 2, z = fz * D / 2; dir = push ? new V(-x, 0, -z).normalize() : null;
    p.pos.set(x, y0, z); p.vel.set(0, 0, 0); p.airBase.set(0, 0, 0); p.setState('fall'); p.grounded = p.body.grounded = false; p.body.groundCollider = null;
    let still = 0; const last = p.pos.clone();
    for (let t = 0; t < 130 && still < 12; t++) { w.update(1 / 60); still = p.pos.distanceTo(last) < 0.012 && !p.climb && p.state !== 'ledge' ? still + 1 : 0; last.copy(p.pos); }
    if (still >= 12 && p.pos.y > 0.05) { rests++; if (onSlope()) bad.steep.push(`${push ? 'pushing, ' : ''}${p.state} at ${at()}`); }
    if (push || p.climb || p.pos.y < -1) return;
    let path = 0; const from = at(); for (let t = 0; t < 40; t++) { w.update(1 / 60); path += p.pos.distanceTo(last); last.copy(p.pos); }
    if (path > 0.05 && still >= 12) bad.bobs.push(`${path.toFixed(2)} m in 40 steps from ${from}`);
    else if (still < 12 && p.grounded && path > 0.05 && p.pos.distanceTo(new V(...from.split(' ').map(Number))) < path * 0.4) bad.bobs.push(`never settles, ${from}`);
  }
  w.dispose(); return { ...bad, rests };
}
let wrong = 0, rests = 0;
for (const id of list) for (const k of [1, 2]) { const d = registry.getDef(id); if (Math.max(...d.size) * k > BIG && k > 1) continue;
  const r = await check(id, k); rests += r.rests; for (const [what, a] of [['stands on a slope too steep to stand on', r.steep], ['does not stand still', r.bobs]]) if (a.length) { wrong++; console.log(`FAIL ${id} x${k}: ${what}, ${a.length} times: ${a[0]}`); } }
console.log(`${wrong ? 'FAIL' : 'ok'} ${list.length} pieces, ${rests} places he came to rest, ${wrong} wrong`);
assert.equal(wrong, 0); assert.ok(rests > 0);
