// Check: terrain blocks that touch join into one closed surface, and only the blocks that should join do.
// Run: node dev/qa/successor/terrainJoins.test.mjs   (the gate runs it too)
import { terrainBlockMesh, GRASS_FACES } from '../../../src/gfx/terrainBlock.js';
import landParts from '../../../src/parts/land.js';
import groundLand from '../../../src/parts/groundLand.js';
import { facesOf, rimOf } from '../../../src/gfx/landBuilder.js';
import { blockLand, placeLand } from '../../../src/terrain/landShapes.js';
import { joinClusters } from '../../../src/terrain/joins.js';
import { landGroup } from '../../../src/gfx/landBuilder.js';
import { fatesOf } from '../../../src/terrain/fates.js';
let bad = 0; const check = (name, ok, more = '') => { if (!ok) { bad++; console.log('FAIL', name, more); } };
// ---- which blocks join ----
const def = { joins: true, size: [8, 1, 8], props: { sides: { default: 'v2' }, style: { default: 'grass' } } }, defOf = (p) => (p.type === 'terrain_block' ? def : { size: [1, 1, 1], props: {} });
const GROUND = Object.fromEntries([...landParts, ...groundLand].map((d) => [d.id, d])), withGround = (p) => GROUND[p.type] || defOf(p), land = (id, type, x, y, z, yaw = 0, props = {}) => at(id, x, y, z, props, { type, yaw });
const at = (id, x, y, z, props = {}, more = {}) => ({ id, type: 'terrain_block', pos: [x, y, z], yaw: 0, rot: 0, scale: [1, 1, 1], props, ...more });
const sets = (...parts) => joinClusters(parts, defOf).map((c) => c.members.map((m) => m.id).sort().join('')).sort().join(' ');
const is = (name, got, want) => check(name, got === want, `got "${got}", want "${want}"`);
is('side by side', sets(at('a', 0, 0, 0), at('b', 8, 0, 0)), 'ab');
is('stacked and overlapping', sets(at('a', 0, 0, 0), at('b', 3, 1, 0), at('c', 5, 1.5, 0)), 'abc');
is('a gap', sets(at('a', 0, 0, 0), at('b', 8.1, 0, 0)), '');
is('only an edge touches', sets(at('a', 0, 0, 0), at('b', 8, 1, 0)), '');
is('Stepped beside Strata', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { sides: 'v1' })), '');
is('the same look spelled out or left at its default', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { sides: 'v2' })), 'ab');
is('different colours', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { $look: { palette: { grass: '#ff0000' } } })), '');
is('different grass faces still join', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { grass: ['front'] })), 'ab');
is('switched off', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { join: 'off' })), '');
is('own motion', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { $motion: { kind: 'path' } })), '');
is('hidden until a rule', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { $hidden: true })), '');
is('invisible', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { $look: { invisible: true } })), '');
const ride = { $group: ['g'], $motion: { kind: 'path', rigid: 'g' } };
is('a group that moves as one', sets(at('a', 0, 0, 0, ride), at('b', 8, 0, 0, ride), at('c', 16, 0, 0)), 'ab');
is('a group that starts hidden', sets(at('a', 0, 0, 0, { $group: ['g'], $hidden: true }), at('b', 8, 0, 0, { $group: ['g'], $hidden: true }), at('c', 16, 0, 0)), 'ab');
is('a hidden group and what stands beside it', sets(at('a', 0, 0, 0, { $group: ['g'], $hidden: true }), at('b', 8, 0, 0, { $group: ['g'] })), '');
// ---- at any angle (w, 27 Dec 2026) ----
const turned = (id, x, y, z, yaw, props) => at(id, x, y, z, props, { yaw: yaw * 180 / Math.PI });
is('at an angle, overlapping', sets(at('a', 0, 0, 0), turned('b', 7, 0, 2, 0.4)), 'ab');
is('at an angle, corner in the side', sets(at('a', 0, 0, 0), turned('b', 4 + 4 * Math.SQRT2 - 0.05, 0, 0, Math.PI / 4)), 'ab');
is('at an angle, a gap', sets(at('a', 0, 0, 0), turned('b', 10, 0, 0, Math.PI / 4)), '');
is('at an angle, one above the other with air between', sets(at('a', 0, 0, 0), turned('b', 3, 1.2, 0, 0.4)), '');
is('three, each at its own angle', sets(at('a', 0, 0, 0), turned('b', 7, 0, 2, 0.4), turned('c', 14, 0.5, 3, -0.3)), 'abc');
is('at an angle, but switched off', sets(at('a', 0, 0, 0), turned('b', 7, 0, 2, 0.4, { join: 'off' })), '');
is('at an angle and false', sets(at('a', 0, 0, 0), turned('b', 7, 0, 2, 0.4, { passage: 'scenery' })), 'ab');
const mixed = (...parts) => joinClusters(parts, withGround).map((c) => c.members.map((m) => m.id).sort().join('')).sort().join(' ');
is('a slope against a block', mixed(at('a', 0, 0, 0), land('s', 'land_slope', 0, 0, 8)), 'as');
is('a turned slope and a hill on a block', mixed(at('a', 0, 0, 0), land('s', 'land_slope', 1, 0, 7, 20), land('h', 'land_hill', 0, 1, 0)), 'ahs');
is('turned, with walls of grass', sets(at('a', 0, 0, 0), turned('b', 7, 0, 2, 0.4, { grass: ['top', 'front'] })), 'a' + 'b');
is('a slope with sides of grass, and bare ground', mixed(at('a', 0, 0, 0, { grass: [] }), land('s', 'land_slope', 0, 0, 8, 0, { grass: ['top', 'left', 'right'] })), 'as');
{ // each piece of a merged group keeps its own grass, and grass ends where other land hides the wall
  const [c] = joinClusters([at('a', 0, 0, 0), land('s', 'land_slope', 0, 0, 8, 0, { grass: ['top', 'back', 'left'] })], withGround), [A, S] = c.blocks.map((b) => b.land); check('grass faces of a merged group', !A.grass && S.grass?.join() === 'top,back,left', JSON.stringify(c.blocks));
  const all = [blockLand([8, 1, 8]), blockLand([8, 1, 8])].map((s, i) => placeLand(s, [i * 8, 0, 0])), on = facesOf(all[0], { grass: ['top', 'right', 'back'], size: [8, 1, 8] }), rim = rimOf(all[0], [all[1]], [], on), way = (x, z) => rim.filter((p) => p.nx * x + p.nz * z > 0.99);
  check('grass on a hidden wall is left out, and shows on a free one', way(1, 0).every((p) => !p.side) && way(0, -1).every((p) => p.side) && way(0, 1).every((p) => !p.side) && way(-1, 0).every((p) => !p.side));
  const q = placeLand(blockLand([8, 1, 8]), [0, 0, 0], Math.PI / 2), f = facesOf(q, { grass: ['front'], size: [8, 1, 8] }); check('a turned piece takes its grass faces along', f.side(1, 0, 4, 0) && !f.side(0, 1, 0, 4) && !f.side(-1, 0, -4, 0) && !f.top);
}
is('a slope covered in grass stays apart', mixed(at('a', 0, 0, 0), land('s', 'land_slope', 0, 0, 8, 0, { sides: 'covered' })), '');
is('a hill goes with walls of either look', mixed(at('a', 0, 0, 0, { sides: 'v1' }), land('h', 'land_hill', 3, 0, 0), land('i', 'land_hill', 14, 0, 0)), 'ahi');
is('a slope in the other look', mixed(at('a', 0, 0, 0, { sides: 'v1' }), land('s', 'land_slope', 0, 0, 8)), '');
is('a hill set apart', mixed(at('a', 0, 0, 0), land('h', 'land_hill', 3, 0, 0, 0, { join: 'off' })), '');
is('a slope that is a planet', mixed(at('a', 0, 0, 0), land('s', 'land_slope', 0, 0, 8, 0, { planet: true })), '');
is('a block in the hole of a ring', mixed(land('r', 'land_ring', 0, 0, 0, 0, { band: 2 }), at('a', 0, 0, 0)), '');
is('a block on a ring, and one beside it', mixed(land('r', 'land_ring', 0, 0, 0), at('a', 5, 1, 0), at('b', 11.9, 0, 0)), 'abr');
is('a hill far from the blocks', mixed(at('a', 0, 0, 0), at('b', 8, 0, 0), land('h', 'land_hill', 60, 0, 0)), 'ab');
{ // its edge ends where the other's ground begins, and nowhere else
  const A = placeLand(blockLand([8, 1, 8]), [0, 0, 0]), B = placeLand(blockLand([8, 1, 8]), [7, 0, 2], 0.4); let wrong = 0, n = 0, joint = 0;
  for (const [p, q] of [[A, B], [B, A]]) for (const r of rimOf(p, [q])) { const d = q.plan(r.x + r.nx * 0.05, r.z + r.nz * 0.05); n++; if (!r.free) joint++; if (Math.abs(d) > 0.03 && r.free === d < 0) wrong++; }
  check('the lip of grass stops where the other block begins', n > 20 && joint > 3 && !wrong, `${wrong} of ${n} places wrong, ${joint} on the other block`);
  const low = placeLand(blockLand([8, 0.5, 8]), [7, 0, 2], 0.4), over = rimOf(A, [low]).filter((r) => !r.free).length; check('higher ground keeps its lip over lower ground', !over, `${over} places without`);
}
// ---- false terrain joins like solid terrain, whichever way it is false (w, 27 Dec 2026) ----
for (const [name, props] of [['false for good', { passage: 'scenery' }], ['false, reveals nearby', { $look: { passage: 'radius', radius: 3 } }], ['false, fades whole', { $look: { passage: 'whole' } }]]) {
  is(name + ': joins solid ground', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, props)), 'ab');
  is(name + ': can be set apart', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { ...props, join: 'off' })), '');
}
is('false ground in another colour', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { $look: { passage: 'whole', palette: { grass: '#ff0000' } } })), '');
is('all three kinds and solid ground', sets(at('a', 0, 0, 0), at('b', 8, 0, 0, { passage: 'scenery' }), at('c', 16, 0, 0, { $look: { passage: 'radius' } }), at('d', 24, 0, 0, { $look: { passage: 'whole' } })), 'abcd');
// ---- what anything in the level can take away by itself never joins what stays (w, 27 Dec 2026) ----
const G = { $group: ['g'] }, row = [at('a', 0, 0, 0), at('b', 8, 0, 0, G), at('c', 16, 0, 0, G), at('d', 24, 0, 0)];
const under = (ext, parts = row, more = []) => joinClusters(parts, defOf, { fate: fatesOf({ parts: [...parts, ...more], ext }, defOf) }).map((c) => c.members.map((m) => m.id).join('')).sort().join(' ');
const rule = (then, when = { on: 'levelStart' }, more = {}) => ({ rules: [{ id: 'r', when, then: [then], ...more }] });
is('no rules', under({}), 'abcd');
for (const what of ['appear', 'vanish', 'toggle', 'open', 'close', 'lock', 'unlock']) is(`a rule can ${what} the group`, under(rule({ do: what, group: 'g' })), 'bc');
is('in the "otherwise" half of a rule', under({ rules: [{ id: 'r', when: { on: 'levelStart' }, then: [], else: [{ do: 'vanish', target: 'g' }] }] }), 'bc');
is('a rule that is off for now', under(rule({ do: 'vanish', group: 'g' }, { on: 'levelStart' }, { enabled: false })), 'bc');
is('carried off to another place', under(rule({ do: 'teleport', who: 'g', to: 'x' })), 'bc');
is('destroyed', under(rule({ do: 'hurt', group: 'g', value: 'ko' })), 'bc');
is('Lad is sent to the group: it stays', under(rule({ do: 'teleport', who: '@hero', to: 'g' })), 'abcd');
is('a rule that only looks at the group', under(rule({ do: 'cameraHint', group: 'g' }, { on: 'stoodOn', group: 'g' })), 'abcd');
is('every terrain block at once', under(rule({ do: 'vanish', group: '#terrain_block' })), 'abcd');
is('the one Lad stands on', under(rule({ do: 'vanish', group: '@self' }, { on: 'stoodOn', group: 'g' })), '');
is('the one Lad stands on, whichever it is', under(rule({ do: 'vanish', group: '@self' }, { on: 'stoodOn' })), '');
is('the one that set off another rule', under({ rules: [{ id: 'q', when: { on: 'stoodOn', group: 'g' }, then: [{ do: 'runRule', rule: 'r' }] }, { id: 'r', when: { on: 'channelOn' }, then: [{ do: 'vanish', group: '@self' }] }] }), '');
is('by tag', under(rule({ do: 'vanish', group: 'tag:t' }), [at('a', 0, 0, 0), at('b', 8, 0, 0), at('c', 16, 0, 0, { $tags: ['t'] })]), 'ab');
is('two rules, two groups', under({ rules: [{ id: 'q', when: { on: 'levelStart' }, then: [{ do: 'vanish', group: 'g' }] }, { id: 'r', when: { on: 'levelStart' }, then: [{ do: 'vanish', group: 'h' }] }] }, [...row.slice(0, 3), at('d', 24, 0, 0, { $group: ['h'] }), at('e', 32, 0, 0, { $group: ['h'] })]), 'bc de');
is('a cutscene hides the group', under({ cutscenes: { x: { tracks: [{ kind: 'actor', target: 'g', keys: [{ at: 1, do: 'vanish' }] }] } } }), 'bc');
is('a cutscene walks the group about', under({ cutscenes: { x: { tracks: [{ kind: 'actor', target: 'g', keys: [{ at: 1, do: 'move', to: [0, 0, 0] }] }] } } }), '');
is('a challenge piece hides the group', under({}, row, [{ id: 's', type: 'ch_clock_switch', pos: [0, 0, 0], props: { hide: 'g' } }]), 'bc');
// ---- closed surfaces ----
const open = (g) => { const p = g.attributes.position, ix = g.index.array, ids = new Map(), w = [], E = new Map(); let n = 0;
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 2e4)).join(); if (!ids.has(k)) ids.set(k, ids.size); w.push(ids.get(k)); }
  for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = w[ix[i + k]], b = w[ix[i + (k + 1) % 3]]; if (a !== b) { const key = a < b ? a + '_' + b : b + '_' + a; E.set(key, (E.get(key) || 0) + (a < b ? 1 : -1)); } }
  for (const v of E.values()) if (v) n++; return n; };
