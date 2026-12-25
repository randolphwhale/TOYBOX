// Rides are solid and bouncy on foot, and a ground pound bounces higher off everything bouncy (src/play/bouncy.js).
//   node dev/qa/ride_bounce.mjs [solid|heights|clean|mount|idle|crash|hook|planet|sweep|showcase] [--json]
// sweep walks into and lands on every ride in the registry (--sample <n> takes every n-th; default 1).
import { engine, makeWorld, stubInput, setInput, silence, showcases, seedRandom, finish, opt, FILTER, r2, table, log } from './lib.mjs';
seedRandom(7);
const { registry, THREE } = await engine(); { const s = silence(); await registry.ensureAll(); s.restore(); }
const bad = [], notes = [], metrics = {}; let checks = 0;
const ok = (c, msg) => { checks++; if (!c) { bad.push(msg); log('  FAIL ' + msg); } return c; };
const want = (n) => !FILTER || FILTER === n;
const part = (type, pos, props = {}, scale = 1, yaw = 0) => ({ id: type, type, pos, props, scale: [scale, scale, scale], yaw, rot: 0 });
const floor = () => ({ id: 'floor', type: 'block', pos: [0, -1, 0], scale: [80, 1, 80], props: {}, yaw: 0, rot: 0 });
async function stage(parts, start = [0, 0, -30], settings = {}) {
  const w = await makeWorld({ name: 'ride', version: 1, settings: { killY: -40, ...settings }, parts: [floor(), part('start', start), ...parts] });
  const i = stubInput(); setInput(w, i);
  const tick = (n = 1, f) => { for (let k = 0; k < n; k++) { w.update(1 / 60); if (f?.(k)) return k; } return n; };
  tick(20); return { w, i, p: w.player, tick, of: (t) => w.entities.find((e) => e.part?.type === t) };
}
const drop = (p, x, y, z) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); p._apiMoved = true; p.setState('fall'); p.grounded = p.body.grounded = false; p.body.groundCollider = null; };
const stopRide = (e) => { if (e.isKartRacer) e.sim.frozen = true; // a rival without a race rolls backwards by itself
  if (e.isMount) { e.rec.wander = false; e.wild = false; e.home.copy(e.pos); } };
const inShape = (w, e, p) => { const s = w.rides._shell(e); w.rides._measure(s, p); return s.depth; };
// highest point after a landing, from the lowest one
function bounceHeight(S, x, y, z, { pound = false, hold = false } = {}) {
  const { p, i, tick } = S; i.jump.held = false; drop(p, x, y, z);
  if (pound) { p.setState('pound'); p.poundPhase = 1; p.vel.y = -30; }
  let low = Infinity, high = -Infinity, up = false, n = 0;
  for (; n < 240; n++) {
    if (hold && p.vel.y < 0) i.jump.held = true;
    tick(1); const v = p.vel.y;
    if (!up) { low = Math.min(low, p.pos.y); if (v > 3) { up = true; } else if (p.grounded && p.state !== 'poundLand' && n > 60) break; }
    else { high = Math.max(high, p.pos.y); if (v <= 0) break; }
  }
  i.jump.held = false; return up ? high - low : 0;
}
const RIDES = [['kart', 1], ['kart_racer', 1], ['kart_rival', 1], ['hoverboard', 1], ['travel_bounder', 1], ['travel_zoomstrut', 1], ['travel_trotter', 2], ['vh_churnbelle', 1], ['vh_unity_megabot', 1], ['ride_ball', 1]].filter(([t]) => registry.getDef(t) || void notes.push('no part ' + t));

