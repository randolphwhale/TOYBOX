// Polish stream p1_camera. "Merely by walking into terrain at an angle, I can reliably create not only this janky,
// unpleasant camera, but also an effect in which the peephole transparency thing appears on terrain that isn't even
// between Pip and the camera." Headless (real World + ThirdPersonCamera, 16:9, 60 fps).
// Wall-press suite: the hero runs diagonally into an obstacle and keeps pressing for 2.5 s. Obstacles: straight wall
// (scale 1 / 2), curved wall, round wall (from inside), ribbon wall (the user's video), L corner, cliff, 60 deg slope,
// pyramid, tall block, boulder, hill. Run angles 0 / 35 / 60 / 78 deg off the wall normal; camera behind the run, or swung
// 70 deg to either side (the lens beside the hero, looking along the wall). Hero scale 1 and 1.5 (Grow) for the straight wall.
// Per run, from the first contact on:
//   jerk     largest one-frame lens acceleration |p(t) - 2 p(t-1) + p(t-2)| (m/frame^2)        limit 0.06
//            (a dead stop at run speed through the 0.08 s focus spring is ~0.06; the old focus saw against a ribbon wall
//            was 0.7, the old lift pop over a steep slope 1.0). Frames right after the HERO himself pops (his feet jerk >
//            0.3 m/frame^2: physics shoving him out of a slope) and the 0.2 s after are not scored (jerk, pop); counted
//            as heroPop (info)
//   rotJ     largest one-frame view-direction acceleration (deg/frame^2)                     limit 0.5
//   osc      lens-distance reversals: sign changes of d(clipDist)/dt with |step| > 2 cm     limit 2
//   pop      largest one-frame change of the lens -> focus distance (m)                      limit 0.25
//   badPx    dither on NON-occluders: a 96 x 54 grid of view rays; a pixel counts when the CPU mirror of the shader
//            (fade.coverAt with the hit's normal) dithers it (cover < 0.95), its collider is not crossed by any lens ->
//            hero segment (feet .. head, +-0.3 m sideways), and it is certainly not between: the whole hero stands in
//            front of that face, or the hit lies deeper along its ray than the hero: % of the screen, worst frame  limit 0.05 %
//   gateBad  frames where the rig asks for the dither (occlusion near / most) while no lens -> hero segment is blocked
//            at all (a probe ending inside the wall the hero touches, a predicted point inside it)               limit 2
// Usage: node dev/qa/p1_camera.mjs [--json] [filter] [--v] [--trace]
import { engine, makeWorld, stubInput, setInput, silence, seedRandom, finish, flag, log, table, r2, FILTER, heavySlot } from './lib.mjs';
heavySlot('p1_camera');
const E = await engine();
const { THREE } = E;
const DT = 1 / 60, DEG = Math.PI / 180;
const LIM = { jerk: 0.06, rotJ: 0.5, osc: 2, pop: 0.25, badPx: 0.05, gateBad: 2 };
const TRACE = flag('trace'), DBG = flag('dbg');

