// Stream V1-01 (Camera). Run: node dev/qa/v1_camera.test.mjs
// camera.md 14 headless checks: key orbit tap / hold at 30 / 60 / 144 Hz (S14), focus bob on a flat jump chain (S1),
// landing ease (S2), auto yaw never during manual look (S7), cam_volume enter / leave / hysteresis / priority / once /
// channel (S11), control frame hold through a cut (S11), blend continuity, determinism, fps independence, ray budget,
// v3 Input contract (sensitivity / invert applied once, foldKeys), options store, occluder fade.
import * as THREE from 'three';
import { engine, makeWorld, silence, showcases, stubInput, setInput, seedRandom } from './lib.mjs';
const E = await engine(); void E;
const { createOccluderFade } = await import('../../src/gfx/occluderFade.js');
const { resolveCameraSettings } = await import('../../src/play/camera/options.js');
const { smoothDamp, wrap } = await import('../../src/play/camera/springs.js');
let fails = 0, passes = 0;
const ok = (c, name, info = '') => { if (c) passes++; else fails++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const P = (id, type, pos, props = {}, extra = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props, ...extra });
const DEG = Math.PI / 180;
const flat = (extra = [], size = 120) => ({ version: 1, name: 'v1 camera', settings: {}, parts: [P('g', 'block', [0, -1, 0], {}, { scale: [size, 1, size] }), P('s', 'start', [0, 0, 0]), ...extra] });
async function world(level) { const q = silence(); try { const w = await makeWorld(level, { scene: false }); const inp = stubInput(); setInput(w, inp); w.ctx.player.iframes = 1e9; return { w, inp, p: w.ctx.player, cam: w.camera }; } finally { q.restore(); } }
const run = (w, n, dt = 1 / 60, each) => { const q = silence(); try { for (let i = 0; i < n; i++) { each?.(i); w.update(dt); } } finally { q.restore(); } };
const v3input = (inp) => { inp.lookMouse = { dx: 0, dy: 0 }; inp.lookKeys = { x: 0, y: 0, heldX: 0, heldY: 0, yawRate: 0, pitchRate: 0 }; inp.lookPad = { x: 0, y: 0 }; inp.zoomStep = 0; inp.foldKeys = true; return inp; };

console.log('key orbit (S14): ramp 0.9 -> 2.6 rad/s over 0.35 s, 60 ms tap = 6°, same at 30 / 60 / 144 Hz');
for (const hz of [30, 60, 144]) {
  const { w, inp, cam } = await world(flat()); v3input(inp);
  run(w, 30);
  // 1 s hold, measured at release
  let y0 = cam.yaw; const n = Math.round(hz);
  run(w, n, 1 / hz, () => { inp.lookKeys.x = 1; });
  const hold = Math.abs(wrap(cam.yaw - y0));
  ok(Math.abs(hold - 2.2) / 2.2 <= 0.03, `${hz} Hz: 1 s hold turns 2.20 rad ± 3 %`, hold.toFixed(3) + ' rad');
  run(w, Math.round(hz * 0.6), 1 / hz, () => { inp.lookKeys.x = 0; });
  ok(inp.foldKeys === false, `${hz} Hz: camera reads lookKeys itself and turns Input's key fold off`);
  // 60 ms tap
  y0 = cam.yaw; const tapN = Math.max(1, Math.round(0.06 * hz));
  run(w, tapN, 1 / hz, () => { inp.lookKeys.x = -1; });
  run(w, Math.round(hz * 0.5), 1 / hz, () => { inp.lookKeys.x = 0; });
  const tap = Math.abs(wrap(cam.yaw - y0)) / DEG;
  ok(Math.abs(tap - 6) <= 0.5, `${hz} Hz: 60 ms tap nudges 6° ± 0.5°`, tap.toFixed(2) + '°');
}

