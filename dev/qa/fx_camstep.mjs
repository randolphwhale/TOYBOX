// Fix stream fx_camstep. "The camera jankily snaps between places every time I step between the raised and lowered
// platforms." Headless (real World + ThirdPersonCamera, 16:9, 60 fps): a bot runs courses of small height changes and the
// harness measures how calm the picture stays. Courses:
//   steps_025 .. steps_150  a lane of alternating raised / lowered blocks (rise 0.25 / 0.5 / 1.0 / 1.5 m, 1.6 m long), the
//                           bot walks (<= step height) or hops (higher) up and down them, beside a lower walkway
//   weave_100               the Daily Box "High Road, Low Road" case: the bot weaves sideways on and off a row of 1 m blocks
//   stairs                  0.3 m stairs up (12 steps), a landing, and down again
//   bumpy                   0.5 m tiles of random height 0 .. 0.3 m
//   box_highlow             the real Daily Box (dune, 2026-12-04) chunk "High Road, Low Road" from the user's video
// Each course runs at the default pitch (22 deg) and at a steep manual pitch (48 deg, the user's view in the video).
// Per frame (the THREE camera, i.e. what is drawn):
//   snap    largest one-frame change of the camera's velocity: |p(t) - 2 p(t-1) + p(t-2)| (m) for the lens position, and the
//           same for the look direction expressed as an angle (deg) -- a hard re-baseline / clamp shows up as a spike
//   imgJ   largest one-frame jump of the hero chest on screen beyond its smooth motion (NDC second difference x 100, % of
//           the half screen): what the user sees as the picture "jumping"
//   vTravel focus (framing line) height travel / hero feet height travel over the walk (alternating steps: a calm camera
//           stays near its baseline, << 1; the old ground follow tracked every step, ~1)
// Control (big changes must still follow promptly): drop_6m (walk off a 6 m ledge) and climb (1 m steps up 6 m): the lens
//   must be within 1 m of its settled height 0.9 s after the hero settles.
// Usage: node dev/qa/fx_camstep.mjs [--json] [filter] [--v] [--trace (per-frame rig state)]
import path from 'path';
import { engine, makeWorld, stubInput, setInput, silence, seedRandom, finish, flag, log, table, r2, ROOT, FILTER } from './lib.mjs';
const E = await engine();
const { THREE } = E;
const DT = 1 / 60, DEG = Math.PI / 180;
const TRACE = flag('trace');
const LIM = { snapPos: 0.02, snapRot: 0.35, imgJ: 1.6, vTravel: 0.6, lag: 1.0 };

const P = (type, pos, scale = [1, 1, 1], props = {}) => ({ type, pos, rot: 0, yaw: 0, scale, props });
// 'block' is 2 x 1 x 2 at scale 1, bottom-centre origin: box(x0..x1, z0..z1, top) -> a block down to y = -3
const box = (x0, x1, z0, z1, top, bottom = -3) => P('block', [(x0 + x1) / 2, bottom, (z0 + z1) / 2], [(x1 - x0) / 2, top - bottom, (z1 - z0) / 2]);
const lvl = (name, parts) => ({ version: 1, name, settings: { sky: 'day', killY: -40 }, parts: [P('start', [0, 0, -4]), ...parts].map((p, i) => ({ id: 'c' + i, ...p })) });

function steps(rise) { // lane x -1..1: alternating raised / lowered 1.6 m blocks; a 3 m lower walkway beside it (x -4..-1)
  const parts = [box(-1, 1, -8, 0, 0), box(-4, -1, -8, 70, 0)];
  for (let i = 0; i < 20; i++) parts.push(box(-1, 1, i * 1.6, (i + 1) * 1.6, i % 2 ? 0 : rise));
  parts.push(box(-1, 1, 32, 70, 0));
  return lvl('steps ' + rise, parts);
}
function weave() { // a row of 1 m blocks beside the walkway (gaps between them), the bot weaves on / off
  const parts = [box(-3, 3, -8, 70, 0)];
  for (let i = 0; i < 9; i++) parts.push(box(1, 3, i * 4.5, i * 4.5 + 2.6, 1));
  return lvl('weave', parts);
}
function stairs() {
  const parts = [box(-1.5, 1.5, -8, 0, 0)];
  for (let i = 0; i < 12; i++) parts.push(box(-1.5, 1.5, i * 0.6, (i + 1) * 0.6, 0.3 * (i + 1)));
  parts.push(box(-1.5, 1.5, 7.2, 11, 3.6));
  for (let i = 0; i < 12; i++) parts.push(box(-1.5, 1.5, 11 + i * 0.6, 11 + (i + 1) * 0.6, 3.6 - 0.3 * (i + 1)));
  parts.push(box(-1.5, 1.5, 18.2, 60, 0));
  return lvl('stairs', parts);
}
function bumpy() {
  let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const parts = [box(-2, 2, -8, 0, 0)];
  for (let z = 0; z < 30; z += 0.5) for (let x = -2; x < 2; x += 0.5) parts.push(box(x, x + 0.5, z, z + 0.5, r2(rnd() * 0.3, 2)));
  parts.push(box(-2, 2, 30, 70, 0));
  return lvl('bumpy', parts);
}
function drop() { return lvl('drop', [box(-2, 2, -8, 6, 6, 0), box(-6, 6, 6, 30, 0)]); }
function climb() { const parts = [box(-2, 2, -8, 0, 0)]; for (let i = 0; i < 6; i++) parts.push(box(-2, 2, i * 2.2, (i + 1) * 2.2, i + 1)); parts.push(box(-2, 2, 13.2, 30, 6)); return lvl('climb', parts); }
async function boxLevel() {
  const q = silence(); let m; try { m = await import(path.join(ROOT, 'src/systems/boxgen.js')); } finally { q.restore(); }
  const b = m.dailyBox(new Date(2026, 11, 4)); const ci = b.info.chunks.find((c) => c.id === 'high_low');
  return { level: b.level, origin: ci.origin, mirror: ci.mirror };
}

