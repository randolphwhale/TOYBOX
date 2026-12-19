// Stream 0B. Level format v3 round trip + v3 engine hooks (CONTRACTS3.md sections 1-2). Run: node dev/qa/format.test.mjs
// '$' part props and level.ext must survive validate / load / toJSON / addParts (paste) / clonePart / minify / unminify / share codes /
// undo-redo; World honours $hidden, $motion, ext.rules, ctx.rng determinism and the ctx.motion / rules / save / camera slots.
import * as THREE from 'three';
const LS = await import('../../src/core/LevelStore.js');
const { LevelStore, minifyLevel, unminifyLevel, encodeShareCode, decodeShareCode, clonePart, normalizeExt, extProps, plainProps, partGroups, ensurePids } = LS;
const H = await import('../../src/editor/History.js');
const { createRng } = await import('../../src/core/rng.js');
let fails = 0, passes = 0;
const ok = (c, name, info = '') => { if (c) passes++; else fails++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const stripIds = (l) => l.parts.map(({ id, ...p }) => p);

const EXT = { v: 3, rules: [{ id: 'r1', name: 'Six coins', when: { on: 'collectedAll', group: 'coins6' }, then: [{ do: 'appear', group: 'bridge' }], once: true }],
  vars: { score: 0 }, dialogues: { hi: { nodes: [{ id: 'a', say: 'Hello', choices: [{ label: 'Bye', goto: null }] }] } }, cutscenes: {}, camera: { volumes: 1 }, kart: {}, battle: {}, home: {}, ghosts: { route: {dt: 1/15, pts: [[0,1,0],[1,1,1]]} }, future: { keep: true } };
const MOTION = { kind: 'path', pts: [[0, 0, 0], [4, 0, 0], [4, 2, 4]], mode: 'pingpong', speed: 3, orient: 'follow', nodes: [{ wait: 0.5 }, {}, { signal: 'B' }] };
const level = { version: 1, name: 'v3 test', settings: { sky: 'day', killY: -30, timeLimit: 0, seed: 7 }, meta: { author: 'x' }, ext: EXT, parts: [
  { id: 'p1', type: 'block', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [20, 1, 20], props: {} },
  { id: 'p2', type: 'coin', pos: [1, 0.5, 1], rot: 0, yaw: 0, scale: [1, 1, 1], props: { $group: 'coins6', $pid: 'c001', $tags: ['gold'] } },
  { id: 'p3', type: 'block', pos: [5, 0, 5], rot: 1, yaw: 15, scale: [2, 1, 2], props: { $group: ['bridge', 'b2'], $hidden: true, $motion: MOTION, $ai: { mode: 'pace', speed: 2 }, $future: { deep: [1, { a: 2 }] } } },
] };

console.log('LevelStore / format');
{
  const v = LevelStore.validate(structuredClone(level));
  ok(v.ok, 'validate ok', v.errors.join('; '));
  ok(same(v.level.parts[2].props, level.parts[2].props), 'validate keeps every $ prop (incl. unknown $future)');
  ok(same(v.level.ext, EXT), 'validate keeps ext (and unknown ext keys)');
  const vs = LevelStore.validate(JSON.stringify(level)); ok(same(vs.level.ext, EXT) && same(vs.level.parts[1].props, level.parts[1].props), 'validate from JSON string');
  const st = new LevelStore(structuredClone(level)); const j = st.toJSON();
  ok(same(j.ext, EXT) && same(j.parts[2].props, level.parts[2].props), 'load + toJSON');
  ok(j.parts[2].props !== st.get('p3').props && j.ext !== st.getLevel().ext, 'toJSON is a deep copy');
  const c = clonePart(level.parts[2]); ok(same(c.props, level.parts[2].props) && c.props.$motion !== level.parts[2].props.$motion, 'clonePart deep-copies $ props');
  const m = minifyLevel(j); ok(same(m.x, EXT), 'minify writes ext under x');
  const um = unminifyLevel(JSON.parse(JSON.stringify(m)));
  ok(same(um.ext, EXT) && same(stripIds(um), stripIds(j)), 'minify -> JSON -> unminify round trip (ids may renumber)');
  const code = await encodeShareCode(j); const dec = await decodeShareCode(code);
  ok(code.startsWith('TB') && same(dec.level.ext, EXT) && same(stripIds(dec.level), stripIds(j)), 'share code round trip', code.slice(0, 4));
  const old = { version: 1, name: 'old', settings: {}, parts: [{ id: 'a', type: 'block', pos: [0, 0, 0] }] };
  const ov = LevelStore.validate(old); ok(ov.ok && ov.level.ext === undefined && minifyLevel(ov.level).x === undefined, 'pre-v3 level: no ext added, minify unchanged');
  ok(same(normalizeExt({ rules: 'bad' }).rules, []) && normalizeExt({}).v === 3 && normalizeExt(null) === null, 'normalizeExt fills defaults');
  const bad = LevelStore.validate({ ...old, ext: [1] }); ok(bad.level.ext === undefined && bad.errors.length === 1, 'malformed ext ignored with an error');
  // store.getExt / setExt
  const s2 = new LevelStore(structuredClone(old)); let evt = 0; s2.on('ext', () => evt++);
  const e1 = s2.getExt(); s2.setExt({ vars: { a: 1 } }); ok(s2.getExt() === e1 && e1.vars.a === 1 && evt === 1 && Array.isArray(e1.rules), 'getExt stable + setExt merges + emits');
  // helpers
  ok(same(Object.keys(extProps(level.parts[2])).sort(), ['$ai', '$future', '$group', '$hidden', '$motion']) && same(plainProps({ props: { a: 1, $b: 2 } }), { a: 1 }), 'extProps / plainProps');
  ok(same(partGroups(level.parts[2]), ['bridge', 'b2']) && same(partGroups(level.parts[1]), ['coins6']) && same(partGroups(level.parts[0]), []), 'partGroups');
  const pl = structuredClone(level); const n = ensurePids(pl, (p) => p.type === 'coin' || p.type === 'block');
  ok(n === 2 && pl.parts[1].props.$pid === 'c001' && pl.parts[0].props.$pid && pl.parts[0].props.$pid !== pl.parts[2].props.$pid, 'ensurePids keeps existing, assigns unique');
}

console.log('copy / paste / undo');
{
  const st = new LevelStore(structuredClone(level));
  // Editor.copy() = structuredClone(selected parts); paste = addParts(clones with new pos) through History.AddParts
  const clip = [structuredClone(st.get('p3')), structuredClone(st.get('p2'))];
  const cmd = new H.AddParts(clip.map((p) => ({ ...structuredClone(p), pos: [p.pos[0] + 3, p.pos[1], p.pos[2]] })), 'Paste');
  const added = cmd.do(st);
  ok(added.length === 2 && added[0].id !== 'p3' && same(added[0].props, level.parts[2].props) && same(added[1].props, level.parts[1].props), 'paste keeps $ props (new ids)');
  cmd.undo(st); ok(st.parts.length === 3, 'undo paste');
  cmd.do(st); ok(st.parts.length === 5 && same(st.parts[3].props, level.parts[2].props), 'redo paste keeps $ props');
  // props edit through PatchParts: add / remove a $ key, undo restores exactly
  const p2 = st.get('p2'); const before = [{ id: 'p2', patch: H.xform(p2) }];
  const afterProps = { ...structuredClone(p2.props), $hidden: true }; delete afterProps.$tags;
  const pc = new H.PatchParts(before, [{ id: 'p2', patch: { ...H.xform(p2), props: afterProps } }]);
  pc.do(st); ok(st.get('p2').props.$hidden === true && !('$tags' in st.get('p2').props), 'PatchParts adds / removes $ keys');
  pc.undo(st); ok(same(st.get('p2').props, level.parts[1].props), 'undo PatchParts restores $ props exactly');
  st.patchParts([{ id: 'p2', patch: { props: { $group: undefined } } }]); ok(!('$group' in st.get('p2').props), 'patchParts: undefined deletes a key');
  // ReplaceLevel (load / new level / ext edits) keeps ext both ways
  const b = st.toJSON(); const a = structuredClone(b); a.ext.vars.score = 5;
  const rl = new H.ReplaceLevel(b, a); rl.do(st); ok(st.getLevel().ext.vars.score === 5, 'ReplaceLevel do keeps ext');
  rl.undo(st); ok(same(st.getLevel().ext, EXT), 'ReplaceLevel undo restores ext');
}

console.log('rng');
{
  const a = createRng(7), b = createRng(7), c = createRng('7x');
  const sa = Array.from({ length: 5 }, () => a()), sb = Array.from({ length: 5 }, () => b());
  ok(same(sa, sb) && sa.every((v) => v >= 0 && v < 1) && c() !== sa[0], 'same seed -> same sequence');
  const f1 = createRng(7).fork('e1')(); const r = createRng(7); r(); r(); ok(r.fork('e1')() === f1, 'fork independent of parent draws');
}

console.log('World v3 hooks');
{
  const { registry } = await import('../../src/registry.js');
  const { kit } = await import('../../src/gfx/meshkit.js');
  const { World } = await import('../../src/play/World.js');
  const errs = []; const oe = console.error; console.error = (...x) => errs.push(x.map(String).join(' '));
  const lv = structuredClone(level); lv.parts.push({ id: 'p9', type: 'start', pos: [0, 0, -4], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} });
  const w = new World(lv, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} } });
  const ctx = w.ctx; const hid = w.entities.find((e) => e.part.id === 'p3'); const coin = w.entities.find((e) => e.part.id === 'p2');
  ok(!!hid && hid.inactive === true && hid.object3D.visible === false && hid.colliders.every((c) => !c.enabled), '$hidden part starts inactive (hidden, colliders off)');
  ok(typeof coin?.setActive === 'function' && !coin.inactive, 'every entity has setActive');
  let ev = 0; ctx.events.on('entityActive', () => ev++);
  ok(hid.setActive(true) === true && !hid.inactive && hid.object3D.visible && hid.colliders.every((c) => c.enabled) && ev === 1, 'setActive(true) restores + emits');
  ok(hid.setActive(true) === false, 'setActive is idempotent');
  ok(ctx.setActive(hid, false, { fx: false }) && hid.inactive && ctx.world.entitiesInRadius(hid.pos, 1).indexOf(hid) < 0, 'ctx.setActive(false); inactive skipped by entitiesInRadius');
  ok(!!ctx.motion?.get(hid) && hid.mover?.spec?.kind === 'path' && !hid._static, '$motion attached via ctx.motion (static -> dynamic)');
  ok(ctx.rules?.rules?.length === 1 && ctx.rules.groups.count('coins6') === 1 && ctx.rules.groups.count('bridge') === 1 && ctx.rules.groups.count('#coin') >= 1, 'ext.rules compiled, groups indexed');
  ok(ctx.rules.debugLog.some((r) => r.trigger === 'levelStart'), 'levelStart fired');
  ok(ctx.save && ctx.save.active === false && typeof ctx.save.markGot === 'function', 'ctx.save inactive default');
  ok(typeof ctx.camera?.hint === 'function' && typeof ctx.camera.clearHint === 'function', 'ctx.camera.hint / clearHint');
  ok(!!ctx.water && typeof ctx.water.sample === 'function', 'ctx.water slot');
  const r1 = [ctx.rng(), ctx.rng()]; for (let i = 0; i < 30; i++) w.update(1 / 60);
  ok(ctx.tick > 0 && ctx.time > 0.45, 'ctx.tick / ctx.time advance', `tick ${ctx.tick} time ${ctx.time.toFixed(3)}`);
  w.restart(); const hid2 = w.entities.find((e) => e.part.id === 'p3');
  ok(same([ctx.rng(), ctx.rng()], r1) && ctx.tick === 0 && ctx.time === 0, 'restart: same rng sequence, tick / time reset');
  ok(hid2?.inactive === true && !!w.ctx.motion.get(hid2) && w.ctx.rules.rules.length === 1, 'restart re-applies $hidden / $motion / rules');
  const sp = ctx.spawn('coin', { pos: [2, 1, 2], props: { $hidden: true } }); ok(sp?.inactive === true, 'spawned entity with $hidden starts inactive');
  const wf = new World(structuredClone(lv), { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} }, fixedStep: true });
  for (let i = 0; i < 60; i++) wf.update(1 / 60 + (i % 3) * 0.004);
  ok(Math.abs(wf.ctx.time - wf.ctx.tick / 100) < 1e-9, 'fixedStep: ctx.time = tick * 0.01 exactly', `tick ${wf.ctx.tick}`);
  w.dispose(); wf.dispose(); console.error = oe;
  ok(errs.length === 0, 'no console errors', errs.slice(0, 3).join(' | ').slice(0, 300));
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