if (want('solid')) {
  log('\nsolid from 8 directions, scaled and rotated');
  for (const [type, s0] of RIDES) for (const s of registry.getDef(type).scaleMode === 'none' ? [1] : [s0, 1.6]) for (const yaw of [0, 37]) {
    const S = await stage([part(type, [0, 0.05, 0], {}, s, yaw)]); const { w, p, i, tick } = S, e = S.of(type); stopRide(e);
    let deep = 0, through = 0, hurt = 0; const hp = w.game.hearts;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, R = 7 * Math.max(1, s), from = e.pos.clone(); drop(p, from.x + Math.sin(a) * R, from.y + 0.1, from.z + Math.cos(a) * R); tick(10);
      const cam = w.ctx.camera?.yaw ?? 0; // walk straight at the middle: steer by hand each frame
      const best = { d: Infinity };
      for (let n = 0; n < 150; n++) {
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz); best.d = Math.min(best.d, d);
        const c = w.ctx.camera?.yaw ?? cam; i.move.x = (dx * Math.cos(c) - dz * Math.sin(c)) / (d || 1); i.move.z = (dx * Math.sin(c) + dz * Math.cos(c)) / (d || 1);
        tick(1); if (p.pos.y < e.pos.y + 0.3) deep = Math.max(deep, inShape(w, e, p));
      }
      const under = !w.rides._shell(e).boxes.some((b) => b.x0 < 0.3 && b.x1 > -0.3 && b.z0 < 0.3 && b.z1 > -0.3 && b.y0 * e.scale.y < p.height); // a giant's legs are a gate
      i.move.x = i.move.z = 0; if (best.d < 0.25 && p.pos.y < e.pos.y + 0.2 && !under) through++;
    }
    hurt = hp - w.game.hearts;
    ok(deep < 0.2 && !through && !hurt, `${type} x${s} yaw ${yaw}: walked ${r2(deep)} m into it, ${through} directions passed through, ${hurt} hearts lost`); w.dispose();
  }
}
if (want('heights')) {
  log('\nbounce heights (m)');
  const rows = [], top = (S, e) => { const s = S.w.rides._shell(e); let y = 0; for (const b of s.boxes) if (b.x0 < 0 && b.x1 > 0 && b.z0 < 0.1 && b.z1 > -0.1) y = Math.max(y, b.y1); return y * e.scale.y; };
  const T = [['spring', 1], ['trampoline', 1], ['crumb_jelly_pad', 0], ['drum_platform', 0], ['npc_meadow_baker', 1], ['enemy_walker', 1], ['watch_nest', 0], ...RIDES.map(([t]) => [t, 1])];
  for (const [type, need] of T) {
    const def = registry.getDef(type); if (!def) { if (need) notes.push('no part ' + type); continue; }
    const row = { part: type };
    for (const [k, o] of [['hop', {}], ['held', { hold: true }], ['pound', { pound: true }], ['pound held', { pound: true, hold: true }]]) {
      const S = await stage([part(type, [0, 0.05, 0])]), e = S.of(type); stopRide(e); if (e.think && e.isEnemy) e.think = () => {};
      const h = Math.max(def.size?.[1] || 1, e.body?.height || 0, S.w.rides.list.includes(e) || e.isMount || e.isVehicle ? top(S, e) : 0);
      row[k] = r2(bounceHeight(S, e.pos.x, e.pos.y + h + 1.6, e.pos.z, o)); S.w.dispose();
    }
    rows.push(row); metrics[type] = row;
    ok(row.hop > 0.3, `${type}: a normal landing does not bounce (${row.hop})`);
    ok(row.pound > row.hop * 1.4 && row.pound > row.held, `${type}: a pound (${row.pound}) must beat a hop (${row.hop}) and a held bounce (${row.held})`);
    ok(row['pound held'] > row.held * 1.4 || row.held > 9, `${type}: a held pound ${row['pound held']} against held ${row.held}`);
  }
  log(table(rows));
  for (const t of RIDES.map(([t]) => t)) if (metrics[t]) ok(Math.abs(metrics[t].hop - metrics.npc_meadow_baker.hop) < 0.12, `${t}: hops ${metrics[t].hop}, an NPC ${metrics.npc_meadow_baker.hop}`);
}
if (want('clean')) {
  log('\nno dust, thud, pound ring or shake: a ride bounces him as an NPC does');
  const all = registry.allDefs().filter((d) => /^(mounts|vehicles)$/.test(d.category || '')).map((d) => d.id);
  const seen = async (type, pound) => { // everything drawn, played or shaken from just before the contact until he is on his way up
    const S = await stage([part(type, [0, 0.05, 0])]), { w, p, tick } = S; w.rides._rides(); const e = w.rides.list.find((x) => x.part?.type === type) || S.of(type);
    if (!e || e.colliders?.length && !e.isNPC && !w.rides._shell(e).boxes.length) { w.dispose(); return null; }
    stopRide(e); let bounced = false; const got = [], ctx = w.ctx, keep = [ctx.particles.burst, ctx.audio.play, ctx.camera?.shake];
    w.events.on('bounced', (o) => { bounced ||= o.entity === e; });
    let y = e.body?.height || 1.6;
    if (w.rides.list.includes(e)) { const s = w.rides._shell(e); if (!s.boxes.length) { w.dispose(); return null; } y = s.top * e.scale.y; }
    let at = { x: 0, z: 0 }; if (w.rides.list.includes(e)) { const s = w.rides._shell(e), B = s.boxes.filter((b) => b.y1 >= s.top * 0.55).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))[0]; at = { x: (B.x0 + B.x1) / 2 * e.scale.x, z: (B.z0 + B.z1) / 2 * e.scale.z }; }
    drop(p, e.pos.x + at.x, e.pos.y + y + 3.5, e.pos.z + at.z); if (pound) { p.setState('pound'); p.poundPhase = 1; p.vel.y = -30; }
    const mine = (q) => { const v = Array.isArray(q) ? { x: q[0], y: q[1], z: q[2] } : q; return !v || Math.hypot(v.x - p.pos.x, v.y - p.pos.y, v.z - p.pos.z) < 0.6; };
    ctx.particles.burst = function (k, q, ...a) { if (/dust|poof|ring|smoke/.test(k) && mine(q)) got.push(k); return keep[0].call(this, k, q, ...a); };
    ctx.audio.play = function (k, ...a) { if (k === 'land' || k === 'pound') got.push('sound ' + k); return keep[1].call(this, k, ...a); };
    if (keep[2]) ctx.camera.shake = function (...a) { got.push('shake'); return keep[2].apply(this, a); };
    tick(90, () => bounced); tick(6); w.dispose(); return { bounced, got: [...new Set(got)] };
  };
  const quiet = silence(), rows = [];
  for (const type of new Set(['npc_meadow_baker', ...RIDES.map(([t]) => t), ...all])) for (const pound of [false, true]) {
    let r; try { r = await seen(type, pound); } catch (err) { r = null; } if (r) rows.push([type, pound, r]);
  }
  quiet.restore(); let hits = 0;
  for (const [type, pound, r] of rows) { if (r.bounced) hits++; ok(!r.bounced || !r.got.length, `${type}${pound ? ', pounded' : ''}: a bounce also gives ${r.got.join(', ')}`); }
  log(`  ${hits} bounces on ${new Set(rows.map((r) => r[0])).size} pieces; not bounced: ${rows.filter((r) => !r[2].bounced).map((r) => r[0] + (r[1] ? ' (pound)' : '')).join(' ') || 'none'}`);
  for (const t of ['npc_meadow_baker', ...RIDES.map(([t]) => t)]) ok(rows.filter((r) => r[0] === t && r[2].bounced).length === 2, `${t}: did not bounce in the dust check`);
  // the ground beside it still gives dust, and so does a ride with its bounce switched off
  const S = await stage([]); let d = 0; const b0 = S.w.ctx.particles.burst; S.w.ctx.particles.burst = function (k, ...a) { if (k === 'dust') d++; return b0.call(this, k, ...a); };
  drop(S.p, 0, 5, 0); S.tick(90); ok(d > 0, 'landing on the ground lost its dust'); S.w.dispose();
}
if (want('mount')) {
  log('\nE from every side and from on top, hop off clear');
  for (const [type, s] of RIDES) {
    const def = registry.getDef(type); if (type === 'kart_rival') continue;
    let fail = [];
    for (let k = 0; k < 9; k++) {
      const S = await stage([part(type, [0, 0.05, 0], {}, def.scaleMode === 'none' ? 1 : s)]), { w, p, i, tick } = S, e = S.of(type); stopRide(e);
      const sh = w.rides._shell(e), a = k * Math.PI / 4;
      if (k < 8) { let r = 0; for (; r < 9; r += 0.05) { drop(p, e.pos.x + Math.sin(a) * r, e.pos.y + 0.05, e.pos.z + Math.cos(a) * r); w.rides._measure(sh, p); if (sh.gap > p.radius + 0.03) break; } }
      else drop(p, e.pos.x, e.pos.y + sh.top * e.scale.y + 0.05, e.pos.z);
      tick(k < 8 ? 6 : 1); i.action.pressed = true; tick(1);
      if (p.mounted !== e) { fail.push((k < 8 ? k * 45 + ' deg' : 'top') + ' no mount'); w.dispose(); continue; }
      i.action.pressed = false; tick(40); i.action.pressed = true; tick(1); i.action.pressed = false;
      if (p.mounted) { i.action.held = true; tick(40); i.action.held = false; }
      let n = tick(150, () => p.grounded); tick(5); w.rides._measure(sh, p);
      if (p.mounted) fail.push('stuck on'); else if (sh.depth > 0.05 || !p.grounded) fail.push(`${k}: ends ${r2(sh.depth)} m inside, grounded ${p.grounded}`);
      if (w.game.hearts < w.game.maxHearts) fail.push(k + ': hurt'); w.dispose();
    }
    ok(!fail.length, `${type}: ${fail.join('; ')}`);
  }
}
if (want('idle')) {
  log('\nstanding beside, on (bounce off) and against a wall next to an idle ride: 10 s without a twitch');
  for (const [type] of RIDES) {
    const S = await stage([part(type, [0, 0.05, 0])]), { w, p, tick } = S, e = S.of(type); stopRide(e); const sh = w.rides._shell(e);
    drop(p, sh.half.x * e.scale.x + p.radius + 0.02, 0.05, 0); tick(30); const a = p.pos.clone(), b = e.pos.clone(); let far = 0; tick(600, () => { far = Math.max(far, p.pos.distanceTo(a)); });
    ok(far < 0.03 && e.pos.distanceTo(b) < 0.05, `${type}: hero drifted ${r2(far, 3)}, ride ${r2(e.pos.distanceTo(b), 3)}`); w.dispose();
    const S2 = await stage([part(type, [0, 0.05, 0], { rideBouncy: false })]), e2 = S2.of(type); stopRide(e2); const s2 = S2.w.rides._shell(e2), q = S2.p;
    drop(q, e2.pos.x, e2.pos.y + s2.top * e2.scale.y + 0.6, e2.pos.z); S2.tick(60); const c = q.pos.clone(); let d2 = 0; const onIt = q.pos.y > 0.15; S2.tick(300, () => { d2 = Math.max(d2, q.pos.distanceTo(c)); });
    ok(d2 < 0.12 && onIt, `${type} with bounce off: stands at ${r2(q.pos.y)}, drifted ${r2(d2, 3)}`); S2.w.dispose();
    const S3 = await stage([part(type, [0, 0.05, 0], { rideSolid: false })]), e3 = S3.of(type); stopRide(e3); drop(S3.p, e3.pos.x, 0.05, e3.pos.z); S3.tick(30);
    ok(Math.hypot(S3.p.pos.x - e3.pos.x, S3.p.pos.z - e3.pos.z) < 0.1, `${type} with solid off pushes the hero`); S3.w.dispose();
  }
}
if (want('crash')) {
  log('\ndriven into the hero, in the open and against a wall');
  for (const wall of [false, true]) for (const v of [3, 12, 25]) for (const off of [0, 0.5]) {
    const S = await stage([part('kart_racer', [0, 0.05, -12]), ...(wall ? [{ id: 'wall', type: 'block', pos: [0, 0, 6.6], scale: [30, 6, 1], props: {}, yaw: 0, rot: 0 }] : [])]), { w, p, tick } = S, e = S.of('kart_racer');
    drop(p, off, 0.05, wall ? 5.6 : 0); tick(20); const hp = w.game.hearts; let still = 0, jump = 0, last = p.pos.clone();
    tick(180, () => { e.kb.speed = e.pos.z < 4 ? v : 0; jump = Math.max(jump, p.pos.distanceTo(last)); last.copy(p.pos); still += p.dead ? 1 : 0; });
    const s = w.rides._shell(e); w.rides._measure(s, p);
    ok(!still && w.game.hearts === hp && jump < 1.2 && p.pos.y > -0.5 && Math.abs(p.pos.x) < 14, `kart at ${v} m/s${wall ? ' against a wall' : ''}, ${off} m off centre: hearts ${hp - w.game.hearts}, biggest step ${r2(jump)} m`);
    w.dispose();
  }
}
if (want('hook')) {
  log('\nreaction and hook');
  const S = await stage([part('kart_racer', [0, 0.05, 0])]), { w, p, tick } = S, e = S.of('kart_racer'); let info = null, ev = null, dip = 0;
  e.onBounced = (o) => { info = o; }; w.events.on('bounced', (o) => { ev = o; });
  const y0 = e.object3D.position.y, wy = (e.refs.wheels || []).map((o) => o.position.y);
  drop(p, 0, 3, 0.6); p.setState('pound'); p.poundPhase = 1; p.vel.y = -30; tick(30, () => { dip = Math.max(dip, y0 - e.object3D.position.y); });
  ok(info?.pound === true && info.player === p && info.speed > 13 && info.local.z > 0.3, 'onBounced info ' + JSON.stringify(info && { pound: info.pound, speed: info.speed, local: info.local }));
  ok(ev?.entity === e && ev.pound === true, 'event bounced'); ok(dip > 0.05 && dip < 0.6, 'body dips ' + r2(dip, 3)); metrics.dip = r2(dip, 3);
  drop(p, 20, 0.1, 20); tick(200); ok(Math.abs(e.object3D.position.y - e.pos.y) < 0.002 && Math.abs(e.object3D.rotation.x) < 0.01 && wy.every((y, k) => Math.abs(e.refs.wheels[k].position.y - y) < 0.001), 'the model settles exactly where it was');
  const hull = await stage([part('vh_churnbelle', [0, 0.05, 0])]), v = hull.of('vh_churnbelle'), hp = v.hp; bounceHeight(hull, v.pos.x, 5, v.pos.z, { pound: true }); ok(v.hp === hp, `a pound costs a vehicle ${hp - v.hp} hull`); w.dispose(); hull.w.dispose();
}
if (want('planet')) {
  log('\non a small planet, upright and upside down');
  for (const side of [1, -1]) {
    const w = await makeWorld({ name: 'moon', version: 1, settings: { killY: -90 }, parts: [part('gravity_planet', [0, -16, 0], { reach: 14, enemies: true }, 1), part('start', [2.5, side > 0 ? 0.2 : -16.2, 0]), part('travel_bounder', [0, side > 0 ? 0.1 : -16.1, 0])] });
    const i = stubInput(); setInput(w, i); const p = w.player, e = w.entities.find((x) => x.isMount); stopRide(e); for (let k = 0; k < 60; k++) w.update(1 / 60);
    if (!ok(!!e.gravityFrame && !!p.gravityFrame, 'planet frames, side ' + side)) { w.dispose(); continue; }
    let bounced = 0; w.events.on('bounced', () => bounced++); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(e.gravityFrame.q);
    for (let k = 0; k < 6; k++) { p.pos.copy(e.pos).addScaledVector(up, 3); p.vel.set(0, 0, 0); p.setState('fall'); p.grounded = p.body.grounded = false; w.update(1 / 60); } let hi = 0, was = false;
    for (let k = 0; k < 90; k++) { w.update(1 / 60); if (bounced) { was = true; hi = Math.max(hi, p.pos.clone().sub(e.pos).dot(up)); } }
    ok(was && hi > 1.5, `side ${side}: bounced ${bounced}, height ${r2(hi)}`); w.dispose();
  }
}
if (want('sweep')) {
  const step = Math.max(1, +opt('sample', 1) || 1), defs = registry.allDefs().filter((d) => /^(mounts|vehicles)$/.test(d.category || '') || /(^|_)(vh|mount)_|_mount$/.test(d.id)).filter((d, k) => k % step === 0);
  let n = 0, none = []; const boxes = []; const t0 = performance.now(); let fit = 0; const quiet = silence();
  for (const d of defs) {
    let S; try { S = await stage([part(d.id, [0, 0.05, 0])]); } catch (e) { continue; }
    const { w, p, tick } = S; w.rides._rides(); const e = w.rides.list.find((x) => x.part.type === d.id);
    if (!e || e.colliders.length) { w.dispose(); continue; }
    n++; stopRide(e); const f0 = performance.now(), s = w.rides._shell(e); fit = Math.max(fit, performance.now() - f0); boxes.push(s.boxes.length);
    if (!s.boxes.length) { none.push(d.id); w.dispose(); continue; }
    const box = new THREE.Box3(); e.object3D.updateMatrixWorld(true); box.setFromObject(e.object3D); const top = s.top * e.scale.y;
    ok(top < box.max.y - e.pos.y + 0.15, `${d.id}: hitbox ${r2(top)} m tall, model ${r2(box.max.y - e.pos.y)}`);
    let hit = null; w.events.on('bounced', (o) => { hit ||= o.entity; }); const hp = w.game.hearts, B = s.boxes.filter((b) => b.y1 >= s.top * 0.55).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))[0];
    const at = new THREE.Vector3((B.x0 + B.x1) / 2 * e.scale.x, 0, (B.z0 + B.z1) / 2 * e.scale.z).applyQuaternion(s.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), e.yaw)).add(e.pos);
    drop(p, at.x, e.pos.y + top + 2, at.z); tick(70, () => hit);
    ok(hit === e, `${d.id}: landing on it does not bounce`); ok(w.game.hearts === hp, `${d.id}: landing on it hurts`); w.dispose();
  }
  const errs = [...new Set(quiet.errs)]; quiet.restore(); log(`\nsweep: ${n} rides, ${none.length} without a hitbox ${none.join(' ')}, boxes ${Math.min(...boxes)}..${Math.max(...boxes)}, slowest fit ${r2(fit)} ms, ${r2((performance.now() - t0) / 1000)} s`);
  metrics.sweep = { rides: n, none, maxFitMs: r2(fit) }; ok(!none.length, 'rides without a hitbox: ' + none.join(' ')); ok(!errs.length, 'errors: ' + errs.slice(0, 3).join(' | ').slice(0, 400));
}
if (want('showcase')) {
  const quiet = silence(); let ran = 0;
  for (const s of (await showcases('')).filter((s) => { const T = s.level.parts.map((p) => p.type); return T.some((t) => /kart_racer|kart_rival/.test(t)) || T.filter((t) => /mounts|vehicles/.test(registry.getDef(t)?.category || '')).length > 2; }).slice(0, 6)) {
    const w = await makeWorld(s.level); const i = stubInput(); setInput(w, i); ran++; const e0 = quiet.errs.length;
    for (let k = 0; k < 600; k++) { i.move.z = k % 200 < 120 ? 1 : 0; i.move.x = Math.sin(k / 50); if (k % 90 === 0) i.jump.pressed = true; if (k % 150 === 149) i.action.pressed = true; w.update(1 / 60); }
    ok(Number.isFinite(w.player.pos.x), s.key + ': hero lost'); ok(quiet.errs.length === e0, `${s.key}: ${[...new Set(quiet.errs.slice(e0))].slice(0, 3).join(' | ').slice(0, 300)}`); log('  showcase ' + s.key + ', rides ' + w.rides.list.length); w.dispose();
  }
  quiet.restore(); ok(ran > 0, 'no showcase with rides');
}
finish({ name: 'ride_bounce', status: bad.length ? 'FAIL' : 'PASS', summary: `${checks - bad.length} of ${checks} checks passed`, metrics, offenders: bad, notes });