const P = (type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ type, pos, rot: 0, yaw, scale, props });
const lvl = (name, parts) => ({ version: 1, name, settings: { sky: 'day', killY: -40 }, parts: [P('start', [0, 0, -30]), P('block', [0, -2, 0], [30, 2, 30]), ...parts].map((p, i) => ({ id: 'c' + i, ...p })) });
// obstacle: parts + the wall face the hero runs at: a point on it (x, z) and its outward normal (nx, nz) pointing toward the
// approach side; the hero starts 5 m out
const OBST = [
  { key: 'wall', parts: () => [P('shape_wall', [0, 0, 0], [8, 1, 1])], face: [0, -0.25, 0, -1] },
  { key: 'wall_x2', parts: () => [P('shape_wall', [0, 0, 0], [8, 2, 2])], face: [0, -0.5, 0, -1] },
  { key: 'curved', parts: () => [P('shape_curved_wall', [0, 0, 0], [2, 1, 2])], face: null },
  { key: 'ring_in', parts: () => [P('shape_ring_wall', [0, 0, 0], [3, 1, 3])], face: [0, 11, 0, -1], inside: true },
  { key: 'ribbon', parts: () => [P('terrain_ribbon', [0, 0, 0], [1, 1, 1], { profile: 'wall', preset: 'custom', width: 1, height: 3, pts: [[-12, 0, 0], [-4, 0, 1.5], [4, 0, -1], [12, 0, 2]], closed: false })], face: [0, -0.5, 0, -1] },
  { key: 'wall_l', parts: () => [P('shape_wall_l', [0, 0, 0], [2, 1, 2])], face: null },
  { key: 'cliff', parts: () => [P('shape_cliff', [0, 0, 0], [5, 1, 2])], face: [0, -3, 0, -1] },
  { key: 'slope60', parts: () => [P('shape_slope60', [0, 0, 2], [10, 2, 2], {}, Math.PI)], face: [0, 0, 0, -1] },
  { key: 'pyramid', parts: () => [P('shape_pyramid', [0, 0, 0], [3, 3, 3])], face: [0, -6, 0, -1] },
  { key: 'block', parts: () => [P('block', [0, 0, 3], [12, 5, 3])], face: [0, 0, 0, -1] },
  { key: 'rock', parts: () => [P('rock', [0, 0, 1.5], [3, 3, 2])], face: [0, -0.5, 0, -1] },
  { key: 'hill', parts: () => [P('shape_hill', [0, 0, 4], [2, 2, 2])], face: [0, -1, 0, -1] },
];
const ANGLES = [0, 35, 60, 78], CAMS = [['behind', 0], ['left', 70], ['right', -70]];

function courses() {
  const out = [];
  for (const o of OBST) for (const s of o.key === 'wall' ? [1, 1.5] : [1]) {
    const level = lvl(o.key, o.parts());
    for (const a of ANGLES) for (const [ck, cy] of CAMS) {
      if (a === 0 && ck !== 'behind' && o.key !== 'wall') continue;
      out.push({ key: `${o.key}${s > 1 ? '@big' : ''}/${a}/${ck}`, o, level, ang: a * DEG, camOff: cy * DEG, heroScale: s });
    }
  }
  return out;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _n = new THREE.Vector3();
// colliders crossed by any lens -> hero segment (axis feet + 0.2 .. head, and +-0.3 m sideways at chest / head)
function occluders(world, lens, p, sc) {
  const set = new Set(), pts = [];
  for (const h of [0.2, 0.6, 1.0, 1.4, 1.75]) pts.push(new THREE.Vector3(p.pos.x, p.pos.y + h * sc, p.pos.z));
  const vx = p.pos.x - lens.x, vz = p.pos.z - lens.z, vl = Math.hypot(vx, vz) || 1;
  for (const h of [0.6, 1.0, 1.6]) for (const s of [-0.3, 0.3]) pts.push(new THREE.Vector3(p.pos.x - (vz / vl) * s * sc, p.pos.y + h * sc, p.pos.z + (vx / vl) * s * sc));
  for (const pt of pts) {
    _d.copy(pt).sub(lens); const L = _d.length(); _d.divideScalar(L);
    let from = 0;
    for (let k = 0; k < 6; k++) {
      const h = world.raycast(_v.copy(lens).addScaledVector(_d, from), _d, L - from - 0.05, undefined, { skipOneWay: true, camera: true });
      if (!h) break; set.add(h.collider); from += h.dist + 0.03;
    }
  }
  return set;
}
// a surface that is certainly not between the lens and the hero: the whole hero (axis feet .. head) is in front of its face
// (the wall he presses into, the slope under him, a cliff beside him), or the hit lies deeper along its view ray than where
// that ray passes the hero (behind him). Anything else near the sight line is fair game for the peephole.
function notBetween(lens, h, n, rd, p, sc) {
  const dF = n.x * (p.pos.x - h.point.x) + n.y * (p.pos.y + 0.05 * sc - h.point.y) + n.z * (p.pos.z - h.point.z), dH = dF + n.y * 1.7 * sc;
  if (Math.min(dF, dH) > 0.1 * sc) return true;
  const w0x = lens.x - p.pos.x, w0y = lens.y - p.pos.y, w0z = lens.z - p.pos.z, dd = rd.x * w0x + rd.y * w0y + rd.z * w0z, den = 1 - rd.y * rd.y;
  const u = Math.min(1.75 * sc, Math.max(0, den > 1e-5 ? (w0y - rd.y * dd) / den : h.point.y - p.pos.y));
  const s = rd.x * (p.pos.x - lens.x) + rd.y * (p.pos.y + u - lens.y) + rd.z * (p.pos.z - lens.z);
  return h.dist > s + 0.1 * sc;
}
const GW = 96, GH = 54;
function badPixels(world, C, fade, occ, p) {
  const sc = p.scale || 1;
  if (fade.k < 0.02) return 0;
  let bad = 0;
  C.updateMatrixWorld();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    _r.set(((i + 0.5) / GW) * 2 - 1, 1 - ((j + 0.5) / GH) * 2, 0.5).unproject(C).sub(C.position).normalize();
    const h = world.raycast(C.position, _r, 120, undefined, { skipOneWay: true, camera: true });
    if (!h) continue;
    _n.copy(h.normal); if (_n.dot(_r) > 0) _n.negate();
    const cov = fade.coverAt(h.point, _n);
    if (cov < 0.95 && !occ.has(h.collider) && notBetween(C.position, h, _n, _r, p, sc)) { bad++; if (DBG && bad < 4) log('  bad', i, j, h.collider.shape, r2(h.point.x), r2(h.point.y), r2(h.point.z), 'n', r2(h.normal.x), r2(h.normal.y), r2(h.normal.z), 'cov', r2(cov)); }
  }
  return (bad / (GW * GH)) * 100;
}