console.log('v3 Input contract: lookMouse arrives with sensitivity + invert applied; the camera must not apply them again');
{
  const { w, inp, cam } = await world(flat()); v3input(inp);
  cam.rig.settings.sens = 2.5; cam.rig.settings.invertX = true; cam.rig.refreshSettings = () => {}; // would double / flip if re-applied
  run(w, 10);
  const y0 = cam.yaw; run(w, 1, 1 / 60, () => { inp.lookMouse.dx = 40; }); inp.lookMouse.dx = 0;
  ok(Math.abs(wrap(cam.yaw - y0) + 40 * 0.0025) < 1e-6, 'v3: 40 px -> -0.1 rad exactly (no extra sens / invert)', wrap(cam.yaw - y0).toFixed(4));
  const { w: w2, inp: i2, cam: c2 } = await world(flat());
  c2.rig.settings.sens = 2; c2.rig.refreshSettings = () => {};
  run(w2, 10); const y1 = c2.yaw; run(w2, 1, 1 / 60, () => { i2.look.dx = 40; }); i2.look.dx = 0;
  ok(Math.abs(wrap(c2.yaw - y1) + 40 * 0.0025 * 2) < 1e-6, 'legacy input (look only): camera applies its own sensitivity', wrap(c2.yaw - y1).toFixed(4));
  inp.lookPad.x = 1; const y2 = cam.yaw; run(w, 30); inp.lookPad.x = 0;
  ok(Math.abs(wrap(cam.yaw - y2)) > 0.5 * 1100 * 0.0025 * 0.4, 'right stick (lookPad) orbits', wrap(cam.yaw - y2).toFixed(3));
}

console.log('options store (CONTRACTS3 controls/settings)');
{
  const store = new Map(); const ls = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const prev = globalThis.localStorage; globalThis.localStorage = ls;
  try {
    store.set('toybox.controls.v1', JSON.stringify({ opts: { mouseSens: 1.7, keyLook: 1.3, invertY: true, camFollow: 'low' } }));
    const s = resolveCameraSettings({ bindings: null, level: null }, {}, {});
    ok(Math.abs(s.sens - 1.7) < 1e-9 && Math.abs(s.keySens - 1.3) < 1e-9 && s.invertY === true, 'controls opts -> sens / keySens / invertY', JSON.stringify({ sens: s.sens, keySens: s.keySens, invertY: s.invertY, align: s.align }));
    const s2 = resolveCameraSettings({ bindings: { mouseLook: false, sens: {} } }, {}, {});
    ok(s2.align === 'high' || s2.align === 'low', 'Two Hands on Keys scheme defaults follow to High unless the player chose', String(s2.align));
    store.set('toybox.controls.v1', '{broken'); let threw = false; try { resolveCameraSettings({}, {}, {}); } catch (e) { threw = true; }
    ok(!threw, 'corrupt storage never throws');
  } finally { globalThis.localStorage = prev; }
}

console.log('focus bob (S1): 12 full (single) jumps while running on flat ground');
{
  const { w, inp, p, cam } = await world(flat([], 400));
  run(w, 30);
  let lo = Infinity, hi = -Infinity, jumps = 0, f = 0, wasG = true;
  let peak = 0;
  // 75 frames apart: each jump lands and the hero runs ~0.4 s before the next, so the double / triple chain never starts
  run(w, 12 * 75, 1 / 60, () => {
    inp.move.z = 1; inp.jump.pressed = false; inp.jump.released = false;
    if (f % 75 === 5) { inp.jump.pressed = true; jumps++; } inp.jump.held = f % 75 >= 5 && f % 75 < 17; if (f % 75 === 17) inp.jump.released = true; f++;
    if (f > 4) { lo = Math.min(lo, cam.focus.y); hi = Math.max(hi, cam.focus.y); peak = Math.max(peak, p.pos.y); }
    wasG = p.grounded;
  }); void wasG;
  ok(jumps === 12 && peak > 1 && hi - lo <= 0.02, 'focus Y range over 12 full jumps ≤ 0.02 m', `${(hi - lo).toFixed(4)} m, jump apex ${peak.toFixed(2)} m`);
}

