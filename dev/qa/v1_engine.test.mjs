// Stream V1-11 (engine services). Run: node dev/qa/v1_engine.test.mjs
// Instancing with per-instance motion, instanced collectibles, actor rig batching (skinned merge), deterministic simulation
// randomness, engine replay record / play, perf counters, blob shadows + shadow-casting policy.
import * as THREE from 'three';
import { engine, makeWorld, silence, showcases, stubInput, setInput } from './lib.mjs';
const { InstanceSet, acquireInstanceSet, releaseInstanceSet, instanceSetOf, bindInstance, spinProxy } = await import('../../src/gfx/instancing.js');
const { createActorBatcher } = await import('../../src/gfx/actorBatch.js');
const { createBlobShadows, softShadowTexture } = await import('../../src/gfx/particles.js');
const { stateHash, REPLAY_BUTTONS } = await import('../../src/play/GameState.js');
const E = await engine();
let fails = 0, passes = 0;
const ok = (c, name, info = '') => { if (c) passes++; else fails++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const kit = E.kit;
const P = (id, type, pos, props = {}, extra = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props, ...extra });
const fakeRenderer = { info: { render: { frame: 0 } } };
const render = (scene) => { scene.updateMatrixWorld(); scene.onBeforeRender(fakeRenderer, scene, null, null); };
const matAt = (set, id, part = 0) => { const m = new THREE.Matrix4(); set.parts[part].mesh.getMatrixAt(id, m); return m; };
const posOf = (m) => new THREE.Vector3().setFromMatrixPosition(m);

console.log('instancing: per-instance motion');
{
  const scene = new THREE.Scene(); const host = new THREE.Group(); scene.add(host);
  const set = acquireInstanceSet(host, 'coin', () => kit.coinMesh(0.4), { merge: true });
  ok(set.parts.length <= 3, 'one InstancedMesh per template mesh (any number of coins = 3 draws)', set.parts.length + ' parts');
  { const t = new THREE.Group(); for (const c of [0xff0000, 0x00ff00, 0x0000ff]) t.add(kit.at(kit.box(0.2, 0.2, 0.2, c), c / 0xffffff, 0, 0)); const s3 = new InstanceSet(t, { merge: true }); ok(s3.parts.length === 1, 'merge: differently coloured pieces of one look collapse into one palette draw'); s3.dispose(); }
  ok(instanceSetOf(host, 'coin') === set && acquireInstanceSet(host, 'coin', () => null) === set, 'pool shares one set per (host, key)');
  const nodes = []; const ids = [];
  for (let i = 0; i < 40; i++) { const n = new THREE.Group(); n.position.set(i, 1, 0); scene.add(n); nodes.push(n); ids.push(set.add()); set.bind(ids[i], n); }
  ok(set.capacity >= 40 && set.count === 40, 'grows past its capacity', `cap ${set.capacity}`);
  render(scene);
  ok(posOf(matAt(set, ids[7])).distanceTo(new THREE.Vector3(7, 1, 0)) < 1e-5, 'bound instance copies its node world matrix (same frame, via scene hook)');
  nodes[7].position.set(3, 9, -2); nodes[7].rotation.y = 1.2; render(scene);
  ok(posOf(matAt(set, ids[7])).distanceTo(new THREE.Vector3(3, 9, -2)) < 1e-5, 'moving node: instance follows next frame');
  nodes[8].visible = false; render(scene);
  ok(matAt(set, ids[8]).determinant() === 0, 'hidden node: instance collapses');
  nodes[8].visible = true; scene.remove(nodes[9]); render(scene);
  ok(matAt(set, ids[8]).determinant() !== 0 && matAt(set, ids[9]).determinant() === 0, 'shown again; detached node (LOD) hides');
  const par = new THREE.Group(); scene.add(par); par.add(nodes[10]); par.position.set(100, 0, 0); render(scene);
  ok(Math.abs(posOf(matAt(set, ids[10])).x - 110) < 1e-5, 'parent transform applies (world space)');
  set.remove(ids[3]); ok(set.count === 39 && set.add() === ids[3], 'remove frees the slot for reuse');
  releaseInstanceSet(host, 'coin'); ok(instanceSetOf(host, 'coin') === set, 'still referenced once');
  releaseInstanceSet(host, 'coin'); ok(!instanceSetOf(host, 'coin') && !set.object.parent, 'last release disposes and detaches');
  const h = bindInstance(host, 'k', () => kit.coinMesh(0.3), nodes[0], { merge: true }); ok(!!h && instanceSetOf(host, 'k').count === 1, 'bindInstance acquire + add + bind');
  h.dispose(); h.dispose(); ok(!instanceSetOf(host, 'k'), 'bindInstance dispose releases (idempotent)');
  const ctx = { root: host, settings: {} };
  const v = spinProxy(ctx, 'coinS', () => { const g = new THREE.Group(); const s = new THREE.Group(); s.name = 'spin'; s.position.y = 0.25; s.add(kit.coinMesh(0.4)); g.add(s); return g; });
  ok(!!v && v.object3D.getObjectByName('spin')?.position.y === 0.25, 'spinProxy keeps the spin offset on its proxy');
  ok(!spinProxy({ root: host, settings: { noInstancing: true } }, 'x', () => new THREE.Group()), 'settings.noInstancing opts out');
  v.dispose();
}

