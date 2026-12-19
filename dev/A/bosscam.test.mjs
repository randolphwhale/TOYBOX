// W7-QA: boss framing check. Each mini-boss / boss in an open arena, hero strafing / idling with the default follow camera
// for 14 s; prints the share of frames the boss's middle is on screen (W7 boss framing in ThirdPersonCamera). node dev/A/bosscam.test.mjs [id] [v]
import * as THREE from 'three';
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
const { MINI_BOSSES, BOSSES } = await import('../../src/systems/waves.js');
const btn = () => ({ pressed: false, held: false, released: false });
const only = process.argv[2];
for (const id of [...MINI_BOSSES, ...BOSSES]) {
  if (only && !id.includes(only)) continue;
  const WR = 1; const parts = [{ id: 'f', type: 'block', pos: [0, 0, 0], scale: [32, 1, 32], props: {} }, { id: 's', type: 'start', pos: [0, 1, -12], props: {} }, { id: 'b', type: id, pos: [0, 1, 8], yaw: 180, props: {} }];
  const oe = console.error, ow = console.warn, ol = console.log; console.error = process.argv[3] ? oe : () => {}; console.warn = () => {}; console.log = () => {};
  const cam = new THREE.PerspectiveCamera(60, 1280 / 760, 0.1, 600);
  const w = new World({ version: 1, settings: { killY: -30 }, parts }, { scene: new THREE.Scene(), camera: cam, dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} } });
  const inp = { move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, jump: btn(), crouch: btn(), action: btn(), respawn: btn(), attack: btn(), aim: btn(), cast: btn(), swap: btn(), drop: btn(), whistle: btn(), spellSel: -1, spellCycle: 0, look: { dx: 0, dy: 0 }, zoom: 0, poll() {}, dispose() {}, clearEdges() {} };
  w.input = inp; w.ctx.input = inp; const p = w.player; p.iframes = 1e9;
  const boss = w.entities.find((e) => e.part?.type === id); if (boss) boss._waveRun = {};
  let on = 0, n = 0, maxY = -9, minSy = 9, maxSy = -9; const ys = [];
  for (let f = 0; f < 60 * 14; f++) {
    p.iframes = 1e9; if (p.hearts != null) p.hearts = 3; if (w.ctx.game) w.ctx.game.hearts = 3;
    // circle strafe around the boss-ish: run sideways relative to camera, sometimes toward
    inp.move.x = Math.sin(f / 90) > 0 ? 1 : -1; inp.move.z = f % 240 < 60 ? 0.6 : 0; if (f % 300 > 200) { inp.move.x = 0; inp.move.z = 0; }
    try { w.update(1 / 60); } catch (e) {}
    if (f < 120 || !boss || boss.alive === false || boss.dead) continue;
    const v = boss.pos.clone(); v.y += (boss.body?.height || 2) * 0.5; v.project(cam);
    n++; if (Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 && v.z < 1) on++;
    if (process.argv[3] && f % 20 === 0) console.error(f, 'boss', boss.pos.toArray().map(v=>v.toFixed(1)).join(','), 'p', p.pos.toArray().map(v=>v.toFixed(1)).join(','), 'ndc', v.x.toFixed(2), v.y.toFixed(2), v.z.toFixed(3), 'yaw', w.camera.yaw.toFixed(2), 'pitch', (w.camera.pitch+(w.camera.bossPitch||0)).toFixed(2), 'state', boss.state);
    maxY = Math.max(maxY, boss.pos.y); minSy = Math.min(minSy, v.y); maxSy = Math.max(maxSy, v.y);
  }
  console.error = oe; console.warn = ow; console.log = ol;
  console.log(id.padEnd(28), 'on-screen', n ? ((on / n) * 100).toFixed(0) + '%' : '-', 'boss max y', maxY.toFixed(1), 'screen y range', minSy.toFixed(2), maxSy.toFixed(2), 'alive', boss?.alive !== false && !boss?.dead, 'isBoss', !!(boss?.isBoss || boss?.def?.boss));
  w.dispose();
}
