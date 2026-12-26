// Pieces taken off the shelf (the Ball form, whose place the Rollabout took): makers are not offered them, old levels keep and play them.
//   node dev/qa/successor/retired.test.mjs
import fs from 'fs'; import path from 'path';
import { engine, makeWorld, stubInput, setInput, ROOT } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { fitsInside } = await import(path.join(ROOT, 'src/parts/insideRules.js')), { POWERUPS } = await import(path.join(ROOT, 'src/play/powerups.js'));
let bad = 0; const ok = (good, name, note = '') => { if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', name, note); };
const P = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
for (const [id, power, instead] of [['fun_shape_ball', 'shape_ball', 'ride_ball']]) {
  const d = registry.getDef(id), was = registry.showLegacy();
  for (const legacy of [false, true]) { registry.setShowLegacy(legacy);
    const found = (registry.search(d.label)).filter((x) => !x.hidden).map((x) => x.id), shelf = (registry.query({ category: d.category })).map((x) => x.id);
    ok(!found.includes(id) && !shelf.includes(id), `${id} is not on the shelf or in search, legacy library ${legacy ? 'on' : 'off'}`); }
  { registry.setShowLegacy(true); const o = registry.getDef('fun_shape_bird'); ok(registry.search(o.label).some((x) => x.id === o.id) && registry.query({ category: o.category }).some((x) => x.id === o.id), 'the same look does find a piece that is still offered (Bird)'); }
  registry.setShowLegacy(was);
  ok(!fitsInside(d), `${id} is not offered as something to put inside a piece`);
  ok(POWERUPS[power]?.retired, `${power} is not offered as a starting powerup`);
  ok(registry.getDef(instead) && !registry.getDef(instead).hidden, `${instead} is offered in its place`);
  const level = { name: 'old', version: 1, settings: { killY: -40 }, parts: [P('s', 'start', [0, 0, 0]), P('g', 'terrain_block', [0, -1, 0], {}, [16, 1, 16]), P('b', id, [4, 0, 0], { respawn: false })] };
  const kept = JSON.stringify(level.parts[2]), w = await makeWorld(level, { noBatch: true }), i = stubInput(); setInput(w, i);
  const step = (n) => { for (let k = 0; k < n; k++) w.update(1 / 60); };
  step(20); ok(w.entities.some((e) => e.part?.id === 'b'), 'an old level still loads it');
  w.player.teleport({ x: 4, y: 0.05, z: 0 }); step(20); ok(w.player.hasPowerup(power), 'and Lad still gets the powerup from it');
  ok(JSON.stringify(level.parts[2]) === kept, 'the saved piece is unchanged'); w.dispose?.();
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
