// The pieces w approved on 25 December 2026, played in the real World: the six remade pieces of furniture, the Signpost, the Updraft Fan
// and the Crumble Block. Their numbers match their models, they are as solid as they look, and old levels keep the legacy ones.
//   node dev/qa/successor/remadeFurniture.test.mjs
import { engine, makeWorld } from '../lib.mjs';
const { registry, kit } = await engine(); await registry.ensureAll(); await (await import('../../../src/kits/load.js')).ensureKits(['home']);
const { REMADE_FURNITURE } = await import('../../../src/systems/remadeFurniture.js'), { fromHitbox } = await import('../../../src/collision/shapes.js'), { sortPieces, PIECES_VERSION } = await import('../../../src/systems/pieceEra.js'), { npcHub } = await import('../../../src/systems/npc.js');
const { FURNITURE, furnitureFor } = await import('../../../src/parts/kit_home.js');
let bad = 0; const ok = (n, c, d = '') => { if (!c) bad++; console.log(`${c ? 'ok' : 'FAIL'} ${n}${d === '' ? '' : ' (' + d + ')'}`); };
const part = (type, pos, props = {}, scale = [1, 1, 1], yaw = 0) => ({ id: type + pos.join(), type, pos, scale, props, rot: 0, yaw }), GROUND = part('block', [0, -1, 0], [], [40, 1, 40]); GROUND.props = {};
async function play(parts, run) {
  const w = await makeWorld({ version: 1, name: 'approved', settings: { killY: -40, pieces: { v: PIECES_VERSION, from: 'successor' } }, parts: [part('start', [0, 0, 0]), GROUND, ...parts] }), p = w.player;
  const tick = (n = 1) => { while (n-- > 0) w.update(1 / 60); }, key = (k, n) => { w.input.simulateKey(k, true); tick(n); w.input.simulateKey(k, false); };
  try { tick(20); await run({ w, p, tick, key, drop: (x, y, z) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); }, e: w.entities.find((x) => x.part?.type === parts[0].type) }); } finally { w.dispose(); }
}
const kinds = (list) => list.map((c) => [c.type || c.kind, ...['hx', 'hy', 'hz', 'r', 'h', 'x', 'y', 'z'].map((k) => (c[k] === undefined ? '' : +(+c[k]).toFixed(3))), ...['size', 'offset', 'pos'].map((k) => (c[k] ? [].concat(c[k].toArray?.() || c[k]).map((v) => +(+v).toFixed(3)).join() : '')), !!c.flags?.bouncy].join('|')).sort().join('\n');
for (const [key, f] of Object.entries(REMADE_FURNITURE)) {
  const m = (await import(`../../../src/successor/models/pieces/home_f_${key}.js`)).default, id = 'home_f_' + key, d = registry.getDef(id);
  ok(`${id}: offered size is the model's`, f.size.every((v, i) => Math.abs(v - m.size[i]) < 0.041), `${f.size} / ${m.size}`);
  ok(`${id}: named colours are the model's`, f.palette.map((s) => s.key + s.label).join() === m.palette.map((s) => s.key + s.label).join());
  const hit = typeof m.hitbox === 'function' ? m.hitbox({}) : m.hitbox; ok(`${id}: solid where the model says`, kinds(f.cols(part(id, [0, 0, 0]))) === kinds(fromHitbox(hit)), `${f.cols({}).length} shapes`);
  if (kinds(f.cols(part(id, [0, 0, 0]))) !== kinds(fromHitbox(hit))) console.log(kinds(f.cols({})) + '\n--\n' + kinds(fromHitbox(hit)));
  const old = registry.getDef('home_f_base_' + key); ok(`${id}: stands beside its legacy piece`, d && old && old !== d && old.buildMesh !== d.buildMesh);
}
for (const [id, x, top, or = top] of [['home_f_dining_table', 0.5, 0.78], ['home_f_stove', -0.18, 0.95, 1.164 /* the saucepan, unless he fits beside it */], ['home_f_bookcase', 0, 1.8]]) for (const k of [0.6, 1, 2]) for (const yaw of [0, 0.7]) await play([part(id, [0, 0, 5], {}, [k, k, k], yaw)], ({ p, tick, drop }) => {
  drop(x * k * Math.cos(yaw), top * k + 0.8, 5 - x * k * Math.sin(yaw)); tick(80); ok(`${id} x${k}, turned ${yaw}: he stands on top`, [top, or].some((y) => Math.abs(p.pos.y - y * k) < 0.03), p.pos.y.toFixed(3));
});
for (const id of ['home_f_bookcase', 'home_f_stove', 'home_f_dining_table', 'home_f_pine_bed', 'home_f_floor_lamp']) await play([part(id, [0, 0, 3])], ({ p, key }) => { p.yaw = 0; key('KeyW', 80); ok(`${id}: running into it stops him`, id === 'home_f_floor_lamp' ? Math.hypot(p.pos.x, p.pos.z - 3) > 0.3 : p.pos.z < 3, `z ${p.pos.z.toFixed(2)}`); });
for (const [id, top] of [['home_f_pine_bed', 0.54], ['home_f_stool', 0.608]]) {
  const high = async (pound) => { let peak = 0, hit = false, moved = 0; await play([part(id, [0, 0, 4])], ({ p, tick, drop, w, e }) => {
    const node = e.object3D.getObjectByName(e.object3D.userData.lively.nodes[0]), y = node.scale.y; drop(0, top + 2, 4); tick(4); if (pound) { w.input.simulateKey('ShiftLeft', true); tick(4); w.input.simulateKey('ShiftLeft', false); }
    for (let i = 0; i < 90; i++) { const v = p.vel.y; tick(); if (v < 0 && p.vel.y > 1) hit = true; if (hit) peak = Math.max(peak, p.pos.y); moved = Math.max(moved, Math.abs(node.scale.y - y)); } }); return [peak - top, moved]; };
  const [a, moved] = await high(false), [b] = await high(true); ok(`${id}: he bounces on it`, a > 0.4, a.toFixed(2) + ' m'); ok(`${id}: a ground pound bounces him higher`, b > a + 0.2, b.toFixed(2) + ' m'); ok(`${id}: and it gives way under him`, moved > 0.02, moved.toFixed(3));
}
await play([part('home_f_stove', [0, 0, 3])], ({ e, tick }) => { const puff = e.object3D.getObjectByName('puff0'), y = puff.position.y; let far = 0; for (let i = 0; i < 60; i++) { tick(); far = Math.max(far, Math.abs(puff.position.y - y)); } ok('the stove steams', far > 0.05, far.toFixed(2)); });
await play([part('home_f_stove', [0, 0, 3], { state: 'off' })], ({ e }) => ok('and not when it is off', !e.object3D.getObjectByName('puff0')?.children.length));
// the Signpost
for (const shape of ['board', 'arrow', 'hanging']) await play([part('wooden_signpost', [0, 0, 1.6], { text: 'Hello there', shape })], ({ w, p, tick, key, e }) => {
  p.yaw = 0; tick(20); const hub = npcHub(w.ctx); ok(`signpost, ${shape}: near it he is offered Read`, !!e._signReader && e._signReader.canInteract()); ok(`signpost, ${shape}: nothing opens until he asks`, !hub.busy); key('KeyE', 3); tick(5); ok(`signpost, ${shape}: the interact key opens the words`, !!hub.busy);
});
await play([part('wooden_signpost', [0, 0, 1.6], { text: '' })], ({ e }) => ok('a sign without words is bare and has nothing to read', !e._signReader));
// the Updraft Fan lifts as the legacy one does
const lift = async (type) => { const y = []; await play([part(type, [0, 0, 4])], ({ p, tick, drop }) => { drop(0, 1.5, 4); for (let i = 0; i < 180; i++) { tick(); y.push(p.pos.y); } }); return y; };
{ const a = await lift('fan'), b = await lift('updraft_fan'); ok('the fan lifts him', Math.max(...b) > 4, Math.max(...b).toFixed(2) + ' m'); ok('exactly as the legacy one does', a.every((v, i) => Math.abs(v - b[i]) < 0.02), Math.max(...a.map((v, i) => Math.abs(v - b[i]))).toFixed(4)); }
// the Crumble Block
for (const s of [[1, 1, 1], [3, 1, 2]]) await play([part('crumble_block', [0, 3, 4], { delay: 0.6, respawn: 2 }, s)], ({ p, tick, drop, e }) => {
  drop(0, 4.2, 4); tick(25); const on = p.pos.y; tick(90); ok(`crumble block ${s}: it holds him, then drops him`, Math.abs(on - 3.5) < 0.05 && p.pos.y < 1, `${on.toFixed(2)} then ${p.pos.y.toFixed(2)}`); tick(170); const whole = e.object3D.getObjectByName('whole').visible; drop(0, 4.2, 4); tick(22); ok(`crumble block ${s}: it grows back`, Math.abs(p.pos.y - 3.5) < 0.05 && whole, p.pos.y.toFixed(2));
});
// old levels
const NAMES = [['signpost', 'wooden_signpost', { text: 'Hi', arrow: true, display: 'full' }], ['fan', 'updraft_fan'], ['crumble_platform', 'crumble_block'], ...Object.keys(REMADE_FURNITURE).map((k) => ['home_f_base_' + k, 'home_f_' + k])];
const level = (v, from) => ({ version: 1, name: 'old', settings: { pieces: { v, from } }, parts: NAMES.map(([a, , p]) => part(a, [0, 0, 0], { ...p })) });
{ const l = level(5, 'legacy'), was = JSON.stringify(l.parts); sortPieces(l, () => true); ok('a legacy level keeps every legacy piece as saved', JSON.stringify(l.parts) === was); }
{ const l = level(10, 'successor'); sortPieces(l, () => true); ok('a successor level gets the remade ones', l.parts.every((p, i) => p.type === NAMES[i][1]), l.parts.map((p) => p.type).join()); ok('an old arrow sign is still an arrow', l.parts[0].props.shape === 'arrow' && l.parts[0].props.text === 'Hi' && !('arrow' in l.parts[0].props)); }
for (const [from, id, not] of [['legacy', 'base_pine_bed', 'pine_bed'], ['successor', 'pine_bed', 'base_pine_bed']]) { const ids = furnitureFor({ settings: { pieces: { v: PIECES_VERSION, from } } }, FURNITURE).map((f) => f.id); ok(`a home in a ${from} level offers one bed, its own`, ids.includes(id) && !ids.includes(not)); }
console.log(bad ? `${bad} problems` : 'all well'); process.exit(bad ? 1 : 0);
