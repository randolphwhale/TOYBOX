// Every costume fits the body Pip has now: the hat rests on his head, not above it, and what he wears on his back is on his back and off the ground.
import * as THREE from 'three';
import { engine } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { kit } = await import('../../../src/gfx/meshkit.js'), { PlayerModel } = await import('../../../src/play/PlayerModel.js'), { allCostumes } = await import('../../../src/systems/api.js');
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const hero = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null };
const settle = (m) => { for (let k = 0; k < 20; k++) m.update(1 / 60, hero); m.root.updateMatrixWorld(true); };
const under = (o, root) => { for (; o; o = o.parent) if (o === root) return true; return false; };
const bare = new PlayerModel(kit, {}); bare.setOutfit({ hat: 'none', colors: {} }); settle(bare);
const brow = bare.head.localToWorld(new THREE.Vector3(0, bare.headFit.y + 0.36 * bare.headFit.k, 0)).y; bare.dispose(); // the top of his head without hair
const list = allCostumes(), high = [], low = [], away = []; ok('there are costumes to look at', list.length > 40, list.length);
for (const c of list) {
  const m = new PlayerModel(kit, {}); m.setCostume(c); settle(m);
  const of = (at) => { const b = new THREE.Box3(); for (const o of m._lookObjs) if (under(o, at)) b.expandByObject(o); return b; };
  if (typeof c.hat === 'function') { const b = of(m.head); if (b.min.y > brow - 0.01) high.push(`${c.label} ${(b.min.y - brow).toFixed(2)} m above`); }
  if (typeof c.back === 'function') { const b = of(m.sockets.back); if (b.min.y < -0.01) low.push(`${c.label} ${b.min.y.toFixed(2)}`); if (b.max.y < 0.4 || b.max.z < -0.7) away.push(`${c.label} up to ${b.max.y.toFixed(2)}, ${b.max.z.toFixed(2)}`); }
  m.dispose();
}
ok('every hat rests on his head', !high.length, high.join(', '));
ok('nothing on his back is in the ground', !low.length, low.join(', '));
ok('and it is on his back', !away.length, away.join(', '));
console.log(`costume fit ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
