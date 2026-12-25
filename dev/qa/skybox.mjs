// Successor skybox: data, stamping rules, share codes, pieces and the drawn scene (node, no browser). node dev/qa/skybox.mjs
import assert from 'node:assert/strict';
import { engine, installDomStub } from './lib.mjs';
installDomStub?.();
const imp = (p) => import('../../' + p);
const E = await engine(), THREE = E.THREE;
const { SKYBOX_PIECES, SKYBOX_GROUPS, pieceGeometry } = await imp('src/skybox/pieces.js');
const { cleanSkybox, cleanPiece, skyboxPieces, stampSkybox, wantsSkybox, freshSkybox, LIMITS } = await imp('src/skybox/spec.js');
const { createSkybox } = await imp('src/skybox/scene.js');
const { LevelStore, emptyLevel, minifyLevel, unminifyLevel } = await imp('src/core/LevelStore.js');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };

ok('pieces build, face up and stay small', () => {
  assert(SKYBOX_PIECES.length >= 12); const groups = new Set(SKYBOX_GROUPS.map((g) => g.id));
  for (const d of SKYBOX_PIECES) { assert(groups.has(d.group) && d.label && d.blurb && d.colours.length >= 2 && d.colours.length <= 4, d.id);
    d.colours.forEach((_, c) => { const g = pieceGeometry(d.id, c), t = g.index.count / 3; assert(t > 0 && t <= 1800, d.id + ' ' + t); for (const k of ['position', 'normal', 'color', 'aux']) assert(g.attributes[k].array.every(Number.isFinite), d.id + ' ' + k); });
    assert.equal(pieceGeometry(d.id, 0), pieceGeometry(d.id, 0)); }
});
ok('spec: cleaned, clamped, stable', () => {
  assert.equal(cleanSkybox(null), null); assert.deepEqual(cleanSkybox({ base: 'grass', floor: 0 }), { v: 1, base: 'grass', floor: 0 }); assert(!('floor' in cleanSkybox({ base: 'grass', floor: 1 }))); assert.equal(cleanSkybox(undefined), null); assert.deepEqual(cleanSkybox({ base: 'nope' }), { v: 1, base: 'grass' });
  assert.deepEqual(cleanPiece({ k: 'hill', a: -30, d: 9999, y: NaN, s: 0, r: 360, c: 0, f: 0, m: 0 }), { k: 'hill', a: 330, d: LIMITS.d[1], y: 0, s: LIMITS.s[0] });
  const own = { v: 1, base: 'none', pieces: skyboxPieces(freshSkybox()) }; assert.deepEqual(cleanSkybox(cleanSkybox(own)), cleanSkybox(own)); assert.deepEqual(own.pieces.map(cleanPiece), own.pieces);
  assert.equal(cleanSkybox({ base: 'grass', pieces: [{ k: 'from_the_future', a: 1, d: 200, y: 0, s: 1 }] }).pieces.length, 1); assert.equal(cleanSkybox({ base: 'grass', pieces: Array(999).fill({ k: 'hill' }) }).pieces.length, LIMITS.pieces);
  assert.equal(skyboxPieces({ v: 1, base: 'grass', pieces: [] }).length, 0);
});
ok('save, load and share codes keep the skybox; old levels gain nothing', () => {
  const l = emptyLevel('S'); assert(!('skybox' in l.settings)); assert(!('skybox' in LevelStore.validate(l).level.settings));
  l.settings.skybox = { v: 1, base: 'grass', pieces: [{ k: 'castle', a: 12.5, d: 250, y: 4, s: 0.8, c: 2, f: 1 }] }; l.parts.push({ id: 'p1', type: 'start', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} });
  const back = LevelStore.validate(unminifyLevel(JSON.parse(JSON.stringify(minifyLevel(l))))).level; assert.deepEqual(back.settings.skybox, l.settings.skybox);
  l.settings.skybox = null; assert.equal(LevelStore.validate(JSON.parse(JSON.stringify(l))).level.settings.skybox, null);
});
ok('which levels are moved into the grass world', () => {
  const lv = (types, s = {}) => ({ settings: { sky: 'day', ...s }, parts: types.map((type) => ({ type })) }), isLegacy = E.registry.isLegacy, o = { legacyLibrary: false, isLegacy };
  const legacy = E.registry.allDefs().find((d) => isLegacy(d.id)).id; assert(!isLegacy('start'));
  assert.equal(wantsSkybox(lv(['start']), o), true); assert.equal(wantsSkybox(lv(['start', legacy]), o), false); assert.equal(wantsSkybox(lv(['start']), { ...o, legacyLibrary: true }), false);
  assert.equal(wantsSkybox(lv(['start'], { skybox: null }), o), false); assert.equal(wantsSkybox(lv(['start'], { skybox: { v: 1, base: 'none' } }), o), false); assert.equal(wantsSkybox(lv([]), o), false);
  assert.deepEqual(stampSkybox(lv(['start'])).settings.skybox, { v: 1, base: 'grass' }); assert.equal(stampSkybox(lv(['start'], { skybox: null })).settings.skybox, null);
});
const T = await imp('src/editor/game/templates.js'), B = await imp('src/games/_shared/build.js');
ok('starters begin in the grass world, built-in games do not', () => {
  for (const s of T.LEVEL_STARTERS) assert.equal(s.build({ name: 'x', seed: 3 }).settings.skybox?.base, 'grass', s.id); assert(!('skybox' in new B.LevelBuilder('x').settings));
});
ok('scene: few draws, wedges, live edits, picking, clean-up', () => {
  const root = new THREE.Scene(), sky = createSkybox(root); assert(!sky.group.visible); assert.equal(sky.set(freshSkybox()), true); assert.equal(sky.set(freshSkybox()), false);
  const st = sky.stats(); assert(st.calls <= 8 && st.tris < 60000 && !st.unknown, JSON.stringify(st)); console.log('   grass world', JSON.stringify(st));
  sky.setEditing(true); const i = sky.pieces().findIndex((p) => p.k === 'castle'), p = sky.pieces()[i]; root.updateMatrixWorld(true);
  const at = sky.objectFor(i).position.clone(); at.y += 40; const from = at.clone().add(new THREE.Vector3(0, 300, 0)); assert.equal(sky.pick(new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0))), i);
  sky.updatePiece(i, { ...p, a: 90, d: 200, y: 10 }); const q = sky.objectFor(i).position; assert(Math.abs(q.x - 200) < 1e-6 && Math.abs(q.z) < 1e-6 && q.y === -24);
  sky.set({ v: 1, base: 'none', pieces: [{ k: 'zzz', a: 0, d: 200, y: 0, s: 1 }] }); assert.equal(sky.stats().calls, 0); sky.set(null); assert(!sky.group.visible); sky.dispose(); assert.equal(root.children.length, 0);
});
console.log(`[skybox] PASS ${n}`);
