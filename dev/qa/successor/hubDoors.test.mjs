// A star taken in the hub opens the Level Door it unlocks at once, a reload keeps it open, and he can drive a kart through a door to another level.
// Run: node dev/qa/successor/hubDoors.test.mjs
import { engine } from '../lib.mjs';
import { demoGameJSON } from '../v1_game_fixture.mjs';
const E = await engine(), { GameRunner } = await import('../../../src/game/GameRunner.js'), GS = await import('../../../src/game/GameSave.js');
let pass = 0, fail = 0; const ok = (c, m, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL', m, d); } };
const none = { play() {}, setListener() {}, unlock() {}, setMusicStyle() {}, burst() {}, clear() {} };
const app = { world: null, runner: null, hud: { hideWin() {} }, showBackdrop() { this.world?.dispose(); this.world = null; }, restartPlay() { this.world.restart(); this.runner.attachWorld(this.world); },
  travel(level, o = {}) {
    this.world?.dispose(); const R = this.runner;
    this.world = new E.World(structuredClone(level), { scene: new E.THREE.Scene(), camera: new E.THREE.PerspectiveCamera(), dom: null, registry: E.registry, kit: E.kit, sfx: none, particles: none, hud: null, env: null, onExit() {}, save: R?.save, gameInfo: R?.info?.() });
    if (o.spawnAt) this.world.player.teleport(o.spawnAt); R?.attachWorld(this.world); return true;
  } };
globalThis.window = { app, addEventListener() {}, removeEventListener() {} };
const step = (n = 30) => { for (let i = 0; i < n; i++) app.world.update(1 / 60); }, door = (to) => app.world.entities.find((e) => e.part?.type === 'progress_door' && e.part.props.target === to);
const bars = (d) => !!d.object3D.getObjectByName('bars')?.visible, solid = (d) => d.colliders[3].enabled;

const json = demoGameJSON(); json.unlocks = [{ target: 'l2', needs: { stars: 1 } }]; const kart = E.registry.getDef('ladmobile') ? 'ladmobile' : 'kart_racer';
json.levels.hub.level.parts.push({ id: 'k', type: kart, pos: [10, 1.1, -4], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} });
GS.deleteAllSaves(json.id, 3); const play = () => { app.runner?.dispose?.(); const R = app.runner = new GameRunner(app, structuredClone(json)); R.boot(); return R; };
let R = play(); R.start(0, { fresh: true }); step(30);
let d = door('l2'); ok(d.info.locked && bars(d) && solid(d), 'the door is barred at first', JSON.stringify(d.info));
const star = app.world.entities.find((e) => e.part?.type === 'bonus_star'); app.world.player.teleport(star.pos.clone()); step(60); ok(R.save.stars() === 1, 'he has the star', R.save.stars());
ok(!d.info.locked && !bars(d) && !solid(d) && d.object3D.getObjectByName('swirl').visible, 'the door opens while he is there', JSON.stringify(d.info)); ok(d.object3D.children.filter((c) => c.name === 'bars').length === 1, 'and is drawn once');
R.exit(); R = play(); R.start(0); step(30); d = door('l2'); ok(R.cur?.levelId === 'hub' && R.save.stars() === 1 && !d.info.locked && !bars(d), 'and is open after quitting and coming back');
{ // drive through it
  const w = app.world, k = w.byId.get('k'), p = w.player, a = d.yaw || 0; p.mount(k); const at = d.pos.clone(); at.x += Math.sin(a) * 4; at.z += Math.cos(a) * 4; p.teleport(at, a + Math.PI); step(10); ok(p.mounted === k, 'he is in the kart at the door');
  const near = d.pos.clone(); near.x += Math.sin(a) * 1.1; near.z += Math.cos(a) * 1.1; near.y += 0.1; k.respawnAt(near, a + Math.PI); for (let i = 0; i < 240 && R.cur?.levelId === 'hub'; i++) app.world.update(1 / 60);
  ok(R.cur?.levelId === 'l2', 'the kart takes him through', R.cur?.levelId); step(30); const q = app.world.player; ok(app.world !== w && !q.mounted && !q.dead && Number.isFinite(q.pos.y), 'he stands in the next level on foot');
}
console.log(`hubDoors: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