console.log('instanced collectibles in a World');
{
  const level = { version: 1, name: 'v1 coins', settings: {}, parts: [P('g', 'block', [0, -1, 0], {}, { scale: [40, 1, 40] }), P('s', 'start', [0, 0, -6]),
    ...Array.from({ length: 30 }, (_, i) => P('c' + i, 'coin', [(i % 10) - 5, 0.5, Math.floor(i / 10) * 2 + 2])), P('r', 'coin_ring', [0, 1, 12], { count: 12 }), P('l', 'coin_line', [6, 1, 0], { count: 6 }),
    P('k', 'key', [3, 0.5, -3]), P('h', 'heart', [-3, 0.5, -3]), P('pu', 'pu_wings', [0, 0.5, -3]), P('pm', 'coin', [8, 0.5, 8], { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 6]], speed: 3, mode: 'pingpong' } })] };
  const q = silence(); const scene = new THREE.Scene(); const w = await makeWorld(level, { scene }); q.restore();
  const sets = w.root.children.filter((c) => c.userData.instanceSet).map((c) => c.userData.instanceSet);
  const byName = Object.fromEntries(sets.map((s) => [s.object.name, s]));
  ok(byName['inst:coin']?.count === 31, '31 coins share one instance set', String(byName['inst:coin']?.count));
  ok(byName['inst:coin:0.35']?.count === 18, 'coin ring + line coins are instances too', String(byName['inst:coin:0.35']?.count));
  ok(!!byName['inst:key'] && !!byName['inst:heart'] && !!byName['inst:pu:wings'], 'keys, hearts, pickups instanced');
  let meshes = 0; for (const e of w.entities) if (/coin|key|heart|pu_/.test(e.part.type)) e.object3D.traverse((o) => { if (o.isMesh) meshes++; });
  ok(meshes === 0, 'collectible entities carry no meshes of their own', String(meshes));
  const mover = w.entities.find((e) => e.part.id === 'pm'); const z0 = mover.pos.z;
  for (let i = 0; i < 30; i++) w.update(1 / 60);
  render(scene);
  const inst = byName['inst:coin']; let found = false;
  for (let i = 0; i < inst.top; i++) { const p = posOf(matAt(inst, i)); if (Math.abs(p.x - mover.pos.x) < 0.01 && Math.abs(p.z - mover.pos.z) < 0.01) found = true; }
  ok(mover.pos.z !== z0 && found, 'a coin on a $motion path: its instance moves with it', `z ${z0} -> ${mover.pos.z.toFixed(2)}`);
  // collect one: player teleports onto a coin
  const c0 = w.entities.find((e) => e.part.id === 'c0'); w.player.pos.copy(c0.pos); const coins0 = w.game.coins;
  for (let i = 0; i < 40; i++) w.update(1 / 60);
  render(scene);
  ok(w.game.coins > coins0 && inst.count === 30, 'collecting frees the instance', `coins ${w.game.coins}, instances ${inst.count}`);
  w.restart(); const s2 = w.root.children.filter((c) => c.userData.instanceSet);
  ok(s2.find((c) => c.name === 'inst:coin')?.userData.instanceSet.count === 31, 'restart rebuilds the sets (no leak)');
  w.dispose(); ok(!w.root.children.length, 'dispose leaves nothing behind');
}

