// Fix stream F1 (Camera). Run: node dev/qa/f1_camera.test.mjs
// The user's report: "when there is something between the player character and the camera, the camera jumps in front of
// that thing and as a result zooms super close". F1 redesign: occluders between lens and hero are dithered (shader level,
// gfx/occluderFade.js) and the hero's silhouette shows through (gfx/silhouette.js); the lens only comes in when its own
// spot would be inside a solid or an enclosing interior wall stands between, eased, rate-limited, never closer than a
// sensible minimum unless the only alternative is a lens inside a solid. These checks would all have failed before F1.
//   scenes: pillar, giant thin wall behind the hero, thick cliff behind, under a bridge, tree + fence, tight corridor
//   (orbiting into the walls), interior room (pull-in only with >= 3 m of room), low ceiling tunnel;
//   units: the shader patch (kit, plain, instanced, batched), the CPU mirror of the dither cone, the gate timing,
//   material keys for batching, the silhouette ghosts.
import * as THREE from 'three';
import { engine, makeWorld, silence, stubInput, setInput } from './lib.mjs';
const E = await engine(); void E;
const { MASK } = await import('../../src/core/constants.js');
const { createOccluderFade, installOccluder, patchOccShader, isOccPatched, OCC } = await import('../../src/gfx/occluderFade.js');
const { mat, batchMaterial, materialKey, isKitShaded } = await import('../../src/gfx/materials.js');
const { attachSilhouette, GHOST_ORDER, HERO_ORDER } = await import('../../src/gfx/silhouette.js');
const { MIN_DIST, MIN_IN } = await import('../../src/play/camera/collision.js');

let fails = 0, passes = 0;
const ok = (c, name, info = '') => { if (c) passes++; else fails++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
// ('block' is 2 x 1 x 2 m at scale 1, bottom-centre origin)
const P = (id, type, pos, scale = [1, 1, 1], extra = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale, props: {}, ...extra });
const DEG = Math.PI / 180;
const level = (parts, size = 160) => ({ version: 1, name: 'f1 camera', settings: {}, parts: [P('g', 'block', [0, -1, 0], [size / 2, 1, size / 2]), P('s', 'start', [0, 0, 0]), ...parts] });
async function world(lvl) { const q = silence(); try { const w = await makeWorld(lvl, { scene: false }); const inp = stubInput(); setInput(w, inp); w.ctx.player.iframes = 1e9; return { w, inp, p: w.ctx.player, cam: w.camera, rig: w.camera.rig }; } finally { q.restore(); } }
const _v = new THREE.Vector3(), _o = { out: [] };
// (narrow posts excepted, like camera.metrics: the lens may graze a pole, which then dissolves at the lens)
const lensInSolid = (w, cp) => w.col.overlapCylinder(_v.set(cp.x, cp.y - 0.09, cp.z), 0.09, 0.18, MASK.SOLID, _o).some((k) => !k.flags?.oneWay && !k.flags?.water && (k.maxX - k.minX >= 0.6 || k.maxZ - k.minZ >= 0.6));
// hero hidden and NOT covered by the dither (the metric's definition)
function hiddenUncovered(w, rig, p) {
  const cp = rig.camera.position, chest = new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z), d = chest.clone().sub(cp), L = d.length(); d.normalize();
  let from = 0; const o = cp.clone();
  for (let k = 0; k < 6; k++) {
    const h = w.col.raycast(o, d, L - from, MASK.SOLID, { skipOneWay: true, camera: true });
    if (!h || from + h.dist >= L - 0.25) return false;
    const pt = o.clone().addScaledVector(d, h.dist);
    if (!rig.fade.covers(h.collider, pt)) return true;
    from += h.dist + 0.05; o.copy(cp).addScaledVector(d, from);
  }
  return false;
}
// place the hero at pos facing yaw (deg) and the camera behind it
function place(w, p, rig, pos, yawDeg) { const y = yawDeg * DEG; p.pos.set(...pos); p.vel.set(0, 0, 0); p.yaw = y; if (p.body) { p.body.pos?.copy?.(p.pos); } rig.yaw = y; w.camera.snapBehind(); }
// run n frames, gathering camera stats
function run(S, n, each) {
  const { w, p, rig } = S; const st = S.st || (S.st = { camIn: 0, minChest: Infinity, maxStep: 0, hidden: 0, kMax: 0, minClip: Infinity, frames: 0 });
  const q = silence();
  try {
    for (let i = 0; i < n; i++) {
      each?.(i); const fc0 = rig.camera.position.distanceTo(rig.follow.focus);
      w.update(1 / 60);
      const cp = rig.camera.position; st.frames++;
      if (lensInSolid(w, cp)) st.camIn++;
      st.minChest = Math.min(st.minChest, cp.distanceTo(_v.set(p.pos.x, p.pos.y + 1, p.pos.z)));
      st.maxStep = Math.max(st.maxStep, fc0 - cp.distanceTo(rig.follow.focus));
      if (hiddenUncovered(w, rig, p)) st.hidden++;
      st.kMax = Math.max(st.kMax, rig.fade.k); st.minClip = Math.min(st.minClip, rig.clipDist);
    }
  } finally { q.restore(); }
  return st;
}
const fmt = (st) => `camIn ${st.camIn}, minChest ${st.minChest.toFixed(2)} m, maxStep ${st.maxStep.toFixed(2)} m, hidden ${st.hidden}/${st.frames}, gate ${st.kMax.toFixed(2)}, minClip ${st.minClip.toFixed(2)}`;

