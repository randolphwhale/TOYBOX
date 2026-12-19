// F3 (Aiming) in the real build. Plays a small aim range (wall 12 m away with a target dummy, a near pillar) at 1280x720:
//   - the HUD crosshair's centre is exactly the canvas centre (CSS px) at devicePixelRatio 1 and 2 and with the canvas
//     offset / letterboxed inside the page (the #app container shrunk), and the aim service's camera ray goes through it;
//   - a bow / blaster shot fired with RMB held lands on the crosshair point (pixel error of the impact vs the crosshair);
//   - the crosshair turns hot over the dummy and a hit marker flashes when the shot connects;
//   - the blocked ring appears when a post stands between the muzzle and the crosshair target;
//   - flying an armed craft, the gun reticle sits where the craft's shots converge.
// Screenshots go to --out (default /tmp/f3/shots): look at them.
// Usage: node dev/qa/f3_aim.browser.mjs [--dist /tmp/f3/dist] [--out dir] [--build] [--json]
import fs from 'fs';
import path from 'path';
import { openApp, opt, sleep, finish, log, ensureDist } from './lib.mjs';

const dist = ensureDist({ rebuild: process.argv.includes('--build') || !fs.existsSync(path.join(opt('dist', '/tmp/f3/dist'), 'index.html')) });
const out = opt('out', '/tmp/f3/shots'); fs.mkdirSync(out, { recursive: true });
let pass = 0, fail = 0; const offenders = [], metrics = {};
const ok = (c, m) => { if (c) { pass++; log('  PASS ' + m); } else { fail++; offenders.push(m); log('  FAIL ' + m); } };
const part = (id, type, pos, o = {}) => ({ id, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
const LEVEL = { version: 1, name: 'F3 Aim Range', settings: { sky: 'day', killY: -40, timeLimit: 0 }, parts: [
  part('g', 'ground_slab', [0, 0, 8], { scale: [6, 1, 6] }),
  part('s', 'start', [0, 1, -2], { yaw: 0 }),
  part('wall', 'block', [0, 1, 12.5], { scale: [30, 8, 1] }),
  part('dummy', 'tinker_dummy', [2.5, 1, 9]),
  part('pillar', 'pillar', [-1.6, 1, 0.2]),
  part('lowwall', 'block', [1.75, 1, 0.6], { scale: [0.25, 2, 0.25] }), // thin post on the gun-hand side: the lens (left shoulder) sees past it, the muzzle does not
] };

// in-page helpers
const PAGE = {
  crosshair: () => {
    const ret = document.querySelector('.hx-reticle'), cv = app.renderer.domElement, ui = document.querySelector('.hud');
    const r = ret.getBoundingClientRect(), c = cv.getBoundingClientRect();
    return { show: ret.classList.contains('show'), hot: ret.classList.contains('hot'), rx: r.left + r.width / 2, ry: r.top + r.height / 2, cx: c.left + c.width / 2, cy: c.top + c.height / 2, dpr: devicePixelRatio, cw: cv.width, ch: cv.height, cssW: c.width, cssH: c.height, uiLeft: ui?.getBoundingClientRect().left };
  },
  // screen px (page coords) of a world point with the live camera
  screenOf: (p) => { const cam = app.world.ctx.camera.camera; const v = p.clone().project(cam); const c = app.renderer.domElement.getBoundingClientRect(); return { x: c.left + (v.x + 1) / 2 * c.width, y: c.top + (1 - v.y) / 2 * c.height }; },
};

async function setup(A) {
  const { pg } = A;
  await pg.evaluate((lvl) => { app.enterPlay({ level: lvl }); }, LEVEL);
  await sleep(1800);
  await pg.evaluate(() => { const c = app.world.ctx; c.equipment.give('base_slingshot'); c.equipment.give('base_toy_blaster'); c.player.invincible = true; app.world.input.testPointerLock = true; document.querySelectorAll('.hud-controls').forEach((e) => (e.style.display = 'none')); });
  await sleep(300);
}
async function aimAt(pg, target, side) {
  // hold RMB, steer the camera so the crosshair lands on `target` (a world point), settle
  await pg.evaluate(() => app.world.input.simulateMouse(2, true));
  for (let k = 0; k < 8; k++) {
    await pg.evaluate((t, s) => {
      const c = app.world.ctx, cam = c.camera.camera, T = cam.position.clone().set(t[0], t[1], t[2]);
      const o = cam.getWorldPosition(cam.position.clone()), d = cam.getWorldDirection(cam.position.clone()), w = T.sub(o);
      c.camera.yaw += Math.atan2(w.x, w.z) - Math.atan2(d.x, d.z);
      c.camera.pitch -= Math.atan2(w.y, Math.hypot(w.x, w.z)) - Math.atan2(d.y, Math.hypot(d.x, d.z));
      if (s && c.camera.rig) c.camera.rig.sideSign = s;
    }, target, side || 0);
    await sleep(140);
  }
  await sleep(250);
}
async function fireAndTrack(pg) {
  return pg.evaluate(async () => {
    const c = app.world.ctx, tr = c.aim.trace(); const P = tr.point.clone();
    const before = new Set(c.entities);
    const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); }; // SwiftShader frames are slow: wait in frames
    app.world.input.simulateMouse(0, true); await frames(2); app.world.input.simulateMouse(0, false); await frames(1);
    const shots = c.entities.filter((e) => e.isProjectile && !before.has(e));
    let best = Infinity, at = null; const t0 = performance.now(), g0 = c.time; // bounded by GAME time (SwiftShader frames are slow)
    while (performance.now() - t0 < 30000 && c.time - g0 < 3 && shots.some((s) => s.alive !== false && !s._done && !(s.stuckT > 0))) {
      for (const s of shots) { const q = s.center(); const d = q.distanceTo(P); if (d < best) { best = d; at = q.clone(); } }
      await new Promise((r) => requestAnimationFrame(r));
    }
    for (const s of shots) { const q = s.center(); const d = q.distanceTo(P); if (d < best) { best = d; at = q.clone(); } }
    const sP = (p) => { const cam = c.camera.camera; const v = p.clone().project(cam); const cr = app.renderer.domElement.getBoundingClientRect(); return { x: cr.left + (v.x + 1) / 2 * cr.width, y: cr.top + (1 - v.y) / 2 * cr.height }; };
    const a = at ? sP(at) : null, p = sP(P);
    const fin = shots.map((s) => s.rec.id + '@' + s.center().toArray().map((v) => v.toFixed(2)).join(',')).join(' ');
    return { fin, P: P.toArray().map((v) => v.toFixed(2)).join(','), n: shots.length, miss: best - (shots[0]?.rec?.radius ?? 0), px: a ? Math.hypot(a.x - p.x, a.y - p.y) : NaN, hitAt: c.aim.service?.hitAt, hitKind: c.aim.service?.hitKind, entity: !!tr.entity };
  });
}

