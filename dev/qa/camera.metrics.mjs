// Stream 0D. Camera quality metrics (PLAN3 3.8 / 6) on every showcase, headless (real World + ThirdPersonCamera, 16:9).
// A seeded bot runs, steers, hops and makes manual camera turns (look.dx bursts, like replay.mjs) for --frames (default
// 1200 = 20 s at 60 fps). Per frame (skipping dead / cutscene frames):
//   camIn      camera inside a solid (big non-one-way collider overlaps a 9 cm probe; same probe as dev/A/movement.bot)  target 0
//              (F1: poles / posts thinner than 0.6 m do not count: the lens may graze through one, the rig dissolves it at
//              the lens instead of stepping a lens diameter around it)
//   occluded   ray camera -> hero chest hits a solid before the hero                                              target < 0.5%
//   jerkP95    p95 |d3 yaw / dt3| (rad/s^3) over frames without manual look (PROVISIONAL bound 400 until camera.md tunes it)
//   autoManual frames where yaw moved by itself (|residual| > 0.001 rad after removing look.dx * sens) while manual look
//              is active or within 2.5 s after it (PLAN3 rule 1: manual input always wins)                         target 0
//              (INT-P1: not while an authored shot holds the pose or a maker limit narrows manual look: that yaw is the design)
//   safe       hero chest inside the screen safe rect (|ndc| <= 0.8; framed guard:false shots: on screen, |ndc| <= 0.97) target >= 98%
//   (F1) occluded counts a hit as visible when the rig's occluder dither covers it (rig.fade.covers(collider, point):
//        gate on + the hit lies inside the dithered sight cone) -- the hero is seen through the stipple + silhouette.
//        occRaw = any solid on the line (dithered or not), reported for information. camIgnore colliders (maker-declared
//        see-through: nets, glass, foliage) never count (raycast opts.camera).
//   minDist    smallest lens -> hero chest distance (m, / hero scale)                                               target >= 1.5
//   close      % frames with lens -> chest < 2.5 m (the "zoomed into the back of the head" frames)                   target <= 2%
//   pullStep   largest single-frame inward jump of the lens -> focus distance (m; teleports / respawns excluded)    target <= 0.6
//   lensJump   largest single-frame change of the lens offset from the focus without look input (m, info: orbit + zoom + lift)
//   pullJerk   p99 |d2 dist / dt2| (m/s^2) over frames where the lens moves in                                     target <= 900 (an eased 0.18 s pull-in of a few metres stays well below; steps do not)
// Frames falling into the void (no ground within 60 m below; the camera freezes on purpose) are excluded from all metrics.
// Usage: node dev/qa/camera.metrics.mjs [--json] [filter] [--frames 1200] [--v] [--trace (frames with a lens pull-in step > 0.1 m)]
import path from 'path';
import { engine, showcases, makeWorld, stubInput, setInput, silence, seedRandom, finish, flag, opt, log, table, pct, r2, ROOT, heavySlot } from './lib.mjs';
heavySlot('camera.metrics');
const E = await engine();
const { THREE } = E;
const { MASK } = await import(path.join(ROOT, 'src/core/constants.js'));
const TRACE = flag('trace'), N = +opt('frames', 1200), DT = 1 / 60, SENS = 0.0025, MANUAL_HOLD = 2.5;
const LIM = { camIn: 0, occluded: 0.5, jerkP95: 400, autoManual: 0, safe: 98, minDist: 1.5, close: 2, pullStep: 0.6, pullJerk: 900 };
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _co = { out: [] };