console.log('1. pillar between the lens and the hero (was: lens jumped in front of it)');
{
  // the hero runs +X past a 1.6 x 8 x 1.6 pillar; the camera sits to the -Z side looking +Z, so the pillar crosses the view
  const S = await world(level([P('pil', 'block', [0, 0, -4], [0.8, 8, 0.8])]));
  place(S.w, S.p, S.rig, [-6, 0, 0], 0);
  S.rig.settings.align = 'off';
  run(S, 20);
  const st = run(S, 130, () => { S.inp.move.x = -0.9; S.inp.move.z = 0; });
  ok(st.camIn === 0, 'lens never inside the pillar', fmt(st));
  ok(st.minClip >= 0.95 * S.rig._desiredDist, 'no pull-in: the lens keeps its distance while the pillar passes', `minClip ${st.minClip.toFixed(2)} of ${S.rig._desiredDist.toFixed(2)}`);
  ok(st.kMax > 0.95, 'the occluder dither gate opened while the pillar hid the hero', st.kMax.toFixed(2));
  ok(st.hidden <= 3, 'hero never hidden by an undithered pillar (<= 3 ramp frames)', String(st.hidden));
}

console.log('2. giant thin wall right behind the hero (camera beyond it: look through, never crowd the hero)');
{
  // wall 40 x 20 x 0.6 at z = -1.5; hero at z = 0 facing +Z, camera behind (-Z) => beyond the wall
  const S = await world(level([P('wall', 'block', [0, 0, -1.5], [20, 20, 0.3])]));
  place(S.w, S.p, S.rig, [0, 0, 0], 0);
  const st = run(S, 120);
  ok(st.camIn === 0, 'lens never inside the wall', fmt(st));
  ok(st.minChest >= MIN_DIST, `lens never closer than ${MIN_DIST} m to the hero`, st.minChest.toFixed(2));
  ok(S.rig.fade.k > 0.95 && st.hidden <= 3, 'the wall is dithered around the hero (gate open, hero covered)', `k ${S.rig.fade.k.toFixed(2)}, hidden ${st.hidden}`);
  // and walking along it: no pumping
  const st2 = run(S, 120, () => { S.inp.move.x = 1; S.inp.move.z = 0; });
  ok(st2.maxStep <= 0.6, 'walking along the wall: no lens jumps', fmt(st2));
}

console.log('3. thick cliff behind the hero (lens spot inside rock: comes out of it, smoothly, prefers to turn / rise)');
{
  const S = await world(level([P('cliff', 'block', [0, 0, -9], [15, 14, 7])]));
  place(S.w, S.p, S.rig, [0, 0, -1.2], 0);
  const st = run(S, 200);
  ok(st.camIn === 0, 'lens never inside the cliff', fmt(st));
  const cp = S.rig.camera.position, d = cp.distanceTo(_v.set(S.p.pos.x, S.p.pos.y + 1, S.p.pos.z));
  ok(d >= 2.0, 'after settling the lens has room (turned / raised instead of staying cramped)', `${d.toFixed(2)} m, yaw ${(S.rig.yaw / DEG).toFixed(0)}°, pitch ${(S.rig.pitchEff / DEG).toFixed(0)}°`);
  // backing into it from the open: the pull-in is eased, never a pop
  const S2 = await world(level([P('cliff', 'block', [0, 0, -16], [15, 14, 7])]));
  place(S2.w, S2.p, S2.rig, [0, 0, 6], 0); S2.rig.settings.align = 'off';
  const st2 = run(S2, 120, () => { S2.inp.move.z = -0.35; });
  ok(st2.camIn === 0 && st2.maxStep <= 0.6, 'walking back toward a cliff: the lens eases in (<= 0.6 m per frame)', fmt(st2));
}