console.log('landing ease (S2): step down 3 m');
{
  const lvl = flat([P('hi', 'block', [0, 2, 8], {}, { scale: [6, 1, 30] })], 200);
  lvl.parts.find((x) => x.id === 's').pos = [0, 3, 0];
  const { w, inp, p, cam } = await world(lvl);
  cam.rig.settings.align = 'off'; cam.rig.refreshSettings = () => {}; // walk straight off the edge (no auto-turn into a circle)
  run(w, 60);
  let landT = null, t = 0, settleT = null, y0 = cam.focus.y, yEnd = null, over = 0, dipMin = 0, dipLate = 0; const ys = [];
  run(w, 150, 1 / 60, () => {
    inp.move.x = 1; inp.move.z = 0; t += 1 / 60;
    if (landT === null && p.grounded && p.pos.y < 1) { landT = t; }
    ys.push([t, cam.focus.y - cam.rig.follow.landingDip, p.pos.y]); dipMin = Math.min(dipMin, cam.rig.follow.landingDip);
    if (landT !== null && t - landT > 0.5) dipLate = Math.max(dipLate, Math.abs(cam.rig.follow.landingDip));
  });
  yEnd = ys[ys.length - 1][1];
  const drop = y0 - yEnd;
  for (const [tt, y] of ys) { if (landT !== null && tt >= landT) { if (settleT === null && Math.abs(y - yEnd) <= 0.05 * drop) settleT = tt - landT; over = Math.max(over, (yEnd - y) / drop); } }
  ok(landT !== null && drop > 2, 'hero stepped off and landed 3 m lower', `drop ${drop.toFixed(2)}`);
  ok(settleT !== null && settleT <= 0.45, 'focus within 5 % of the new line ≤ 0.45 s after landing', settleT == null ? 'never' : settleT.toFixed(2) + ' s');
  ok(over <= 0.02, 'landing ease overshoot ≤ 2 % (line + fall lead, without the cosmetic hard-landing dip)', (over * 100).toFixed(2) + ' %');
  ok(dipMin >= -0.121 && dipMin < -0.05 && dipLate < 0.01, 'hard landing (> 14 m/s after a real drop): 0.12 m dip, gone within 0.5 s', dipMin.toFixed(3));
}

console.log('manual look wins (S7): no auto yaw for 2.5 s after a look burst, then follow resumes');
{
  const { w, inp, cam } = await world(flat([], 400));
  cam.rig.settings.align = 'high'; cam.rig.refreshSettings = () => {};
  run(w, 30);
  let bad = 0, f = 0, yPrev = cam.yaw;
  run(w, 30, 1 / 60, () => { inp.look.dx = -20; inp.move.x = 0; inp.move.z = 1; });
  inp.look.dx = 0; yPrev = cam.yaw;
  run(w, Math.round(2.4 * 60), 1 / 60, () => { inp.move.x = 1; inp.move.z = 0.3; if (f++ > 0 && Math.abs(wrap(cam.yaw - yPrev)) > 1e-4) bad++; yPrev = cam.yaw; });
  ok(bad === 0, 'zero auto yaw while manualT < 2.5 s (running sideways)', bad + ' frames');
  const y1 = cam.yaw; run(w, 240, 1 / 60, () => { inp.move.x = 1; inp.move.z = 0.3; });
  ok(Math.abs(wrap(cam.yaw - y1)) > 0.2, 'after the hold, auto-align turns toward the travel direction', wrap(cam.yaw - y1).toFixed(3));
}

