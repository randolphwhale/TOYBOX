// Check, in the real game world: false terrain is one shape with the ground round it, the ground beside it is not hollow once Lad is inside,
// a false block that reveals itself clears its own part, and land that a rule takes away stands apart from the start.
// Run: node dev/qa/successor/falseLand.test.mjs   (the gate runs it too)
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
let bad = 0; const check = (name, ok, more = '') => { if (!ok) { bad++; console.log('FAIL', name, more); } };
const { registry } = await engine(); await registry.ensureAll();
const P = (id, type, pos, scale = [1, 1, 1], props = {}) => ({ id, type, pos, scale, props, yaw: 0, rot: 0 });
// a hill of four blocks; Lad can walk into `middle` from the front
const hill = (middle, more = {}) => [P('s', 'start', [0, 1, 12]), P('floor', 'terrain_block', [0, 0, 0], [5, 1, 5]), P('left', 'terrain_block', [-6, 1, 0], [1, 5, 1], more), P('right', 'terrain_block', [6, 1, 0], [1, 4, 1]), P('middle', 'terrain_block', [0, 1, 0], [0.5, 4, 1], middle), P('back', 'terrain_block', [0, 1, -6], [2.5, 6, 0.5])];
async function world(parts, ext = {}) {
  const w = await makeWorld({ name: 'False land', version: 1, parts, settings: { killY: -40 }, ext: { v: 3, ...ext } }), i = stubInput(); setInput(w, i);
  return { w, tick(n = 20) { while (n--) { w.update(1 / 60); w.frameUpdate?.(1 / 60); i.clearEdges(); } }, go(x, y, z) { w.player.pos.set(x, y, z); this.tick(); }, ids: () => w._joins.shapes.map((s) => s.members.map((m) => m.part.id).join()).join(' ') };
}
const ALL = 'floor,left,right,middle,back';
for (const [name, props, shows] of [['reveals nearby', { $look: { passage: 'radius' } }, true], ['fades whole', { $look: { passage: 'whole' } }, true], ['false for good', { passage: 'scenery' }, false]]) {
  const t = await world(hill(props)); t.tick(); const [s] = t.w._joins.shapes, [wall] = s.through?.walls || [];
  check(`${name}: one shape`, t.ids() === ALL, t.ids()); check(`${name}: there is ground to show beside it`, wall?.g?.children.some((m) => m.geometry.index.count > 0));
  t.w._joins.reveal(null); check(`${name}: nothing shows from outside`, wall && !wall.g.visible);
  t.go(0, 1, 1); t.w._joins.reveal(null); check(`${name}: Lad walks in`, t.w.player.pos.y < 1.2 && Math.abs(t.w.player.pos.z - 1) < 0.3, t.w.player.pos.toArray().join());
  check(`${name}: the ground beside it shows`, wall?.g?.visible); check(`${name}: ${shows ? 'it clears' : 'it stays shut'}`, shows === (s.through?.rooms[0].state?.amount > 0.9));
  t.go(0, 1, 11); t.w._joins.reveal(null); check(`${name}: shut again behind him`, wall && !wall.g.visible && !(s.through.rooms[0].state?.amount > 0.01));
  t.w.dispose();
}
{ const t = await world(hill({})); check('solid ground needs none of this', t.ids() === ALL && !t.w._joins.shapes[0].through); t.w.dispose(); }
{ const t = await world(hill({ join: 'off', passage: 'scenery' })); check('Separate keeps false ground apart', t.ids() === 'floor,left,right,back', t.ids()); t.w.dispose(); }
{ // a rule takes the left block away later: it is apart from the start, and the rest is not drawn again when it goes
  const t = await world(hill({}, { $group: 'g' }), { rules: [{ id: 'r', when: { on: 'channelOn', channel: 'A' }, then: [{ do: 'vanish', group: 'g', fx: 'none' }] }] }); t.tick();
  const [s] = t.w._joins.shapes; check('a block that will go is apart from the start', t.ids() === 'floor,right,middle,back', t.ids());
  t.w.signals.set('A', true); t.tick(); check('it went', !!t.w.byId.get('left').inactive); check('the rest was left alone', t.w._joins.shapes[0] === s && t.w._joins.shapes.length === 1); t.w.dispose(); }
console.log(`false land: ${bad} problems`); process.exit(bad ? 1 : 0);
