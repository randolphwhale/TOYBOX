// The Pip piece ('start'): he stands in the editor as he looks in the game, he is where play begins, and older levels keep working.
// Run: node dev/qa/successor/pip_piece.test.mjs
import * as THREE from 'three';
import { engine, makeWorld, silence, log } from '../lib.mjs';
const E = await engine(), { kit } = E, { PlayerModel } = await import('../../../src/play/PlayerModel.js');
let bad = 0, n = 0; const ok = (what, yes, extra = '') => { n++; if (!yes) bad++; log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${extra ? '  (' + extra + ')' : ''}`); };
const part = (id, type, pos, yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale: [1, 1, 1], props: {} }), ground = part('g', 'terrain_block', [0, 0, 0]);
const def = E.registry.getDef('start'), box = (o) => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o, true); };

const g = def.buildMesh(part('p', 'start', [0, 0, 0]), kit), b = box(g), pm = new PlayerModel(kit, {}), top = (pm.root.updateMatrixWorld(true), box(pm.hat).max.y);
ok('the piece is called Pip, one to a level, not resizable', def.label === 'Pip' && def.max === 1 && def.scaleMode === 'none');
ok('he stands on the ground', Math.abs(b.min.y) < 0.03, b.min.y.toFixed(3));
ok('he is as tall as in the game', Math.abs(b.max.y - top) < 0.12, `${b.max.y.toFixed(2)} and ${top.toFixed(2)}`);
ok('his selection box holds him', b.max.y <= def.size[1] + 0.15 && b.max.y >= def.size[1] - 0.4, b.max.y.toFixed(2));
let covered = 0; g.traverse((m) => { if (m.isMesh && !m.visible) covered++; }); ok('nothing hidden is carried along', covered === 0);
const colours = (o) => { const s = new Set(); o.traverse((m) => { if (m.isMesh && m.visible && m.material.color) s.add(m.material.color.getHex()); }); return s; };
const mine = colours(g), his = colours(pm.bodyG); ok('and wears the same colours', [...mine].every((c) => his.has(c)), [...mine].filter((c) => !his.has(c)).map((c) => c.toString(16)).join());

const q = silence();
const w = await makeWorld({ version: 1, name: 'a', settings: { killY: -20 }, parts: [ground, part('s', 'start', [3, 1, 2], 90)] });
const none = await makeWorld({ version: 1, name: 'b', settings: { killY: -20 }, parts: [ground] });
const drawn = w.entities.find((e) => e.part?.type === 'start')?.object3D.visible; q.restore();
ok('play begins where he stands, the way he faces', Math.hypot(w.player.pos.x - 3, w.player.pos.z - 2) < 0.01 && Math.abs(Math.abs(w.player.yaw) - Math.PI / 2) < 0.01, `${w.player.pos.x}, ${w.player.pos.z}, ${w.player.yaw}`);
ok('the standing one is gone in play', !drawn);
ok('a level without him still plays, from the middle', none.player && Math.hypot(none.player.pos.x, none.player.pos.z) < 0.01);
log(bad ? `\n${bad} of ${n} FAILED` : `\nAll ${n} checks passed.`); process.exit(bad ? 1 : 0);