console.log('4. under a bridge (the deck is dithered; the lens stays up and far)');
{
  const S = await world(level([P('deck', 'block', [0, 3.2, 6], [4, 0.5, 12]), P('pa', 'block', [-4.5, 0, 6], [0.4, 3.2, 0.4]), P('pb', 'block', [4.5, 0, 6], [0.4, 3.2, 0.4])]));
  place(S.w, S.p, S.rig, [0, 0, -4], 0); S.rig.settings.align = 'off';
  const st = run(S, 150, () => { S.inp.move.z = 0.8; });
  ok(st.camIn === 0, 'lens never inside the deck', fmt(st));
  ok(st.minChest >= 4, 'no zoom under the bridge (lens >= 4 m from the hero)', st.minChest.toFixed(2));
  ok(st.hidden <= 4, 'the deck is dithered whenever it hides the hero', String(st.hidden));
}

console.log('5. tree + fence + lamp posts between (decor never pulls the lens in)');
{
  const S = await world(level([P('t', 'tree', [0, 0, -3.5]), P('f', 'fence', [3, 0, -3], [3, 1, 1]), P('l1', 'lamp_post', [-3, 0, -3.8]), P('l2', 'lamp_post', [6, 0, -4])]));
  place(S.w, S.p, S.rig, [-8, 0, 0], 0); S.rig.settings.align = 'off';
  const st = run(S, 160, () => { S.inp.move.x = -0.9; S.inp.move.z = 0; });
  ok(st.camIn === 0, 'lens never inside decor', fmt(st));
  ok(st.minClip >= 0.9 * S.rig._desiredDist, 'no pull-in past decor', `minClip ${st.minClip.toFixed(2)}`);
  ok(st.hidden <= 4, 'decor dithered whenever it hides the hero', String(st.hidden));
}

console.log('6. tight corridor (2 m wide, roofed): run along it, then orbit the camera into the walls');
{
  const parts = [P('wl', 'block', [-1.3, 0, 10], [0.3, 4, 15]), P('wr', 'block', [1.3, 0, 10], [0.3, 4, 15]), P('rf', 'block', [0, 4, 10], [1.6, 0.4, 15])];
  const S = await world(level(parts));
  place(S.w, S.p, S.rig, [0, 0, 2], 0);
  const st = run(S, 90, () => { S.inp.move.z = 1; S.inp.move.x = 0; });
  ok(st.camIn === 0 && st.maxStep <= 0.6, 'running along the corridor: never in a wall, no jumps', fmt(st));
  S.st = null;
  const st2 = run(S, 150, (i) => { S.inp.move.z = 0; S.inp.look.dx = i < 100 ? 14 : 0; S.inp.lookActive = i < 100; });
  ok(st2.camIn === 0, 'orbiting into the corridor walls: lens never inside them', fmt(st2));
  ok(st2.minChest >= 1.5, 'and never crowds the hero', st2.minChest.toFixed(2));
  ok(st2.hidden <= 6, 'walls / roof between are dithered', String(st2.hidden));
}