// course -> { level, start [x,y,z], frames, steer(f, p) -> {x, z}, kind }
async function courses() {
  const out = [{ key: 'flat', level: lvl('flat', [box(-3, 3, -8, 70, 0)]), start: [0, 0.05, -2], frames: 300, small: false, wx: [-1.2, 1.2], period: 50 }];
  for (const r of [0.25, 0.5, 1.0, 1.5]) out.push({ key: 'steps_' + String(r * 100).padStart(3, '0'), level: steps(r), start: [0, r + 0.05, 0.5], frames: 420, speed: 0.45, zEnd: 33, small: true });
  out.push({ key: 'weave_100', level: weave(), start: [-0.5, 0.05, -2], frames: 420, speed: 0.5, small: true, wx: [-0.8, 2], period: 45 });
  out.push({ key: 'stairs', level: stairs(), start: [0, 0.05, -3], frames: 330, small: false });
  out.push({ key: 'bumpy', level: bumpy(), start: [0, 0.4, -2], frames: 300, small: true });
  const B = await boxLevel(); const [ox, oy, oz] = B.origin, X = (x) => ox + B.mirror * x;
  out.push({ key: 'box_highlow', level: B.level, start: [X(2.6), oy + 0.05, oz + 3.2], frames: 400, zEnd: oz + 14.5, speed: 0.5, small: true,
    // on to each raised block (tops 1.5 / 3 / 1.5 m above the walkway) and back down to the walkway between them
    wxAt: (z) => { const u = z - oz; return [[4.2, 6.6], [7.7, 10.1], [11.2, 13.6]].some(([a, b]) => u > a && u < b) ? X(3.5) : X(1.6); } });
  out.push({ key: 'drop_6m', level: drop(), start: [0, 6.05, -4], frames: 200, control: 'drop' });
  out.push({ key: 'climb', level: climb(), start: [0, 0.05, -4], frames: 300, control: 'climb' });
  return out;
}