console.log('cam_volume (S11)');
{
  const vol = (id, pos, props, scale = [2, 1, 2], yaw = 0) => P(id, 'cam_volume', pos, props, { scale, yaw });
  const lvl = flat([
    vol('v1', [0, 0, 30], { name: 'turn', mode: 'hintYaw', yaw: 90, strength: 1, priority: 1 }),
    vol('v2', [0, 0, 30], { name: 'zoomBig', mode: 'zoom', dist: 18, priority: 3 }, [1, 1, 1]),
    vol('v3', [40, 0, 0], { name: 'reveal', mode: 'zoom', dist: 16, once: true }),
    vol('v4', [-40, 0, 0], { name: 'gate', mode: 'zoom', dist: 16, channel: 'camGate' }),
    vol('v5', [0, 0, -40], { name: 'side', mode: 'side2d', blend: 0, yaw: 90 }),
  ], 300);
  const { w, inp, p, cam } = await world(lvl);
  const ents = Object.fromEntries((w.entities || w.ctx.entities || []).filter((e) => e.isCamVolume).map((e) => [e.name, e]));
  ok(Object.keys(ents).length === 5 && ents.turn.object3D.children.length === 0, 'cam_volume spawns as an invisible entity in play', Object.keys(ents).join(','));
  const tp = (x, y, z) => { p.teleport ? p.teleport(new THREE.Vector3(x, y, z), p.yaw) : p.pos.set(x, y, z); p.vel?.set?.(0, 0, 0); };
  run(w, 10);
  tp(0, 0, 30); run(w, 3);
  ok(ents.turn.inside && ents.zoomBig.inside, 'hero inside both overlapping volumes');
  ok(cam.topHint()?.source === ents.zoomBig, 'higher priority wins the overlap');
  ents.zoomBig.part.props.priority = 1; ents.zoomBig._leave(); ents.zoomBig.inside = false; run(w, 2);
  ok(cam.topHint()?.source === ents.zoomBig, 'equal priority: the smaller volume wins', String(cam.topHint()?.name));
  // hysteresis: 0.3 m outside the edge stays in, 0.7 m outside leaves
  const hx = ents.turn.dims().hx;
  tp(hx + 0.3, 0, 30); run(w, 2); ok(ents.turn.inside, 'still inside 0.3 m past the edge (hysteresis)');
  tp(hx + 0.8, 0, 30); run(w, 2); ok(!ents.turn.inside && !cam.hints().some((h) => h.source === ents.turn), 'left 0.8 m past the edge: hint cleared');
  // hintYaw pulls toward the arrow
  ents.zoomBig.part.props.priority = 0; tp(0, 0, 30); cam.rig.manualT = 99; run(w, 2);
  const want = 90 * DEG, d0 = Math.abs(wrap(cam.yaw - want)); run(w, 180); const d1 = Math.abs(wrap(cam.yaw - want));
  ok(d1 < d0 * 0.5 || d1 < 0.1, 'hintYaw turns the view toward the volume arrow', `${(d0 / DEG).toFixed(0)}° -> ${(d1 / DEG).toFixed(0)}°`);
  // once
  tp(40, 0, 0); run(w, 2); const first = ents.reveal.inside; tp(60, 0, 0); run(w, 2); tp(40, 0, 0); run(w, 2);
  ok(first && !ents.reveal.inside && ents.reveal.spent, 'once: works the first visit only');
  // channel
  tp(-40, 0, 0); run(w, 2); const off = ents.gate.inside; w.ctx.signals.set('camGate', true); run(w, 2); const on = ents.gate.inside; w.ctx.signals.set('camGate', false); run(w, 2);
  ok(!off && on && !ents.gate.inside, 'channel: active only while the channel is on', `${off}/${on}/${ents.gate.inside}`);
  // control frame hold: a cut (side2d, blend 0) while a move key is held keeps the old reference yaw
  tp(0, 0, -56); cam.rig.yaw = 0; cam.rig.manualT = 99; run(w, 30);
  const yBefore = cam.yaw; let maxDev = 0, f = 0, yawJump = 0;
  run(w, 75, 1 / 60, () => { inp.move.z = 1; inp.move.x = 0; if (f++ > 0) maxDev = Math.max(maxDev, Math.abs(wrap(cam.inputYaw - yBefore))); });
  yawJump = Math.abs(wrap(cam.yaw - yBefore));
  ok(ents.side.inside && yawJump > 30 * DEG, 'side2d cut turned the camera', (yawJump / DEG).toFixed(0) + '°');
  ok(maxDev <= 5 * DEG, 'control frame hold: movement keeps the old yaw while the key stays held', (maxDev / DEG).toFixed(1) + '°');
  run(w, 50, 1 / 60, () => { inp.move.z = 0; });
  ok(Math.abs(wrap(cam.inputYaw - cam.yaw)) < 1e-6, 'released: movement uses the new camera yaw');
}