async function measure(sc) {
  const rs = seedRandom(1); const q = silence(); let w;
  const m = { voidF: 0, frames: 0, camIn: 0, occ: 0, occRaw: 0, safe: 0, autoManual: 0, jerks: [], errors: 0, minDist: Infinity, close: 0, pullStep: 0, pullAcc: [], lensJump: 0 };
  let pd = null, pd1 = null, pv = null, ppos = null, poff = null;
  try {
    w = await makeWorld(sc.level, { scene: false });
    const inp = stubInput(); setInput(w, inp);
    const p = w.ctx.player, cam = w.camera; if (!p || !cam) throw new Error('no player/camera');
    p.iframes = 1e9;
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    let jumpT = 99, look = 0, lastManual = -99, prevYaw = null, w1 = null, a1 = null;
    for (let f = 0; f < N; f++) {
      inp.move.z = f % 300 < 270 ? 1 : 0; inp.move.x = Math.sin(f / 50) * 0.35;
      inp.jump.pressed = false;
      if (jumpT > 30 && rnd() < 0.02) { jumpT = 0; inp.jump.pressed = true; }
      inp.jump.held = jumpT < 12; if (jumpT === 12) inp.jump.released = true; jumpT++;
      if (f % 120 === 60) look = (rnd() - 0.5) * 30;
      inp.look.dx = f % 120 >= 60 && f % 120 < 80 ? look : 0; inp.lookActive = !!inp.look.dx;
      const y0 = cam.yaw;
      w.update(DT);
      const t = f * DT;
      if (inp.look.dx) lastManual = t;
      const jumped = ppos && ppos.distanceTo(p.pos) > 2; ppos = (ppos || new THREE.Vector3()).copy(p.pos);
      if (p.dead || w.ctx.cutscene || p.pos.y < -25 || jumped) { if (p.pos.y < -25 && !p.dead) p.respawn?.(); prevYaw = null; pd = pd1 = pv = poff = null; continue; }
      // falling into the void (no ground below, bot walked off the map): the camera deliberately freezes; not scored
      if (!p.grounded && !p.mounted && !p.isSwimming && p.vel.y < -8 && !w.col.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.5, 60, { water: true })) { m.voidF++; prevYaw = null; pd = pd1 = pv = poff = null; continue; }
      m.frames++;
      const cp = cam.camera.position;
      // camera inside solid
      const ins = w.col.overlapCylinder(_v.set(cp.x, cp.y - 0.09, cp.z), 0.09, 0.18, MASK.SOLID, _co).filter((k) => !k.flags?.oneWay && (k.maxX - k.minX > 2.3 || k.maxZ - k.minZ > 2.3 || k.maxY - k.minY > 2.3) && !(k.maxX - k.minX < 0.6 && k.maxZ - k.minZ < 0.6));
      if (ins.length) m.camIn++;
      // occlusion
      const chest = _v.set(p.pos.x, p.pos.y + 1.0 * (p.scale || 1), p.pos.z); _d.copy(chest).sub(cp); const dist = _d.length();
      if (dist > 0.3) {
        const fade = cam.rig?.fade;
        const hr = w.col.raycast(cp, _d, dist, MASK.SOLID, { skipOneWay: true, camera: true }); if (hr && hr.dist < dist - 0.25) m.occRaw++;
        // camera.md 14 / F1: occluders the dither covers do not count (the hero shows through the stipple)
        const cov = !fade ? null : fade.covers ? (c, pt, n) => fade.covers(c, pt, n) : (c) => !!(c.owner && fade.isFaded(c.owner));
        let h = null, from = 0; const _o = cp.clone(), dn = _d.clone().normalize();
        for (let k = 0; k < 6; k++) { const x = w.col.raycast(_o, dn, dist - from, MASK.SOLID, { skipOneWay: true, camera: true }); if (!x || from + x.dist >= dist - 0.25) break; const pt = _o.clone().addScaledVector(dn, x.dist); if (!cov || !cov(x.collider, pt, x.normal)) { h = x; break; } from += x.dist + 0.05; _o.copy(cp).addScaledVector(dn, from); }
        if (h) m.occ++;
      }
      // distances: lens -> chest (min / close) and lens -> focus steps (pull-in jerk)
      const sc = p.scale || 1, dc = dist / sc; m.minDist = Math.min(m.minDist, dc); if (dc < 2.5) m.close++;
      const foc = cam.rig?.follow?.focus || chest, fd = cp.distanceTo(foc);
      // lens jump: per-frame change of the lens offset from the focus (orbit + zoom + lift), frames without look input
      const blend = !!(cam.rig?._cutBlend || cam.rig?.volumes?.out?.pose || cam.rig?.volumes?.out?.poseFrom); // authored / cutscene blends are not pull-ins
      if (blend) pd = pv = poff = null;
      const off = cp.clone().sub(foc); if (poff && !inp.look.dx && t - lastManual > 0.1) m.lensJump = Math.max(m.lensJump, off.distanceTo(poff)); poff = blend ? null : off;
      if (pd != null) { const v = (fd - pd) / DT; if (fd < pd) m.pullStep = Math.max(m.pullStep, pd - fd); if (TRACE && pd - fd > 0.1) { const r = cam.rig; log(`  pull f${f} ${(pd - fd).toFixed(2)} clip ${r.clipDist.toFixed(2)} want ${(r._wantPrev ?? -1).toFixed(2)} wr ${(r._wantRate ?? 0).toFixed(1)} yaw ${(r.yaw * 57.3).toFixed(1)} fc ${r.follow.focus.toArray().map((x) => x.toFixed(2))} lift ${r.lensLift.toFixed(2)} sq ${r.squeeze.toFixed(2)} pitch ${(r.pitchEff * 57.3).toFixed(1)} hero ${p.pos.toArray().map((x) => x.toFixed(1))} ${p.state}`); } if (pv != null && fd < pd - 1e-4) m.pullAcc.push(Math.abs(v - pv) / DT); pv = v; }
      pd = blend ? null : fd;
      // safe rect
      cam.camera.updateMatrixWorld(); const ndc = chest.clone().project(cam.camera);
      // a framed authored shot with guard: false (view kit rooms / top-down, home decorate) frames its zone, not the hero (the rig's
      // guard stands down by design): there the hero must stay ON screen (|ndc| <= 0.97), not in the centre safe rect
      const VO2 = cam.rig?.volumes?.out, framed = !!(VO2?.pose && VO2?.top?.guard === false), lim = framed ? 0.97 : 0.8;
      if (ndc.z < 1 && Math.abs(ndc.x) <= lim && Math.abs(ndc.y) <= lim) m.safe++;
      // auto rotation vs manual
      const dy = wrap(cam.yaw - y0), resid = wrap(dy + inp.look.dx * SENS);
      // PLAN3 rule 1 is about the FREE camera: while an authored shot holds the pose (fixed / rail / side2d / topdown hints keep the
      // rig yaw on the shot; look only offsets the view) or a maker limit narrows manual look (allowManual / level yawRange), the
      // yaw following the shot is the design, not the camera fighting the player
      const rg = cam.rig, VO = rg?.volumes?.out; const authored = !!(VO?.pose || VO?.poseFrom) || (rg?._manualMode && VO && rg._manualMode(VO) !== 'full') || rg?.limits?.yawR != null;
      if (t - lastManual <= MANUAL_HOLD && Math.abs(resid) > 0.001 && !authored) m.autoManual++;
      // jerk (no manual frames)
      if (prevYaw != null) {
        const om = wrap(cam.yaw - prevYaw) / DT;
        if (w1 != null) { const a = (om - w1) / DT; if (a1 != null && !inp.look.dx && t - lastManual > 0.1) m.jerks.push(Math.abs((a - a1) / DT)); a1 = a; }
        w1 = om;
      }
      prevYaw = cam.yaw;
    }
  } catch (e) { q.errs.push('THROW ' + (e?.message || e)); }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); rs(); }
  m.errors = q.errs.length; m.firstError = q.errs[0];
  const F = Math.max(1, m.frames);
  return { voidF: m.voidF, frames: m.frames, camIn: m.camIn, occluded: r2((100 * m.occ) / F, 2), occRaw: r2((100 * m.occRaw) / F, 2), minDist: r2(m.minDist, 2), close: r2((100 * m.close) / F, 2), pullStep: r2(m.pullStep, 2), pullJerk: r2(pct(m.pullAcc, 99), 0), lensJump: r2(m.lensJump, 2), jerkP95: r2(pct(m.jerks, 95), 1), autoManual: m.autoManual, safe: r2((100 * m.safe) / F, 1), errors: m.errors, firstError: m.firstError };
}