async function run(c) {
  const rs = seedRandom(1); const q = silence(); let w;
  const m = { heroPop: 0, frames: 0, jerk: 0, rotJ: 0, osc: 0, pop: 0, badPx: 0, gateBad: 0, contact: -1, errors: 0, at: '' };
  try {
    const level = structuredClone(c.level);
    w = await makeWorld(level, { scene: false });
    const inp = stubInput(); setInput(w, inp);
    const p = w.ctx.player, cam = w.camera, rig = cam.rig, C = cam.camera, world = w.ctx.world || rig.ctx.world;
    p.iframes = 1e9;
    if (c.heroScale > 1) p.givePowerup?.('grow'); // (scale 1.5: the Grow powerup)
    // start 6 m out from the face, running into it at c.ang off the normal
    let fx = 0, fz = -0.4, nx = 0, nz = -1;
    if (c.o.face) [fx, fz, nx, nz] = c.o.face;
    if (c.o.inside) { const h = world.raycast(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), 40); if (h) fz = h.point.z; } // (round wall: its inner face)
    const run = Math.atan2(-nx, -nz) + c.ang; // world yaw of the run (yaw 0 = +z)
    const dx = Math.sin(run), dz = Math.cos(run);
    let sx = fx - dx * 6, sz = fz - dz * 6;
    if (!c.o.face) { sx = -dx * 9; sz = -dz * 9; } // curved / L: run at the centre
    if (c.o.inside) { sx = -dx * 2; sz = fz - 6 - dz * 2; } // round wall: from inside, toward its far side
    const gy = world.groundAt?.(sx, sz, 30, 60)?.y ?? 0;
    p.teleport ? p.teleport([sx, gy + 0.05, sz], run) : p.pos.set(sx, gy + 0.05, sz); p.vel.set(0, 0, 0); p.yaw = run;
    for (let i = 0; i < 10; i++) w.update(DT);
    rig.yaw = run; cam.snapBehind(); rig.yaw = run + c.camOff;
    for (let i = 0; i < 30; i++) { w.update(DT); }
    const hist = [], dirs = [], dists = [], wantQ = [], occQ = [], feet = []; let popT = -99; let pdist = null, pstep = 0, lastMove = 0;
    for (let f = 0; f < 240; f++) {
      const cy = Number.isFinite(rig.inputYaw) ? rig.inputYaw : rig.yaw, fxx = Math.sin(cy), fzz = Math.cos(cy), rx = -fzz, rz = fxx;
      inp.move.z = dx * fxx + dz * fzz; inp.move.x = dx * rx + dz * rz;
      w.update(DT);
      if (p.dead || p.pos.y < -20) { m.errors++; m.at = 'died'; break; }
      const sp = Math.hypot(p.vel.x, p.vel.z);
      if (m.contact < 0 && f > 10 && ((p.pos.x - fx) * nx + (p.pos.z - fz) * nz < 0.8 * (p.scale || 1) || sp < 3)) m.contact = f;
      if (m.contact < 0 && f > 70) m.contact = f; // a slope / hill: score from here on anyway
      if (m.contact < 0) continue;
      m.frames++;
      const cp = C.position.clone(); C.getWorldDirection(_d); hist.push(cp); dirs.push(_d.clone());
      const fd = cp.distanceTo(rig.follow.focus); dists.push(fd);
      const n = hist.length; let j = 0;
      feet.push(p.pos.clone());
      if (n >= 3 && feet[n - 1].clone().sub(feet[n - 2]).sub(feet[n - 2].clone().sub(feet[n - 3])).length() > 0.3) { m.heroPop++; popT = n; }
      if (n >= 3 && n - popT > 12) {
        j = hist[n - 1].clone().sub(hist[n - 2]).sub(hist[n - 2].clone().sub(hist[n - 3])).length();
        if (j > m.jerk) { m.jerk = j; m.at = `f${f}`; }
        const a1 = dirs[n - 1].angleTo(dirs[n - 2]), a0 = dirs[n - 2].angleTo(dirs[n - 3]);
        const dd = _w.copy(dirs[n - 1]).sub(dirs[n - 2]).sub(_v.copy(dirs[n - 2]).sub(dirs[n - 3])).length(); void a1; void a0;
        m.rotJ = Math.max(m.rotJ, dd / DEG);
      }
      if (pdist != null) {
        const st = fd - pdist; if (n - popT > 12) m.pop = Math.max(m.pop, Math.abs(st));
        if (Math.abs(st) > 0.02) { const s = Math.sign(st); if (lastMove && s !== lastMove) m.osc++; lastMove = s; }
        pstep = st;
      }
      pdist = fd; void pstep;
      // dither on non-occluders (every 4th frame: the grid is 5184 rays)
      {
        const occ = occluders(world, C.position, p, p.scale || 1); if (DBG) log('occ', f, occ.size, [...occ].map((c) => c.owner?.def?.id || c.shape).join(','), 'lens', r2(C.position.x), r2(C.position.y), r2(C.position.z), 'hero', r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), 'k', r2(rig.fade.k));
        wantQ.push(!!(rig.occlusion?.near || rig.occlusion?.most)); occQ.push(occ.size > 0);
        if (f % 4 === 0) m.badPx = Math.max(m.badPx, badPixels(world, C, rig.fade, occ, p));
      }
      if (TRACE) log([c.key, f, 'J', r2(j, 3), p.state, p.grounded ? 'g' : 'a', r2(p.pos.y, 3), r2(p.pos.x), r2(p.pos.z), r2(sp), r2(rig.clipDist), r2(rig.yaw / DEG, 1), r2(rig.pitchEff / DEG, 1), r2(rig.squeeze, 2), r2(rig.lensLift, 2), r2(rig.fade.k, 2), rig.occlusion?.rays, rig.occlusion?.near ? 'N' : '-', rig.occlusion?.most ? 'M' : '-', r2(cp.x), r2(cp.y), r2(cp.z), 'F', r2(rig.follow.focus.x, 3), r2(rig.follow.focus.y, 3), r2(rig.follow.focus.z, 3), r2(p.pos.x, 3), r2(p.pos.z, 3), p.state, r2(rig.align.peekFwd, 3), r2(rig.closeK, 2), 'P', r2(rig.pitch / DEG, 2), r2(rig.align.slope / DEG, 2), r2(rig.align._sl.v / DEG, 1), r2(rig.align.slopeT, 2), p.body?.groundNormal ? r2(p.body.groundNormal.y, 3) : '-', r2(rig.follow.fallPitch / DEG, 2), r2(rig.whiskerPitch / DEG, 2), r2(rig.follow.lineY, 3), 'A', r2(rig.follow.ahead.x, 3), r2(rig.follow.ahead.z, 3), r2(rig.follow._fx.v, 3), r2(p.vel.x, 3), r2(p.vel.z, 3), p.body?.platformVel ? r2(p.body.platformVel.x, 3) : '-'].join(' '));
    }
    // (the rig opens the gate up to 0.15 s early for an occluder the hero is about to pass behind: fine when something
    // really is between within the next 0.25 s)
    for (let i = 0; i < wantQ.length; i++) if (wantQ[i] && !occQ.slice(i, i + 16).some(Boolean)) m.gateBad++;
  } catch (e) { q.errs.push('THROW ' + (e?.stack || e)); }
  finally { try { w?.dispose(); } catch (e) { /* ignore */ } q.restore(); rs(); }
  m.errors += q.errs.length; if (q.errs.length && flag('v')) log(q.errs.slice(0, 3).join('\n'));
  return m;
}