const _w = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3(), _dir = new THREE.Vector3();
async function run(c, pitchDeg) {
  const rs = seedRandom(1); const q = silence(); let w;
  const m = { frames: 0, snapXYZ: 0, snapPos: 0, snapRot: 0, imgJ: 0, imgJx: 0, nod: 0, camTravel: 0, feetTravel: 0, lag: 0, errors: 0, at: '' };
  try {
    w = await makeWorld(c.level, { scene: false });
    const inp = stubInput(); setInput(w, inp);
    const p = w.ctx.player, cam = w.camera, rig = cam.rig, C = cam.camera;
    p.iframes = 1e9;
    p.teleport ? p.teleport(c.start, 0) : p.pos.set(...c.start); p.vel.set(0, 0, 0); p.yaw = 0;
    for (let i = 0; i < 20; i++) w.update(DT);
    rig.yaw = 0; cam.snapBehind(); rig.yaw = 0;
    if (pitchDeg != null) { rig.pitch = pitchDeg * DEG; rig.manualPitchT = 0; }
    const hist = [], dirs = [], ndcs = [], cams = [], feetQ = []; let jt = 99, gt = 0, pcy = null, pfy = null, settleY = null, settleF = -1, lastFeet = null;
    for (let f = 0; f < c.frames; f++) {
      // steer: forward; weave courses alternate sideways every 0.9 s; hop when a rise above step height is just ahead
      inp.move.z = c.speed ?? 1; inp.move.x = 0;
      // (camera yaw 0 looks along +z, so move.x > 0 walks toward -x)
      if (c.wxAt) inp.move.x = Math.max(-0.8, Math.min(0.8, (p.pos.x - c.wxAt(p.pos.z)) * 1.5));
      if (c.wx) { const want = Math.floor(f / (c.period || 40)) % 2 ? c.wx[1] : c.wx[0]; inp.move.x = Math.max(-0.8, Math.min(0.8, (p.pos.x - want) * 1.2)); }
      if (pitchDeg != null) rig.manualPitchT = 0; // the player keeps the steep view (pitch input held off: no look delta)
      const ix = -inp.move.x, iz = inp.move.z, il = Math.hypot(ix, iz) || 1; // where the stick points (camera yaw 0)
      const g = p.grounded ? w.col.groundAt(p.pos.x + (ix / il) * 0.55, p.pos.z + (iz / il) * 0.55, p.pos.y + 2, 4) : null;
      const gy = g == null ? null : typeof g === 'number' ? g : g.y;
      inp.jump.pressed = false;
      gt = p.grounded ? gt + 1 : 0; // (hop after 10 grounded frames: plain hops, never a chained double / triple jump)
      if ((gt > 10 && gy != null && gy - p.pos.y > 0.36 && jt > 16) || (p.state === 'ledge' && jt > 12)) { inp.jump.pressed = true; jt = 0; }
      inp.jump.held = jt < 14; jt++;
      w.update(DT);
      if (c.zEnd != null && p.pos.z > c.zEnd) break;
      if (p.dead || p.pos.y < -20) { m.errors++; m.at = m.at || `died f${f}`; break; }
      if (TRACE) log([f, p.state, r2(p.pos.x), r2(p.pos.y, 3), r2(p.pos.z), p.grounded ? 1 : 0, r2(rig.follow.lineY, 3), r2(rig.follow.focus.y, 3), r2(C.position.y, 3), r2(rig.clipDist), r2(rig.lensLift), r2(rig.squeeze), r2(rig.pitchEff / DEG, 1), r2(rig.yaw / DEG, 1), r2(rig.guardK, 3), r2(rig.follow.dropY, 3), r2(C.position.x, 3), r2(C.position.z, 3), r2(rig.follow.focus.x, 3), r2(rig.follow.focus.z, 3), r2(rig.align.slope / DEG, 1), r2(rig.align.peek / DEG, 1), r2(rig.follow.fallPitch / DEG, 1), r2(rig.whiskerPitch / DEG, 1), r2(rig.pitch / DEG, 1), p.body?.groundNormal ? r2(p.body.groundNormal.y, 3) : "-"].join(' '));
      if (f < 20) continue;
      m.frames++;
      const cp = C.position.clone(); C.getWorldDirection(_dir);
      hist.push(cp); dirs.push(_dir.clone());
      C.updateMatrixWorld(); cams.push({ vp: new THREE.Matrix4().multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse) }); feetQ.push(p.pos.clone());
      C.updateMatrixWorld(); const nd = _v.set(p.pos.x, p.pos.y + 1, p.pos.z).project(C); ndcs.push([nd.x, nd.y]);
      const n = hist.length;
      if (n >= 3) {
        const s = hist[n - 1].clone().sub(hist[n - 2]).sub(hist[n - 2].clone().sub(hist[n - 3])).length();
        m.snapXYZ = Math.max(m.snapXYZ, s);
        const sy = Math.abs(hist[n - 1].y - 2 * hist[n - 2].y + hist[n - 3].y);
        if (sy > m.snapPos) { m.snapPos = sy; m.at = `f${f} y${r2(p.pos.y)} z${r2(p.pos.z)} ${p.state}`; }
        const a1 = dirs[n - 1].angleTo(dirs[n - 2]), a0 = dirs[n - 2].angleTo(dirs[n - 3]);
        // pitch of the view (vertical look direction), second difference
        const dd = Math.abs(Math.asin(dirs[n - 1].y) - 2 * Math.asin(dirs[n - 2].y) + Math.asin(dirs[n - 3].y)); void a1; void a0;
        m.snapRot = Math.max(m.snapRot, dd / DEG);
        m.nod += Math.abs(Math.asin(dirs[n - 1].y) - Math.asin(dirs[n - 2].y)) / DEG;
        const [x2, y2] = ndcs[n - 1], [x1, y1] = ndcs[n - 2], [x0, y0] = ndcs[n - 3];
        void x2; void y2; void x1; void y1; void x0; void y0;
        // image jerk: a world point fixed at the hero's feet two frames ago, projected by the last three cameras
        const q0 = cams[n - 3], q = feetQ[n - 3];
        const a = _v.copy(q).applyMatrix4(q0.vp), b = _w.copy(q).applyMatrix4(cams[n - 2].vp), cc = _u.copy(q).applyMatrix4(cams[n - 1].vp);
        if (a.z < 1 && b.z < 1 && cc.z < 1) { m.imgJ = Math.max(m.imgJ, Math.abs(cc.y - 2 * b.y + a.y) * 100); m.imgJx = Math.max(m.imgJx, Math.abs(cc.x - 2 * b.x + a.x) * 100); }
      }
      const fy = rig.follow.focus.y; // (focus: the line the picture is framed on; pitch nods are scored by snapRot / imgJ)
      if (pcy != null) m.camTravel += Math.abs(fy - pcy);
      if (pfy != null && p.grounded) m.feetTravel += Math.abs(p.pos.y - pfy);
      pcy = fy; if (p.grounded) pfy = p.pos.y;
      // control courses: hero settled (grounded, height unchanged for 0.3 s) at a new height -> lens settled 0.9 s later
      if (c.control) {
        if (p.grounded && lastFeet != null && Math.abs(p.pos.y - lastFeet) < 1e-3) { if (settleF < 0) settleF = f; } else settleF = -1;
        lastFeet = p.pos.y;
        if (settleF >= 0 && f - settleF === 54) settleY = { y: cp.y - p.pos.y };
      }
    }
    if (c.control) { // lag: lens height relative to the feet, 0.9 s after settling, vs the same relation on flat ground at the start
      const base = hist[0] ? hist[0].y - c.start[1] : 0;
      m.lag = settleY ? Math.abs(settleY.y - base) : 99;
    }
  } catch (e) { q.errs.push('THROW ' + (e?.stack || e)); }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); rs(); }
  m.errors += q.errs.length; if (q.errs.length && flag('v')) log(q.errs.slice(0, 3).join('\n'));
  return m;
}