let R = 20261223; const rnd = () => ((R = (R * 16807) % 2147483647) / 2147483647), shapes = [];
shapes.push([[[-7, 0, -2.5], [7, 3, 2.5]], [[-6, 3, -2.5], [-2, 6, 2.5]], [[2.5, 3, -2.5], [6.5, 6, 2.5]], [[-7, 6, -2.5], [7, 9, 2.5]]].map(([lo, hi]) => ({ lo, hi, faces: ['top'] }))); // w's sketch: a window
shapes.push([[[0, 0, 0], [5, 8, 5]], [[5, 0, 0], [12, 3, 5]]].map(([lo, hi]) => ({ lo, hi, faces: ['top'] }))); // and the L
for (let c = 0; c < 40; c++) { const snap = [1, 0.5, 0.25, 0.1][c % 4], list = []; for (let i = 0, k = 2 + Math.floor(rnd() * 5); i < k; i++) { const lo = [0, 1, 2].map(() => Math.round(rnd() * 5 / snap) * snap), s = [0, 1, 2].map(() => Math.max(snap, 0.4, Math.round(rnd() * 4 / snap) * snap)); list.push({ lo, hi: lo.map((v, a) => v + s[a]), faces: c % 3 ? GRASS_FACES.filter(() => rnd() < 0.5) : ['top'] }); } shapes.push(list); }
let n = 0; shapes.forEach((joined, i) => { for (const sides of ['v1', 'v2']) for (const m of terrainBlockMesh(1, 1, 1, { sides, joined }).children) { if (!m.geometry.attributes.uv) continue; n++; const o = open(m.geometry); check(`shape ${i} ${sides} is closed`, !o, `${o} open edges`); } });
// ---- no seam where one block's wall runs on into the next (w, 25 Dec 2026) ----
// Every point of the front wall, away from its ends and from the grass, has to face straight out within half a metre of the join: a rounded
// edge, a crack or a border between two Stepped layers there reads as a line between the blocks.
const put = (id, w, h, d, x, y, z, sides) => ({ id, type: 'terrain_block', pos: [x, y, z], yaw: 0, rot: 0, scale: [w / 8, h, d / 8], props: { sides } });
let walls = 0; for (const sides of ['v1', 'v2']) for (const off of [0, 0.004, 0.05, 0.1, 0.2, -0.004, -0.05, -0.1, -0.2]) for (const over of [0, 0.2, 0.5, 1]) for (const high of [1.6, 3]) {
  const [c, ...more] = joinClusters([put('a', 8, high, 8, -4, 2, 0, sides), put('b', 10, 1.6, 8, 2, 0.4 + over, off, sides)], defOf), name = `wall ${sides}, ${off} m out of line, ${over} m overlap, ${high} m high`;
  check(name + ': joins', c && !more.length); if (!c) continue; walls++; let bent = 0;
  for (const m of terrainBlockMesh(1, 1, 1, { sides, joined: c.blocks }).children.slice(1)) { const p = m.geometry.attributes.position, q = m.geometry.attributes.normal; if (!m.geometry.attributes.uv) continue; // in the lead's frame: its foot is y 0, the join runs from x 1.5 to 3.5
    for (let i = 0; i < p.count; i++) if (p.getZ(i) > 3.5 && p.getX(i) > 1.4 && p.getX(i) < 3.6 && Math.abs(p.getY(i)) < 0.35 && q.getZ(i) < 0.99) bent++; }
  // points are rare on a flat wall, so cut it as well: along the wall's middle, every triangle has to be flat
  for (const m of terrainBlockMesh(1, 1, 1, { sides, joined: c.blocks }).children.slice(1)) { const g = m.geometry, p = g.attributes.position, q = g.attributes.normal, ix = g.index?.array; if (!g.attributes.uv || !ix) continue;
    for (let i = 0; i < ix.length; i += 3) { const t = [ix[i], ix[i + 1], ix[i + 2]], X = t.map((v) => p.getX(v)), Y = t.map((v) => p.getY(v)); if (t.every((v) => p.getZ(v) > 3.5) && Math.min(...X) < 2.5 && Math.max(...X) > 2.5 && Math.max(...Y) > -0.35 && Math.min(...Y) < 0.35 && t.some((v) => q.getZ(v) < 0.99)) bent++; } }
  check(name, !bent, `${bent} bent spots at the join`); }
