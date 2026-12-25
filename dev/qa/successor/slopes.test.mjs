// Lad on every sloped or round basic piece: dropped on it and run at it, at its own size and three times as
// tall. He lands, slides or falls past; he never hangs in the air against it (holding a climbable trunk is not hanging). On a slope between 50 and 80 degrees he slides.
//   node dev/qa/successor/slopes.test.mjs [id ...]
import assert from 'node:assert/strict';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, only = process.argv.slice(2), CATS = new Set(['land', 'obstacles', 'decor', 'mechanisms']);
const part = (id, type, pos, scale = [1, 1, 1], props = {}) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
const curved = (d) => { try { return d.colliders({ id: 'x', type: d.id, props: {}, scale: [1, 1, 1], pos: [0, 0, 0] }).some((c) => c.top || c.shape === 'surface'); } catch { return false; } };
const list = only.length ? only : registry.allDefs().filter((d) => d.franchise === 'meadow' && CATS.has(d.category) && !d.isEnemy && d.colliders && d.size && Math.max(...d.size) >= 1 && curved(d)).map((d) => d.id);

async function hangs(type, scale) {
  const [W, H, D] = registry.getDef(type).size.map((v, i) => v * scale[i]), found = [];
  const w = await makeWorld({ name: 'slopes', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [0, 0.05, -D / 2 - 6]), part('floor', 'terrain_block', [0, -1, 0], [14, 1, 14]), part('t', type, [0, 0, 0], scale)] }, { noBatch: true });
  const p = w.player, I = stubInput(); setInput(w, I); p.invincible = true; let dir = null; p._wish = () => (dir ? { x: dir.x, z: dir.z, mag: 1 } : { x: 0, z: 0, mag: 0 });
  const run = (at, state, ticks, jumps) => {
    p.pos.copy(at); p.vel.set(0, 0, 0); p.airBase.set(0, 0, 0); p.setState(state); p.grounded = p.body.grounded = false; p.body.groundCollider = null;
    let still = 0, rest = 0; const last = p.pos.clone();
    for (let i = 0; i < ticks; i++) {
      I.jump.pressed = jumps && i % 50 === 40; if (I.jump.pressed) I.jump.held = true; else if (i % 50 === 48) I.jump.held = false;
      w.update(1 / 60);
      still = !p.grounded && p.state !== 'ledge' && p.state !== 'wallslide' && !p.climb && p.pos.distanceTo(last) < 0.012 ? still + 1 : 0; last.copy(p.pos);
      if (still > 12) { found.push(`${p.state} at ${p.pos.toArray().map((v) => v.toFixed(2))}`); return; }
      if (!jumps && p.grounded && i > 20 && p.vel.lengthSq() < 0.01 && ++rest > 8 || p.pos.y < -3) return;
    }
  };
  for (const [fx, fz] of [[0.15, 0.1], [0.5, 0.05], [0.8, 0.03], [0.95, 0.02], [0.02, 0.8], [0.02, 0.96], [0.6, 0.6], [-0.7, 0.3], [0.99, 0.01]]) for (const push of [0, 1]) {
    const x = fx * W / 2, z = fz * D / 2; dir = push ? new V(-x, 0, -z).normalize() : null; run(new V(x, H + 1.5, z), 'fall', 200, false); }
  for (let a = 0; a < 8; a++) { const q = a * Math.PI / 4 + 0.1, R = Math.hypot(W, D) / 2 + 3, at = new V(Math.cos(q) * R, 0.02, Math.sin(q) * R); if (Math.max(Math.abs(at.x), Math.abs(at.z)) > 54) continue;
    dir = at.clone().negate().setY(0).normalize(); run(at, 'idle', Math.round(R / 8 * 60) + 70, true); }
  w.dispose(); return found;
}
let bad = 0;
for (const id of list) for (const s of [[1, 1, 1], [1, 3, 1]]) { const f = await hangs(id, s); if (f.length) { bad++; console.log(`FAIL ${id} x${s.join()}: hangs ${f.length} times, ${f[0]}`); } }
console.log(`${bad ? 'FAIL' : 'ok'} ${list.length} pieces, ${bad} cases where he hangs`);

// Sliding: starts by itself past 50 degrees, reaches the ground, never speeds up beyond a fall, gives no air moves back
for (const [name, h, slides] of [['45', 2, false], ['56', 3, true], ['63', 4, true], ['72', 6, true], ['79', 10.3, true]]) {
  const w = await makeWorld({ name: 'slide', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [0, 0.05, -30]), part('floor', 'terrain_block', [0, -1, 0], [14, 1, 14]), part('t', 'shape_slope45', [0, 0, 0], [3, 1.5 * h, 3])] }, { noBatch: true });
  const p = w.player; setInput(w, stubInput()); const top = 3 * h; p.pos.set(0, top * 0.8 + 0.3, 1.8); p.vel.set(0, 0, 0); p.setState('fall'); p.grounded = false;
  let slid = 0, off = 0, ticks = 0; for (; ticks < 400 && p.pos.y > 0.1 && (slides || ticks < 60); ticks++) { const y = p.pos.y; w.update(1 / 60); if (p.state === 'slopeslide') slid++; else if (slid && p.pos.y > 0.5) off++; assert(y - p.pos.y < 0.7, 'faster than a fall'); }
  const good = slides ? slid > 8 && !off && p.pos.y <= 0.1 : !slid; if (!good) bad++;
  console.log(`${good ? 'ok' : 'FAIL'} ${name} degrees: ${slides ? `slides for ${(slid / 60).toFixed(2)} s to the ground` : 'stands'}${off ? `, loses the slope ${off} ticks` : ''}`); w.dispose();
}
assert.equal(bad, 0);
