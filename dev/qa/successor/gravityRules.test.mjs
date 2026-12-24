// Ordinary move rules on, off and beside planets, and what a change of gravity looks like.
//  1. Only ground Lad can stand on gives his air moves back. An upright block leans when "up" does; its side must stay a wall.
//  2. Being pulled onto a planet never jerks the view, buries him in the floor or cancels a jump.
import assert from 'node:assert/strict';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, Q = THREE.Quaternion;
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
async function world(parts) {
  const w = await makeWorld({ name: 'gravity rules', version: 1, settings: { killY: -400 }, parts }, { noBatch: true });
  w.player.invincible = true; setInput(w, stubInput()); return w;
}
const steer = (w, dir) => { // a world direction, seen from Lad's own frame
  w.player._wish = () => { const g = w.gravity?.inFrame, v = dir.clone(); if (g) v.applyQuaternion(g.inv); v.y = 0; if (v.length() < 1e-3) return { x: 0, z: 0, mag: 0 }; v.normalize(); return { x: v.x, z: v.z, mag: 1 }; };
};
const press = (b) => { b.pressed = b.held = true; };
let bad = 0; const check = (name, ok, got) => { console.log(`${ok ? 'ok' : 'FAIL'} ${name} (${got})`); if (!ok) bad++; };

// jump, kick and spin against `wall` for some seconds; how high does he get, and how often does its side count as a landing
function climb(w, height, seconds = 10) {
  const p = w.player, I = w.input; let refills = 0, top = 0, used = false;
  Object.defineProperty(p, '_airSpun', { configurable: true, get: () => used, set(v) { if (used && !v && p.groundNormal.y < 0.6) refills++; used = v; } });
  for (let i = 0; i < seconds * 60; i++) {
    I.jump.pressed = I.attack.pressed = false;
    if (i > 30 && p.grounded && i % 6 === 0 || p.state === 'wallslide') press(I.jump);
    else if (!p.grounded && !p.airSpinUsed && p.stateTime > 0.2) press(I.attack);
    if (i % 6 === 5) I.jump.held = I.attack.held = false;
    w.update(1 / 60); top = Math.max(top, height(p));
  }
  return { refills, top };
}
const R = 64, C = new V(0, 64, 0);
for (const deg of [0, 20, 30]) {
  const a = deg * Math.PI / 180, base = C.clone().add(new V(Math.sin(a), Math.cos(a), 0).multiplyScalar(R - 4)), at = a + 7 / R;
  const w = await world([part('start', 'start', C.clone().add(new V(Math.sin(at), Math.cos(at), 0).multiplyScalar(R + 0.2)).toArray()),
    part('planet', 'gravity_planetoid', [0, 0, 0], { reach: 100 }, [8, 8, 8]), part('wall', 'terrain_block', [base.x, base.y, 0], {}, [1, 90, 2])]);
  steer(w, new V(-1, 0, 0));
  const r = climb(w, (p) => p.pos.distanceTo(C) - R); w.dispose();
  check(`block leaning ${deg} on a planet is a wall`, !r.refills && r.top < 6, `${r.top.toFixed(1)} m, ${r.refills} refills`);
}
for (const h of [6, 12]) {
  const w = await world([part('start', 'start', [0, 1.1, -14]), part('floor', 'terrain_block', [0, 0, 0], {}, [6, 1, 6]), part('r', 'shape_slope45', [0, 1, 0], {}, [3, h, 3])]);
  steer(w, new V(0, 0, 1)); const r = climb(w, (p) => p.pos.y, 6); w.dispose();
  check(`steep slope x${h} in ordinary gravity`, !r.refills, `${r.refills} refills`);
}

const floor = [part('start', 'start', [-26, 1.05, 0]), part('floor', 'terrain_block', [-20, 0, 0], {}, [6, 1, 6])];
for (const [name, pos] of [['beside the ground', [14, -7, 0]], ['resting on the ground', [-2, 1, 0]], ['overhead', [-10, 9, 0]]]) {
  const w = await world([...floor, part('planet', 'gravity_planetoid', pos)]), p = w.player, c = w.camera.camera; steer(w, new V(1, 0, 0));
  let q = null, at = null, lens = null, turn = 0, step = 0, jump = 0, field = false, body = null, roll = 0;
  for (let i = 0; i < 260; i++) {
    w.update(1 / 60); const b = p.model.root.quaternion;
    if (i > 40) { turn = Math.max(turn, c.quaternion.angleTo(q) * 57.3); step = Math.max(step, c.position.distanceTo(lens)); jump = Math.max(jump, p.pos.distanceTo(at));
      if (p.gravityFrame && body) roll = Math.max(roll, new V(0, 1, 0).applyQuaternion(b).angleTo(new V(0, 1, 0).applyQuaternion(body)) * 57.3); }
    q = c.quaternion.clone(); lens = c.position.clone(); at = p.pos.clone(); body = b.clone(); field ||= !!p.gravityFrame;
  }
  check(`pulled onto a planet ${name}`, field && p.gravityFrame && p.grounded && turn < 6 && step < 1.2 && jump < 2 && roll < 30, `view ${turn.toFixed(1)} deg, lens ${step.toFixed(2)} m, Lad ${jump.toFixed(2)} m, body ${roll.toFixed(0)} deg in one frame`);
  w.dispose();
}
{ // a jump carries on into the new field, spin still spent
  const w = await world([...floor, part('planet', 'gravity_planetoid', [14, -7, 0])]), p = w.player, I = w.input; steer(w, new V(1, 0, 0));
  let seen = null; for (let i = 0; i < 260 && !p.gravityFrame; i++) { I.jump.pressed = I.attack.pressed = false; if (p.pos.x > -6.4 && p.grounded) press(I.jump); else if (!p.grounded && p.vel.y < 6 && !p.airSpinUsed) press(I.attack); w.update(1 / 60); }
  seen = [p.state, p.airSpinUsed]; w.dispose(); check('a spin jump carries into the planet', seen[0] !== 'idle' && seen[1], seen.join());
}
{ // leaving a planet is as gentle
  const w = await world([part('start', 'start', [0, 16.1, 0]), part('planet', 'gravity_planetoid', [0, 0, 0], { reach: 3 }), part('floor', 'terrain_block', [0, -8, 0], {}, [12, 1, 12])]), p = w.player, c = w.camera.camera;
  for (let i = 0; i < 60; i++) w.update(1 / 60); steer(w, new V(1, 0, 0)); for (let i = 0; i < 70; i++) w.update(1 / 60);
  p.launch({ x: 0, y: 26, z: 0 }); let turn = 0, step = 0, q = c.quaternion.clone(), lens = c.position.clone(), left = false;
  for (let i = 0; i < 150; i++) { w.update(1 / 60); turn = Math.max(turn, c.quaternion.angleTo(q) * 57.3); step = Math.max(step, c.position.distanceTo(lens)); q.copy(c.quaternion); lens.copy(c.position); left ||= !p.gravityFrame; }
  check('leaving a planet', left && turn < 6 && step < 1.6, `view ${turn.toFixed(1)} deg, lens ${step.toFixed(2)} m`); w.dispose();
}
assert.equal(bad, 0);