is('0.25 m out of line is a step and stays one', String(joinClusters([put('a', 8, 2, 8, -4, 2, 0), put('b', 10, 2, 8, 2, 0, 0.25)], defOf)[0].blocks.map((b) => b.hi[2])), '4,4.25');
{ const c = joinClusters([put('a', 8, 2, 8, -4, 2, 0), put('b', 0.3, 2, 8, 0.1, 2, 0.1)], defOf)[0]; check('a thin block keeps its width', c.blocks.every((b) => b.hi[0] - b.lo[0] > 0.2)); check('tops stay where he stands', joinClusters([put('a', 8, 2, 8, -4, 0, 0), put('b', 8, 2.05, 8, 4, 0, 0)], defOf)[0].blocks.map((b) => b.hi[1]).join() === '2,2.05'); }
// ---- no triangle so long that the ground tears open under the camera (a strip of bare earth on a block 1,120 m long) ----
const box = (x0, y0, z0, x1, y1, z1) => ({ lo: [x0, y0, z0], hi: [x1, y1, z1], faces: ['top'] });
for (const [name, joined] of [['one huge block', [box(-240, 0, -560, 240, 1, 560)]], ['huge blocks that join', [box(-256, 0, -256, 256, 3, 256), box(256, 0, -100, 700, 5, 90), box(-300, 0, 200, -100, 3, 900)]]]) for (const sides of ['v1', 'v2']) {
  let long = 0, tris = 0; for (const m of terrainBlockMesh(1, 1, 1, { sides, joined }).children) { const g = m.geometry, p = g.attributes.position, ix = g.index?.array; if (!g.attributes.uv || !ix) continue; check(`${name}, ${sides}: closed`, !open(g)); tris += ix.length / 3;
    for (let i = 0; i < ix.length; i++) { const a = ix[i], b = ix[i % 3 === 2 ? i - 2 : i + 1]; long = Math.max(long, Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b))); } }
  check(`${name}, ${sides}: no overlong triangles`, long < 620, `${Math.round(long)} m`); check(`${name}, ${sides}: still cheap`, tris < 16000, `${tris} triangles`); }