const list = await showcases();
const rows = [], offenders = []; const fails = { camIn: 0, occluded: 0, jerkP95: 0, autoManual: 0, safe: 0, minDist: 0, close: 0, pullStep: 0, pullJerk: 0 };
for (const sc of list) {
  const r = await measure(sc);
  const bad = [];
  if (r.camIn > LIM.camIn) bad.push(`camIn ${r.camIn}`);
  if (r.occluded >= LIM.occluded) bad.push(`occluded ${r.occluded}%`);
  if (r.jerkP95 > LIM.jerkP95) bad.push(`jerk p95 ${r.jerkP95}`);
  if (r.autoManual > LIM.autoManual) bad.push(`autoManual ${r.autoManual}`);
  if (r.safe < LIM.safe) bad.push(`safe ${r.safe}%`);
  if (r.minDist < LIM.minDist) bad.push(`minDist ${r.minDist}`);
  if (r.close > LIM.close) bad.push(`close ${r.close}%`);
  if (r.pullStep > LIM.pullStep) bad.push(`pullStep ${r.pullStep}`);
  if (r.pullJerk > LIM.pullJerk) bad.push(`pullJerk ${r.pullJerk}`);
  for (const b of bad) fails[b.split(' ')[0] === 'jerk' ? 'jerkP95' : b.split(' ')[0]]++;
  if (bad.length) offenders.push({ s: `${sc.key}: ${bad.join(', ')}`, w: r.camIn * 10 + r.occluded * 5 + r.autoManual + (100 - r.safe) * 3 });
  rows.push({ showcase: sc.key.slice(0, 44), frames: r.frames, camIn: r.camIn, 'occl%': r.occluded, jerkP95: r.jerkP95, autoManual: r.autoManual, 'safe%': r.safe, occRaw: r.occRaw, minD: r.minDist, 'close%': r.close, pullStep: r.pullStep, pullJerk: r.pullJerk, lensJump: r.lensJump, errs: r.errors, ok: bad.length ? 'FAIL' : 'ok' });
}
log(table(rows));
const tot = (k) => rows.reduce((s, r) => s + (+r[k] || 0), 0);
const failing = offenders.length;
finish({
  name: 'camera.metrics', status: failing ? 'FAIL' : 'PASS',
  summary: `${list.length - failing}/${list.length} showcases meet all camera targets; fails: camIn ${fails.camIn}, occluded ${fails.occluded}, jerk ${fails.jerkP95}, autoManual ${fails.autoManual}, safe ${fails.safe}, minDist ${fails.minDist}, close ${fails.close}, pullStep ${fails.pullStep}, pullJerk ${fails.pullJerk} (levels)`,
  metrics: { showcases: list.length, failing, camInFrames: tot('camIn'), autoManualFrames: tot('autoManual'), meanOccl: r2(tot('occl%') / rows.length, 2), meanSafe: r2(tot('safe%') / rows.length, 1), meanOccRaw: r2(tot('occRaw') / rows.length, 2), minDist: r2(Math.min(...rows.map((r) => r.minD)), 2), meanClose: r2(tot('close%') / rows.length, 2), maxPullStep: r2(Math.max(...rows.map((r) => r.pullStep)), 2), fails },
  offenders: offenders.sort((a, b) => b.w - a.w).map((o) => o.s), notes: ['jerk bound 400 rad/s^3 is provisional'],
});