console.log('actor rig batching (skinned merge)');
{
  const scene = new THREE.Scene(); const root = new THREE.Group(); scene.add(root);
  const mk = () => { const o = new THREE.Group(); const body = kit.box(0.6, 1, 0.4, 0xff0000); body.position.y = 0.5; o.add(body); const arm = new THREE.Group(); arm.position.set(0.4, 0.9, 0); arm.add(kit.at(kit.box(0.15, 0.6, 0.15, 0x00ff00), 0, -0.3, 0)); o.add(arm); const head = kit.sphere(0.3, 0xffcc99); head.position.y = 1.3; o.add(head); const eye = kit.sphere(0.05, 0x000000); eye.position.set(0.1, 1.35, 0.27); o.add(eye); return { o, arm, head, eye }; };
  const a = mk(); root.add(a.o);
  const ent = { object3D: a.o, pos: new THREE.Vector3(), alive: true, part: { type: 'test_actor' } };
  const world = { entities: [ent], player: null, level: { settings: {} } };
  const ab = createActorBatcher(world, scene);
  for (let i = 0; i < 3; i++) render(scene);
  const row = ab.inspect()[0];
  ok(row.state === 'merged' && row.bones > 1, 'animated multi-mesh entity becomes a skinned rig without an observation window', JSON.stringify(row));
  const sk = a.o.children.find((c) => c.isSkinnedMesh);
  ok(!!sk && sk.skeleton.bones.length === row.bones, 'one SkinnedMesh per material bucket, bones = meshes');
  a.arm.rotation.z = 1.0; a.o.position.x = 5; render(scene);
  ok(ab.inspect()[0].state === 'merged', 'limb animation and root motion keep the merge (no restore)');
  // bone of the arm mesh equals arm mesh matrix relative to the root
  a.o.updateMatrixWorld(true); const armMesh = a.arm.children[0]; const bi = sk.skeleton.bones.findIndex((_, i) => true) >= 0 ? sk.skeleton.bones.map((b, i) => i).find((i) => { const rel = new THREE.Matrix4().copy(a.o.matrixWorld).invert().multiply(armMesh.matrixWorld); return sk.skeleton.bones[i].matrixWorld.equals(rel); }) : -1;
  ok(bi != null && bi >= 0, 'a bone matrix tracks the animated mesh (root-relative)');
  a.head.visible = false; render(scene);
  const hb = sk.skeleton.bones.find((b) => b.matrixWorld.determinant() === 0);
  ok(!!hb, 'hiding a mesh collapses its bone');
  ok(ab.suspend(ent, true) && armMesh.layers.mask === 1 && sk.layers.mask === 0, 'suspend (hit flash): originals drawn, merge kept');
  { const em = a.head.material.emissive.clone(); a.head.material.emissive.setRGB(0.9, 0.9, 0.9); render(scene); a.head.material.emissive.copy(em); }
  ok(ab.suspend(ent, false) && sk.layers.mask === 1 && armMesh.layers.mask === 0, 'resume: merged again');
  render(scene); ok(ab.inspect()[0].state === 'merged', 'a tint that ended where it started costs no re-plan');
  a.head.material = kit.mat(0x123456); render(scene);
  ok(ab.inspect()[0].state === 'observe' && armMesh.layers.mask === 1, 'material swap restores the originals');
  ab.dispose(); ok(!a.o.children.some((c) => c.isSkinnedMesh), 'dispose restores');
}

console.log('determinism + replay');
{
  const sc = (await showcases('Emberhold'))[0] || (await showcases(''))[0];
  const runHash = async (warm) => {
    const q = silence();
    if (warm) { for (let i = 0; i < 50; i++) new THREE.MeshBasicMaterial(); } // shifts the global Math.random stream (UUIDs)
    const w = await makeWorld(sc.level, { scene: false }); const inp = w.input;
    const hs = [];
    for (let f = 0; f < 240; f++) { inp.move.z = f % 120 < 100 ? 1 : 0; inp.move.x = Math.sin(f / 40) * 0.4; w.update(1 / 60); if (f % 60 === 59) hs.push(stateHash(w)); }
    w.dispose(); q.restore(); return hs.join(',');
  };
  const a = await runHash(false), b = await runHash(true);
  ok(a === b, `same level twice (one with a shifted global random stream) -> identical state hashes (${sc.key})`);
  // engine replay: record in world A, play back in world B
  const q = silence();
  const A = await makeWorld(sc.level, { scene: false }); setInput(A, stubInput()); A.sim.record({ hashEvery: 20 });
  for (let f = 0; f < 180; f++) { A.input.move.z = 1; A.input.move.x = f > 90 ? -0.5 : 0.3; A.input.jump.held = f % 50 < 8; if (f % 50 === 0) A.input.jump.pressed = true; A.update(1 / 60); }
  const rec = A.sim.stopRecording(); const endA = stateHash(A); A.dispose();
  const B = await makeWorld(sc.level, { scene: false }); setInput(B, stubInput()); let ended = null;
  for (let f = 0; f < +(process.env.PRE ?? 30); f++) B.update(1 / 60); // play() restarts a World that already ran
  B.sim.play(rec, { onEnd: (r) => { ended = r; } });
  for (let f = 0; f < 200; f++) B.update(1 / 60);
  q.restore();
  ok(rec.frames.length === 180 && rec.hashes.length === 9 && rec.frames.some((r) => r[2] & 1), 'recording: 180 rows, hash every 20 frames, jump bits', `${rec.frames.length} rows, ${rec.hashes.length} hashes`);
  ok(ended && ended.frames === 180 && ended.mismatch === -1, 'replay in a fresh World: no hash mismatch', JSON.stringify(ended));
  ok(REPLAY_BUTTONS[0] === 'jump' && REPLAY_BUTTONS.length === 10, 'button bit order shared with dev/qa/replay.mjs');
  B.dispose();
}