console.log('blend continuity (S11): authored shots blend in and out without whipping the yaw');
{
  const lvl = flat([
    P('vh', 'cam_volume', [0, 0, 20], { mode: 'hintYaw', yaw: 70, strength: 1, blend: 0.8 }, { scale: [2, 1, 1.5] }),
    P('vl', 'cam_volume', [0, 0, 60], { mode: 'lookAt', target: 'tgt', blend: 0.8 }, { scale: [2, 1, 1.5] }),
    P('t', 'block', [30, 0, 64], { name: 'tgt' }),
  ], 300);
  const { w, inp, p, cam } = await world(lvl);
  cam.rig.settings.align = 'off'; cam.rig.refreshSettings = () => {};
  run(w, 20); let maxRate = 0, prev = cam.yaw, turned = 0, inLook = false;
  const look = (w.entities || w.ctx.entities || []).find((e) => e.isCamVolume && e.mode === 'lookAt');
  const step = () => { inp.move.z = 1; inp.move.x = 0; w.update(1 / 60); const d = Math.abs(wrap(cam.yaw - prev)); maxRate = Math.max(maxRate, d * 60); turned += d; prev = cam.yaw; if (look?.inside) inLook = true; };
  const q = silence();
  for (let i = 0; i < 300; i++) step(); // through the hintYaw volume (and out of it: the hero follows the turned view)
  const tpz = (z) => { p.teleport ? p.teleport(new THREE.Vector3(0, 0, z), 0) : p.pos.set(0, 0, z); };
  tpz(48); cam.rig.yaw = 0; w.update(1 / 60); prev = cam.yaw; // a teleport is a declared cut
  for (let i = 0; i < 150; i++) step(); // into the lookAt volume
  q.restore();
  ok(turned > 40 * DEG && inLook, 'the shots actually turned the camera (hintYaw, then lookAt a target)', (turned / DEG).toFixed(0) + '° total');
  ok(maxRate <= 3, 'max yaw rate through every enter / leave blend ≤ 3 rad/s', maxRate.toFixed(2) + ' rad/s');
}

console.log('determinism + fps independence');
{
  const list = await showcases('town'); const lvl = list[0]?.level;
  const pose = async (hz, secs, level) => {
    const rs = seedRandom(3); const { w, inp, cam, p } = await world(level); let f = 0; const n = Math.round(secs * hz);
    run(w, n, 1 / hz, () => { const t = f++ / hz; inp.move.z = 1; inp.move.x = Math.sin(t * 1.3) * 0.8; });
    rs(); const c = cam.camera.position; return { pos: c.clone(), rel: c.clone().sub(p.pos), yaw: cam.yaw, hero: p.pos.clone() };
  };
  const a = await pose(60, 4, lvl), b = await pose(60, 4, lvl);
  ok(a.pos.equals(b.pos) && a.yaw === b.yaw, 'same input twice -> identical camera pose', a.pos.toArray().map((v) => v.toFixed(3)).join(','));
  const s = [await pose(30, 5, flat([], 400)), await pose(60, 5, flat([], 400)), await pose(144, 5, flat([], 400))];
  const dPos = Math.max(s[0].rel.distanceTo(s[1].rel), s[2].rel.distanceTo(s[1].rel)), dYaw = Math.max(Math.abs(wrap(s[0].yaw - s[1].yaw)), Math.abs(wrap(s[2].yaw - s[1].yaw))) / DEG;
  const dHero = Math.max(s[0].hero.distanceTo(s[1].hero), s[2].hero.distanceTo(s[1].hero));
  ok(dPos <= 0.15 && dYaw <= 1.5, 'S6 weave at 30 / 60 / 144 Hz: camera pose (hero-relative) within 0.15 m and 1.5°', `${dPos.toFixed(3)} m, ${dYaw.toFixed(2)}°, hero paths differ ${dHero.toFixed(2)} m`);
  // springs themselves
  const sd = (hz) => { const st = { v: 0 }; let x = 0; for (let i = 0; i < hz; i++) x = smoothDamp(x, 1, st, 0.2, 1 / hz); return x; };
  ok(Math.abs(sd(30) - sd(144)) < 0.01, 'smoothDamp lands at the same place at 30 and 144 Hz', `${sd(30).toFixed(4)} / ${sd(144).toFixed(4)}`);
}