async function scenario(o) {
  const tag = o.tag; log('-- ' + tag);
  const A = await openApp(dist, { width: o.w || 1280, height: o.h || 720 }); const { pg } = A;
  try {
    if (o.dpr) await pg.setViewport({ width: o.w || 1280, height: o.h || 720, deviceScaleFactor: o.dpr });
    if (o.box) await pg.evaluate((b) => { const el = document.getElementById('app'); Object.assign(el.style, b); app.resize(); }, o.box);
    await setup(A);
    // 1. crosshair at the wall, between dummy and pillar
    await aimAt(pg, [0.6, 2.4, 12]);
    const ch = await pg.evaluate(PAGE.crosshair);
    const err = Math.hypot(ch.rx - ch.cx, ch.ry - ch.cy);
    metrics[`${tag}_crosshairErrPx`] = +err.toFixed(2);
    ok(ch.show, `${tag} crosshair shown while RMB held`);
    ok(err < 0.75, `${tag} crosshair centre = canvas centre (err ${err.toFixed(2)} px, dpr ${ch.dpr}, canvas ${ch.cw}x${ch.ch} device px for ${ch.cssW}x${ch.cssH} css)`);
    // the aim service's camera ray passes through the crosshair: project its point
    const rayPx = await pg.evaluate(() => { const c = app.world.ctx, tr = c.aim.trace(); const cam = c.camera.camera; const v = tr.point.clone().project(cam); const cr = app.renderer.domElement.getBoundingClientRect(); return { x: cr.left + (v.x + 1) / 2 * cr.width, y: cr.top + (1 - v.y) / 2 * cr.height }; });
    const rErr = Math.hypot(rayPx.x - ch.rx, rayPx.y - ch.ry); metrics[`${tag}_rayErrPx`] = +rErr.toFixed(2);
    ok(rErr < 1.0, `${tag} aim target projects onto the crosshair (err ${rErr.toFixed(2)} px)`);
    await pg.screenshot({ path: path.join(out, `${tag}_01_aim_wall.png`) });
    // 2. fire the blaster at the wall
    await pg.evaluate(() => { const c = app.world.ctx; c.equipment.select(c.equipment.list.indexOf('base_toy_blaster')); });
    await sleep(200);
    const s1 = await fireAndTrack(pg);
    metrics[`${tag}_blasterPx`] = +s1.px.toFixed(1);
    ok(s1.n > 0 && s1.px < 6, `${tag} blaster shot lands on the crosshair (${s1.px.toFixed(1)} px, ${Math.max(0, s1.miss).toFixed(2)} m; P ${s1.P}; ${s1.fin})`);
    // 3. slingshot (arcing) at the dummy: hot reticle + hit marker
    await pg.evaluate(() => { const c = app.world.ctx; c.equipment.select(c.equipment.list.indexOf('base_slingshot')); });
    await aimAt(pg, [2.5, 2.0, 9]);
    const hot = await pg.evaluate(PAGE.crosshair);
    ok(hot.hot, `${tag} crosshair turns hot over the dummy`);
    await pg.screenshot({ path: path.join(out, `${tag}_02_aim_dummy_hot.png`) });
    const s2 = await fireAndTrack(pg);
    metrics[`${tag}_slingPx`] = +s2.px.toFixed(1);
    ok(s2.n > 0 && (s2.px < 8 || s2.hitKind), `${tag} arcing slingshot pebble reaches the crosshair / dummy (${s2.px.toFixed(1)} px)`);
    const marker = await pg.evaluate(() => document.querySelector('.hx-hitmark')?.classList.contains('show'));
    ok(!!s2.hitKind && marker, `${tag} hit marker flashed (${s2.hitKind})`);
    await pg.screenshot({ path: path.join(out, `${tag}_03_after_hit.png`) });
    // 4. blocked ring: sweep the crosshair along the wall behind the near pillar until the muzzle line runs into the pillar
    let blk = null;
    // candidates: wall points the lens sees but the live muzzle cannot reach (robust to the small turn of the hero)
    const cands = await pg.evaluate(() => {
      const c = app.world.ctx, S = c.aim, cam = c.camera.camera, W = c.world;
      const M = S.muzzle(cam.position.clone()), O = cam.getWorldPosition(cam.position.clone()), res = [];
      const hit = (a, b) => { const d = b.clone().sub(a), L = d.length(); d.divideScalar(L); const h = W.raycast(a, d, L - 0.3, 1); return h && h.dist < L - 0.8 ? h : null; };
      for (let x = -4; x <= 9; x += 0.5) for (let y = 1.1; y <= 3.6; y += 0.25) {
        const T = M.clone().set(x, y, 12); if (hit(O, T)) continue;
        let n = 0; for (const [dx, dy] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.15], [0, -0.15]]) if (hit(M.clone().add(M.clone().set(dx, dy, 0)), T)) n++;
        if (n === 5) res.push([x, y, 12]);
      }
      return res.sort((a, b) => Math.abs(a[0] - 3) - Math.abs(b[0] - 3)).slice(0, 6);
    });
    log(`  (blocked candidates: ${JSON.stringify(cands)})`);
    for (const t of cands) {
      await aimAt(pg, t);
      blk = await pg.evaluate(() => { const el = document.querySelector('.hx-aimblock'); const rt = app.world.ctx.aim.reticle(); return { show: el.classList.contains('show'), b: rt.blocked, left: el.style.left, top: el.style.top }; });
      if (blk.b) break;
    }
    metrics[`${tag}_blockedFound`] = !!blk?.b; metrics[`${tag}_blockedCands`] = cands.length;
    ok(!!blk?.b && blk.show, `${tag} blocked ring shown when the muzzle line hits the post first (${blk?.b ? 'at ' + blk.left + ',' + blk.top : 'no blocking pose found'})`);
    await pg.screenshot({ path: path.join(out, `${tag}_04_blocked.png`) });
    await pg.evaluate(() => app.world.input.simulateMouse(2, false));
  } catch (e) { ok(false, `${tag} threw ${e.message}`); }
  const errs = A.errors.filter((e) => !/favicon|404/.test(e));
  ok(errs.length === 0, `${tag} no page errors ${errs.slice(0, 3).join(' | ')}`);
  await A.close();
}