console.log('perf counters');
{
  const sc = (await showcases('Sunny_Summit'))[0];
  const q = silence(); const w = await makeWorld(sc.level, { scene: new THREE.Scene() });
  for (let i = 0; i < 61; i++) w.update(1 / 60);
  const p = w.sim.perf(); q.restore();
  ok(p.ents > 0 && p.awake + p.slow + p.frozen + p.statics === p.ents, 'entity activation counts', `${p.ents} ents, ${p.awake} awake, ${p.statics} static`);
  ok(p.subs >= 1 && p.frame > 0 && Number.isFinite(p.sys.pre) && Number.isFinite(p.entsMs), 'substeps, frame ms, system / entity ms');
  ok(Array.isArray(p.hot) && p.hot.length > 0 && p.hot[0].type, 'hot entity types sampled', p.hot.slice(0, 3).map((h) => h.type).join(' '));
  ok(p.inst && p.inst.sets > 0 && p.batch && p.batch.staticOut > 0, 'instancing + batching stats', JSON.stringify(p.inst) + ' ' + JSON.stringify(p.batch));
  w.dispose();
}

console.log('blob shadows + shadow policy');
{
  const level = { version: 1, name: 'v1 blobs', settings: {}, parts: [P('g', 'block', [0, -1, 0], {}, { scale: [40, 1, 40] }), P('s', 'start', [0, 0, -6]), P('e1', 'enemy_walker', [2, 0, 2]), P('e2', 'enemy_flyer', [-2, 3, 2]), P('b', 'enemy_boss', [0, 0, 14])] };
  const q = silence(); const w = await makeWorld(level, { scene: new THREE.Scene() });
  for (let i = 0; i < 5; i++) w.update(1 / 60); q.restore();
  const sys = w._sys.post.find((r) => r.name === 'blobShadows')?.sys;
  ok(!!sys, 'World runs a blobShadows system (post phase)');
  ok(sys.count >= 3, 'every visible actor gets a blob', String(sys.count));
  const walker = w.entities.find((e) => e.part.id === 'e1'), boss = w.entities.find((e) => e.part.id === 'b');
  let wc = 0, bc = 0; walker.object3D.traverse((o) => { if (o.isMesh && o.castShadow) wc++; }); boss.object3D.traverse((o) => { if (o.isMesh && o.castShadow) bc++; });
  ok(wc === 0 && bc > 0, 'policy: small actors stop casting map shadows, the boss keeps them', `walker ${wc}, boss ${bc}`);
  const blob = w.root.getObjectByName('blob-shadows'); ok(!!blob && blob.count === sys.count, 'one instanced draw for all blobs');
  ok(softShadowTexture().image.width === 64, 'softShadowTexture 64x64');
  w.restart(); for (let i = 0; i < 3; i++) w.update(1 / 60);
  ok(w.root.children.filter((c) => c.name === 'blob-shadows').length === 1, 'restart: exactly one blob mesh');
  w.dispose();
  const q2 = silence(); const w2 = await makeWorld({ ...level, settings: { blobShadows: false } }, { scene: new THREE.Scene() }); w2.update(1 / 60); q2.restore();
  let wc2 = 0; w2.entities.find((e) => e.part.id === 'e1').object3D.traverse((o) => { if (o.isMesh && o.castShadow) wc2++; });
  ok(!w2.root.getObjectByName('blob-shadows') && wc2 > 0, 'settings.blobShadows:false: no blobs, map shadows kept');
  w2.dispose();
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exitCode = fails ? 1 : 0;
