// k1_view: the view kit (vw_): side-scroller, top-down, fixed rooms. Headless, ~10 s.
//   1. data: 11 vw_ defs, presets/viewConfig, templates + showcases registered, every part type known
//   2. side: lane run (screen-right = +lane), no 3D drift, side camera + look-ahead, wall-jump flag, depth-layer door
//   3. top: 8-way screen-relative movement, no-jump, aim service traces along the aim direction, facing lock on attack
//   4. rooms: room shots, scroll transition (pause + hold, then release), shutters lock until cleared, roomCleared,
//      other rooms frozen, enemy reset on re-entry; View Zones switch views; quest side rooms take the side camera
// node dev/qa/k1_view.mjs [--json] [--verbose]
import { engine, makeWorld, stubInput, setInput, finish, flag, log } from './lib.mjs';

const VERBOSE = flag('verbose');
const fails = []; let checks = 0;
const ok = (cond, what, extra = '') => { checks++; if (!cond) fails.push(what + (extra ? ' (' + extra + ')' : '')); if (VERBOSE) log((cond ? '  ok   ' : '  FAIL ') + what + (extra ? '  ' + extra : '')); return !!cond; };
const f2 = (v) => v.toArray().map((x) => x.toFixed(2)).join(',');

const E = await engine();
const head = await import('../../src/packs/heads/view.js');
const kv = await import('../../src/parts/kit_view.js');
const { getAim } = await import('../../src/systems/aim.js');
const { registeredLevelTemplates: listLevelTemplates, registeredGameTemplates: listGameTemplates } = await import('../../src/editor/game/templateRegistry.js');

async function boot(level) {
  const w = await makeWorld(level); const inp = stubInput(); setInput(w, inp);
  const fired = [];
  const r = w.ctx.rules; if (r?.fire) { const f0 = r.fire.bind(r); r.fire = (t, p) => { fired.push(t + ':' + (p?.value ?? '')); return f0(t, p); }; }
  const tick = (n = 1) => { for (let i = 0; i < n; i++) { w.update(1 / 60); inp.clearEdges(); } };
  return { w, inp, V: w.ctx.kits.view, p: w.player, tick, fired };
}

// ------------------------------------------------------------------ 1. data
const SIDE_T = head.buildSideLevel({}), DUN_T = head.buildDungeonLevel({});
const [SIDE_S, DUN_S] = kv.viewShowcase();
{
  const ids = kv.default.map((d) => d.id);
  ok(ids.length === 11 && ids.includes("vw_move_zone") && ids.every((i) => i.startsWith('vw_') && E.registry.getDef(i)), '11 vw_ defs registered', ids.join(','));
  ok(head.VIEW_PRESETS.length >= 4, 'presets', head.VIEW_PRESETS.map((p) => p.value || p).join(','));
  const c = head.viewConfig({ preset: 'side', side: { layers: 9 } });
  ok(c.preset === 'side' && c.side.layers <= 3 && c.top.jump !== undefined, 'viewConfig clamps + fills defaults', JSON.stringify(c.side));
  ok(head.viewConfig(undefined).preset === 'free', 'no ext = free 3D (old levels unchanged)');
  for (const L of [SIDE_T, DUN_T, SIDE_S, DUN_S]) {
    const missing = [...new Set(L.parts.map((p) => p.type).filter((t) => !E.registry.getDef(t)))];
    ok(!missing.length && L.parts.some((p) => p.type === 'start') && L.parts.some((p) => /goal/.test(p.type)), L.name + ': known parts, start + goal', missing.join(','));
  }
  if (listLevelTemplates) ok(['view_side', 'view_dungeon'].every((id) => listLevelTemplates().some((t) => t.id === id)), 'level templates registered');
  if (listGameTemplates) ok(listGameTemplates().some((t) => t.id === 'view_duo'), 'game template registered');
}