console.log(`7. interior room (12 x 5 x 12, door): pull in front of a wall only with >= ${MIN_IN} m of room`);
{
  const parts = [P('n', 'block', [0, 0, 6], [6.3, 5, 0.3]), P('s1', 'block', [-4, 0, -6], [2.3, 5, 0.3]), P('s2', 'block', [4, 0, -6], [2.3, 5, 0.3]), P('e', 'block', [6, 0, 0], [0.3, 5, 6]), P('wst', 'block', [-6, 0, 0], [0.3, 5, 6]), P('roof', 'block', [0, 5, 0], [6.3, 0.5, 6.3])];
  const S = await world(level(parts));
  // hero at the room's north side facing north: 10 m of room behind -> the lens stays inside, in front of the south wall
  place(S.w, S.p, S.rig, [3.5, 0, 2.5], 0);
  const st = run(S, 150);
  const cp = S.rig.camera.position;
  ok(st.camIn === 0 && st.maxStep <= 0.6, 'lens never inside walls or roof, no jumps', fmt(st));
  ok(S.rig.indoor === true, 'room detected (ceiling + walls around)');
  ok(Math.abs(cp.x) < 5.8 && Math.abs(cp.z) < 5.8 && cp.y < 4.8, 'lens stays inside the room (in front of the wall, under the roof)', cp.toArray().map((v) => v.toFixed(2)).join(','));
  ok(st.minChest >= MIN_IN - 0.2, 'and keeps real room to the hero', st.minChest.toFixed(2));
  // hero backed against the south wall (< MIN_IN of room): look through the wall instead of crowding
  const S2 = await world(level(parts));
  place(S2.w, S2.p, S2.rig, [3, 0, -4.6], 0);
  const st2 = run(S2, 120);
  ok(st2.camIn === 0 && st2.minChest >= MIN_DIST, `wall closer than ${MIN_IN} m: lens outside, wall dithered, hero not crowded`, fmt(st2));
  ok(st2.hidden <= 4, 'hero covered by the dither / visible', String(st2.hidden));
}

console.log('8. low tunnel (ceiling 2.6 m): no lens in the ceiling, no pops');
{
  const parts = [P('tl', 'block', [-2.5, 0, 10], [0.5, 2.6, 12]), P('tr', 'block', [2.5, 0, 10], [0.5, 2.6, 12]), P('tc', 'block', [0, 2.6, 10], [3, 3, 12])];
  const S = await world(level(parts));
  place(S.w, S.p, S.rig, [0, 0, -6], 0);
  const st = run(S, 200, () => { S.inp.move.z = 1; });
  ok(st.camIn === 0, 'entering and running through the tunnel: lens never inside rock', fmt(st));
  ok(st.maxStep <= 0.6, 'no lens jumps at the tunnel mouth', st.maxStep.toFixed(2));
}

console.log('9. shader patch (one program per material kind; instanced + batched world positions)');
{
  const fake = (lib) => ({ uniforms: THREE.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader });
  const sh = fake(THREE.ShaderLib.standard);
  ok(patchOccShader(sh) && sh.fragmentShader.includes('tbOccDither();') && sh.vertexShader.includes('vTbOccW') && sh.vertexShader.includes('instanceMatrix * tbOccW') && sh.vertexShader.includes('batchingMatrix * tbOccW'), 'patch writes world position (instancing + batching aware) and discards in the fragment stage');
  ok(sh.uniforms.uOccA === OCC.uOccA && sh.uniforms.uOccP === OCC.uOccP, 'all programs share one set of uniforms (one update per frame)');
  ok(!patchOccShader(sh), 'idempotent');
  const kit = mat(0x77aa55, { ao: 0.3 }); const ksh = fake(THREE.ShaderLib.toon); kit.onBeforeCompile(ksh);
  ok(ksh.fragmentShader.includes('tbOccDither') && isOccPatched(kit) && isKitShaded(kit), 'kit toon materials carry the patch from creation (no recompile, still kit-shaded)');
  const bv = batchMaterial(kit).material; const bsh = fake(THREE.ShaderLib.toon); bv.onBeforeCompile(bsh);
  ok(bsh.fragmentShader.includes('tbOccDither') && bsh.vertexShader.includes('aoBase'), 'static-batch variants of kit materials dither too');
  const a = new THREE.MeshStandardMaterial({ color: 0x336699 }), b = new THREE.MeshStandardMaterial({ color: 0x336699 });
  installOccluder(a); installOccluder(b);
  ok(materialKey(a) === materialKey(b) && !materialKey(a).startsWith('u:') && isKitShaded(a), 'plain materials patched by the sweep still merge in static / actor batches');
  const c = a.clone(); ok(!isOccPatched(c) && installOccluder(c), 'a clone (Material.copy drops onBeforeCompile) is detected and re-patched');
  ok(!installOccluder(new THREE.ShaderMaterial()) && !installOccluder(new THREE.PointsMaterial()), 'shader / points / sprite materials are left alone');
}