const list = (await courses()).filter((c) => !FILTER || c.key.includes(FILTER));
const rows = [], offenders = [];
for (const c of list) for (const pitch of c.control ? [null] : [null, 48]) {
  const r = await run(c, pitch);
  const vt = r.feetTravel > 0.5 ? r.camTravel / r.feetTravel : 0;
  const bad = [];
  if (r.errors) bad.push(`errors ${r.errors} ${r.at}`);
  if (!c.control) {
    if (r.snapPos > LIM.snapPos) bad.push(`snapY ${r2(r.snapPos, 3)} (${r.at})`);
    if (r.snapRot > LIM.snapRot) bad.push(`snapRot ${r2(r.snapRot, 2)}`);
    if (r.imgJ > LIM.imgJ) bad.push(`imgJ ${r2(r.imgJ, 2)}`);
    if (c.small && vt > LIM.vTravel) bad.push(`vTravel ${r2(vt, 2)}`);
  } else if (r.lag > LIM.lag) bad.push(`lag ${r2(r.lag, 2)}`);
  const key = c.key + (pitch != null ? '@' + pitch : '');
  if (bad.length) offenders.push(`${key}: ${bad.join(', ')}`);
  rows.push({ course: key, frames: r.frames, snapY: r2(r.snapPos, 3), snap3: r2(r.snapXYZ, 3), snapRot: r2(r.snapRot, 2), imgJ: r2(r.imgJ, 2), imgJx: r2(r.imgJx, 2), nod: r2(r.nod, 1), vTravel: c.control ? '' : c.small ? r2(vt, 2) : `(${r2(vt, 2)})`, feetM: r2(r.feetTravel, 1), lag: c.control ? r2(r.lag, 2) : '', ok: bad.length ? 'FAIL' : 'ok' });
}
log(table(rows));
const mx = (k) => Math.max(0, ...rows.filter((r) => r[k] !== '' && (k === 'lag' || r.lag === '')).map((r) => +r[k] || 0));
finish({
  name: 'fx_camstep', status: offenders.length ? 'FAIL' : 'PASS',
  summary: `${rows.length - offenders.length}/${rows.length} runs calm (max snapY ${r2(mx('snapY'), 3)} m/frame <= ${LIM.snapPos}, snapRot ${r2(mx('snapRot'), 2)} <= ${LIM.snapRot}, imgJ ${r2(mx('imgJ'), 2)} <= ${LIM.imgJ}, vTravel ${r2(mx('vTravel'), 2)} <= ${LIM.vTravel}, control lag ${r2(mx('lag'), 2)} <= ${LIM.lag} m)`,
  metrics: { runs: rows.length, failing: offenders.length, snapY: r2(mx('snapY'), 3), snapRot: r2(mx('snapRot'), 2), imgJ: r2(mx('imgJ'), 2), vTravel: r2(mx('vTravel'), 2), lag: r2(mx('lag'), 2) },
  offenders,
});