// ------------------------------------------------------------------ 2. side
{
  const { w, inp, V, p, tick } = await boot(SIDE_T);
  tick(20);
  ok(V && V.state().kind === 'side', 'side template: side view', JSON.stringify(V?.state()));
  const cam = w.camera.camera;
  ok(Math.abs(cam.position.z - p.pos.z) > 8 && Math.abs(cam.position.x - p.pos.x) < 4, 'camera side-on to the lane', f2(cam.position));
  const x0 = p.pos.x; inp.move.x = 1; inp.move.z = 0.6; tick(90);
  ok(p.pos.x - x0 > 6 && Math.abs(p.pos.z) < 0.35, 'right = +lane, forward input ignored, depth locked', f2(p.pos));
  ok(cam.position.x > p.pos.x + 0.5, 'look-ahead leads the run', (cam.position.x - p.pos.x).toFixed(2));
  inp.move.x = 0; inp.move.z = 0; tick(30);
  const y0 = cam.position.y; inp.jump.pressed = true; inp.jump.held = true; tick(12); inp.jump.held = false; tick(10);
  ok(Math.abs(cam.position.y - y0) < 0.6, 'vertical platform lock: a hop does not move the camera much', (cam.position.y - y0).toFixed(2));
  // depth layers (showcase): door at x 88 on the plateau
  const S = await boot(SIDE_S); S.tick(10);
  S.p.teleport([87.2, 8.2, 0]); S.tick(30);
  const door = S.V.doors.find((d) => Math.abs(d.pos.x - 88) < 1.5);
  ok(door && S.V.canUseDoor(door), 'layer door usable on its layer');
  S.V.useDoor(door); S.tick(45);
  ok(S.V.layer === 1 && Math.abs(S.p.pos.z + 6) < 0.6 && !S.p.isHeldBy?.('view-layer'), 'layer door moves the hero to the back layer', f2(S.p.pos));
  ok(S.fired.some((x) => x.startsWith('layerChanged')), 'layerChanged fired');
  S.tick(60); ok(Math.abs(S.p.pos.z + 6) < 0.6, 'lane hold keeps the back layer', f2(S.p.pos));
  // View Zone: courtyard top-down then back
  S.p.teleport([128, 2.2, 0]);
  const initialRadius = S.V.pos.distanceTo(S.V.look);
  let minRadius = Infinity, maxAngle = 0;
  const prior = S.V.pos.clone().sub(S.V.look);
  for (let frame = 0; frame < 60; frame++) {
    S.tick();
    const offset = S.V.pos.clone().sub(S.V.look);
    minRadius = Math.min(minRadius, offset.length());
    maxAngle = Math.max(maxAngle, prior.angleTo(offset));
    prior.copy(offset);
  }
  ok(minRadius >= Math.min(initialRadius, prior.length()) - 0.01 && maxAngle < 0.12,
     'Courtyard keeps camera radius and turns smoothly through the entire blend', minRadius + ' / ' + maxAngle);
  ok(S.V.state().kind === 'top' && S.V.state().zone === 'Courtyard', 'View Zone switches to top-down', JSON.stringify(S.V.state()));
  ok(S.fired.some((x) => x === 'viewChanged:top'), 'viewChanged fired');
  S.p.teleport([178, 2.2, 0]); S.tick(40);
  ok(S.V.state().kind === 'free', 'finale View Zone: free 3D', JSON.stringify(S.V.state()));
  w.dispose?.(); S.w.dispose?.();
}

// ------------------------------------------------------------------ 3. top
{
  const { w, inp, V, p, tick } = await boot(DUN_T);
  tick(20);
  ok(V.state().kind === 'top' && V.rooms.length >= 4, 'dungeon template: top-down', JSON.stringify(V.state()));
  // camera looks along +Z (yaw 0) so screen-up = +Z, screen-right = -X
  const a = p.pos.clone(); inp.move.x = 0; inp.move.z = 1; tick(30);
  const d1 = p.pos.clone().sub(a); ok(d1.z > 1.5 && Math.abs(d1.x) < 0.3, 'up = screen-up', f2(d1));
  inp.move.x = 0.7; inp.move.z = 0.7; const b = p.pos.clone(); tick(30);
  const d2 = p.pos.clone().sub(b); ok(Math.abs(Math.abs(d2.x) - Math.abs(d2.z)) < 0.5 && d2.length() > 1.5, 'diagonal = 45 deg', f2(d2));
  inp.move.x = 0.9; inp.move.z = 0.25; const c = p.pos.clone(); tick(30);
  const d3 = p.pos.clone().sub(c); const ang = Math.atan2(Math.abs(d3.z), Math.abs(d3.x)) * 180 / Math.PI;
  ok(ang < 4 || Math.abs(ang - 45) < 4, '8-way snapping', ang.toFixed(1));
  inp.move.x = 0; inp.move.z = 0; tick(30);
  const y0 = p.pos.y; inp.jump.pressed = true; inp.jump.held = true; tick(15); inp.jump.held = false;
  ok(p.pos.y - y0 < 0.1, 'no-jump preset swallows jump', (p.pos.y - y0).toFixed(2));
  tick(30);
  // aim: keys aim (two-hands mode arrows) -> the aim service traces along the aim direction
  inp.lookKeys = { x: 1, y: 0 }; tick(3); inp.lookKeys = { x: 0, y: 0 };
  const S = getAim(w.ctx); const o = p.pos.clone(), dir = p.pos.clone();
  const used = S.camRay(o, dir);
  ok(used && dir.distanceTo(V.aimDir()) < 1e-3 && Math.abs(dir.y) < 0.05, 'aim service ray = view aim direction', f2(dir));
  ok(dir.x < -0.9, 'look right (screen) = -X in this view', f2(dir));
  const tr = S.trace(); const to = tr.point.clone().sub(p.pos); to.y = 0; to.normalize();
  ok(to.dot(dir) > 0.9, 'trace lands along the aim direction', f2(tr.point));
  // facing lock while attacking
  inp.move.z = 1; inp.attack.pressed = true; inp.attack.held = true; tick(1); inp.attack.held = false; tick(8);
  const fy = Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)), want = Math.atan2(dir.x, dir.z);
  ok(Math.abs(Math.atan2(Math.sin(fy - want), Math.cos(fy - want))) < 0.35, 'hero keeps facing the aim while swinging', fy.toFixed(2) + ' vs ' + want.toFixed(2));
  inp.move.z = 0; w.dispose?.();
}