console.log('ray budget (camera.md 10: ≤ 12 rays / frame on average)');
{
  const list = (await showcases('')).slice(0, 6); const rows = [];
  for (const sc of list) {
    const rs = seedRandom(1); const { w, inp, cam } = await world(sc.level); let tot = 0, n = 0, f = 0, ms = 0;
    run(w, 600, 1 / 60, () => { inp.move.z = f % 300 < 270 ? 1 : 0; inp.move.x = Math.sin(f / 50) * 0.35; f++; if (f > 1) { tot += cam.rig.stats.rays; ms += cam.rig.stats.ms; n++; } });
    rs(); rows.push({ name: sc.key || sc.name, avg: tot / n, ms: ms / n });
  }
  const worst = rows.reduce((a, b) => (b.avg > a.avg ? b : a));
  ok(worst.avg <= 12, 'average camera rays per frame ≤ 12 on the first 6 showcases', rows.map((r) => `${String(r.name).split(':')[0]} ${r.avg.toFixed(1)}`).join(', '));
  ok(rows.every((r) => r.ms < 1.5), 'camera update cost per frame (node, all-in)', rows.map((r) => r.ms.toFixed(3) + ' ms').join(', '));
}

console.log('occluder dither (src/gfx/occluderFade.js, F1 shader-level redesign; details in dev/qa/f1_camera.test.mjs)');
{
  const { OCC, installOccluder } = await import('../../src/gfx/occluderFade.js');
  const fade = createOccluderFade();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 1), new THREE.MeshStandardMaterial({ color: 0x88aa66 }));
  const obj = new THREE.Group(); obj.add(mesh); const ent = { object3D: obj, part: { type: 'tree' }, def: { camThin: true } };
  const shared = mesh.material;
  ok(fade.canFade(ent), 'a tree entity can fade');
  fade.setSight(new THREE.Vector3(0, 3, -9), new THREE.Vector3(0, 1, 0), { feetY: 0.1, pixel: 1 });
  for (let i = 0; i < 12; i++) { fade.want(ent); fade.update(1 / 60); }
  ok(fade.isFaded(ent) && fade.k > 0.99 && mesh.material === shared, 'gate fully open within 0.2 s; materials are never cloned or swapped', 'k ' + fade.k.toFixed(2));
  ok(installOccluder(shared) && shared.customProgramCacheKey().includes('occ1') && !installOccluder(shared), 'shared material patched once, own program cache key');
  for (let i = 0; i < 10; i++) fade.update(1 / 60);
  ok(fade.k > 0.99, 'holds for 0.2 s without occlusion before easing out');
  for (let i = 0; i < 40; i++) fade.update(1 / 60);
  ok(fade.k === 0 && OCC.uOccP.value.x === 0 && !fade.isFaded(ent), 'eases out over 0.35 s', String(fade.k));
  fade.dispose();
}

console.log(`\nv1_camera: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
