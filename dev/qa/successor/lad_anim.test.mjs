// Lad's animation promises (src/play/player/ladanim.js, ladrig.js, ladswoosh.js), checked on the real model without a browser:
//   every state gives finite joints and hands / boots that sit on the ends of their arms / legs; planted feet do not skate at
//   any speed; the spin swoosh reaches exactly the hit radius, stays in the hit band and is only solid while hits count;
//   punches use the right hands (left, right, left hook) and give the arms back.
import * as THREE from 'three';
import { PlayerModel } from '../../../src/play/PlayerModel.js';
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const V = THREE.Vector3, T = { spinRadius: 1.3, spinActive0: 2 / 60, spinActive1: 12 / 60, spinTime: 20 / 60, airSpinTime: 10 / 60, airSpinFloat: 16 / 60 };
const hero = (o = {}) => ({ pos: new V(), vel: new V(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, radius: 0.4, iframes: 0, _t: T, powerups: new Set(), ...o });
const make = () => new PlayerModel(null, {});
const run = (m, p, n, f, dt = 1 / 60) => { for (let i = 0; i < n; i++) { f?.(i); m.update(dt, p); p.stateTime += dt; } };
const finite = (m) => { let good = true; m.root.traverse((o) => { if (![...o.position, ...o.quaternion, ...o.scale].every(Number.isFinite)) good = false; }); return good; };
// the limb's own last ring must be where the mitten / boot is
const attached = (m) => Math.max(...['arm', 'leg'].flatMap((k) => m.limbs[k].map((L) => { const e = L.end.position, y = L.cy.at(-1), z = L.cz.at(-1); return Math.hypot(e.x, e.y - y, e.z - z); })));

const STATES = 'idle land getup run skid crouch crouchslide jump walljump bounce airjump jump2 jump3 rollout poundjump backflip sideflip longjump dive slide pound poundLand wallslide ledge climb climbUp slopeslide glide hurt bonk launched swim held mounted dead spin airspin twirl roll tiptoe ladder net pole polePerch bars rope fall'.split(' ');
{
  const m = make(), bad = [], off = []; const p = hero();
  for (const st of STATES) for (const phase of [0, 1]) { p.state = st; p.stateTime = 0; p.poundPhase = phase; p.grounded = phase === 0; p.vel.set(0, phase ? -6 : 5, 4); run(m, p, 40); if (!finite(m)) bad.push(st); if (attached(m) > 1e-6) off.push(st); }
  ok('every state: finite joints', !bad.length, bad.join() || STATES.length + ' states'); ok('every state: hands and boots stay on their limbs', !off.length, off.join()); m.dispose();
}
for (const [sp, fast] of [[1.2, 0], [3, 0], [5.5, 0], [8.5, 0], [12, 1]]) {
  const m = make(), p = hero({ state: 'run', sprinting: !!fast, sprintT: 1 }); p.vel.z = sp; const last = [null, null]; let worst = 0, n = 0;
  run(m, p, 640, (i) => { // 240 Hz: at full speed a boot is flat on the floor for only a few hundredths of a second
    m.root.updateMatrixWorld(true);
    for (const j of [0, 1]) { const c = m.lad.feet[j], flat = i > 240 && c.on && Math.abs(c.pitch) < 1e-6 && Math.abs(c.pos.y - 0.14375) < 1e-6, w = m.boots[j].getWorldPosition(new V()); if (flat && last[j]) { worst = Math.max(worst, Math.abs(w.z - last[j].z) * 240); n++; } last[j] = flat ? w : null; }
    p.pos.z += sp / 240;
  }, 1 / 240);
  ok(`planted feet do not skate at ${sp} m/s`, n > 3 && worst < sp * 0.12 + 0.05, `${worst.toFixed(3)} m/s over ${n} frames`); m.dispose();
}
for (const [st, a0, a1, scale] of [['spin', T.spinActive0, T.spinActive1, 1], ['airspin', 0, T.airSpinTime, 1], ['spin', T.spinActive0, T.spinActive1, 1.6]]) {
  const m = make(), p = hero({ scale }); run(m, p, 30); p.state = st; p.stateTime = 0; p.grounded = st === 'spin'; let R = 0, lo = 9, hi = -9, early = 0, miss = 0; const s = m.lad.swoosh;
  run(m, p, 40, () => {
    if (p.stateTime >= T.spinTime) p.state = 'idle'; const t = p.stateTime - 1 / 60; if (!s.mesh.visible) { if (t > a0 + 0.02 && t < a1 - 0.02) miss++; return; } if (t < a0 - 0.02) early++;
    m.root.updateMatrixWorld(true); const v = new V(); if (t < a1) for (let i = 0; i < s.pos.length; i += 3) { if (!s.pos[i] && !s.pos[i + 2]) continue; v.set(s.pos[i], s.pos[i + 1], s.pos[i + 2]).applyMatrix4(s.mesh.matrixWorld); R = Math.max(R, Math.hypot(v.x, v.z)); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
  });
  ok(`${st} swoosh is the hitbox (size ${scale})`, Math.abs(R - T.spinRadius * scale) < 1e-3 && lo >= 0.2 * scale - 1e-6 && hi <= 1.4 * scale + 1e-6 && !early && !miss, `radius ${R.toFixed(3)}, band ${lo.toFixed(2)}..${hi.toFixed(2)}`); ok(`${st} swoosh is gone afterwards`, !s.mesh.visible); m.dispose();
}
for (const [n, hand] of [[1, 1], [2, 0], [3, 1]]) {
  const m = make(), p = hero(); run(m, p, 30); m.punchAnim({ n }); let far = 0, who = -1, top = 0, low = 9, side = 0; const c = new V();
  run(m, p, 40, () => { m.root.updateMatrixWorld(true); for (const j of [0, 1]) { c.set(0, -0.12, 0).applyMatrix4(m.mittens[j].matrixWorld); if (c.z > far) { far = c.z; who = j; side = c.x; } if (j === hand && m.lad.punch?.t < 0.2) { top = Math.max(top, c.y); low = Math.min(low, c.y); } } });
  if (n === 3) ok('punch 3 is an upper hook: from his knee to above his face', low < 0.55 && top > 1.4, `${low.toFixed(2)} to ${top.toFixed(2)}`); else ok(`punch ${n} shows on its own side of the body`, side * (hand ? 1 : -1) > 0.35, `x ${side.toFixed(2)}`);
  ok(`punch ${n} uses his ${hand ? 'left' : 'right'} hand`, who === hand && far > 0.6, `reach ${far.toFixed(2)}`); ok(`punch ${n} lets go`, !m.lad.punch && m.limbs.arm.every((L) => Math.abs(L.stretch - 1) < 0.05)); m.dispose();
}
// carrying: whatever the size or shape, both mittens are on it, it stays out of his face and off the floor, and it follows
// him through every move he can do with it
{
  const { carryOffset, carrySize } = await import('../../../src/play/player/sockets.js');
  const thing = (shape, radius, height = radius * 2, carry = 'front') => ({ rec: { shape, radius, carry }, body: { radius, height }, mass: 1, object3D: new THREE.Group() });
  const THINGS = { crate: ['box', 0.45], barrel: ['oval', 0.4, 0.95], bomb: ['ball', 0.32], beachball: ['ball', 0.45], parcel: ['box', 0.25], huge: ['box', 0.8], snowball: ['ball', 0.8], jar: ['box', 0.32, 0.95], cone: ['box', 0.2, 0.5, 'hand'] };
  const gap = (it, c) => { // middle of a mitten to the surface of the thing, in the thing's own frame
    const { r, h, box, ball } = carrySize(it), q = it.object3D.worldToLocal(c.clone()); q.y -= h / 2;
    if (box) { const d = [Math.abs(q.x) - r, Math.abs(q.y) - h / 2, Math.abs(q.z) - r]; return Math.max(...d) > 0 ? Math.hypot(...d.map((x) => Math.max(0, x))) : Math.max(...d); }
    if (ball) return q.length() - r; const a = Math.hypot(q.x, q.z) - r, b = Math.abs(q.y) - h / 2; return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b);
  };
  for (const [name, a] of Object.entries(THINGS)) for (const scale of name === 'crate' || name === 'bomb' ? [1, 0.6, 1.6] : [1]) {
    const m = make(), it = thing(...a), p = hero({ scale, loadout: { carry: { item: it, up: 0 }, charge: 0 } }); m.growScale = scale; run(m, p, 20); it.object3D.position.set(0, 0, 1.1 * scale);
    m.setCarry(a[3] === 'hand' ? 'hand' : 'front', it); let far = 0, brim = 0, sunk = 0, drift = 0, low = 9; const c = new V(), o = new V(), was = [];
    for (const [st, up, g] of [['idle', 0, 1], ['run', 0, 1], ['jump', 0, 0], ['crouch', 0, 1], ['jump3', 0, 0], ['idle', 1, 1], ['run', 1, 1]]) {
      if (up && a[3] === 'hand') continue; p.state = st; p.stateTime = 0; p.grounded = !!g; p.vel.set(0, g ? 0 : 3, st === 'idle' ? 0 : 5); p.loadout.carry.up = up;
      run(m, p, 60, () => {
        if (!m.lad.load.draw(it)) return; m.root.updateMatrixWorld(true); it.object3D.updateMatrixWorld(true); if (p.stateTime < 0.3) return;
        for (const j of [0, 1]) { c.set(0, -0.124, 0).applyMatrix4(m.mittens[j].matrixWorld); if (up) { m.torso.worldToLocal(c); brim = Math.max(brim, Math.hypot(Math.abs(c.x) - 0.61, c.y - 0.739, c.z - 0.06)); continue; } const d = gap(it, c) / scale; far = Math.max(far, d); sunk = Math.min(sunk, d - 0.03); }
        low = Math.min(low, it.object3D.position.y / scale); if (st === 'idle' || st === 'run') { carryOffset(p, it, 0, 0, o, up).add(p.pos); o.y += it.body.height / 2; const d = o.distanceTo(it.object3D.localToWorld(new V(0, it.body.height / 2, 0))) / scale; if (d > drift) { drift = d; was[0] = st + up; } }
      });
    }
    ok(`carrying a ${name} (Lad x${scale}): both mittens on it in every move, or on his hat when it stands there`, far < 0.15 && brim < 0.1 && sunk > -0.05, `gap up to ${far.toFixed(3)}, on his hat ${brim.toFixed(3)}, sunk ${(-sunk).toFixed(3)}`);
    ok(`carrying a ${name} (Lad x${scale}): drawn where physics has it`, drift < 0.25, `${drift.toFixed(3)} ${was[0]}`); if (!finite(m)) ok('finite', false); m.dispose();
  }
}
console.log(`lad_anim ${pass} passed, ${fail} failed`); if (fail) process.exitCode = 1;