// ---- a wall too thin for a blade of grass, on ground with a turned block: it is built, and quickly (it once looked for room for ever) ----
{ const turned = (part) => ({ ...part, yaw: 30 }), [c] = joinClusters([put('floor', 24, 2, 24, 0, 0, 0), put('thin', 0.5, 2, 12, -8, 2, 0), turned(put('turned', 7, 3, 7, 4, 2, 0))], defOf);
  check('a thin wall beside a turned block joins', c?.blocks.length === 3 && c.blocks.every((b) => b.land)); const t = performance.now(), g = landGroup(c.blocks.map((b) => b.land), { sides: 'v2' });
  check('and is built in no time', g.children.length > 0 && performance.now() - t < 5000, `${Math.round(performance.now() - t)} ms`); }
// ---- seen from below no sky shows between blocks that stand side by side, whether or not they reach equally deep (w, 1 Jan 2027) ----
{ const THREE = await import('three'), block = (x, y, z, w, h, d) => ({ size: [w, h, d], pos: [x, y, z], turn: 0 }), up = new THREE.Vector3(0, 1, 0), ray = new THREE.Raycaster();
  for (const [name, a, b, slope] of [['equally deep', [-4, 0, 0, 8, 4, 8], [4, 0, 0, 8, 4, 8]], ['one deeper', [-4, 0, 0, 8, 4, 8], [4, -6, 0, 8, 10, 8]], ['one lower on top', [-4, 0, 0, 8, 4, 8], [4, 0, 0, 8, 2.4, 8]], ['deeper and lower', [-4, 0, 0, 8, 4, 8], [4, -2, 0, 8, 3, 8]]]) for (const sides of ['v1', 'v2']) {
    const g = landGroup([block(...a), block(...b), { size: [6, 3, 6], pos: [-4, 4, 0], turn: 0.3, shape: { kind: 'slope' } }], { sides }), all = []; g.updateMatrixWorld(true); g.traverse((m) => { if (m.isMesh && m.name !== 'grass-blades') all.push(m); }); let open = 0;
    for (const z of [-3, -1.3, 0.2, 2.9]) for (const x of [-0.15, -0.08, -0.02, 0.001, 0.02, 0.08, 0.15]) { ray.set(new THREE.Vector3(x, -20, z), up); const h = ray.intersectObjects(all)[0]; if (!h || h.point.y > 0.1) open++; }
    check(`from below, ${name}, ${sides}`, open === 0, `${open} of 28 places look through`); } }
console.log(`${walls} walls without a seam; ${n} joined surfaces checked, ${bad} problems`); if (bad) process.exit(1);
