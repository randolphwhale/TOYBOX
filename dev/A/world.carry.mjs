// Player riding E's real moving/rotating platforms through World (headless). Run: node dev/A/world.carry.mjs
import * as THREE from 'three';
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
const P = (id, type, pos, o = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props: o.props ?? {} });
for (const [type, props] of [['moving_platform', { offset: [6, 2, 0], speed: 3 }], ['rotating_platform', {}], ['elevator', {}], ['ferris_wheel', {}]]) {
  if (!registry.getDef(type)) { console.log('skip', type); continue; }
  const w = new World({ version: 1, settings: { killY: -30 }, parts: [P('s', 'start', [0, 30, 0]), P('m', type, [0, 1, 0], { props })] }, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {} }, particles: { burst() {} } });
  const m = w.byId.get('m');
  // put the player on the platform top at some offset from the pivot
  const top = w.col.groundAt(0.8, 0.3, 100, 100); const g = top || w.col.groundAt(m.pos.x, m.pos.z, 100, 100);
  if (!g) { console.log(type, 'no ground under pivot'); continue; }
  const p = w.player; p.pos.set(g.collider.cx + 0.3, g.y + 0.01, g.collider.cz + 0.2); p.vel.set(0, 0, 0);
  for (let f = 0; f < 30; f++) w.update(1 / 60);
  let lost = 0, maxD = 0; const rel0 = p.pos.clone().sub(m.pos);
  for (let f = 0; f < 240; f++) { w.update(1 / 60); if (!p.grounded) lost++; }
  console.log(type.padEnd(18), 'platform moved', m.pos.clone().sub(new THREE.Vector3(0, 1, 0)).toArray().map((v) => v.toFixed(2)).join(','), '| player', p.pos.toArray().map((v) => v.toFixed(2)).join(','), '| grounded', p.grounded, 'air frames', lost, '| ground owner is platform', p.groundCollider?.owner === m);
  w.dispose();
}