const list = courses().filter((c) => !FILTER || c.key.includes(FILTER));
const rows = [], offenders = [];
const worst = { jerk: 0, rotJ: 0, osc: 0, pop: 0, badPx: 0, gateBad: 0 };
for (const c of list) {
  const r = await run(c);
  const bad = [];
  if (r.errors) bad.push(`errors ${r.errors} ${r.at}`);
  for (const k of Object.keys(LIM)) { worst[k] = Math.max(worst[k], r[k]); if (r[k] > LIM[k]) bad.push(`${k} ${r2(r[k], 3)}`); }
  if (bad.length) offenders.push(`${c.key}: ${bad.join(', ')}`);
  rows.push({ run: c.key, n: r.frames, heroPop: r.heroPop, jerk: r2(r.jerk, 3), rotJ: r2(r.rotJ, 2), osc: r.osc, pop: r2(r.pop, 3), badPx: r2(r.badPx, 2), gateBad: r.gateBad, ok: bad.length ? 'FAIL' : 'ok' });
}
if (flag('v') || offenders.length) log(table(rows));
finish({
  name: 'p1_camera', status: offenders.length ? 'FAIL' : 'PASS',
  summary: `${rows.length - offenders.length}/${rows.length} wall-press runs calm and clean (worst jerk ${r2(worst.jerk, 3)} <= ${LIM.jerk}, rotJ ${r2(worst.rotJ, 2)} <= ${LIM.rotJ}, osc ${worst.osc} <= ${LIM.osc}, pop ${r2(worst.pop, 3)} <= ${LIM.pop}, dither on non-occluders ${r2(worst.badPx, 2)}% <= ${LIM.badPx}%, gate on with nothing between ${worst.gateBad} <= ${LIM.gateBad})`,
  metrics: { runs: rows.length, failing: offenders.length, ...Object.fromEntries(Object.entries(worst).map(([k, v]) => [k, r2(v, 3)])) },
  offenders,
});