async function flight() {
  const tag = 'flight'; log('-- ' + tag);
  const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
  try {
    const lvl = structuredClone(LEVEL); lvl.parts = lvl.parts.filter((p) => p.id !== 'pillar' && p.id !== 'dummy' && p.id !== 'lowwall'); lvl.parts.push(part('craft', 'travel_comet_dart', [0, 1, 0]));
    lvl.parts.find((p) => p.id === 'wall').pos = [0, 1, 40.5]; lvl.parts.find((p) => p.id === 'wall').scale = [60, 30, 1];
    await pg.evaluate((l) => app.enterPlay({ level: l }), lvl); await sleep(1800);
    await pg.evaluate(() => { const c = app.world.ctx; const cr = c.entities.find((e) => e.isCraft); c.player.mount(cr); document.querySelectorAll('.hud-controls').forEach((e) => (e.style.display = 'none')); });
    await sleep(1200);
    const r = await pg.evaluate(async () => {
      const c = app.world.ctx, cr = c.entities.find((e) => e.isCraft); cr.parked = true;
      for (let i = 0; i < 30; i++) { cr.pos.set(0, 1.02, 0); cr.yaw = 0; cr.pitch = 0; await new Promise((r) => requestAnimationFrame(r)); }
      const ret = document.querySelector('.hx-reticle'); const cam = c.camera.camera, cv = app.renderer.domElement.getBoundingClientRect();
      const C = c.aim.craftConverge(cr); // where the guns converge (the nose ray meets the wall)
      const sp = (q) => { const v = q.clone().project(cam); return { x: cv.left + (v.x + 1) / 2 * cv.width, y: cv.top + (1 - v.y) / 2 * cv.height }; };
      await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r));
      const b = ret.getBoundingClientRect(), pc = sp(C);
      const retErr = Math.hypot(b.left + b.width / 2 - pc.x, b.top + b.height / 2 - pc.y); // reticle drawn at C's projection (same frame)
      const before = new Set(c.entities); cr.fireCd = 0; app.world.input.simulateMouse(0, true);
      for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r)); app.world.input.simulateMouse(0, false);
      const shots = c.entities.filter((e) => e.isProjectile && !before.has(e));
      const t0 = performance.now(), g0 = c.time; while (performance.now() - t0 < 30000 && c.time - g0 < 3 && shots.some((s) => s.alive !== false && !s._done)) await new Promise((r) => requestAnimationFrame(r));
      const px = shots.map((s) => { const q = s.center(); return q.distanceTo(C) - s.rec.radius; }); // metres from the convergence point
      return { show: ret.classList.contains('show'), flight: ret.classList.contains('flight'), n: shots.length, px, retErr, mounted: c.player.mounted === cr, off: Math.hypot(b.left + b.width / 2 - (cv.left + cv.width / 2), b.top + b.height / 2 - (cv.top + cv.height / 2)) };
    });
    await pg.screenshot({ path: path.join(out, `flight_01_reticle.png`) });
    metrics.flight_impactM = r.px.map((v) => +v.toFixed(2)); metrics.flight_reticleErrPx = +r.retErr.toFixed(2);
    ok(r.show && r.flight && r.retErr < 1, `flight gun reticle drawn at the guns' convergence point (err ${r.retErr.toFixed(2)} px; ${r.off.toFixed(0)} px from the screen centre)`);
    ok(r.n > 0 && r.px.length && r.px.every((v) => v < 0.3), `flight shots hit the convergence point under the reticle (${r.px.map((v) => Math.max(0, v).toFixed(2)).join(', ')} m; ${r.n} shots)`);
  } catch (e) { ok(false, `flight threw ${e.message}`); }
  await A.close();
}

if (!process.argv.includes('--flight-only')) await scenario({ tag: 'dpr1' });
if (!process.argv.includes('--flight-only') && !process.argv.includes('--dpr1-only')) await scenario({ tag: 'dpr2', dpr: 2 });
if (!process.argv.includes('--flight-only') && !process.argv.includes('--dpr1-only')) await scenario({ tag: 'letterbox', box: { left: '160px', right: '160px', top: '40px', bottom: '40px' } });
if (!process.argv.includes('--dpr1-only')) await flight();
finish({ name: 'f3_aim.browser', status: fail ? 'FAIL' : 'PASS', summary: `${pass}/${pass + fail} checks pass`, metrics, offenders });