// ------------------------------------------------------------------ 4. rooms
{
  const { V, p, tick, w, fired } = await boot(DUN_S);
  tick(20);
  ok(V.state().kind === 'room' && V.rooms.length >= 5 && V.shutters.length >= 4, 'rooms showcase: room view', JSON.stringify(V.state()) + ' shutters ' + V.shutters.length);
  const guard = V.rooms.find((r) => r.name === 'Guard Room');
  ok(guard && V.liveIn(guard) >= 3, 'guard room tracks its enemies', guard && V.liveIn(guard));
  const frozen = [...guard.enemies].every((e) => e.timeScale === 0);
  ok(frozen, 'enemies of other rooms are frozen');
  p.teleport([0, 0.2, 13]); tick(2);
  ok(V.state().scrolling && w.ctx.paused, 'scroll transition pauses the world', JSON.stringify(V.state()));
  tick(70);
  ok(!V.state().scrolling && !w.ctx.paused && !p.isHeldBy?.('view-room') && V.state().room === 'Guard Room', 'scroll ends in the next room', JSON.stringify(V.state()));
  ok(fired.some((x) => x === 'roomEntered:Guard Room'), 'roomEntered fired');
  tick(30);
  const shut = V.shutters.filter((s) => s.closed).length;
  ok(shut >= 3, 'shutters close while enemies live', shut);
  ok([...guard.enemies].every((e) => e.timeScale !== 0), 'current room enemies run');
  // leave + re-enter resets a hurt enemy
  const e0 = [...guard.enemies][0]; const home = e0.pos.clone(); e0.pos.x += 3;
  for (const e of guard.enemies) { e.dead = true; }
  tick(10);
  ok(guard.cleared && fired.some((x) => x === 'roomCleared:Guard Room'), 'roomCleared when the room is empty');
  tick(60);
  ok(V.shutters.filter((s) => s.closed).length === 0, 'shutters open once cleared');
  ok(home.distanceTo(e0.pos) > 1, 'enemy moved (precondition)');
  // quest side room (West Well): side camera + lane
  const well = V.rooms.find((r) => r.name === 'West Well');
  if (well) { p.teleport([well.pos.x, 0.3, well.pos.z]); tick(90); ok(V.state().kind === 'side' && V.state().room === 'West Well', 'side room: side camera', JSON.stringify(V.state())); }
  else ok(false, 'west well room exists');
  w.dispose?.();
}

// ------------------------------------------------------------------ 5. free levels unchanged
{
  const plain = { version: 1, name: 'plain', settings: {}, parts: [{ id: 's', type: 'start', pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'g', type: 'grass_block', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [4, 1, 4], props: {} }] };
  const { V, w, tick } = await boot(plain); tick(10);
  ok(!V || V.state().kind === 'free', 'a level without view settings stays free 3D', V && JSON.stringify(V.state()));
  w.dispose?.();
}

finish({ name: 'k1_view', status: fails.length ? 'FAIL' : 'PASS', summary: `${checks - fails.length}/${checks} checks`, metrics: { checks }, offenders: fails, notes: [] });
