// Basketball hoops: the rim and backboard are solid where they are drawn, a ball drops through and scores, a ball that lands on the
// rim rolls off, and Pip can stand on the rim, bump it from below and fall through the hole. Run: node dev/qa/successor/hoops.test.mjs
import * as THREE from 'three';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
let pass = 0, fail = 0; const ok = (c, m, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL', m, d); } };
const part = (type, pos, o = {}) => ({ id: type, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
async function stage(type, ball, o) {
  const w = await makeWorld({ name: 'Hoop', version: 1, ext: {}, settings: { killY: -30 }, parts: [part('start', [-14, 0, 14]), part('terrain_block', [0, -1, 0], { scale: [4, 1, 4] }), part(type, [0, 0, 0], o), part(ball, [6, 0, 6])] });
  const input = stubInput(); setInput(w, input); for (let i = 0; i < 30; i++) w.update(1 / 60); return { w, input, p: w.player, b: w.entities.find((e) => e.part?.type === ball) };
}
for (const [type, ball, z] of [['sport_hoop', 'sport_ball', 0.83], ['champ_basketball_hoop', 'champ_basketball', 0.75]]) {
  for (const o of [{}, { yaw: 90 }, { scale: [1.5, 1.5, 1.5] }]) {
    const k = o.scale?.[0] || 1, S = await stage(type, ball, o), { w, p, b } = S, name = `${type} ${JSON.stringify(o)}`, hoop = w.entities.find((e) => e.part?.type === type);
    const yaw = hoop.yaw, at = (x, y, dz) => new THREE.Vector3(x * k * Math.cos(yaw) + (z + dz) * k * Math.sin(yaw), y, -x * k * Math.sin(yaw) + (z + dz) * k * Math.cos(yaw));
    let score = 0; for (const n of ['goalScored', 'score', 'goal']) w.ctx.events.on(n, () => score++);
    const rimY = 3.09 * k, tally = [];
    for (const [x, dz] of [[0, 0], [0.12, 0], [0.4, 0.1], [0.6, 0], [-0.65, 0], [0, 0.65], [0.46, 0.46], [0.9, 0.2], [0, 1.2], [0, -0.5]]) {
      score = 0; for (let i = 0; i < 160; i++) w.update(1 / 60);
      score = 0; b.pos.copy(at(x, rimY + 1.2, dz)); b.setPose?.(b.pos, 0); b.body.vel.set(0, 0, 0); b.body.grounded = false; b.lastTouch = null; b.thrownT = 0; let stuck = 0;
      let through = false; for (let i = 0; i < 300; i++) { const y0 = b.pos.y; w.update(1 / 60); const c = at(0, 0, 0), d = Math.hypot(b.pos.x - c.x, b.pos.z - c.z); if (y0 > rimY - 0.3 && b.pos.y <= rimY - 0.3 && d < 0.65 * k) through = true; stuck = b.pos.y > 2.4 * k && Math.abs(b.pos.y - y0) < 1e-3 ? stuck + 1 : 0; if (stuck > 90) break; }
      tally.push(`${x},${dz}:${through ? 'in' : 'out'}${score ? '+' : ''}`); ok(stuck <= 90, name + ': ball rests on the rim', `${x},${dz}`); ok(!!score === through, name + ': scores when it goes through', `${x},${dz} through ${through} score ${score}`);
    }
    ok(/^0,0:in/.test(tally[0]) && /^0.12,0:in/.test(tally[1]), name + ': a straight drop goes in', tally.join(' ')); ok(tally.some((t) => t.includes('out')), name + ': a miss stays out', tally.join(' '));
    if (type === 'champ_basketball_hoop') { // the shot assist still drops a thrown ball through the hole, with the rim solid
      p.teleport(new THREE.Vector3(18, 0, 18), 0); const got = []; for (const d of [3, 4.5, 6, 8]) for (const side of [-0.5, 0, 0.5]) {
        for (let i = 0; i < 160; i++) w.update(1 / 60); score = 0; const from = at(d * side / k, 1, d / k), to = at(0, 0, 0);
        b.pos.copy(from); b.setPose?.(b.pos, 0); const v = to.clone().sub(from).setY(0).normalize().multiplyScalar(14); b.body.vel.set(v.x, 3, v.z); b.body.grounded = false; b.lastTouch = 'player'; b.thrownT = 2; b._hoopShotAt = -9;
        for (let i = 0; i < 150; i++) w.update(1 / 60); got.push(`${d}/${side}:${score}`);
      }
      ok(got.every((g) => g.endsWith(':1')), name + ': thrown balls go in once', got.join(' ')); if (process.argv.includes('--v')) console.log(got.join(' '));
    }
    b.pos.set(20, 0, 20); b.setPose?.(b.pos, 0);
    const drop = (x, dz, y) => { p.teleport(at(x, y, dz), 0); let lowest = 9; for (let i = 0; i < 90; i++) { w.update(1 / 60); lowest = Math.min(lowest, p.pos.y); } return lowest; };
    ok(Math.abs(drop(0.65, 0, rimY + 0.6) - rimY) < 0.08, name + ': Pip stands on the rim', p.pos.y.toFixed(2)); ok(drop(0, 0, rimY + 0.6) < 0.5 * k, name + ': Pip drops through the hole', p.pos.y.toFixed(2));
    p.teleport(at(0.65, 0, 0), 0); p.vel.y = 40; let top = 0; for (let i = 0; i < 40; i++) { w.update(1 / 60); top = Math.max(top, p.pos.y); } ok(top < 3.01 * k, name + ': the rim stops him from below', top.toFixed(2));
    if (process.argv.includes('--v')) console.log(name, tally.join(' '), 'head stop', top.toFixed(2)); w.dispose();
  }
}
// Thrown by hand with the real buttons, facing the hoop, from right in front of the rim to 10 m, a tap and a half charge
for (const [type, ball, z] of [['sport_hoop', 'sport_ball', 0.83], ['champ_basketball_hoop', 'champ_basketball', 0.75]]) for (const k of [1, 1.5]) {
  const { w, input, p, b } = await stage(type, ball, { scale: [k, k, k] }), got = []; let score = 0; for (const n of ['goalScored', 'score', 'goal']) w.ctx.events.on(n, () => score++);
  const step = (n) => { for (let i = 0; i < n; i++) { w.update(1 / 60); input.clearEdges?.(); } }, hold = (key, n) => { input[key].pressed = input[key].held = true; step(1); input[key].pressed = false; step(n); input[key].held = false; input[key].released = true; step(1); input[key].released = false; };
  for (const d of [2, 3, 4.5, 7, 9]) for (const charge of [2, 18]) {
    const at = d + z * k + 0.4; p.teleport(new THREE.Vector3(0, 0.05, at), Math.PI); b.pos.set(0, 0.1, at - 0.9); b.setPose?.(b.pos, 0); b.body.vel.set(0, 0, 0); step(12); p.yaw = Math.PI; hold('action', 1); step(25); p.yaw = Math.PI;
    const had = p.loadout.carry.item === b; score = 0; hold('attack', charge); step(200); got.push(`${d}/${charge}:${had ? Math.min(1, score) : 'no ball'}`); }
  ok(got.every((g) => g.endsWith(':1')), `${type} x${k}: every shot by hand goes in`, got.join(' ')); if (process.argv.includes('--v')) console.log(type, k, got.join(' ')); w.dispose();
}
console.log(`[hoops] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
