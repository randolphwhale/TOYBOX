// Sweep S4 (camera feel). Headless scenes for the pull-in defects camera.metrics found in attic / garage / fern / stomp / carni:
//   1. spawn with a big wall ~8 m behind the hero (outside a detected room), then walk straight away from it: the lens frames
//      in front of the wall from the start and never steps inward through it (was: lens beyond the wall, then a 1 m pop)
//   2. ... and walking back toward that wall: no inward step, lens never inside it
//   3. camera shake: no one-frame lens step toward / away from the hero at the shake onset (was: full amplitude at frame 1,
//      world-space offset), the picture still shakes
//   4. lens lift settling onto a slab top: a hero walking along under a roof edge never drops the lens through the slab
// Usage: node dev/qa/s4_camera.mjs [--json] [--v]
import * as THREE from 'three';
import { engine, makeWorld, silence, stubInput, setInput, finish, flag, log } from './lib.mjs';
await engine();
const { MASK } = await import('../../src/core/constants.js');
const V = flag('v');
const checks = [], fails = [];
const check = (n, ok, info = '') => { checks.push(ok); if (!ok) fails.push(`${n} (${info})`); if (V || !ok) log(`  ${ok ? 'PASS' : 'FAIL'} ${n}  ${info}`); };
const P = (id, type, pos, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props: {} });
const level = (parts, size = 160) => ({ version: 1, name: 's4 cam', settings: {}, parts: [P('g', 'block', [0, -1, 0], [size / 2, 1, size / 2]), P('s', 'start', [0, 0, 0]), ...parts] });
async function world(lvl) { const q = silence(); try { const w = await makeWorld(lvl, { scene: false }); const inp = stubInput(); setInput(w, inp); w.ctx.player.iframes = 1e9; return { w, inp, p: w.ctx.player, rig: w.camera.rig }; } finally { q.restore(); } }
function place(S, pos, yawDeg) { const y = yawDeg * Math.PI / 180; S.p.pos.set(...pos); S.p.vel.set(0, 0, 0); S.p.yaw = y; S.rig.yaw = y; S.w.camera.snapBehind(); }
const _v = new THREE.Vector3(), _o = { out: [] };
const inSolid = (w, cp) => w.col.overlapCylinder(_v.set(cp.x, cp.y - 0.09, cp.z), 0.09, 0.18, MASK.SOLID, _o).some((k) => !k.flags?.oneWay && (k.maxX - k.minX >= 0.6 || k.maxZ - k.minZ >= 0.6));
function run(S, n, each) {
  const st = { maxIn: 0, camIn: 0, maxAcc: 0 }; let pd = null, pv = null; const q = silence();
  try {
    for (let i = 0; i < n; i++) {
      each?.(i); S.w.update(1 / 60);
      const cp = S.rig.camera.position, fd = cp.distanceTo(S.rig.follow.focus);
      if (inSolid(S.w, cp)) st.camIn++;
      if (pd != null) { const v = (fd - pd) * 60; if (fd < pd) st.maxIn = Math.max(st.maxIn, pd - fd); if (pv != null && fd < pd - 1e-4) st.maxAcc = Math.max(st.maxAcc, Math.abs(v - pv) * 60); pv = v; }
      pd = fd;
    }
  } finally { q.restore(); }
  return st;
}
const fmt = (s) => `maxIn ${s.maxIn.toFixed(2)} m, acc ${s.maxAcc.toFixed(0)}, camIn ${s.camIn}`;

// 1 + 2: a gable wall 8 m behind (40 m wide, 12 m tall: too tall to rise over, 0.4 m thick), no room around
{
  const S = await world(level([P('gable', 'block', [0, 0, -8], [20, 12, 0.2])]));
  place(S, [0, 0, 0], 0);
  const cz = S.rig.camera.position.z;
  check('spawn: lens frames in front of a big wall behind the hero', cz > -7.9, `lens z ${cz.toFixed(2)} (wall face at -7.8)`);
  const a = run(S, 240, () => { S.inp.move.z = 1; S.inp.move.x = 0; });
  check('walking away from the wall: no inward lens step', a.maxIn <= 0.6 && a.camIn === 0, fmt(a));
  const S2 = await world(level([P('gable', 'block', [0, 0, -8], [20, 12, 0.2])]));
  place(S2, [0, 0, 0], 180); // facing the wall, walk to it and back
  const b = run(S2, 200, (i) => { S2.inp.move.z = i < 100 ? 1 : -1; });
  check('walking to the wall and back: no inward step, lens never inside it', b.maxIn <= 0.6 && b.camIn === 0, fmt(b));
}
// 3: shake onset
{
  const S = await world(level([]));
  place(S, [0, 0, 0], 0); run(S, 60);
  const q = silence(); let maxStep = 0, maxRot = 0, pd = null, pq = null;
  try {
    S.rig.shake(0.35, 400);
    for (let i = 0; i < 30; i++) {
      S.w.update(1 / 60); const c = S.rig.camera; const fd = c.position.distanceTo(S.rig.follow.focus);
      if (pd != null) maxStep = Math.max(maxStep, Math.abs(fd - pd)); pd = fd;
      if (pq) maxRot = Math.max(maxRot, c.quaternion.angleTo(pq)); pq = c.quaternion.clone();
    }
  } finally { q.restore(); }
  check('shake: no lens step toward / away from the hero', maxStep < 0.05, `max |d dist| ${maxStep.toFixed(3)} m / frame`);
  check('shake: the picture still shakes', maxRot > 0.002, `max rot ${maxRot.toFixed(4)} rad / frame`);
}
// 4: roof slab the lens rises over / settles onto (garage bay edge): hero walks out from under a deck along its edge
{
  const S = await world(level([P('deck', 'block', [0, 6, -10], [3.2, 0.15, 3]), P('postA', 'block', [-3, 0, -13], [0.2, 3, 0.2]), P('postB', 'block', [3, 0, -13], [0.2, 3, 0.2])]));
  place(S, [-1.2, 0, -2], 0);
  const st = run(S, 360, (i) => { S.inp.move.z = Math.sin(i / 40) > 0 ? 1 : -1; S.inp.move.x = Math.cos(i / 55) * 0.6; });
  check('roof slab: lens never drops through a slab / steps inward', st.maxIn <= 0.6 && st.camIn === 0, fmt(st));
}
const passed = checks.filter(Boolean).length;
finish({ name: 's4_camera', status: fails.length ? 'FAIL' : 'PASS', summary: `${passed}/${checks.length} camera feel checks pass`, metrics: { checks: checks.length, passed }, offenders: fails });