console.log('10. dither cone (CPU mirror of the shader) and gate timing');
{
  const fade = createOccluderFade();
  const lens = new THREE.Vector3(0, 4, -9), chest = new THREE.Vector3(0, 1, 0);
  fade.setSight(lens, chest, { feetY: 0.12, pixel: 1 });
  const mid = lens.clone().lerp(chest, 0.6);
  ok(fade.coverAt(mid) === 1, 'gate closed: nothing dithers');
  let t = 0; while (fade.k < 1 && t < 1) { fade.occlude(true); fade.update(1 / 60); t += 1 / 60; }
  ok(t <= 0.1, 'gate opens in <= 0.1 s', t.toFixed(3) + ' s');
  ok(fade.coverAt(mid) < 0.35, 'on the sight line, between lens and hero: stippled to ~28 % coverage', fade.coverAt(mid).toFixed(2));
  ok(fade.coverAt(chest.clone().add(new THREE.Vector3(0, 0, 1))) === 1, 'behind the hero: untouched');
  ok(fade.coverAt(lens.clone().lerp(chest, 0.6).add(new THREE.Vector3(3, 0, 0))) === 1, 'outside the cone: untouched');
  ok(fade.coverAt(new THREE.Vector3(0, 0.05, -1)) === 1, 'the floor the hero stands on: untouched');
  const edge = lens.clone().lerp(chest, 0.6).add(new THREE.Vector3(0.6, 0, 0)); const ce = fade.coverAt(edge);
  ok(ce > fade.coverAt(mid) && ce < 1, 'smooth falloff toward the cone rim', ce.toFixed(2));
  ok(fade.coverAt(chest.clone().lerp(lens, 0.03)) > 0.9, 'the hero\'s own body (within 0.4 m of the chest) never dithers');
  let t2 = 0; while (fade.k > 0 && t2 < 2) { fade.update(1 / 60); t2 += 1 / 60; }
  ok(t2 >= 0.2 && t2 <= 0.62, 'eases out after a 0.2 s hold over 0.35 s', t2.toFixed(2) + ' s');
  fade.dispose();
}

console.log('11. silhouette ghosts (always on for the controlled hero)');
{
  const root = new THREE.Group(); const m1 = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial()); const m2 = new THREE.Mesh(new THREE.SphereGeometry(), new THREE.MeshLambertMaterial());
  root.add(m1); m1.add(m2);
  const fx = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4 })); root.add(fx);
  const sil = attachSilhouette(root);
  ok(sil.count === 2, 'one ghost per solid mesh (transparent effects skipped)', String(sil.count));
  const gh = m1.children.find((c) => c.userData.tbGhost);
  ok(gh && gh.geometry === m1.geometry && gh.material.depthFunc === THREE.GreaterDepth && gh.material.depthWrite === false, 'ghost shares the geometry, draws only where the hero is behind something, writes no depth');
  ok(gh.renderOrder === GHOST_ORDER && m1.renderOrder === HERO_ORDER && GHOST_ORDER < HERO_ORDER && GHOST_ORDER > 5, 'drawn after the world and before the hero (no self-silhouette)');
  m1.material.transparent = true; m1.material.opacity = 0.3; sil.update(0.3);
  ok(sil.count === 2, 'hero fading near the lens keeps its ghosts');
  const held = new THREE.Mesh(new THREE.CylinderGeometry(), new THREE.MeshLambertMaterial()); m2.add(held); sil.update(0.3);
  ok(sil.count === 3, 'meshes added later (held items, costumes) get ghosts', String(sil.count));
  m2.remove(held); sil.update(0.3); ok(sil.count === 2, 'removed meshes drop theirs');
  ok(attachSilhouette(root) === sil, 'idempotent per root');
  sil.dispose(); ok(!m1.children.some((c) => c.userData.tbGhost), 'dispose removes every ghost');
}

console.log('12. real hero: the rig enables the silhouette and sweeps scene materials');
{
  const S = await world(level([P('pil', 'block', [0, 0, -4], [0.8, 8, 0.8])]));
  run(S, 10);
  const sil = S.p.model?.silhouette;
  ok(!!sil && sil.count > 5 && sil.enabled, 'controlled hero has its silhouette on', String(sil?.count));
}

console.log(`\nf1_camera: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
